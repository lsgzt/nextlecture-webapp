import { load } from "cheerio";
import { parseDeptGroup } from "../shared/dept-groups";
import type {
  DeptNotice,
  DeptNoticesResponse,
  DeptSiteInfo,
} from "../shared/campus";

/**
 * Department notice boards for the Notice tab (ported from the Android app's
 * DeptNoticesParser + DeptNoticesManager + DeptSites).
 *
 * Six department sites (CSE, IT, ECE, EE, ME, CE) are classic Drupal pages
 * whose left sidebar carries a "News and Events" (ME: "Notice Board") block
 * with a hand-maintained list of PDF/image links. Applied Sciences publishes
 * a proper notice-board view at /notice-board with dated rows. First-year
 * students of every branch belong to Applied Sciences; seniors see their own
 * department's board (RAI rides on ME — there is no separate robotics site).
 */

export type DeptSiteDef = DeptSiteInfo & { host: string };

export const DEPT_SITES: Record<string, DeptSiteDef> = {
  appsc: {
    key: "appsc",
    label: "Applied Sciences",
    chipLabel: "Applied Sciences",
    url: "https://appsc.gndec.ac.in/notice-board",
    host: "appsc.gndec.ac.in",
  },
  cse: {
    key: "cse",
    label: "Computer Science & Engineering",
    chipLabel: "CSE",
    url: "https://cse.gndec.ac.in/",
    host: "cse.gndec.ac.in",
  },
  it: {
    key: "it",
    label: "Information Technology",
    chipLabel: "IT",
    url: "https://it.gndec.ac.in/",
    host: "it.gndec.ac.in",
  },
  ece: {
    key: "ece",
    label: "Electronics & Communication",
    chipLabel: "ECE",
    url: "https://ece.gndec.ac.in/",
    host: "ece.gndec.ac.in",
  },
  ee: {
    key: "ee",
    label: "Electrical Engineering",
    chipLabel: "EE",
    url: "https://ee.gndec.ac.in/",
    host: "ee.gndec.ac.in",
  },
  me: {
    key: "me",
    label: "Mechanical Engineering",
    chipLabel: "ME",
    url: "https://me.gndec.ac.in/",
    host: "me.gndec.ac.in",
  },
  ce: {
    key: "ce",
    label: "Civil Engineering",
    chipLabel: "CE",
    url: "https://ce.gndec.ac.in/",
    host: "ce.gndec.ac.in",
  },
};

/** Map a branch code (or long branch name) to its notice site key. */
export function deptSiteKeyForBranch(rawCode: string): string | null {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;
  switch (code) {
    case "CS":
    case "CSE":
      return "cse";
    case "IT":
      return "it";
    case "EC":
    case "ECE":
      return "ece";
    case "EE":
      return "ee";
    case "ME":
      return "me";
    case "CE":
      return "ce";
    // R.A.I. groups publish inside Mechanical's documents; no separate site.
    case "RAI":
      return "me";
  }
  // Web profiles can carry long branch names ("Information Technology").
  if (code.includes("COMPUTER") || code.includes("CSE")) return "cse";
  if (code.includes("ELECTRONICS") || code.includes("ECE")) return "ece";
  if (code.includes("INFORMATION")) return "it";
  if (code.includes("ELECTRICAL")) return "ee";
  if (code.includes("MECHANICAL")) return "me";
  if (code.includes("ROBOTICS")) return "me";
  if (code.includes("CIVIL")) return "ce";
  return null;
}

export type DeptSiteResolutionInput = {
  branch?: string | null;
  academicYear?: number | null;
  group?: string | null;
};

/**
 * Picks the department whose notices belong on the student's Notice tab.
 * The saved profile branch is the primary signal; the selected timetable
 * group backs it up. Every first-year student sits in Applied Sciences
 * regardless of admission branch — from the saved academic year, or from the
 * group's leading "D1" token when the year was never recorded.
 */
