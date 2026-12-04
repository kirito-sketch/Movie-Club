"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { useRecommendations } from "@/lib/wishlist";
import {
  catchUp,
  fetchCurrentWeek,
  fetchGroupWatched,
  fetchProgress,
  useLoader,
  useMembers,
  weekError,
  type Member,
  type Week,
} from "@/lib/week";
import { formatLocal, nextWeekStart } from "@/lib/time";
import { describeTime } from "@/lib/schedule";
import { useSession } from "@/components/session/session-provider";
import { RatingsSoFar, WatchingHero } from "@/components/week/this-week";
import { StillOpen } from "@/components/week/still-open";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { Notice } from "@/components/ui";
import { Activity } from "./activity";
import { HomeBoard, UpNextShelf } from "./home-board";
import { HomeHeader } from "./home-header";
import { useReadyGroup, type Group, type Role } from "./group-context";

/** Pass the turn on, or skip the week: small text links under the grid (D78). */
function TurnLinks({
  week,
  mine,
  admin,
  chooserName,
  canPass,
  onChanged,
}: {
  week: Week;
  mine: boolean;
  admin: boolean;
  chooserName: string;
  /** Nobody to pass to in a group of one. */
  canPass: boolean;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!admin && !(mine && canPass)) return null;

  async function act(fn: string, question: string) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc(fn, { p_week: week.id });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onChanged();
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {canPass ? (
          <button
            type="button"
            className="link text-muted"
            disabled={busy}
            onClick={() => act("pass_turn", mine ? "Pass your turn to the next person?" : `Pass ${chooserName}'s turn to the next person?`)}
          >
            {mine ? "Pass to the next person" : `Pass ${chooserName}'s turn on`}
          </button>
        ) : null}
        {admin ? (
          <button
            type="button"
            className="link text-muted"
            disabled={busy}
            onClick={() => act("admin_skip_week", `Skip week ${week.number}? No film this week.`)}
          >
            Skip this week (admins)
          </button>
        ) : null}
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}

function headline(group: Group, week: Week | null, me: string, members: Map<string, Member>, nextStart: Date | null) {
  if (!week) {
    if (group.paused) return "The group is paused";
    return `Week 1 starts ${nextStart ? formatLocal(nextStart) : "soon"}`;
  }
  if (week.status === "choosing") {
    if (week.chooser_id === me) return `Week ${week.number} · Your turn to choose`;
    const name = week.chooser_id ? (members.get(week.chooser_id)?.display_name ?? "Someone") : "Someone";
    return `Week ${week.number} · ${name} is choosing this week`;
  }
  if (week.status === "watching") return `Week ${week.number} · Now watching`;
  return `Week ${week.number} was skipped`;
}

/**
 * Group home (7.5, D85): about this week. A compact header, then either the
 * recommendations to choose from (while choosing) or the film everyone is watching with
 * ratings so far and the next recommendations. "Lately" sits in a narrow side column.
 */
export function GroupHome() {
  const { group, role } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile : null;
  const welcome = useSearchParams().get("welcome") === "1";
  const { members, list } = useMembers(group.id);
  const recs = useRecommendations(group.id);
  const [nextStart] = useState(() => nextWeekStart(new Date(), group.week_start_dow, group.week_start_time, group.timezone));

  // Start the week if it is due before reading it, so nobody waits for the clock.
  const [week, reloadWeek] = useLoader(useCallback(() => catchUp(group.id).then(() => fetchCurrentWeek(group.id)), [group.id]));
  const [watched, reloadWatched] = useLoader(useCallback(() => fetchGroupWatched(group.id), [group.id]));
  const filmId = week?.status === "watching" ? week.winner_title_id : null;
  const [progress, reloadProgress] = useLoader(
    useCallback(async () => (filmId ? fetchProgress(group.id, filmId) : []), [group.id, filmId]),
  );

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

  if (!me || week === undefined) {
    return <main className="min-h-[60dvh]" aria-busy="true" />;
  }

  const admin = role !== "member";
  const mine = week?.status === "choosing" && week.chooser_id === me.id;
  const chooserName = week?.chooser_id ? (members.get(week.chooser_id)?.display_name ?? "the chooser") : "the chooser";
  const country = me.country ?? "IN";
  const board = (
    <HomeBoard
      mode={mine ? "choose" : "browse"}
      group={group}
      role={role as Role}
      me={me.id}
      country={country}
      week={week}
      members={members}
      items={recs.items}
      watched={watched ?? new Set()}
      onChosen={(titleId) => {
        recs.setItems((l) => (l ?? []).filter((x) => x.title.id !== titleId));
        reloadWeek();
        reloadWatched();
      }}
      onRecommended={(entry) => recs.setItems((l) => [entry, ...(l ?? []).filter((x) => x.id !== entry.id)])}
    />
  );

  return (
    <main className="flex flex-col">
      <HomeHeader
        group={group}
        week={week}
        title={headline(group, week, me.id, members, nextStart)}
        members={list}
        progress={progress ?? []}
        me={me.id}
      />

      <div className="grid gap-10 px-5 py-7 sm:px-10 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
          {welcome ? <InstallPrompt firstTime /> : <InstallPrompt />}

          {list.length === 1 && (admin || group.member_invites) ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-4 text-[#1b1514]">
              <p className="font-bold">It&rsquo;s just you so far.</p>
              <Link href={`/g/${group.id}/members`} className="btn btn-sm btn-primary">
                Invite friends
              </Link>
            </div>
          ) : null}

          {week?.status === "watching" && week.winner_title_id ? (
            <>
              <WatchingHero
                key={week.id}
                week={week}
                me={me.id}
                members={members}
                onChanged={() => {
                  reloadProgress();
                  reloadWatched();
                }}
              />
              <RatingsSoFar groupId={group.id} titleId={week.winner_title_id} progress={progress ?? []} members={members} me={me.id} />
              <UpNextShelf groupId={group.id} me={me.id} items={recs.items} />
            </>
          ) : week?.status === "choosing" ? (
            <>
              {board}
              <TurnLinks
                week={week}
                mine={mine}
                admin={admin}
                chooserName={chooserName}
                canPass={list.length > 1}
                onChanged={reloadWeek}
              />
            </>
          ) : (
            <>
              <p className="max-w-prose text-lg leading-relaxed">
                {week?.status === "skipped"
                  ? week.skip_reason === "admin"
                    ? "An admin skipped this week. "
                    : "Nobody chose a film in time. "
                  : ""}
                Each {describeTime(group.week_start_dow, group.week_start_time)} ({group.timezone.replaceAll("_", " ")} time) a new
                week starts and it is the next person&rsquo;s turn to choose.
              </p>
              {board}
            </>
          )}

          <StillOpen groupId={group.id} currentWeekId={week?.id ?? null} />
        </div>

        <aside className="min-w-0 lg:border-l-2 lg:border-dashed lg:border-text/30 lg:pl-8">
          <Activity groupId={group.id} />
        </aside>
      </div>
    </main>
  );
}
