import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDeptTimetableCacheForTests,
  cohortGroups,
  deptRootForBranch,
  getDeptTimetable,
  validateDeptHtml,
} from "./deptTimetable";
import { findGroupTimetable } from "./timetable";

const NOW = new Date(2026, 7, 31, 12, 0, 0).getTime(); // 31 Aug 2026 (Jun–Dec session)

function deptDocHtml(groups: string[], generatedOn: string) {
  const tables = groups
    .map(
      (group, index) => `
  <table id="table_${index}"><caption><span class="name">${group}</span></caption>
    <thead><tr><td></td><th class="xAxis">Monday</th><th class="xAxis">Tuesday</th><th class="xAxis">Wednesday</th><th class="xAxis">Thursday</th><th class="xAxis">Friday</th></tr></thead>
    <tbody>
      <tr><th class="yAxis">09:00</th><td>${group}<br />DATA STRUCTURES L<br />DR TEST<br />S1<br /></td><td class="empty">---</td><td class="empty">---</td><td class="empty">---</td><td class="empty">---</td></tr>
      <tr class="foot"><td colspan="5">Timetable generated with FET 7.6.4 on ${generatedOn}</td></tr>
    </tbody>
  </table>`,
    )
    .join("");
  return `<html><body>${tables}</body></html>`;
}

const CSE_INDEX_URL = "https://cse.gndec.ac.in/?q=node/5";
const STALE_DOC_URL = "https://cse.gndec.ac.in/sites/default/files/tt_jan_groups_days_horizontal.html";
const VALID_DOC_URL = "https://cse.gndec.ac.in/sites/default/files/tt_juldec_groups_days_horizontal.html";
const ROOMS_DOC_URL = "https://cse.gndec.ac.in/sites/default/files/tt_rooms_days_horizontal.html";

const CSE_INDEX_HTML = `
  <html><body>
    <a href="${STALE_DOC_URL}">UG, PG &amp; Ph.D. Students</a>
    <a href="${VALID_DOC_URL}">UG, PG &amp; Ph.D. Students</a>
    <a href="${ROOMS_DOC_URL}">Class Rooms</a>
    <a href="https://cse.gndec.ac.in/sites/default/files/notice.pdf">Notice</a>
  </body></html>`;

const STALE_DOC_HTML = deptDocHtml(["D2 CS A", "D2 CS B"], "3/3/2026 10:39 AM");
const VALID_DOC_HTML = deptDocHtml(
  ["D2 CS A", "D2 CS B", "D3 CS A", "D1 CS A1", "M1 Automatic Group"],
  "8/12/2026 10:39 AM",
);

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function routingFetcher(routes: Record<string, string | Error>) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const body = routes[url];
    if (body === undefined) return new Response("not found", { status: 404 });
    if (body instanceof Error) throw body;
    return new Response(body, { status: 200, headers: { "Content-Type": "text/html" } });
  }) as unknown as FetchLike & ReturnType<typeof vi.fn>;
}

