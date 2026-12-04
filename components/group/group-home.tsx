"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { publicUrl } from "@/lib/supabase/browser";
import { catchUp, fetchCurrentWeek, useLoader, useMembers, type Week } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { ThisWeek } from "@/components/week/this-week";
import { StillOpen } from "@/components/week/still-open";
import { formatLocal, nextWeekStart } from "@/lib/time";
import { describeTime } from "@/lib/schedule";
import { Avatar } from "@/components/avatar/avatar";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ButtonLink } from "@/components/ui";
import { Arrow, Circled, Note, Sparkle } from "@/components/ui/hand";
import { Activity } from "./activity";
import { useReadyGroup } from "./group-context";

const PHASES = ["Recommend", "Choose", "Watch", "Rate"];

/** Which of the four steps is circled on the cover (D76). */
function phaseIndex(week: Week | null | undefined): number {
  if (!week) return 0;
  return { choosing: 1, watching: 2, skipped: 0 }[week.status];
}

/**
 * Group home (7.5, D78): the group's cover, then this week: whose turn it is to choose, or
 * the film everyone is watching. Earlier films you have not seen stay open below it.
 */
export function GroupHome() {
  const { group, role } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile : null;
  const welcome = useSearchParams().get("welcome") === "1";
  const { members: byId, list: memberList } = useMembers(group.id);
  const members = memberList.map((profile) => ({ profile }));
  const [nextStart] = useState(() =>
    nextWeekStart(new Date(), group.week_start_dow, group.week_start_time, group.timezone),
  );
  // Start the week if it is due before reading it, so nobody waits for the clock.
  const [week, reloadWeek] = useLoader(useCallback(() => catchUp(group.id).then(() => fetchCurrentWeek(group.id)), [group.id]));
  const current = phaseIndex(week);

  // The clock moves weeks along on the server: look again when the tab comes back, and each minute.
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && reloadWeek();
    document.addEventListener("visibilitychange", again);
    const t = window.setInterval(again, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.clearInterval(t);
    };
  }, [reloadWeek]);

  const cover = publicUrl("group-covers", group.cover_path);

  return (
    <main className="flex flex-col">
      {/* The cover: the group's name in marker, a note in the margin, the week's five steps circled. */}
      <section className="relative flex flex-col gap-4 overflow-hidden px-6 pb-8 pt-10 sm:px-10 lg:pt-12">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
          <img src={cover} alt="" className="absolute inset-0 size-full object-cover opacity-25 mix-blend-multiply" />
        ) : null}
        <p className="label relative">
          {week ? `Week ${week.number}` : "Before week 1"} · {group.paused ? "Paused" : "One film a week"}
        </p>
        <h1 className="relative font-display text-[clamp(3.2rem,11vw,7.5rem)] uppercase leading-[0.86] tracking-tight [text-wrap:balance]">
          {group.name}
        </h1>
        {group.tagline ? (
          <Note tilt={-2} className="relative flex items-center gap-2 text-3xl">
            <Arrow dir="up" className="w-8 text-marker" />
            {group.tagline}
          </Note>
        ) : null}
        <ol className="relative mt-3 flex flex-wrap items-center gap-x-1 gap-y-3 font-hand text-2xl font-semibold" aria-label="Every week">
          {PHASES.map((p, i) => (
            <li key={p} className="flex items-center gap-1">
              {i === current ? <Circled>{p}</Circled> : <span className="px-1">{p}</span>}
              {i < PHASES.length - 1 ? <Arrow dir="right" className="w-7 opacity-60" /> : null}
            </li>
          ))}
        </ol>
        <Sparkle className="absolute right-10 top-10 size-7 opacity-60" />
        <Sparkle className="absolute right-28 top-28 size-4 opacity-50" />
      </section>

      <div className="grid gap-10 border-t-2 border-text/80 px-6 py-8 sm:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-8">
          {welcome ? <InstallPrompt firstTime /> : <InstallPrompt />}

          {week === undefined || !me ? null : week ? (
            <ThisWeek
              key={`${week.id}-${week.status}`}
              week={week}
              group={group}
              role={role}
              me={me.id}
              country={me.country ?? "IN"}
              members={byId}
              onChanged={reloadWeek}
            />
          ) : (
          <section className="flex flex-col gap-3">
            <h2 className="font-heavy text-[clamp(1.6rem,4vw,2.4rem)] uppercase leading-[0.95]">
              {group.paused ? "The group is paused" : `Week 1 starts ${nextStart ? formatLocal(nextStart) : "soon"}`}
            </h2>
            <p className="max-w-prose text-lg leading-relaxed">
              Each {describeTime(group.week_start_dow, group.week_start_time)} ({group.timezone.replaceAll("_", " ")} time) it is
              someone&rsquo;s turn to choose the film. Until then, recommend films you have loved or want to see.
            </p>
            <div className="mt-2 flex items-center gap-3">
              <ButtonLink href={`/g/${group.id}/wishlist`} variant="primary">
                Recommend a film
              </ButtonLink>
              <Note tilt={-6} className="hidden text-2xl sm:block">
                start here!
              </Note>
            </div>
          </section>
          )}

          <StillOpen groupId={group.id} currentWeekId={week?.id ?? null} />

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-3xl uppercase leading-none">
              Members <span className="font-hand text-3xl normal-case">({members.length})</span>
            </h2>
            <ul className="flex flex-wrap gap-5">
              {members.map(({ profile }) => (
                <li key={profile.id} className="flex flex-col items-center gap-1 font-hand text-xl font-semibold">
                  <Avatar name={profile.display_name} path={profile.avatar_path} preset={profile.avatar_preset} size={56} />
                  {profile.display_name}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <Activity groupId={group.id} />
      </div>
    </main>
  );
}
