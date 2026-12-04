"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { formatLocal, nextWeekStart } from "@/lib/time";
import { describeTime } from "@/lib/schedule";
import { Avatar } from "@/components/avatar/avatar";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ButtonLink } from "@/components/ui";
import { Arrow, Circled, Note, Sparkle } from "@/components/ui/hand";
import { Activity } from "./activity";
import { useReadyGroup } from "./group-context";

const PHASES = ["Picks", "Vote", "Watch", "Rate", "Reveal"];

type Member = { profile: { id: string; display_name: string; avatar_path: string | null; avatar_preset: string | null } };

/**
 * Group home. Phase 1 shows the group before its first week: the weekly loop arrives in
 * Phase 3. Until the first week starts, the group fills its Wishlist (PRD 8.19).
 */
export function GroupHome() {
  const { group } = useReadyGroup();
  const welcome = useSearchParams().get("welcome") === "1";
  const [members, setMembers] = useState<Member[]>([]);
  const [firstWeek] = useState(() =>
    nextWeekStart(new Date(), group.week_start_dow, group.week_start_time, group.timezone),
  );

  useEffect(() => {
    supabase()
      .from("memberships")
      .select("profile:profiles!memberships_profile_id_fkey(id, display_name, avatar_path, avatar_preset)")
      .eq("group_id", group.id)
      .eq("status", "active")
      .order("joined_at")
      .then(({ data }) => setMembers(((data ?? []) as unknown as Member[]).filter((m) => m.profile)));
  }, [group]);

  const cover = publicUrl("group-covers", group.cover_path);

  return (
    <main className="flex flex-col">
      {/* The cover: the group's name in marker, a note in the margin, the week's five steps circled. */}
      <section className="relative flex flex-col gap-4 overflow-hidden px-6 pb-8 pt-10 sm:px-10 lg:pt-12">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
          <img src={cover} alt="" className="absolute inset-0 size-full object-cover opacity-25 mix-blend-multiply" />
        ) : null}
        <p className="label relative">Before week 1 · New every week</p>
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
              {i === 0 ? <Circled>{p}</Circled> : <span className="px-1">{p}</span>}
              {i < PHASES.length - 1 ? <Arrow dir="right" className="w-7 opacity-60" /> : null}
            </li>
          ))}
        </ol>
        <Sparkle className="absolute right-10 top-10 size-7 opacity-60" />
        <Sparkle className="absolute right-28 top-28 size-4 opacity-50" />
      </section>

      <div className="grid gap-10 border-t-2 border-text/80 px-6 py-8 sm:px-10 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-8">
          {welcome ? <InstallPrompt firstTime /> : <InstallPrompt />}

          <section className="flex flex-col gap-3">
            <h2 className="font-heavy text-[clamp(1.6rem,4vw,2.4rem)] uppercase leading-[0.95]">
              Week 1 starts {firstWeek ? formatLocal(firstWeek) : "soon"}
            </h2>
            <p className="max-w-prose text-lg leading-relaxed">
              Picks close {describeTime(group.picks_close_dow, group.picks_close_time)}, the vote closes{" "}
              {describeTime(group.vote_close_dow, group.vote_close_time)}, and ratings are revealed{" "}
              {describeTime(group.reveal_dow, group.reveal_time)} ({group.timezone.replaceAll("_", " ")} time). Until then,
              fill the Wishlist with films you want to watch together.
            </p>
            <div className="mt-2 flex items-center gap-3">
              <ButtonLink href={`/g/${group.id}/wishlist`} variant="primary">
                Open the Wishlist
              </ButtonLink>
              <Note tilt={-6} className="hidden text-2xl sm:block">
                start here!
              </Note>
            </div>
          </section>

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
