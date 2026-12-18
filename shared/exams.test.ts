import { describe, expect, it } from "vitest";
import { longCountdown } from "./exams";

describe("longCountdown (Android Formatters parity)", () => {
  it("formats sub-hour waits as minutes", () => {
    expect(longCountdown(0)).toBe("0 min");
    expect(longCountdown(25)).toBe("25 min");
    expect(longCountdown(59)).toBe("59 min");
  });

  it("formats hour waits as hr + min", () => {
    expect(longCountdown(60)).toBe("1 hr 0 min");
    expect(longCountdown(340)).toBe("5 hr 40 min");
  });

  it("rolls waits over a day into days + hr", () => {
    expect(longCountdown(1440)).toBe("1 day");
    expect(longCountdown(1440 + 180)).toBe("1 day 3 hr");
    expect(longCountdown(2 * 1440 + 65)).toBe("2 days 1 hr");
    expect(longCountdown(3 * 1440)).toBe("3 days");
  });

  it("clamps negative waits to zero", () => {
    expect(longCountdown(-30)).toBe("0 min");
  });
});
