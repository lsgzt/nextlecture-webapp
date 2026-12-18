import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEPT_SITES,
  clearDeptNoticesCacheForTests,
  deptSiteKeyForBranch,
  getDeptNoticesForStudent,
  parseDeptNoticesHtml,
  resolveDeptSite,
} from "./deptNotices";

const APPLIED_HTML = `
<html><body>
  <div class="notice-block">
    <div class="views-row">
      <time datetime="2026-12-10T05:30:00Z"></time>
      <a href="/sites/default/files/old.pdf">Older applied notice</a>
    </div>
    <div class="views-row">
      <time datetime="2026-12-17T05:30:00Z"></time>
      <a href="https://appsc.gndec.ac.in/sites/default/files/newer.pdf">Newer applied notice</a>
    </div>
  </div>
  <div class="views-row">
    <time datetime="2026-12-17T05:30:00Z"></time>
    <a href="https://appsc.gndec.ac.in/sites/default/files/newer.pdf">Newer applied notice</a>
  </div>
  <div class="views-row">
    <a href="/notice-board?page=1">more</a><span class="more-link">more</span>
  </div>
  <div class="views-row">
    <a href="/sites/default/files/short.pdf">Hi</a>
  </div>
</body></html>`;

const NEWS_BLOCK_HTML = `
<html><body>
  <div id="block-block-2" class="block">
    <h2>News and Events</h2>
    <div class="content">
      <p><img src="/misc/newi.gif" /> <a href="/sites/default/files/exam.pdf">Exam schedule notice</a></p>
      <p><sup><img src="/misc/NEWI.gif" /></sup><a href="sites/default/files/fest.pdf">Tech fest&nbsp;update</a></p>
      <p><a href="/sites/default/files/exam.pdf">Exam schedule notice duplicate</a></p>
      <p><a href="https://it.gndec.ac.in/club">Club inauguration</a></p>
      <p class="more-link"><a href="/events">More events</a></p>
      <ul><li><a href="#top">Back to top anchor</a></li></ul>
      <p><a href="http://example.com/external-long-link">External long link notice</a></p>
    </div>
  </div>
</body></html>`;

describe("department site resolution (Android parity)", () => {
  it("sends every first-year student to Applied Sciences", () => {
    expect(resolveDeptSite({ academicYear: 1, branch: "IT" })?.key).toBe("appsc");
    expect(resolveDeptSite({ group: "D1 CS A1", branch: "CS" })?.key).toBe("appsc");
    expect(resolveDeptSite({ academicYear: 1, branch: "ME" })?.chipLabel).toBe("Applied Sciences");
  });

  it("maps senior branches and long branch names", () => {
    expect(resolveDeptSite({ academicYear: 3, branch: "IT" })?.key).toBe("it");
    expect(resolveDeptSite({ branch: "CSE" })?.key).toBe("cse");
    expect(resolveDeptSite({ branch: "Computer Science & Engineering" })?.key).toBe("cse");
    expect(resolveDeptSite({ branch: "Information Technology" })?.key).toBe("it");
    expect(resolveDeptSite({ branch: "Electronics & Communication" })?.key).toBe("ece");
    expect(resolveDeptSite({ branch: "Mechanical Engineering" })?.key).toBe("me");
    expect(deptSiteKeyForBranch("RAI")).toBe("me");
    expect(deptSiteKeyForBranch(" xyz ")).toBeNull();
  });

  it("falls back to the timetable group's branch when no profile branch exists", () => {
    expect(resolveDeptSite({ group: "D2IT_A" })?.key).toBe("it");
    expect(resolveDeptSite({ group: "D3CE(Geology)" })?.key).toBe("ce");
    expect(resolveDeptSite({ group: "D2A" })?.key).toBe("me");
    expect(resolveDeptSite({ group: "ITB2" })).toBeNull();
    expect(resolveDeptSite({})).toBeNull();
  });
});