export function resolveDeptSite(input: DeptSiteResolutionInput): DeptSiteDef | null {
  const group = (input.group ?? "").trim();
  const parsedGroup = group ? parseDeptGroup(group) : null;
  const year =
    input.academicYear === 1 || input.academicYear === 2 || input.academicYear === 3 || input.academicYear === 4
      ? input.academicYear
      : parsedGroup?.year ?? null;
  if (year === 1) return DEPT_SITES.appsc;
  const byBranch = deptSiteKeyForBranch(input.branch ?? "");
  if (byBranch) return DEPT_SITES[byBranch];
  if (parsedGroup && parsedGroup.year !== null && !parsedGroup.branch) return DEPT_SITES.me;
  if (parsedGroup?.branch) {
    const byGroup = deptSiteKeyForBranch(parsedGroup.branch);
    if (byGroup) return DEPT_SITES[byGroup];
  }
  return null;
}

/** Absolute http(s) href for an anchor, or null for chrome/junk links. */
export function absoluteDeptHref(rawHref: string, baseUrl: string): string | null {
  const raw = rawHref.trim();
  if (raw.length < 3) return null;
  const lower = raw.toLowerCase();
  if (raw.startsWith("#") || lower.startsWith("mailto:") || lower.startsWith("javascript:")) return null;
  if (raw.startsWith("&lt;")) return null;
  const root = baseUrl.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split("/")[0].split("?")[0];
  if (lower.startsWith("http://") || lower.startsWith("https://")) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return `https://${root}${raw}`;
  // Plain "node/5" style: resolve against the path part of the base URI.
  const basePath = baseUrl.split("?")[0];
  return basePath.endsWith("/") ? `${basePath}${raw}` : `${basePath}/${raw}`;
}

type CheerioRoot = ReturnType<typeof load>;

function isMarkedNew($root: CheerioRoot, anchor: CheerioRoot | any): boolean {
  // Two hops back are enough for every department's markup: the "new" bullet
  // is an img whose src contains "newi", bare or wrapped in <sup>/<li>.
  let sibling = anchor.prev();
  for (let hop = 0; hop < 2; hop++) {
    if (!sibling.length) return false;
    const el = sibling[0] as any;
    if (el?.tagName?.toLowerCase() === "img") {
      const src = String(el.attribs?.src ?? "");
      if (src.toLowerCase().includes("newi")) return true;
    }
    if (sibling.find('img[src*="newi"], img[src*="NEWI"]').length > 0) return true;
    sibling = sibling.prev();
  }
  return false;
}

