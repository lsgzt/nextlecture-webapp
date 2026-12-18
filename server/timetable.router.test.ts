import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const timetableMocks = vi.hoisted(() => ({
  getOfficialTimetable: vi.fn(),
  findGroupTimetable: vi.fn(),
}));

vi.mock("./timetable", () => timetableMocks);

const deptMocks = vi.hoisted(() => ({
  getDeptTimetable: vi.fn(),
  cohortGroups: vi.fn(),
}));

vi.mock("./deptTimetable", () => deptMocks);

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const cache = {
  data: {
    groups: [{ code: "ITB2", sourceYear: "Year BTECH FIRST YEAR CHEMISTRY GROUP" }],
    timetables: [],
    sourceGeneratedAt: "Timetable generated with FET",
  },
  fetchedAt: 1_755_350_400_000,
  sourceUrl: "https://example.test/official-timetable.html",
};

const timetable = {
  group: cache.data.groups[0],
  timeSlots: ["08:30"],
  lectures: [{
    day: "Monday" as const,
    startTime: "08:30",
    endTime: "09:30",
    subject: "CHEMISTRY",
    teacher: "DR AMANDEEP KAUR",
    venue: "S205",
    lectureType: "L",
    raw: "CHEMISTRY",
    confidence: "structured" as const,
  }],
};

const seniorTimetable = { ...timetable, group: { code: "D2IT_A", sourceYear: "Year 2" } };
const deptData = { ...cache.data, timetables: [seniorTimetable] };

function createCaller() {
  const ctx = {
    user: null,
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  } as TrpcContext;
  return appRouter.createCaller(ctx);
}

describe("timetable tRPC procedures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    timetableMocks.getOfficialTimetable.mockResolvedValue({ cache, freshness: "fresh", updateError: null });
    timetableMocks.findGroupTimetable.mockReturnValue(timetable);
    deptMocks.getDeptTimetable.mockResolvedValue({
      data: deptData,
      sourceUrl: "https://cse.gndec.ac.in/dept.html",
      fetchedAt: cache.fetchedAt,
      stale: false,
      updateError: null,
    });
    deptMocks.cohortGroups.mockReturnValue([{ code: "D2IT_A", sourceYear: "Year 2" }]);
  });

  it("returns source-discovered groups and clearly exposes a stale-cache state", async () => {
    timetableMocks.getOfficialTimetable.mockResolvedValueOnce({
      cache,
      freshness: "stale",
      updateError: "The official source timed out.",
    });

    const result = await createCaller().timetable.groups();

    expect(result).toMatchObject({
      groups: cache.data.groups,
      fetchedAt: cache.fetchedAt,
      freshness: "stale",
      updateError: "The official source timed out.",
    });
  });

  it("returns the selected dashboard and forces a fresh upstream fetch on manual refresh", async () => {
    const caller = createCaller();
    const dashboard = await caller.timetable.dashboard({ group: "ITB2" });
    const refreshed = await caller.timetable.refresh({ group: "ITB2" });

    expect(dashboard.timetable).toEqual(timetable);
    expect(refreshed.timetable).toEqual(timetable);
    expect(timetableMocks.getOfficialTimetable).toHaveBeenNthCalledWith(1, false, "ITB2");
    expect(timetableMocks.getOfficialTimetable).toHaveBeenNthCalledWith(2, true, "ITB2");
  });

  it("returns a typed not-found error for a removed or unknown group", async () => {
    timetableMocks.findGroupTimetable.mockReturnValueOnce(null);

    await expect(createCaller().timetable.dashboard({ group: "UNKNOWN" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    } satisfies Partial<TRPCError>);
  });

  it("normalizes a source outage into a safe gateway error when no cache can be used", async () => {
    timetableMocks.getOfficialTimetable.mockRejectedValueOnce(new Error("Connection refused"));

    await expect(createCaller().timetable.groups()).rejects.toMatchObject({ code: "BAD_GATEWAY" } satisfies Partial<TRPCError>);
  });

  it("returns the department cohort catalog for a senior year+branch groups request", async () => {
    const result = await createCaller().timetable.groups({ year: 2, branch: "IT" });

    expect(deptMocks.getDeptTimetable).toHaveBeenCalledWith("IT", 2);
    expect(deptMocks.cohortGroups).toHaveBeenCalledWith(deptData, "IT", 2);
    expect(result.groups).toEqual([{ code: "D2IT_A", sourceYear: "Year 2" }]);
    expect(result.freshness).toBe("fresh");
    expect(timetableMocks.getOfficialTimetable).not.toHaveBeenCalled();
  });

  it("loads a senior dashboard from the department document and forces re-download on refresh", async () => {
    const caller = createCaller();
    const dashboard = await caller.timetable.dashboard({ group: "D2IT_A", year: 2, branch: "IT" });
    const refreshed = await caller.timetable.refresh({ group: "D2IT_A", year: 2, branch: "IT" });

    expect(dashboard.timetable).toEqual(timetable);
    expect(refreshed.timetable).toEqual(timetable);
    expect(deptMocks.getDeptTimetable).toHaveBeenNthCalledWith(1, "IT", 2, { force: false });
    expect(deptMocks.getDeptTimetable).toHaveBeenNthCalledWith(2, "IT", 2, { force: true });
    expect(timetableMocks.getOfficialTimetable).not.toHaveBeenCalled();
  });

  it("rejects a senior selection that is missing its branch", async () => {
    await expect(createCaller().timetable.dashboard({ group: "D2IT_A", year: 2 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    } satisfies Partial<TRPCError>);
  });

  it("returns a typed not-found when the senior group is absent from the department document", async () => {
    await expect(
      createCaller().timetable.dashboard({ group: "D9ZZ", year: 3, branch: "ME" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" } satisfies Partial<TRPCError>);
  });
});