describe("department notice parsing", () => {
  it("reads the Applied Sciences board: dedupe, dates, newest first", () => {
    const notices = parseDeptNoticesHtml(APPLIED_HTML, DEPT_SITES.appsc);
    expect(notices.map(n => n.title)).toEqual(["Newer applied notice", "Older applied notice"]);
    expect(notices[0]).toMatchObject({
      url: "https://appsc.gndec.ac.in/sites/default/files/newer.pdf",
      date: "2026-12-17",
      dept: "appsc",
    });
    expect(notices[1].url).toBe("https://appsc.gndec.ac.in/sites/default/files/old.pdf");
  });

  it("reads a Drupal news block: new bullets, dedupe, chrome filtering", () => {
    const notices = parseDeptNoticesHtml(NEWS_BLOCK_HTML, DEPT_SITES.it);
    expect(notices.map(n => n.title)).toEqual([
      "Exam schedule notice",
      "Tech fest update",
      "Club inauguration",
      "External long link notice",
    ]);
    expect(notices[0].isNew).toBe(true);
    expect(notices[1].isNew).toBe(true);
    expect(notices[2].isNew).toBe(false);
    expect(notices[1].url).toBe("https://it.gndec.ac.in/sites/default/files/fest.pdf");
    expect(notices[2].url).toBe("https://it.gndec.ac.in/club");
  });

  it("returns nothing for blank or unrelated pages", () => {
    expect(parseDeptNoticesHtml("   ", DEPT_SITES.cse)).toEqual([]);
    expect(parseDeptNoticesHtml("<html><body>No notices here</body></html>", DEPT_SITES.cse)).toEqual([]);
  });
});

describe("getDeptNoticesForStudent", () => {
  beforeEach(() => clearDeptNoticesCacheForTests());

  const fetcherFor = (routes: Record<string, string | Error>) =>
    vi.fn(async (url: string) => {
      const body = routes[url];
      if (body === undefined) return new Response("not found", { status: 404 });
      if (body instanceof Error) throw body;
      return new Response(body, { status: 200, headers: { "Content-Type": "text/html" } });
    }) as any;

  it("fetches and parses the resolved department board", async () => {
    const fetcher = fetcherFor({ "https://appsc.gndec.ac.in/notice-board": APPLIED_HTML });
    const result = await getDeptNoticesForStudent({ academicYear: 1, branch: "CS" }, { fetcher });
    expect(result.site).toMatchObject({ key: "appsc", chipLabel: "Applied Sciences" });
    expect(result.notices).toHaveLength(2);
    expect(result.error).toBeNull();
    expect(result.stale).toBe(false);
  });

  it("reuses the 12h cache without refetching", async () => {
    const fetcher = fetcherFor({ "https://it.gndec.ac.in/": NEWS_BLOCK_HTML });
    const input = { branch: "IT", academicYear: 2 };
    await getDeptNoticesForStudent(input, { fetcher, nowMillis: 1_000_000 });
    const second = await getDeptNoticesForStudent(input, { fetcher, nowMillis: 1_001_000 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(second.notices).toHaveLength(4);
    await getDeptNoticesForStudent(input, { fetcher, nowMillis: 1_002_000, force: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("serves the last good board as stale when a refresh fails", async () => {
    const good = fetcherFor({ "https://it.gndec.ac.in/": NEWS_BLOCK_HTML });
    await getDeptNoticesForStudent({ branch: "IT" }, { fetcher: good, nowMillis: 5_000 });
    const bad = fetcherFor({ "https://it.gndec.ac.in/": new Error("network down") });
    const result = await getDeptNoticesForStudent({ branch: "IT" }, { fetcher: bad, nowMillis: 6_000, force: true });
    expect(result.stale).toBe(true);
    expect(result.notices).toHaveLength(4);
    expect(result.error).toContain("network down");
  });

  it("reports an error state when nothing is cached and the fetch fails", async () => {
    const bad = fetcherFor({ "https://ce.gndec.ac.in/": new Error("boom") });
    const result = await getDeptNoticesForStudent({ branch: "CE" }, { fetcher: bad });
    expect(result.site?.key).toBe("ce");
    expect(result.notices).toEqual([]);
    expect(result.error).toContain("boom");
  });

  it("returns no site (and never fetches) when the student cannot be resolved", async () => {
    const fetcher = fetcherFor({});
    const result = await getDeptNoticesForStudent({}, { fetcher });
    expect(result.site).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
