import {
  inferDeptSelection,
  isDeptBranch,
  type DeptBranch,
  type SeniorYear,
} from "@shared/dept-groups";

/**
 * A chosen timetable group plus the cohort it belongs to. Year 1 groups come
 * from the college-wide sub-section source; Years 2–4 come from the owning
 * department's document, so the branch is part of the selection.
 */
export type GroupSelectionDetail = {
  code: string;
  year: 1 | SeniorYear;
  branch: DeptBranch | null;
};

export const GROUP_DETAIL_STORAGE_KEY = "nextlecture:selected-group-detail";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function isSeniorYear(value: unknown): value is SeniorYear {
  return value === 2 || value === 3 || value === 4;
}

export function readStoredGroupDetail(storage: StorageLike): GroupSelectionDetail | null {
  try {
    const raw = storage.getItem(GROUP_DETAIL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GroupSelectionDetail>;
    if (typeof parsed.code !== "string" || !parsed.code.trim()) return null;
    const year = isSeniorYear(parsed.year) ? parsed.year : 1;
    const rawBranch =
      typeof parsed.branch === "string" ? parsed.branch.trim().toUpperCase() : null;
    const branch = rawBranch && isDeptBranch(rawBranch) ? rawBranch : null;
    return { code: parsed.code.trim().toUpperCase(), year, branch };
  } catch {
    return null;
  }
}

export function storeGroupDetail(storage: StorageLike, detail: GroupSelectionDetail) {
  try {
    storage.setItem(
      GROUP_DETAIL_STORAGE_KEY,
      JSON.stringify({
        code: detail.code.trim().toUpperCase(),
        year: detail.year,
        branch: detail.branch,
      }),
    );
  } catch {
    // Storage can be unavailable (private mode); the in-memory selection still works.
  }
}

/**
 * Build a selection detail for a group code, honouring an explicit senior
 * year/branch when supplied and otherwise inferring the cohort from the code
 * itself ("D2IT_A" → Year 2 IT, "ITB2" → Year 1).
 */
export function detailForGroupCode(
  code: string,
  year?: number | null,
  branch?: string | null,
): GroupSelectionDetail {
  const normalized = code.trim().toUpperCase();
  const rawBranch = branch?.trim().toUpperCase() ?? null;
  if (isSeniorYear(year) && rawBranch && isDeptBranch(rawBranch)) {
    return { code: normalized, year, branch: rawBranch };
  }
  const inferred = inferDeptSelection(normalized);
  if (inferred) return { code: normalized, year: inferred.year, branch: inferred.branch };
  return { code: normalized, year: 1, branch: null };
}

/**
 * Initial selection priority: an explicit route group (deep link) wins, then
 * the persisted picker choice, then the saved student profile's subsection
 * (1st year), then the legacy stored group code.
 */
export function getInitialGroupDetail(args: {
  profileSubsection?: string | null;
  routeGroup?: string | null;
  routeYear?: number | null;
  routeBranch?: string | null;
  storedGroup?: string | null;
  storedDetail?: GroupSelectionDetail | null;
}): GroupSelectionDetail | null {
  if (args.routeGroup?.trim()) {
    return detailForGroupCode(args.routeGroup, args.routeYear, args.routeBranch);
  }
  if (args.storedDetail?.code) return args.storedDetail;
  const profile = args.profileSubsection?.trim().toUpperCase();
  if (profile) return { code: profile, year: 1, branch: null };
  if (args.storedGroup?.trim()) return detailForGroupCode(args.storedGroup);
  return null;
}

export function getPreferredTimetableGroup(profileSubsection: string | null | undefined, routeGroup: string | null, storedGroup: string | null) {
  const normalizedSubsection = profileSubsection?.trim().toUpperCase();
  if (normalizedSubsection) return normalizedSubsection;
  return routeGroup?.trim().toUpperCase() || storedGroup?.trim().toUpperCase() || null;
}
