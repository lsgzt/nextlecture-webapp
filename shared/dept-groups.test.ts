import { describe, expect, it } from "vitest";
import {
  groupsForYear,
  hasGroupsFor,
  inferDeptSelection,
  matchDeptGroup,
  normalizeDeptGroup,
  parseDeptGroup,
  type DeptBranch,
} from "./dept-groups";

/**
 * Ported from the Android app's GroupMatcherTest — cases are built from the
 * REAL group names published in the live 2026 departmental timetables.
 */
const cseGroups = [
  "D2 CS A", "D2 CS B", "D2 CS C", "D2 CS D", "D2 CS E", "D2 CS F",
  "D3 CS A", "D3 CS B", "D3 CS C", "D3 CS D", "D3 CS E", "D3 CS F",
  "D4 CS A", "D4 CS B", "D4 CS C", "D4 CS D", "D4 CS E",
  "M1 Automatic Group", "M3 Automatic Group", "PHD Automatic Group",
  "D1 CS A1", "D1 CS A2", "D1 CS B1", "D1 CS B2",
];
const itGroups = [
  "D2IT_A", "D2IT_B", "D2IT_C", "D3IT_A", "D3IT_B", "D3IT_C", "D4IT",
  "M.Tech_1", "M.Tech_3", "D1IT_A", "D1IT_B",
];
const eeGroups = ["D2A", "D2B", "D3A", "D3B", "D4A", "D4B", "M1PW", "M2PW", "D1EEA", "D1CSA"];
const ceGroups = [
  "D2 CE A", "D2 CE B", "D2CEMC1", "D2CEMC2", "D3 CE A", "D3 CE B",
  "D3CE(Geology)", "D3CE(DM)", "D4CEMC1", "D4CEMC2", "D4CE (STR)", "D4CE (Env)",
  "D4_EIA(OA)", "D4_EIA(OB)", "M.TECH STR", "First Year", "ARCH3", "D3CSEA", "D3EEA",
];
const meGroups = [
  "D2 RAI A1", "D2 RAI A2", "D2MEA", "D2MEB", "D3ME A", "D3ME B",
  "D4 ME MANUFACTURING", "D4 ME THERMAL", "D4 ME DESIGN", "D4 ME A1", "D4 ME B3",
  "M.TECH OE Automatic Group", "CSE A", "D3 ECE A", "D1 BCA A",
  "D3 BCA A", "D3 BCA B",
];
const eceGroups = [
  "D4ECA1", "D4ECA2", "D4ECA3", "D4ECB1", "D4ECB2", "D4ECB3",
  "D3ECA", "D3ECB", "D2ECA", "D2ECB", "D1ECA1", "M1EC Automatic Group",
];

function raws(groups: readonly string[], dept: DeptBranch, year: number) {
  return groupsForYear(groups, dept, year).map(parsed => parsed.raw);
}

