/**
 * Even semester 2026-27 academic calendar for B. Tech Semester 2, as issued
 * by the Dept. of Applied Sciences (handwritten ref NPS/05/2494, 10/12/2026).
 * Transcribed verbatim from the official circular — ported from the Android
 * app's EventTimelineScreen so web and Android show the same timeline.
 */

export type AcademicEventCategory = "classes" | "exam" | "event" | "admin" | "vacation";

export type AcademicEvent = {
  /** ISO date the event starts (sort key). */
  sortDate: string;
  /** Human range exactly as printed, e.g. "08–12 Mar 2027". */
  dateText: string;
  title: string;
  detail: string;
  category: AcademicEventCategory;
};

export const ACADEMIC_EVENT_CATEGORY_LABELS: Record<AcademicEventCategory, string> = {
  classes: "Classes",
  exam: "Examination",
  event: "Institute event",
  admin: "Academic admin",
  vacation: "Vacation",
};

export const ACADEMIC_EVENTS: AcademicEvent[] = [
  { sortDate: "2027-01-07", dateText: "07 Jan 2027", title: "Classes begin", detail: "Start of even semester 2026-27 — B. Tech Semester 2 classes begin (Thursday).", category: "classes" },
  { sortDate: "2027-02-18", dateText: "18–19 Feb 2027", title: "Athletic Meet", detail: "Two-day institute athletic meet (Thursday–Friday).", category: "event" },
  { sortDate: "2027-02-26", dateText: "26–27 Feb 2027", title: "Anand Utsav", detail: "Institute celebration (Friday–Saturday).", category: "event" },
  { sortDate: "2027-03-08", dateText: "08–12 Mar 2027", title: "First Mid Semester Examination — Practical / Viva", detail: "Held one week before the written exam, in respective classes on the same weekday as per timetable; if that day is a holiday, the teacher takes the exam as per their choice.", category: "exam" },
  { sortDate: "2027-03-12", dateText: "12 Mar 2027", title: "Mid-term attendance compilation", detail: "Mid-term attendance compiled by the Department and intimation to all students (Friday).", category: "admin" },
  { sortDate: "2027-03-15", dateText: "15–19 Mar 2027", title: "First Mid Semester Examination", detail: "Written examination week (Monday–Friday).", category: "exam" },
  { sortDate: "2027-03-22", dateText: "22–26 Mar 2027", title: "First MSE — Absentee students", detail: "Absentees sit the exam 3:00–4:30 PM in the week after (23 and 26 Mar are holidays).", category: "exam" },
  { sortDate: "2027-04-08", dateText: "08 Apr 2027", title: "College Foundation Day", detail: "Institute foundation day (Thursday).", category: "event" },
  { sortDate: "2027-04-08", dateText: "08–09 Apr 2027", title: "Tech Fest", detail: "Institute tech fest (Thursday–Friday).", category: "event" },
  { sortDate: "2027-04-20", dateText: "20–30 Apr 2027", title: "Feedback forms", detail: "Filling of feedback forms by all students.", category: "admin" },
  { sortDate: "2027-05-07", dateText: "07–13 May 2027", title: "Second MSE — Practical / Viva", detail: "One week before the written exam, in respective classes on the same weekday as per timetable; if that day is a holiday, the teacher takes the exam as per their choice.", category: "exam" },
  { sortDate: "2027-05-13", dateText: "13 May 2027", title: "Last day of classes", detail: "Last day of classes for B. Tech Semester 2 — 71.5 teaching days completed (Thursday).", category: "classes" },
  { sortDate: "2027-05-14", dateText: "14–21 May 2027", title: "Second Mid Semester Examination", detail: "Written examination week.", category: "exam" },
  { sortDate: "2027-05-22", dateText: "22–30 May 2027", title: "Preparatory Holidays", detail: "Preparatory holidays before end-semester examinations.", category: "vacation" },
  { sortDate: "2027-05-24", dateText: "24–25 May 2027", title: "CodeTantra Examination — PFP", detail: "Practical examination held during the preparatory holidays (Monday–Tuesday).", category: "exam" },
  { sortDate: "2027-05-24", dateText: "24–28 May 2027", title: "Second MSE — Absentee students", detail: "Absentees sit the exam 3:00–4:30 PM during the preparatory holidays.", category: "exam" },
  { sortDate: "2027-05-31", dateText: "31 May – 11 Jun 2027", title: "End Semester Examinations", detail: "Final examinations for the even semester (07 Jun first half only; 08 Jun is Martyrdom Day of Sri Guru Arjan Dev Ji).", category: "exam" },
  { sortDate: "2027-06-01", dateText: "01–30 Jun 2027", title: "Evaluation of End Semester Examinations", detail: "Answer-sheet evaluation window.", category: "admin" },
  { sortDate: "2027-06-13", dateText: "13 Jun – 05 Jul 2027 (tentative)", title: "First Semester Training — TR101", detail: "15 working days, to be announced by Dean Academic (13 Jun is a Sunday, so first working day is Mon 14 Jun).", category: "classes" },
  { sortDate: "2027-07-06", dateText: "To be announced", title: "Summer Vacations", detail: "To be availed only after completion of all evaluation-related work; announced by the Principal.", category: "vacation" },
];

/** Month-wise teaching days for B. Tech Semester 2, from the calendar's teaching-day table. */
export const TEACHING_DAYS_BY_MONTH: Array<{ month: string; days: number }> = [
  { month: "January", days: 15 },
  { month: "February", days: 17 },
  { month: "March", days: 13.5 },
  { month: "April", days: 17 },
  { month: "May", days: 9 },
];

export const TOTAL_TEACHING_DAYS = 71.5;

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/** Events sorted by start date, then title — the timeline order. */
export function sortedAcademicEvents(): AcademicEvent[] {
  return [...ACADEMIC_EVENTS].sort(
    (a, b) => a.sortDate.localeCompare(b.sortDate) || a.title.localeCompare(b.title),
  );
}

/** The next event starting today or later (the timeline's highlighted entry). */
export function nextAcademicEvent(todayIso: string): AcademicEvent | null {
  return sortedAcademicEvents().find(event => event.sortDate >= todayIso) ?? null;
}

export type AcademicMonthGroup = { month: string; events: AcademicEvent[] };

/** Events grouped under "MMMM YYYY" headers, in timeline order. */
export function academicEventsByMonth(): AcademicMonthGroup[] {
  const groups: AcademicMonthGroup[] = [];
  for (const event of sortedAcademicEvents()) {
    const month = new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${event.sortDate}T00:00:00Z`));
    const last = groups[groups.length - 1];
    if (last && last.month === month) {
      last.events.push(event);
    } else {
      groups.push({ month, events: [event] });
    }
  }
  return groups;
}
