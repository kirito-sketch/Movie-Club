"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { publicUrl, supabase } from "@/lib/supabase/browser";
import { formatLocal, nextWeekStart } from "@/lib/time";
import { describeTime } from "@/lib/schedule";
import { Avatar } from "@/components/avatar/avatar";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ButtonLink } from "@/components/ui";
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
      <section className="relative flex min-h-[38vh] flex-col justify-end overflow-hidden px-5 pb-8 pt-16 lg:px-10">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
          <img src={cover} alt="" className="absolute inset-0 size-full object-cover opacity-60" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        <div className="relative flex flex-col gap-3">
          <p className="label">Before week 1</p>
          <h1 className="font-display text-6xl leading-none sm:text-7xl">{group.name}</h1>
          {group.tagline ? <p className="font-serif text-lg italic text-muted">{group.tagline}</p> : null}
          <ol className="mt-2 flex flex-wrap gap-2" aria-label="This week's phases">
            {PHASES.map((p) => (
              <li key={p} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                {p}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="flex flex-col gap-8 px-5 py-8 lg:px-10">
        {welcome ? <InstallPrompt firstTime /> : <InstallPrompt />}

        <section className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Week 1 starts {firstWeek ? formatLocal(firstWeek) : "soon"}</h2>
          <p className="max-w-prose text-muted">
            Picks close {describeTime(group.picks_close_dow, group.picks_close_time)}, the vote closes{" "}
            {describeTime(group.vote_close_dow, group.vote_close_time)}, and ratings are revealed{" "}
            {describeTime(group.reveal_dow, group.reveal_time)} ({group.timezone.replaceAll("_", " ")} time). Until then,
            fill the Wishlist with films you want to watch together.
          </p>
          <div className="mt-2">
            <ButtonLink href={`/g/${group.id}/wishlist`} variant="primary">
              Open the Wishlist
            </ButtonLink>
          </div>
        </section>

        <Activity groupId={group.id} />

        <section className="flex flex-col gap-3">
          <h2 className="label">Members · {members.length}</h2>
          <ul className="flex flex-wrap gap-4">
            {members.map(({ profile }) => (
              <li key={profile.id} className="flex flex-col items-center gap-1.5 text-xs text-muted">
                <Avatar name={profile.display_name} path={profile.avatar_path} preset={profile.avatar_preset} size={52} />
                {profile.display_name}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
