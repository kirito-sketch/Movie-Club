/** Timezone helpers. Deadlines are defined in the group's timezone (PRD 8.19). */

type Parts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number };

const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function zonedParts(date: Date, timeZone: string): Parts {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const get = (t: string) => f.formatToParts(date).find((p) => p.type === t)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    weekday: WEEKDAY[get("weekday")],
  };
}

/** The instant when the wall clock in `timeZone` shows the given local date and time. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let t = guess;
  // Two passes settle the offset, including across daylight-saving changes.
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(t), timeZone);
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    t += guess - shown;
  }
  return new Date(t);
}

/**
 * The next week start strictly after `now` (PRD 8.19: a group created mid-week starts its
 * first week on the next week-start day).
 */
export function nextWeekStart(now: Date, startDow: number, startTime: string, timeZone: string): Date {
  const local = zonedParts(now, timeZone);
  const [h, m] = startTime.split(":").map(Number);
  for (let add = 0; add <= 7; add++) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + add));
    const dow = ((day.getUTCDay() + 6) % 7) + 1;
    if (dow !== startDow) continue;
    const at = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, m, timeZone);
    if (at.getTime() > now.getTime()) return at;
  }
  throw new Error("unreachable");
}

export function formatLocal(date: Date, opts: Intl.DateTimeFormatOptions = { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) {
  return date.toLocaleString(undefined, opts);
}
