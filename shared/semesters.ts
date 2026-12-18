/**
 * Semester windows for attendance (ported from nextlecture-android Semesters.kt).
 *
 * Marks are separated by semester: semester 1 is everything marked before the
 * even semester begins, and semester 2 starts counting from zero on its first
 * teaching day. The attendance page summary and the server leaderboard both
 * use the running semester's window, so a new semester restarts the
 * percentage without losing the previous record.
 *
 * Dates are local ISO strings (YYYY-MM-DD); comparisons are lexicographic.
 */

/** First teaching day of even semester 2026-27, per the official academic calendar. */
export const SECOND_SEMESTER_START = "2027-01-07";

export type Semester = {
  label: string;
  /** Inclusive first counted day; null means "everything the server still holds". */
  start: string | null;
  /** Inclusive last counted day; null means the semester is still running. */
  end: string | null;
};

export const FIRST_SEMESTER: Semester = {
  label: "Semester 1",
  start: null,
  end: "2027-01-06",
};

export const SECOND_SEMESTER: Semester = {
  label: "Semester 2",
  start: SECOND_SEMESTER_START,
  end: null,
};

export const SEMESTERS: readonly Semester[] = [FIRST_SEMESTER, SECOND_SEMESTER];

/** The semester [iso]'s marks belong to. */
export function semesterOf(iso: string): Semester {
  return iso >= SECOND_SEMESTER_START ? SECOND_SEMESTER : FIRST_SEMESTER;
}

/** The semester whose marks the summary should count on [todayIso]. */
export function currentSemester(todayIso: string): Semester {
  return semesterOf(todayIso);
}

function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Inclusive load range for a semester's records, never reaching past today.
 * Semester 1 keeps the 365-day lookback so all pre-existing marks stay
 * visible; semester 2 loads only from its first day.
 */
export function semesterLoadRange(
  semester: Semester,
  todayIso: string,
): { from: string; to: string } {
  const from = semester.start ?? addDaysIso(todayIso, -365);
  const semesterEnd = semester.end ?? todayIso;
  const to = semesterEnd < todayIso ? semesterEnd : todayIso;
  return { from, to };
}
