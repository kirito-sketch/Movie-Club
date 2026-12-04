import { describe, expect, it } from "vitest";
import { nextWeekStart, zonedToUtc } from "@/lib/time";

describe("time", () => {
  it("converts a Kolkata wall time to UTC", () => {
    expect(zonedToUtc(2026, 12, 7, 0, 0, "Asia/Kolkata").toISOString()).toBe("2026-12-06T18:30:00.000Z");
  });

  it("keeps the local clock time across a daylight-saving change", () => {
    // London: GMT in January, BST in July.
    expect(zonedToUtc(2027, 1, 4, 21, 0, "Europe/London").toISOString()).toBe("2027-01-04T21:00:00.000Z");
    expect(zonedToUtc(2027, 7, 5, 21, 0, "Europe/London").toISOString()).toBe("2027-07-05T20:00:00.000Z");
  });

  it("starts the first week on the next week-start day", () => {
    // Friday 4 Dec 2026, 12:00 in Kolkata -> Monday 7 Dec 00:00 Kolkata.
    const now = new Date("2026-12-04T06:30:00Z");
    expect(nextWeekStart(now, 1, "00:00", "Asia/Kolkata").toISOString()).toBe("2026-12-06T18:30:00.000Z");
  });

  it("moves to next week when today's start time has passed", () => {
    // Monday 7 Dec 2026, 10:00 Kolkata -> Monday 14 Dec.
    const now = new Date("2026-12-07T04:30:00Z");
    expect(nextWeekStart(now, 1, "00:00", "Asia/Kolkata").toISOString()).toBe("2026-12-13T18:30:00.000Z");
  });
});
