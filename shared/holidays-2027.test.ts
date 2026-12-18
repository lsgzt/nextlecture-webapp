import { describe, expect, it } from "vitest";
import { OFFICIAL_HOLIDAYS_2027, officialHolidays2027Feed } from "./holidays-2027";

describe("official holidays 2027 (circular RK-58/14677)", () => {
  it("carries the full transcribed list with computed weekdays", () => {
    expect(OFFICIAL_HOLIDAYS_2027).toHaveLength(35);
    const byId = new Map(OFFICIAL_HOLIDAYS_2027.map(h => [h.id, h]));
    expect(byId.get("gndec-holiday-2027-01-15-parkash")).toMatchObject({
      name: "Parkash Gurpurab of Sri Guru Gobind Singh Ji",
      date: "2027-01-15",
      weekday: "Friday",
      displayDate: "15 January 2027",
      category: "Public holiday",
      year: 2027,
    });
    expect(byId.get("gndec-holiday-2027-01-26-republic")?.weekday).toBe("Tuesday");
    expect(byId.get("gndec-holiday-2027-10-29-diwali")?.name).toBe("Diwali");
    expect(byId.get("gndec-holiday-2027-03-05-shivratri-half")?.category).toBe("Half-day holiday");
    // Sorted by date, then name (two holidays share 23 Mar and 14 Apr).
    const dates = OFFICIAL_HOLIDAYS_2027.map(h => h.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("serves the feed only inside the 2026-12-01..2027-12-31 window", () => {
    const now = "2026-12-18T00:00:00.000Z";
    expect(officialHolidays2027Feed("2026-11-30", now)).toBeNull();
    expect(officialHolidays2027Feed("2028-01-01", now)).toBeNull();
    const feed = officialHolidays2027Feed("2026-12-01", now);
    expect(feed?.holidays).toHaveLength(35);
    expect(feed).toMatchObject({ fetchedAt: now, servedFromCache: false, stale: false, refreshError: null });
    expect(officialHolidays2027Feed("2027-12-31", now)?.holidays).toHaveLength(35);
  });
});
