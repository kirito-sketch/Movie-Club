"use client";

import { useId, useMemo } from "react";
import { DAYS, fromWeekStart, type Schedule } from "@/lib/schedule";

const ROWS: { label: string; day: "week_start_dow"; time: "week_start_time" }[] = [
  { label: "A new week starts", day: "week_start_dow", time: "week_start_time" },
];

const selectClass =
  "tap rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 text-base font-semibold text-[#1b1514] focus:outline-none";

export function ScheduleEditor({
  value,
  onChange,
  timezone,
  onTimezoneChange,
}: {
  value: Schedule;
  onChange: (s: Schedule) => void;
  timezone: string;
  onTimezoneChange: (tz: string) => void;
}) {
  const id = useId();
  const zones = useMemo(() => {
    let list: string[];
    try {
      list = Intl.supportedValuesOf("timeZone");
    } catch {
      list = [];
    }
    // Some browsers report "UTC" (or an alias) that the list leaves out: keep the saved zone selectable.
    return list.includes(timezone) ? list : [timezone, ...list];
  }, [timezone]);

  return (
    <div className="flex flex-col gap-5">
      {ROWS.map((row) => (
        <fieldset key={row.label} className="flex flex-col gap-1.5">
          <legend className="label mb-1.5">{row.label}</legend>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <select
              aria-label={`${row.label}: day`}
              className={selectClass}
              value={value[row.day] as number}
              onChange={(e) => onChange(fromWeekStart(Number(e.target.value), value.week_start_time))}
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label={`${row.label}: time`}
              className={selectClass}
              value={value[row.time] as string}
              onChange={(e) => onChange(fromWeekStart(value.week_start_dow, e.target.value))}
              required
            />
          </div>
          <p className="text-sm text-muted">Whoever&rsquo;s turn it is chooses the film from then. Nobody has a deadline to watch.</p>
        </fieldset>
      ))}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-tz`} className="label">
          Group timezone
        </label>
        <select
          id={`${id}-tz`}
          className={selectClass}
          value={timezone}
          onChange={(e) => onTimezoneChange(e.target.value)}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted">Everyone sees times in their own local time.</p>
      </div>
    </div>
  );
}
