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

/** Deadlines must fall in order inside the week. Returns an error message or null. */
export function validateSchedule(s: Schedule): string | null {
  const off = (d: number, t: string) => scheduleOffset(d, t, s.week_start_dow, s.week_start_time);
  const picks = off(s.picks_close_dow, s.picks_close_time);
  const vote = off(s.vote_close_dow, s.vote_close_time);
  const reveal = off(s.reveal_dow, s.reveal_time);
  if (picks <= 0) return "Picks must close after the week starts.";
  if (vote <= picks) return "The vote must close after picks close.";
  if (reveal <= vote) return "The reveal must come after the vote closes.";
  if (reveal > 7 * 1440) return "The reveal must fall inside the week.";
  return null;
}

export function describeTime(dow: number, time: string) {
  return `${DAYS[dow - 1]} ${time}`;
}
