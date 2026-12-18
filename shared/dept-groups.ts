/**
 * Data-driven matching between a student's (year, branch, section) and the
 * FET group names published in a department's official timetable document
 * (2nd/3rd/4th year). Port of the Android app's GroupMatcher
 * (com.gndec.timetable.parse.GroupMatcher) — group naming is NOT uniform
 * across GNDEC departments (real 2026 samples):
 *  - CSE:  "D2 CS A" … "D4 CS E", first year "D1 CS A1"…
 *  - IT:   "D2IT_A" "D3IT_B", single 4th-year group "D4IT"
 *  - EE:   "D2A" "D2B" … "D4B" (no branch token at all!)
 *  - CE:   "D2 CE A" "D3 CE B" plus special 4th-year groups "D4CEMC1"…
 *          "D4CE (STR)" "D4_EIA(OA)"
 *  - ME:   "D2MEA" "D3ME B", 4th-year streams "D4 ME MANUFACTURING/THERMAL/
 *          DESIGN", practical groups "D4 ME A1", robotics "D2 RAI A1"
 *  - ECE:  "D2ECA" "D3ECB", practical subgroups "D4ECA1" "D4ECB3"
 *
 * A group is decomposed structurally (year digit, optional branch token,
 * section suffix); anything that does not decompose cleanly (M.Tech, PHD,
 * "Automatic Group", ARCH, first-year-only groups) is excluded from year
 * selection for senior years.
 */

export const DEPT_BRANCHES = ["CE", "CS", "EC", "EE", "IT", "ME", "RAI"] as const;
export type DeptBranch = (typeof DEPT_BRANCHES)[number];
export type SeniorYear = 2 | 3 | 4;

/** Branch tokens that can appear inside FET group names, mapped to canonical codes. */
const BRANCH_TOKENS: Record<string, DeptBranch> = {
  CSE: "CS",
  CS: "CS",
  ECE: "EC",
  EC: "EC",
  EE: "EE",
  CE: "CE",
  IT: "IT",
  ME: "ME",
  RAI: "RAI",
};

/** Uppercase + strip separators/punctuation so "D2 CS A", "D2IT_A", "D4CE (STR)", "d2-cs-a" all compare equal. */
export function normalizeDeptGroup(raw: string): string {
  return raw.toUpperCase().replace(/[\s_\-.()]/g, "");
}

export type ParsedDeptGroup = {
  raw: string;
  /** 1..4 from the leading "D1".."D4" token, null when the name carries no year. */
  year: number | null;
  /** Canonical branch token found after the year, null when absent (e.g. EE's "D2A"). */
  branch: DeptBranch | null;
  /** Everything after the year + branch tokens (section / stream / subgroup). */
  section: string;
};

export function parseDeptGroup(raw: string): ParsedDeptGroup {
  const normalized = normalizeDeptGroup(raw);
  const yearMatch = normalized.match(/^D([1-4])/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  if (year === null) return { raw, year: null, branch: null, section: "" };

  let rest = normalized.slice(2);
  // Longest branch token at the front of the remainder wins ("ECE" before
  // "EC") — EXCEPT when the longest token swallows the whole remainder while
  // a shorter token leaves a plausible section: "D4CSE" is CS + section E,
  // not branch "CSE" with no section.
  const matches = Object.keys(BRANCH_TOKENS)
    .filter(token => rest.startsWith(token))
    .sort((a, b) => b.length - a.length);
  let token: string | null = null;
  if (matches.length > 0) {
    const longest = matches[0];
    const longestLeft = rest.slice(longest.length);
    const shorter = matches.find(candidate => candidate.length < longest.length) ?? null;
    const shorterLeft = shorter ? rest.slice(shorter.length) : null;
    token =
      longestLeft === "" && shorterLeft !== null && shorterLeft.length >= 1 && shorterLeft.length <= 3
        ? shorter
        : longest;
  }
  const branch = token ? BRANCH_TOKENS[token] : null;
  if (token) rest = rest.slice(token.length);
  return { raw, year, branch, section: rest };
}

/** Non-B.Tech programmes whose sections would otherwise match "no branch token". */
const FOREIGN_PROGRAMME_TOKENS = ["BCA", "MCA", "MBA"];

function isForeignProgramme(parsed: ParsedDeptGroup): boolean {
  if (parsed.year === null || parsed.branch !== null) return false;
  return FOREIGN_PROGRAMME_TOKENS.some(token => parsed.section.startsWith(token));
}

/**
 * Groups of the owning department that belong to the given year. A group
 * qualifies when its year matches and either it carries the department's
 * branch token or it carries no branch token at all (EE style, and elective
 * groups like CE's "D4_EIA(OA)"). Groups of OTHER branches published inside
 * the same file (cross-department classes) are excluded, as are non-B.Tech
 * programmes published by the same department.
 */
export function groupsForYear(
  allGroups: readonly string[],
  dept: DeptBranch,
  year: number,
): ParsedDeptGroup[] {
  return allGroups
    .map(parseDeptGroup)
    .filter(parsed => parsed.year === year && (parsed.branch === null || parsed.branch === dept) && !isForeignProgramme(parsed));
}

/**
 * True when the document plausibly contains this department's groups for the
 * given year — used to validate a discovered document before it may replace
 * the cached timetable.
 */
export function hasGroupsFor(allGroups: readonly string[], dept: DeptBranch, year: number): boolean {
  return groupsForYear(allGroups, dept, year).length > 0;
}

/**
 * Best group in [candidates] for [wanted]: the exact published name wins,
 * otherwise the group whose normalized form (case/separator-insensitive)
 * equals the wanted one. Returns null when nothing matches.
 */
export function matchDeptGroup(candidates: Iterable<string>, wanted: string): string | null {
  const trimmed = wanted.trim();
  if (!trimmed) return null;
  const list = Array.from(candidates);
  for (const candidate of list) {
    if (candidate === trimmed) return candidate;
  }
  const normalizedWanted = normalizeDeptGroup(trimmed);
  for (const candidate of list) {
    if (normalizeDeptGroup(candidate) === normalizedWanted) return candidate;
  }
  return null;
}

/**
 * Infer the (senior year, branch) a bare group code belongs to — used for
 * deep links and friends' groups typed as codes. Returns null for
 * first-year-style codes. EE is the only B.Tech branch that publishes
 * untagged D-groups ("D2A"), so an untagged D2/D3/D4 code can only come
 * from EE's document.
 */
export function inferDeptSelection(code: string): { year: SeniorYear; branch: DeptBranch } | null {
  const parsed = parseDeptGroup(code);
  if (parsed.year === null || parsed.year < 2 || parsed.year > 4) return null;
  return { year: parsed.year as SeniorYear, branch: parsed.branch ?? "EE" };
}

export function isDeptBranch(value: string): value is DeptBranch {
  return (DEPT_BRANCHES as readonly string[]).includes(value);
}
