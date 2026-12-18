import {
  ROOM_SOURCE_ROOTS,
  discoverRoot,
  isCurrentSession,
  parseGeneratedAtMillis,
  type RoomSourceRoot,
} from "./vacantRooms";
import { parseTimetableHtml } from "./timetable";
import {
  groupsForYear,
  hasGroupsFor,
  type DeptBranch,
  type SeniorYear,
} from "../shared/dept-groups";
import type { TimetableGroup, TimetablePayload } from "../shared/timetable";

/**
 * Official departmental student timetables for 2nd/3rd/4th-year B.Tech
 * students. Port of the Android app's DeptGroupSourceResolver:
 *
 *   department index page (?q=node/5) → student/class/group anchors in page
 *   order (newest revision first) → download → FET-session check → full parse
 *   → verify the student's year+branch groups exist.
 *
 * Discovery reuses the vacant-rooms primitives (same index pages, same anchor
 * classification, same session-window logic). No dated file URL is ever
 * hardcoded; when the college republishes under a new name the next refresh
 * simply picks the new document. A candidate that fails to download, parse
 * or validate is skipped in favour of the next older revision; if nothing
 * validates, the last good document for the same branch+year is served
 * (labeled stale) — and with no cached document the resolution fails loudly
 * instead of silently falling back to the 1st-year document.
 *
 * First-year timetables keep coming from the college-wide sub-section source
 * in server/timetable.ts; this module only serves senior years.
 */

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type DeptTimetableResult = {
  data: TimetablePayload;
  sourceUrl: string;
  fetchedAt: number;
  /** True when an older cached document is being served because live validation failed. */
  stale: boolean;
  updateError: string | null;
};

export type DeptTimetableOptions = {
  fetcher?: FetchLike;
  nowMillis?: number;
  /** Skip the "newest candidate unchanged" shortcut and re-download. */
  force?: boolean;
};

/** B.Tech branch → id of its root in ROOM_SOURCE_ROOTS (RAI publishes inside the ME file). */
const ROOT_ID_BY_BRANCH: Record<DeptBranch, string> = {
  CS: "cse",
  EC: "ece",
  EE: "ee",
  CE: "ce",
  IT: "it",
  ME: "me",
  RAI: "me",
};

const REQUEST_TIMEOUT_MS = 25_000;
const MAX_CANDIDATES = 4;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const USER_AGENT = "NextLecture/1.0 (GNDEC department timetable)";

type CachedDeptTimetable = {
  data: TimetablePayload;
  sourceUrl: string;
  fetchedAt: number;
};

const cache = new Map<string, CachedDeptTimetable>();

/** Test-only cache control. */
export function clearDeptTimetableCacheForTests() {
  cache.clear();
}

export function deptRootForBranch(branch: DeptBranch): RoomSourceRoot | null {
  return ROOM_SOURCE_ROOTS.find(root => root.id === ROOT_ID_BY_BRANCH[branch]) ?? null;
}

function cacheKey(branch: DeptBranch, year: SeniorYear) {
  return `${branch}:${year}`;
}

function asErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unknown department timetable failure.";
}

async function fetchDeptText(url: string, fetcher: FetchLike): Promise<string> {
  const response = await fetcher(url, {
    headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": USER_AGENT },
    redirect: "follow",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  const body = await response.text();
  if (!body.trim()) throw new Error(`Empty body for ${url}`);
  return body;
}

/**
 * Download-side validation identical to the Android resolver: the document
 * must have been generated inside the current FET session window (Jun–Dec vs
 * Jan–May) and must contain this branch's groups for the requested year.
 */
export function validateDeptHtml(
  html: string,
  branch: DeptBranch,
  year: SeniorYear,
  nowMillis: number,
): { data: TimetablePayload } | null {
  const generatedAt = parseGeneratedAtMillis(html);
  if (!isCurrentSession(generatedAt, nowMillis)) return null;
  let data: TimetablePayload;
  try {
    data = parseTimetableHtml(html);
  } catch {
    return null;
  }
  if (!hasGroupsFor(data.groups.map(group => group.code), branch, year)) return null;
  return { data };
}

export async function getDeptTimetable(
  branch: DeptBranch,
  year: SeniorYear,
  options: DeptTimetableOptions = {},
): Promise<DeptTimetableResult> {
  const root = deptRootForBranch(branch);
  if (!root) throw new Error(`No official department timetable page is known for branch ${branch}.`);

  const fetcher = options.fetcher ?? fetch;
  const now = options.nowMillis ?? Date.now();
  const key = cacheKey(branch, year);
  const cached = cache.get(key) ?? null;

  let candidates: string[] = [];
  let lastError: string | null = null;
  try {
    const indexHtml = await fetchDeptText(root.indexUrl, fetcher);
    candidates = discoverRoot(root, indexHtml).groupUrls;
  } catch (error) {
    lastError = asErrorMessage(error);
  }

  const newest = candidates[0] ?? null;
  // Cheap path: the department has not republished and our copy is fresh.
  if (
    !options.force &&
    cached &&
    newest !== null &&
    newest === cached.sourceUrl &&
    now - cached.fetchedAt < CACHE_TTL_MS
  ) {
    return { ...cached, stale: false, updateError: null };
  }

  for (const url of candidates.slice(0, MAX_CANDIDATES)) {
    try {
      const html = await fetchDeptText(url, fetcher);
      const validated = validateDeptHtml(html, branch, year, now);
      if (!validated) {
        lastError = `The latest ${branch} document did not contain Year ${year} groups for the current session.`;
        continue;
      }
      const entry: CachedDeptTimetable = { data: validated.data, sourceUrl: url, fetchedAt: now };
      cache.set(key, entry);
      return { ...entry, stale: false, updateError: null };
    } catch (error) {
      lastError = asErrorMessage(error);
    }
  }

  if (cached) {
    return {
      ...cached,
      stale: true,
      updateError: lastError
        ? `Showing the last loaded ${branch} Year ${year} timetable. ${lastError}`
        : null,
    };
  }
  throw new Error(
    `Could not load the official ${branch} timetable for Year ${year}. ` +
      `The department page may not have published a current timetable yet.` +
      (lastError ? ` (${lastError})` : ""),
  );
}

/** The picker catalog for one (branch, year): only that cohort's groups. */
export function cohortGroups(
  payload: TimetablePayload,
  branch: DeptBranch,
  year: SeniorYear,
): TimetableGroup[] {
  const codes = payload.groups.map(group => group.code);
  const keep = new Set(groupsForYear(codes, branch, year).map(parsed => parsed.raw));
  return payload.groups
    .filter(group => keep.has(group.code))
    .map(group => ({ code: group.code, sourceYear: `Year ${year}` }));
}