describe("department timetable resolution (2nd–4th year)", () => {
  beforeEach(() => {
    clearDeptTimetableCacheForTests();
  });

  it("maps branches to their official department roots", () => {
    expect(deptRootForBranch("CS")?.id).toBe("cse");
    expect(deptRootForBranch("EC")?.id).toBe("ece");
    expect(deptRootForBranch("EE")?.id).toBe("ee");
    expect(deptRootForBranch("CE")?.id).toBe("ce");
    expect(deptRootForBranch("IT")?.id).toBe("it");
    expect(deptRootForBranch("ME")?.id).toBe("me");
    // Robotics & AI publishes inside the Mechanical & Production file.
    expect(deptRootForBranch("RAI")?.id).toBe("me");
  });

  it("skips stale-session candidates and serves the newest valid document for the cohort", async () => {
    const fetcher = routingFetcher({
      [CSE_INDEX_URL]: CSE_INDEX_HTML,
      [STALE_DOC_URL]: STALE_DOC_HTML,
      [VALID_DOC_URL]: VALID_DOC_HTML,
    });

    const result = await getDeptTimetable("CS", 2, { fetcher, nowMillis: NOW });

    expect(result.sourceUrl).toBe(VALID_DOC_URL);
    expect(result.stale).toBe(false);
    expect(cohortGroups(result.data, "CS", 2)).toEqual([
      { code: "D2 CS A", sourceYear: "Year 2" },
      { code: "D2 CS B", sourceYear: "Year 2" },
    ]);
    // The department group prefix line is stripped from lecture cells.
    const group = findGroupTimetable(result.data, "D2 CS A");
    expect(group?.lectures[0]).toMatchObject({
      subject: "DATA STRUCTURES",
      teacher: "DR TEST",
      venue: "S1",
      lectureType: "L",
    });
  });

  it("reuses the cached document without re-downloading while it is still the newest candidate", async () => {
    const fetcher = routingFetcher({
      [CSE_INDEX_URL]: CSE_INDEX_HTML,
      [STALE_DOC_URL]: STALE_DOC_HTML,
      [VALID_DOC_URL]: VALID_DOC_HTML,
    });
    const docFetches = () =>
      (fetcher.mock.calls as unknown[]).filter(call =>
        String((call as [string])[0]).includes("groups_days_horizontal"),
      ).length;

    await getDeptTimetable("CS", 2, { fetcher, nowMillis: NOW });
    const afterFirst = docFetches();
    expect(afterFirst).toBeGreaterThan(0);

    // Discovery now lists the valid document first (republished ordering) —
    // the cache shortcut must avoid downloading it again.
    const reorderedIndex = `
      <a href="${VALID_DOC_URL}">UG, PG &amp; Ph.D. Students</a>
      <a href="${STALE_DOC_URL}">UG, PG &amp; Ph.D. Students</a>`;
    const fetcher2 = routingFetcher({
      [CSE_INDEX_URL]: reorderedIndex,
      [VALID_DOC_URL]: VALID_DOC_HTML,
      [STALE_DOC_URL]: STALE_DOC_HTML,
    });
    // Seed the module cache through a first load with the reordered index.
    const first = await getDeptTimetable("CS", 2, { fetcher: fetcher2, nowMillis: NOW });
    const docFetches2 = () =>
      (fetcher2.mock.calls as unknown[]).filter(call =>
        String((call as [string])[0]).includes("groups_days_horizontal"),
      ).length;
    const afterSeed = docFetches2();

    const second = await getDeptTimetable("CS", 2, { fetcher: fetcher2, nowMillis: NOW + 60 * 1000 });
    expect(second.sourceUrl).toBe(first.sourceUrl);
    expect(docFetches2()).toBe(afterSeed);
  });

  it("fails honestly when no candidate validates and nothing is cached", async () => {
    const fetcher = routingFetcher({
      [CSE_INDEX_URL]: CSE_INDEX_HTML,
      [STALE_DOC_URL]: STALE_DOC_HTML,
      [VALID_DOC_URL]: deptDocHtml(["D3 CS A"], "8/12/2026 10:39 AM"),
    });

    await expect(getDeptTimetable("CS", 2, { fetcher, nowMillis: NOW })).rejects.toThrow(
      /Could not load the official CS timetable for Year 2/,
    );
  });

  it("serves the last good document as stale when live discovery fails", async () => {
    const good = routingFetcher({
      [CSE_INDEX_URL]: CSE_INDEX_HTML,
      [STALE_DOC_URL]: STALE_DOC_HTML,
      [VALID_DOC_URL]: VALID_DOC_HTML,
    });
    await getDeptTimetable("CS", 2, { fetcher: good, nowMillis: NOW });

    const failing = routingFetcher({ [CSE_INDEX_URL]: new Error("network down") });
    const result = await getDeptTimetable("CS", 2, { fetcher: failing, nowMillis: NOW + 1000 });

    expect(result.stale).toBe(true);
    expect(result.sourceUrl).toBe(VALID_DOC_URL);
    expect(result.updateError).toContain("last loaded CS Year 2 timetable");
  });

  it("validates the FET session window before accepting a document", () => {
    expect(validateDeptHtml(VALID_DOC_HTML, "CS", 2, NOW)).not.toBeNull();
    expect(validateDeptHtml(STALE_DOC_HTML, "CS", 2, NOW)).toBeNull();
    // Same March document is current inside the Jan–May window.
    const april = new Date(2026, 3, 15, 12, 0, 0).getTime();
    expect(validateDeptHtml(STALE_DOC_HTML, "CS", 2, april)).not.toBeNull();
    // Wrong cohort never validates.
    expect(validateDeptHtml(VALID_DOC_HTML, "IT", 2, NOW)).toBeNull();
  });
});