function parseAppliedBoard($root: CheerioRoot, site: DeptSiteDef): DeptNotice[] {
  let rows = $root("div.notice-block div.views-row");
  if (!rows.length) rows = $root("div.views-row");
  const byUrl = new Map<string, DeptNotice>();
  rows.each((_, row) => {
    const $row = $root(row);
    if ($row.find(".more-link").length > 0) return;
    const anchor = $row.find("a[href]").first();
    const hrefAttr = anchor.attr("href");
    if (!hrefAttr) return;
    const href = absoluteDeptHref(hrefAttr, site.url);
    if (!href || byUrl.has(href)) return;
    const title = anchor.text().trim();
    if (title.length < 3) return;
    const datetime = $row.find("time[datetime]").first().attr("datetime") ?? "";
    const date = datetime.length >= 10 ? datetime.slice(0, 10) : "";
    byUrl.set(href, { id: href, title, url: href, dept: site.key, date, isNew: false });
  });
  // Newest first; rows without a parseable date keep the page's own order after them.
  return Array.from(byUrl.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function findNewsBlock($root: CheerioRoot) {
  const primary = $root("div#block-block-2").first();
  if (primary.length) {
    const heading = (primary.find("h2").first().text() || "").toLowerCase();
    if (heading.includes("news") || heading.includes("notice")) {
      const content = primary.find("div.content").first();
      return content.length ? content : primary;
    }
  }
  let found: any = null;
  $root("div.block").each((_, block) => {
    if (found) return;
    const $block = $root(block);
    const heading = ($block.find("h2").first().text() || "").toLowerCase();
    if (heading.includes("news and event") || heading.includes("notice board")) {
      const content = $block.find("div.content").first();
      found = content.length ? content : $block;
    }
  });
  return found;
}

function parseNewsBlock($root: CheerioRoot, site: DeptSiteDef): DeptNotice[] {
  const block = findNewsBlock($root);
  if (!block) return [];
  const byUrl = new Map<string, DeptNotice>();
  block.find("a[href]").each((_: number, el: any) => {
    const anchor = $root(el);
    if (anchor.parents(".more-link").length > 0) return;
    const hrefAttr = anchor.attr("href");
    if (!hrefAttr) return;
    const href = absoluteDeptHref(hrefAttr, site.url);
    if (!href || byUrl.has(href)) return;
    const title = anchor.text().replace(/\u00A0/g, " ").trim();
    if (title.length < 3) return;
    byUrl.set(href, {
      id: href,
      title,
      url: href,
      dept: site.key,
      date: "",
      isNew: isMarkedNew($root, anchor),
    });
  });
  return Array.from(byUrl.values());
}

/** Extracts the notice rows from a department page (both known shapes). */
export function parseDeptNoticesHtml(html: string, site: DeptSiteDef): DeptNotice[] {
  if (!html.trim()) return [];
  const $root = load(html);
  return site.key === "appsc" ? parseAppliedBoard($root, site) : parseNewsBlock($root, site);
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type DeptNoticesOptions = {
  fetcher?: FetchLike;
  nowMillis?: number;
  force?: boolean;
};

const REQUEST_TIMEOUT_MS = 20_000;
const FRESH_WINDOW_MS = 12 * 60 * 60 * 1000;
const USER_AGENT = "NextLecture/1.0 (GNDEC department notices)";

type CachedDeptNotices = { notices: DeptNotice[]; fetchedAt: number };
const cache = new Map<string, CachedDeptNotices>();

/** Test-only cache control. */
export function clearDeptNoticesCacheForTests() {
  cache.clear();
}

function toResponse(
  site: DeptSiteDef | null,
  notices: DeptNotice[],
  fetchedAt: number | null,
  stale: boolean,
  error: string | null,
): DeptNoticesResponse {
  return {
    site: site ? { key: site.key, label: site.label, chipLabel: site.chipLabel, url: site.url } : null,
    notices,
    fetchedAt: fetchedAt !== null ? new Date(fetchedAt).toISOString() : null,
    stale,
    error,
  };
}

/**
 * Resolves the student's department and serves its notice board: in-memory
 * cache first (12h fresh window, mirroring Android), refresh when stale;
 * the last good list is served stale when a refresh fails.
 */
export async function getDeptNoticesForStudent(
  input: DeptSiteResolutionInput,
  options: DeptNoticesOptions = {},
): Promise<DeptNoticesResponse> {
  const site = resolveDeptSite(input);
  if (!site) return toResponse(null, [], null, false, null);

  const now = options.nowMillis ?? Date.now();
  const cached = cache.get(site.key) ?? null;
  if (!options.force && cached && now - cached.fetchedAt < FRESH_WINDOW_MS) {
    return toResponse(site, cached.notices, cached.fetchedAt, false, null);
  }

  const fetcher = options.fetcher ?? fetch;
  try {
    const response = await fetcher(site.url, {
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${site.host}`);
    const html = await response.text();
    if (!html.trim()) throw new Error(`Empty body for ${site.host}`);
    const notices = parseDeptNoticesHtml(html, site);
    cache.set(site.key, { notices, fetchedAt: now });
    return toResponse(site, notices, now, false, null);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Department notices fetch failed.";
    if (cached) return toResponse(site, cached.notices, cached.fetchedAt, true, message);
    return toResponse(site, [], null, false, message);
  }
}
