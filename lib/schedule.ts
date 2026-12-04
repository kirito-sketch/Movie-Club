/** Weekly schedule helpers, mirroring private.schedule_offset in the database (PRD 7.4). */

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export type Schedule = {
  week_start_dow: number; // ISO weekday, 1 = Monday
  week_start_time: string; // "HH:MM"
  picks_close_dow: number;
  picks_close_time: string;
  vote_close_dow: number;
  vote_close_time: string;
  reveal_dow: number;
  reveal_time: string;
};

export const DEFAULT_SCHEDULE: Schedule = {
  week_start_dow: 1,
  week_start_time: "00:00",
  picks_close_dow: 2,
  picks_close_time: "21:00",
  vote_close_dow: 3,
  vote_close_time: "21:00",
  reveal_dow: 7,
  reveal_time: "21:00",
};

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Minutes from the week start to a weekday and time, in the group's local clock. */
export function scheduleOffset(dow: number, time: string, startDow: number, startTime: string): number {
  return ((dow - startDow + 7) % 7) * 1440 + minutes(time) - minutes(startTime);
}

/**
 * Only the week start matters now (D80): a new film is chosen from then. The old deadline
 * columns are kept in step with it, so the database's order check always holds.
 */
export function fromWeekStart(dow: number, time: string): Schedule {
  const day = (n: number) => ((dow - 1 + n) % 7) + 1;
  return {
    week_start_dow: dow,
    week_start_time: time,
    picks_close_dow: day(1),
    picks_close_time: time,
    vote_close_dow: day(2),
    vote_close_time: time,
    reveal_dow: day(6),
    reveal_time: time,
  };
}

export function describeTime(dow: number, time: string) {
  return `${DAYS[dow - 1]} ${time}`;
}
