import { describe, expect, it } from "vitest";
import {
  detailForGroupCode,
  getInitialGroupDetail,
  getPreferredTimetableGroup,
  readStoredGroupDetail,
  storeGroupDetail,
} from "./timetable-selection";

describe("getPreferredTimetableGroup", () => {
  it("uses the saved student subsection instead of a mentoring group or stale selected group", () => {
    expect(getPreferredTimetableGroup(" itb2 ", "ITBM2", "ITB1")).toBe("ITB2");
  });

  it("retains route and local selections only when no saved subsection exists", () => {
    expect(getPreferredTimetableGroup(null, "csb1", "ITB2")).toBe("CSB1");
    expect(getPreferredTimetableGroup(null, null, "itb2")).toBe("ITB2");
  });
});

describe("detailForGroupCode", () => {
  it("infers senior cohorts from department group codes", () => {
    expect(detailForGroupCode("D2IT_A")).toEqual({ code: "D2IT_A", year: 2, branch: "IT" });
    expect(detailForGroupCode("d3 cs b")).toEqual({ code: "D3 CS B", year: 3, branch: "CS" });
    expect(detailForGroupCode("D4IT")).toEqual({ code: "D4IT", year: 4, branch: "IT" });
    expect(detailForGroupCode("D2A")).toEqual({ code: "D2A", year: 2, branch: "EE" });
  });

  it("keeps explicit year/branch choices for untagged codes", () => {
    expect(detailForGroupCode("D4XYZ", 4, "ME")).toEqual({ code: "D4XYZ", year: 4, branch: "ME" });
  });

  it("treats first-year codes as Year 1 with no branch", () => {
    expect(detailForGroupCode("ITB2")).toEqual({ code: "ITB2", year: 1, branch: null });
    expect(detailForGroupCode("D1 CS A1")).toEqual({ code: "D1 CS A1", year: 1, branch: null });
  });
});

describe("getInitialGroupDetail", () => {
  it("prefers an explicit route group, honouring senior route params", () => {
    expect(
      getInitialGroupDetail({ routeGroup: "D2IT_A", routeYear: 2, routeBranch: "IT" }),
    ).toEqual({ code: "D2IT_A", year: 2, branch: "IT" });
    expect(getInitialGroupDetail({ routeGroup: "D2 CS A" })).toEqual({
      code: "D2 CS A",
      year: 2,
      branch: "CS",
    });
  });

  it("restores the persisted picker detail before falling back to profile or legacy storage", () => {
    const storedDetail = { code: "D3ECB", year: 3 as const, branch: "EC" as const };
    expect(getInitialGroupDetail({ storedDetail, profileSubsection: "ITB2" })).toEqual(storedDetail);
    expect(getInitialGroupDetail({ profileSubsection: " itb2 " })).toEqual({
      code: "ITB2",
      year: 1,
      branch: null,
    });
    expect(getInitialGroupDetail({ storedGroup: "D2IT_A" })).toEqual({
      code: "D2IT_A",
      year: 2,
      branch: "IT",
    });
    expect(getInitialGroupDetail({})).toBeNull();
  });
});

describe("stored group detail", () => {
  function memoryStorage() {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
  }

  it("round-trips a senior selection", () => {
    const storage = memoryStorage();
    storeGroupDetail(storage, { code: "d2it_a", year: 2, branch: "IT" });
    expect(readStoredGroupDetail(storage)).toEqual({ code: "D2IT_A", year: 2, branch: "IT" });
  });

  it("ignores malformed stored values", () => {
    const storage = memoryStorage();
    storage.setItem("nextlecture:selected-group-detail", "{broken");
    expect(readStoredGroupDetail(storage)).toBeNull();
    storage.setItem("nextlecture:selected-group-detail", JSON.stringify({ code: " ", year: 9 }));
    expect(readStoredGroupDetail(storage)).toBeNull();
  });
});
