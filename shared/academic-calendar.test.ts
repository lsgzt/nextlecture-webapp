import { describe, expect, it } from "vitest";
import {
  ACADEMIC_EVENTS,
  TEACHING_DAYS_BY_MONTH,
  academicEventsByMonth,
  daysBetweenIso,
  nextAcademicEvent,
  sortedAcademicEvents,
} from "./academic-calendar";

describe("academic calendar (Android parity)", () => {
  it("transcribes the full even-semester 2026-27 calendar", () => {
    expect(ACADEMIC_EVENTS).toHaveLength(20);
    expect(ACADEMIC_EVENTS[0]).toMatchObject({ sortDate: "2027-01-07", title: "Classes begin" });
    expect(ACADEMIC_EVENTS[ACADEMIC_EVENTS.length - 1]).toMatchObject({
      sortDate: "2027-07-06",
      title: "Summer Vacations",
    });
    expect(TEACHING_DAYS_BY_MONTH.reduce((sum, row) => sum + row.days, 0)).toBe(71.5);
  });

  it("orders by date then title and groups by month", () => {
    const sorted = sortedAcademicEvents();
    expect(sorted.map(e => e.sortDate)).toEqual([...sorted.map(e => e.sortDate)].sort());
    const groups = academicEventsByMonth();
    expect(groups.map(g => g.month)).toEqual([
      "January 2027",
      "February 2027",
      "March 2027",
      "April 2027",
      "May 2027",
      "June 2027",
      "July 2027",
    ]);
    // Foundation Day sorts before Tech Fest on the shared 8 Apr start.
    const april = groups.find(g => g.month === "April 2027");
    expect(april?.events.map(e => e.title)).toEqual([
      "College Foundation Day",
      "Tech Fest",
      "Feedback forms",
    ]);
  });

  it("finds the next event on or after today", () => {
    expect(nextAcademicEvent("2026-12-18")?.title).toBe("Classes begin");
    expect(nextAcademicEvent("2027-01-07")?.title).toBe("Classes begin");
    expect(nextAcademicEvent("2027-07-07")).toBeNull();
    expect(daysBetweenIso("2026-12-18", "2027-01-07")).toBe(20);
  });
});
