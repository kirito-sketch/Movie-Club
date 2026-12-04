import { describe, expect, it } from "vitest";
import { fromWeekStart, scheduleOffset } from "@/lib/schedule";

describe("schedule", () => {
  it("measures offsets from the week start, wrapping around the week", () => {
    expect(scheduleOffset(2, "21:00", 1, "00:00")).toBe(1440 + 21 * 60);
    expect(scheduleOffset(1, "09:00", 5, "00:00")).toBe(3 * 1440 + 9 * 60);
  });

  it("fills the old deadline columns from the week start", () => {
    const s = fromWeekStart(1, "00:00");
    expect(s.week_start_dow).toBe(1);
    expect(s.week_start_time).toBe("00:00");
  });
});
