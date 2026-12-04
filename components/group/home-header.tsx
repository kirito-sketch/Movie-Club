"use client";

import type { Member, Progress, Week } from "@/lib/week";
import { stars } from "@/lib/week";
import { Avatar } from "@/components/avatar/avatar";
import { Circled } from "@/components/ui/hand";
import type { Group } from "./group-context";

const STEPS = ["Recommend", "Choose", "Watch", "Rate"];

/** Which step the week is on (D76): choosing, then watching; before a week, recommending. */
function stepOf(week: Week | null) {
  if (!week || week.status === "skipped") return 0;
  return week.status === "choosing" ? 1 : 2;
}

/**
 * Home's header (D85): the group's name small, what this week is about in one line, a small
 * step indicator, and everyone's face. While a film is on, a tick means watched and stars
 * mean rated; while choosing, the chooser's face is circled.
 */
export function HomeHeader({
  group,
  week,
  title,
  members,
  progress,
  me,
}: {
  group: Group;
  week: Week | null;
  title: string;
  members: Member[];
  progress: Progress[];
  me: string;
}) {
  const current = stepOf(week);
  const byId = new Map(progress.map((p) => [p.profile_id, p]));
  const watching = week?.status === "watching";
  const watchedCount = progress.filter((p) => p.watched).length;

  return (
    <header className="flex flex-col gap-4 border-b-2 border-text/80 px-5 pb-5 pt-6 sm:px-10 sm:pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-display text-2xl uppercase leading-none">{group.name}</p>
        <ol className="flex items-center gap-1 font-hand text-lg font-semibold sm:text-xl" aria-label="This week's step">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-1" aria-current={i === current ? "step" : undefined}>
              {i === current ? <Circled>{s}</Circled> : <span className="px-1 opacity-60">{s}</span>}
              {i < STEPS.length - 1 ? <span aria-hidden className="opacity-40">›</span> : null}
            </li>
          ))}
        </ol>
      </div>

      <h1 className="font-heavy text-[clamp(1.7rem,5vw,2.8rem)] uppercase leading-[0.95] [overflow-wrap:anywhere]">{title}</h1>

      {members.length ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ul className="flex flex-wrap gap-2.5" aria-label={watching ? "Who has watched it" : "Members"}>
            {members.map((m) => {
              const p = byId.get(m.id);
              const isChooser = week?.status === "choosing" && week.chooser_id === m.id;
              const who = m.id === me ? "You" : m.display_name;
              const state = watching ? (p?.score != null ? `rated it ${stars(p.score)} stars` : p?.watched ? "watched it" : "not yet") : isChooser ? "choosing" : "";
              return (
                <li key={m.id} className="relative" title={`${who}${state ? `: ${state}` : ""}`}>
                  <span className={`block rounded-full ${isChooser ? "ring-[3px] ring-marker ring-offset-2 ring-offset-[var(--paper)]" : ""} ${watching && !p?.watched ? "opacity-50" : ""}`}>
                    <Avatar name={m.display_name} path={m.avatar_path} preset={m.avatar_preset} size={36} />
                  </span>
                  {watching && p?.score != null ? (
                    <span aria-hidden className="absolute -bottom-1.5 -right-2 rounded-full bg-[#1b1514] px-1 text-[0.65rem] font-bold leading-4 text-chalk">
                      ★{stars(p.score)}
                    </span>
                  ) : watching && p?.watched ? (
                    <span aria-hidden className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#1b1514] text-[0.6rem] text-chalk">
                      ✓
                    </span>
                  ) : null}
                  <span className="sr-only">
                    {who}
                    {state ? `, ${state}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
          {watching ? (
            <p className="font-hand text-xl font-semibold">
              {watchedCount} of {members.length} watched
            </p>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
