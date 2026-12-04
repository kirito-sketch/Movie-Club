import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE, scheduleOffset, validateSchedule } from "@/lib/schedule";

describe("schedule", () => {
  it("accepts the PRD default week", () => {
    expect(validateSchedule(DEFAULT_SCHEDULE)).toBeNull();
  });

  it("measures offsets from the week start, wrapping around the week", () => {
    expect(scheduleOffset(2, "21:00", 1, "00:00")).toBe(1440 + 21 * 60);
    expect(scheduleOffset(1, "09:00", 5, "00:00")).toBe(3 * 1440 + 9 * 60);
  });

  it("rejects deadlines out of order", () => {
    expect(validateSchedule({ ...DEFAULT_SCHEDULE, vote_close_dow: 2, vote_close_time: "20:00" })).toMatch(/vote/);
    expect(validateSchedule({ ...DEFAULT_SCHEDULE, reveal_dow: 3, reveal_time: "20:00" })).toMatch(/reveal/);
  });

  it("allows a reveal exactly at the end of the week", () => {
    expect(validateSchedule({ ...DEFAULT_SCHEDULE, reveal_dow: 1, reveal_time: "00:00" })).toMatch(/reveal/);
    expect(validateSchedule({ ...DEFAULT_SCHEDULE, reveal_dow: 7, reveal_time: "23:59" })).toBeNull();
  });
});
