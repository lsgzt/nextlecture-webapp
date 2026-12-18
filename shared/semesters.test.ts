import { describe, expect, it } from "vitest";
import {
  FIRST_SEMESTER,
  SECOND_SEMESTER,
  SECOND_SEMESTER_START,
  currentSemester,
  semesterLoadRange,
  semesterOf,
} from "./semesters";

describe("semesters (Android parity)", () => {
  it("splits at the even-semester first teaching day", () => {
    expect(SECOND_SEMESTER_START).toBe("2027-01-07");
    expect(semesterOf("2026-12-18")).toBe(FIRST_SEMESTER);
    expect(semesterOf("2027-01-06")).toBe(FIRST_SEMESTER);
    expect(semesterOf("2027-01-07")).toBe(SECOND_SEMESTER);
    expect(currentSemester("2027-03-01")).toBe(SECOND_SEMESTER);
  });

  it("keeps a 365-day lookback for semester 1, capped at its end", () => {
    expect(semesterLoadRange(FIRST_SEMESTER, "2026-12-18")).toEqual({
      from: "2025-12-18",
      to: "2026-12-18",
    });
    // After semester 2 begins, semester 1 still loads only up to its last day.
    expect(semesterLoadRange(FIRST_SEMESTER, "2027-02-01")).toEqual({
      from: "2026-02-01",
      to: "2027-01-06",
    });
  });

  it("loads semester 2 from its first teaching day, never past today", () => {
    expect(semesterLoadRange(SECOND_SEMESTER, "2027-01-07")).toEqual({
      from: "2027-01-07",
      to: "2027-01-07",
    });
    expect(semesterLoadRange(SECOND_SEMESTER, "2027-05-13")).toEqual({
      from: "2027-01-07",
      to: "2027-05-13",
    });
  });
});
