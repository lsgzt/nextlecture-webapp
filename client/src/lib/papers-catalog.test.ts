import { describe, expect, it, vi } from "vitest";
import {
  PAPERS_CACHE_MAX_AGE_MS,
  PAPERS_JSON_SOURCES,
  loadPapersCatalog,
  papersStatusText,
  parsePapersCatalog,
  type PapersCache,
} from "./papers-catalog";

const NOW = 1_700_000_000_000;
const CATALOG_TEXT = JSON.stringify({
  papers: [{ id: "a", session: "May 2026", sortKey: 20261, title: "PCIT-101 paper", fileName: "pcit101.pdf", pdfUrl: "https://example/a", downloadUrl: "https://example/a?dl" }],
});
const BUNDLED = [{ id: "b", session: "Old", title: "Bundled paper", fileName: "b.pdf", pdfUrl: "", downloadUrl: "" }];

function fakeCache(initial: { text: string; fetchedAt: number } | null) {
  let stored = initial;
  const cache: PapersCache = {
    get: vi.fn(async () => stored),
    set: vi.fn(async (text: string, fetchedAt: number) => {
      stored = { text, fetchedAt };
    }),
  };
  return { cache, getStored: () => stored };
}

function fakeFetcher(routes: Record<string, string | Error>) {
  return vi.fn(async (url: string) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, text: async () => "" };
    if (body instanceof Error) throw body;
    return { ok: true, text: async () => body };
  });
}

const deps = (over: Partial<Parameters<typeof loadPapersCatalog>[0]>) => ({
  now: () => NOW,
  loadBundled: async () => BUNDLED,
  ...over,
});

describe("loadPapersCatalog (Android fallback chain)", () => {
  it("serves a fresh cache without touching the network", async () => {
    const { cache } = fakeCache({ text: CATALOG_TEXT, fetchedAt: NOW - 1000 });
    const fetcher = fakeFetcher({});
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("fresh-cache");
    expect(result.papers).toHaveLength(1);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fetches raw GitHub first when the cache is stale, and reseeds the cache", async () => {
    const { cache, getStored } = fakeCache({ text: CATALOG_TEXT, fetchedAt: NOW - PAPERS_CACHE_MAX_AGE_MS - 1 });
    const fetcher = fakeFetcher({ [PAPERS_JSON_SOURCES[0].url]: CATALOG_TEXT });
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("live");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getStored()?.fetchedAt).toBe(NOW);
  });

  it("falls back to the GitHub contents API with the raw Accept header", async () => {
    const { cache } = fakeCache(null);
    const fetcher = fakeFetcher({
      [PAPERS_JSON_SOURCES[0].url]: new Error("cdn down"),
      [PAPERS_JSON_SOURCES[1].url]: CATALOG_TEXT,
    });
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("live");
    const apiCall = fetcher.mock.calls.find(call => String(call[0]).includes("api.github.com"));
    expect(apiCall).toBeTruthy();
    const init = apiCall?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Accept).toBe("application/vnd.github.raw+json");
  });

  it("serves the stale cache when every source fails", async () => {
    const { cache } = fakeCache({ text: CATALOG_TEXT, fetchedAt: NOW - 48 * 60 * 60 * 1000 });
    const fetcher = fakeFetcher({});
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("stale-cache");
    expect(result.papers[0].id).toBe("a");
  });

  it("falls back to the bundled catalog as the last resort", async () => {
    const { cache } = fakeCache(null);
    const fetcher = fakeFetcher({});
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("bundled");
    expect(result.papers).toEqual(BUNDLED);
  });

  it("ignores a corrupt fresh cache and fetches instead", async () => {
    const { cache } = fakeCache({ text: "{broken", fetchedAt: NOW });
    const fetcher = fakeFetcher({ [PAPERS_JSON_SOURCES[0].url]: CATALOG_TEXT });
    const result = await loadPapersCatalog(deps({ cache, fetcher }));
    expect(result.origin).toBe("live");
  });

  it("reports origin status text like the Android screen", () => {
    expect(papersStatusText("live")).toBe("live from GitHub repo");
    expect(papersStatusText("fresh-cache")).toBe("live from GitHub repo");
    expect(papersStatusText("stale-cache")).toBe("couldn't reach GitHub, showing saved list");
    expect(papersStatusText("bundled")).toBe("couldn't reach GitHub, showing saved list");
  });
});

describe("parsePapersCatalog", () => {
  it("rejects junk and keeps well-formed entries", () => {
    expect(parsePapersCatalog("not json")).toBeNull();
    expect(parsePapersCatalog("{}")).toBeNull();
    expect(parsePapersCatalog(JSON.stringify({ papers: [] }))).toBeNull();
    const papers = parsePapersCatalog(CATALOG_TEXT);
    expect(papers?.[0]).toMatchObject({ id: "a", title: "PCIT-101 paper", sortKey: 20261 });
  });
});
