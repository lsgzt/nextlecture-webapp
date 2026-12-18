/**
 * Previous-year-papers catalog loading (ported from nextlecture-android).
 *
 * The catalog lives in the Android repo as docs/previous_year_papers.json.
 * Editing that file on GitHub updates every client with no release needed.
 * Load order:
 *   1. a fresh (< 6h old) Cache Storage copy,
 *   2. a live fetch — raw.githubusercontent.com first, then the GitHub
 *      contents API (Accept: raw) which is always current,
 *   3. a stale cache copy (offline but previously downloaded),
 *   4. the bundled JSON — the offline first-run fallback.
 *
 * The catalog is ~3.9MB, so the cache uses the Cache Storage API (no
 * localStorage quota); only the fetched-at timestamp lives in localStorage.
 */

export type CatalogPaper = {
  id: string;
  session: string;
  sortKey?: number;
  title: string;
  fileName: string;
  pdfUrl: string;
  downloadUrl: string;
};

export type PapersOrigin = "live" | "fresh-cache" | "stale-cache" | "bundled";

export type PapersLoadResult = {
  papers: CatalogPaper[];
  origin: PapersOrigin;
};

export const PAPERS_JSON_SOURCES: ReadonlyArray<{ url: string; headers?: Record<string, string> }> = [
  { url: "https://raw.githubusercontent.com/lsgzt/nextlecture-android/main/docs/previous_year_papers.json" },
  {
    url: "https://api.github.com/repos/lsgzt/nextlecture-android/contents/docs/previous_year_papers.json",
    headers: { Accept: "application/vnd.github.raw+json" },
  },
];

/** Cache considered fresh for this long before a re-fetch is attempted. */
export const PAPERS_CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

const CACHE_NAME = "nextlecture-papers-v1";
const CACHE_KEY = "https://nextlecture.local/previous-year-papers.json";
const META_KEY = "nextlecture:papers-cache-meta:v1";
const FETCH_TIMEOUT_MS = 30_000;

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

/** Tolerant catalog sanitation shared by the network and bundled copies. */
export function sanitizePapersList(list: unknown): CatalogPaper[] | null {
  if (!Array.isArray(list)) return null;
  const papers: CatalogPaper[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const title = asString(row.title);
    const fileName = asString(row.fileName);
    if (!title && !fileName) continue;
    const sortKey = Number(row.sortKey);
    papers.push({
      id: asString(row.id),
      session: asString(row.session),
      ...(Number.isFinite(sortKey) && row.sortKey != null ? { sortKey } : {}),
      title,
      fileName,
      pdfUrl: asString(row.pdfUrl),
      downloadUrl: asString(row.downloadUrl),
    });
  }
  return papers.length ? papers : null;
}

/** Parse raw catalog JSON, or null when it does not read as a catalog. */
export function parsePapersCatalog(jsonText: string): CatalogPaper[] | null {
  try {
    const parsed = JSON.parse(jsonText) as { papers?: unknown } | null;
    return sanitizePapersList(parsed?.papers);
  } catch {
    return null;
  }
}

export type PapersCache = {
  get: () => Promise<{ text: string; fetchedAt: number } | null>;
  set: (text: string, fetchedAt: number) => Promise<void>;
};

function defaultPapersCache(): PapersCache {
  return {
    async get() {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(CACHE_KEY);
      if (!hit) return null;
      const text = await hit.text();
      if (!text) return null;
      let fetchedAt = 0;
      try {
        const meta = JSON.parse(localStorage.getItem(META_KEY) ?? "{}") as { fetchedAt?: unknown };
        if (typeof meta.fetchedAt === "number") fetchedAt = meta.fetchedAt;
      } catch {
        fetchedAt = 0;
      }
      return { text, fetchedAt };
    },
    async set(text, fetchedAt) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(
        CACHE_KEY,
        new Response(text, { headers: { "Content-Type": "application/json" } }),
      );
      try {
        localStorage.setItem(META_KEY, JSON.stringify({ fetchedAt }));
      } catch {
        // Timestamp is a freshness hint only; the cached copy still serves stale.
      }
    },
  };
}

type PapersFetcher = (
  input: string,
  init?: RequestInit,
) => Promise<{ ok: boolean; text: () => Promise<string> }>;

export type PapersCatalogDeps = {
  cache?: PapersCache;
  fetcher?: PapersFetcher;
  now?: () => number;
  loadBundled?: () => Promise<CatalogPaper[]>;
};

async function loadBundledCatalog(): Promise<CatalogPaper[]> {
  const mod = (await import("@/data/previous-year-papers.json")) as {
    default?: { papers?: unknown };
    papers?: unknown;
  };
  const data = mod.default ?? mod;
  return sanitizePapersList(data.papers) ?? [];
}

function fetchInit(headers: Record<string, string>): RequestInit {
  const init: RequestInit = {
    headers: { "Cache-Control": "no-cache", ...headers },
  };
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    init.signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  }
  return init;
}

/**
 * Loads the catalog, preferring the freshest source in order (see header).
 * [offline] provenance is reported via the origin: "live"/"fresh-cache" are
 * current data; "stale-cache"/"bundled" mean the network could not be read.
 */
export async function loadPapersCatalog(deps: PapersCatalogDeps = {}): Promise<PapersLoadResult> {
  const cache = deps.cache ?? defaultPapersCache();
  const fetcher = (deps.fetcher ?? fetch) as PapersFetcher;
  const now = deps.now ?? Date.now;
  const loadBundled = deps.loadBundled ?? loadBundledCatalog;

  const cached = await cache.get().catch(() => null);
  if (cached && now() - cached.fetchedAt < PAPERS_CACHE_MAX_AGE_MS) {
    const papers = parsePapersCatalog(cached.text);
    if (papers) return { papers, origin: "fresh-cache" };
  }

  for (const source of PAPERS_JSON_SOURCES) {
    try {
      const response = await fetcher(source.url, fetchInit(source.headers ?? {}));
      if (!response.ok) continue;
      const text = await response.text();
      if (!text.trim()) continue;
      const papers = parsePapersCatalog(text);
      if (!papers) continue;
      await cache.set(text, now()).catch(() => undefined);
      return { papers, origin: "live" };
    } catch {
      // Try the next source; the stale/bundled fallbacks below still apply.
    }
  }

  if (cached) {
    const papers = parsePapersCatalog(cached.text);
    if (papers) return { papers, origin: "stale-cache" };
  }
  return { papers: await loadBundled(), origin: "bundled" };
}

/** Status-line suffix matching the Android PYQ screen's origin reporting. */
export function papersStatusText(origin: PapersOrigin): string {
  return origin === "live" || origin === "fresh-cache"
    ? "live from GitHub repo"
    : "couldn't reach GitHub, showing saved list";
}