describe("department group matcher (Android parity)", () => {
  it("maps CSE sections to spaced group names", () => {
    expect(raws(cseGroups, "CS", 2)).toContain("D2 CS A");
    expect(raws(cseGroups, "CS", 4)).toContain("D4 CS E");
    expect(groupsForYear(cseGroups, "CS", 2).map(p => p.section)).toEqual(["A", "B", "C", "D", "E", "F"]);
  });

  it("maps underscored IT groups and the single D4IT group", () => {
    expect(raws(itGroups, "IT", 3)).toContain("D3IT_B");
    expect(groupsForYear(itGroups, "IT", 4)).toEqual([
      expect.objectContaining({ raw: "D4IT", year: 4, branch: "IT", section: "" }),
    ]);
  });

  it("handles EE groups that omit the branch token", () => {
    expect(raws(eeGroups, "EE", 2)).toEqual(["D2A", "D2B"]);
    expect(groupsForYear(eeGroups, "EE", 4).map(p => p.section)).toEqual(["A", "B"]);
  });

  it("exposes CE elective groups and excludes cross-department groups", () => {
    const d4Sections = groupsForYear(ceGroups, "CE", 4).map(p => p.section);
    expect(d4Sections).toEqual(expect.arrayContaining(["MC1", "MC2", "STR", "ENV"]));
    expect(raws(ceGroups, "CE", 3)).not.toContain("D3CSEA");
    expect(raws(ceGroups, "CE", 3)).not.toContain("D3EEA");
  });

  it("handles ME streams, practicals and RAI students inside the ME document", () => {
    expect(raws(meGroups, "ME", 2)).toContain("D2MEA");
    const d4Sections = groupsForYear(meGroups, "ME", 4).map(p => p.section);
    expect(d4Sections).toEqual(expect.arrayContaining(["MANUFACTURING", "THERMAL", "DESIGN", "A1", "B3"]));
    expect(raws(meGroups, "RAI", 2)).toEqual(["D2 RAI A1", "D2 RAI A2"]);
    expect(raws(meGroups, "ME", 2)).not.toContain("D2 RAI A1");
  });

  it("keeps ECE practical subgroups distinct", () => {
    expect(groupsForYear(eceGroups, "EC", 2).map(p => p.section)).toEqual(["A", "B"]);
    expect(raws(eceGroups, "EC", 4)).toContain("D4ECA2");
  });

  it("excludes M.Tech/PHD/Automatic/1st-year and foreign-programme groups from every senior year", () => {
    const all = [cseGroups, itGroups, eeGroups, ceGroups, meGroups, eceGroups];
    const depts: DeptBranch[] = ["CS", "IT", "EE", "CE", "ME", "EC", "RAI"];
    for (const groups of all) {
      for (const dept of depts) {
        for (const parsed of groupsForYear(groups, dept, 2)) {
          expect(parsed.raw).not.toMatch(/automatic|m\.tech|phd/i);
          expect(parsed.year).toBe(2);
        }
      }
    }
    // Untagged BCA sections in the ME file must not leak into ME year selection.
    expect(raws(meGroups, "ME", 3)).not.toContain("D3 BCA A");
  });

  it("validates documents with hasGroupsFor", () => {
    expect(hasGroupsFor(cseGroups, "CS", 3)).toBe(true);
    expect(hasGroupsFor(cseGroups, "IT", 3)).toBe(false);
    expect(hasGroupsFor(["M1PW", "ARCH3"], "ME", 2)).toBe(false);
  });

  it("normalizes separators and case, and parses compact names", () => {
    expect(normalizeDeptGroup("d2 cs-a")).toBe("D2CSA");
    expect(normalizeDeptGroup("D2_CS_A")).toBe("D2CSA");
    expect(parseDeptGroup("d2-it_b")).toMatchObject({ year: 2, branch: "IT", section: "B" });
    // "D4CSE" is CS + section E, not branch CSE with no section.
    expect(parseDeptGroup("D4CSE")).toMatchObject({ year: 4, branch: "CS", section: "E" });
  });

  it("matches published names exactly first, then by normalized form", () => {
    expect(matchDeptGroup(cseGroups, "D2 CS A")).toBe("D2 CS A");
    expect(matchDeptGroup(cseGroups, "d2csa")).toBe("D2 CS A");
    expect(matchDeptGroup(cseGroups, "D2 CS Z")).toBeNull();
    expect(matchDeptGroup(cseGroups, "  ")).toBeNull();
  });

  it("infers senior selections from bare codes and leaves 1st-year codes alone", () => {
    expect(inferDeptSelection("D2IT_A")).toEqual({ year: 2, branch: "IT" });
    expect(inferDeptSelection("D3 CE B")).toEqual({ year: 3, branch: "CE" });
    expect(inferDeptSelection("D2A")).toEqual({ year: 2, branch: "EE" });
    expect(inferDeptSelection("ITB2")).toBeNull();
    expect(inferDeptSelection("D1 CS A1")).toBeNull();
  });
});
