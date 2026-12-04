"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { formatTime, sortTakes, type Moment } from "@/lib/discussion-rules";
import {
  discussionError,
  fetchCredits,
  fetchMyCallout,
  fetchReactions,
  fetchReplies,
  fetchTakes,
  fetchTitleWeek,
  useLive,
  type Credit,
  type Reaction,
  type Reply,
  type Take,
} from "@/lib/discussion";
import { fetchMyRating, hasWatched, stars, useMembers, type MyRating, type Week } from "@/lib/week";
import type { TitleRow } from "@/lib/films";
import type { CastMember } from "@/lib/tmdb/types";
import { useSession } from "@/components/session/session-provider";
import { Button } from "@/components/ui";
import { Note, Scribble } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";
import { RateSheet } from "@/components/week/rate-sheet";
import { Composer, type ComposerResult } from "./composer";
import { TakeCard } from "./take-card";
import { Timeline } from "./timeline";
import { Body, Face, TimeChip, who } from "./bits";

export type Discussion = {
  week: Week | null;
  watched: boolean;
  mine: MyRating;
  open: boolean;
  takes: Take[];
  replies: Reply[];
  reactions: Reaction[];
  credits: Credit[];
  callout: Awaited<ReturnType<typeof fetchMyCallout>>;
};

export async function loadDiscussion(groupId: string, titleId: string, me: string): Promise<Discussion> {
  const week = await fetchTitleWeek(groupId, titleId);
  const [watched, mine] = await Promise.all([
    hasWatched(titleId, me),
    week ? fetchMyRating(week.id, titleId, me) : Promise.resolve({ score: null, review: null } as MyRating),
  ]);
  const open = !!week && watched && (week.status === "revealed" || mine.score != null);
  if (!week || !open) return { week, watched, mine, open, takes: [], replies: [], reactions: [], credits: [], callout: null };
  const [takes, replies, reactions, credits, callout] = await Promise.all([
    fetchTakes(week.id),
    fetchReplies({ weekId: week.id }),
    fetchReactions(week.id),
    fetchCredits(week.id),
    fetchMyCallout(week.id, me),
  ]);
  return { week, watched, mine, open, takes, replies, reactions, credits, callout };
}

export const LIVE_TABLES = ["takes", "take_responses", "replies", "reactions", "persuasion_credits"];

/** Post a take through the RPC; returns a plain-language error or null. */
export async function postTake(weekId: string, r: ComposerResult, callout = false): Promise<string | null> {
  const { error } = await supabase().rpc("post_take", {
    p_week: weekId,
    p_body: r.body,
    p_at_seconds: r.atSeconds,
    p_attachments: r.attachments,
    p_callout: callout,
  });
  return error ? discussionError(error.message) : null;
}

/**
 * The Discussion tab of a film's book (7.9, 8.9 to 8.11). Behind the gate: watched, and your own
 * rating or the reveal. Takes sort most split first; the timeline pins them to the film.
 */
export function DiscussionTab({ groupId, title, cast }: { groupId: string; title: TitleRow; cast: CastMember[] }) {
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members, list } = useMembers(groupId);
  const [d, setD] = useState<Discussion | null>(null);
  const [rating, setRating] = useState(false);
  const [composing, setComposing] = useState(false);
  const [moment, setMoment] = useState<Moment | null>(null);

  const fetchState = useCallback(async () => (me ? loadDiscussion(groupId, title.id, me) : null), [groupId, title.id, me]);
  const load = useCallback(async () => setD(await fetchState()), [fetchState]);
  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setD(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);
  useLive(d?.open && d.week ? `discussion:${d.week.id}` : null, LIVE_TABLES, `week_id=eq.${d?.week?.id}`, load);

  if (!d || !me) return null;
  const base = `/g/${groupId}/t/${title.id}/takes`;

  if (!d.week) {
    return <Gate heading="Not picked yet" body="Discussion opens once the group picks this film and you have watched it." />;
  }
  const week = d.week;
  if (!d.watched) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Gate heading="Mark watched to join in" body="Takes talk about the whole film, so they stay hidden until you have seen it." />
        <Button
          variant="primary"
          onClick={async () => {
            await supabase().rpc("mark_watched", { p_title: title.id, p_group: groupId });
            await load();
          }}
        >
          Mark watched
        </Button>
      </div>
    );
  }
  if (!d.open) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Gate heading="Rate it to join in" body="Your rating stays sealed until the reveal, but once it is in you can read and post takes." />
        <Button variant="primary" onClick={() => setRating(true)}>
          Rate it
        </Button>
        {rating ? (
          <RateSheet
            week={week}
            title={title.title}
            mine={d.mine}
            onClose={() => setRating(false)}
            onDone={async () => {
              setRating(false);
              await load();
            }}
          />
        ) : null}
      </div>
    );
  }

  const replyCount = (id: string) => d.replies.filter((r) => r.take_id === id).length;
  const sorted = sortTakes(d.takes.filter((t) => !t.deleted_at || replyCount(t.id) > 0).map((t) => ({ ...t, steps: t.responses.map((r) => r.step) })));
  const showCallout = d.callout && !d.callout.dismissed_at && !d.callout.answered_take_id;
  const timed = [...d.takes.filter((t) => !t.deleted_at), ...d.replies.filter((r) => !r.deleted_at)];

  return (
    <div className="flex flex-col gap-8">
      {showCallout ? (
        <section aria-labelledby="callout-h" className="flex flex-col gap-3 rounded-3xl border-[2.5px] border-[#1b1514] bg-[var(--color-marker)] p-5 text-white shadow-[5px_5px_0_#1b1514]">
          <h3 id="callout-h" className="font-display text-3xl uppercase leading-none">
            You gave it {stars(d.callout!.score)}. The group says {stars(Number(d.callout!.others_average))}.
          </h3>
          <p className="font-hand text-3xl font-semibold leading-none">Make your case!</p>
          <Composer
            kind="take"
            groupId={groupId}
            runtime={title.runtime}
            cast={cast}
            members={list}
            me={me}
            placeholder="Why you are right, in 200 characters"
            submitLabel="Post my case"
            onSubmit={async (r) => {
              const err = await postTake(week.id, r, true);
              if (!err) await load();
              return err;
            }}
          />
          <button
            type="button"
            className="link self-start text-sm text-white"
            onClick={async () => {
              await supabase().rpc("dismiss_callout", { p_week: week.id });
              await load();
            }}
          >
            Not now
          </button>
        </section>
      ) : null}

      <Timeline posts={timed} runtime={title.runtime} onOpen={setMoment} />

      <section aria-labelledby="takes-h" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="takes-h" className="font-display text-4xl uppercase leading-none">
              Takes
            </h3>
            <p className="text-sm text-muted">Most split first, then newest</p>
          </div>
          {composing ? null : (
            <Button variant="primary" onClick={() => setComposing(true)}>
              New take
            </Button>
          )}
        </div>
        {composing ? (
          <div className="rounded-3xl border-[2.5px] border-dashed border-text/50 p-4">
            <Composer
              kind="take"
              autoFocus
              groupId={groupId}
              runtime={title.runtime}
              cast={cast}
              members={list}
              me={me}
              placeholder="A claim the group can agree or disagree with"
              submitLabel="Post take"
              onCancel={() => setComposing(false)}
              onSubmit={async (r) => {
                const err = await postTake(week.id, r);
                if (!err) {
                  setComposing(false);
                  await load();
                }
                return err;
              }}
            />
          </div>
        ) : null}

        {sorted.length ? (
          <ul className="flex flex-col gap-6">
            {sorted.map((t) => (
              <li key={t.id}>
                <TakeCard
                  take={t}
                  href={`${base}/${t.id}`}
                  me={me}
                  members={members}
                  memberList={list}
                  reactions={d.reactions.filter((r) => r.target_type === "take" && r.target_id === t.id)}
                  replyCount={replyCount(t.id)}
                  credits={d.credits.filter((c) => c.take_id === t.id).length}
                  onChange={load}
                  onTime={(s) => setMoment({ start: Math.floor(s / 120) * 120, count: 0, ids: [] })}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <Note tilt={-2} className="text-3xl">
              no takes yet. start one!
            </Note>
            <p className="max-w-md text-muted">A take is a short claim, like “The second half is better than the first”. Everyone else answers on a slider.</p>
          </div>
        )}
      </section>

      {moment ? (
        <MomentSheet
          moment={moment}
          d={d}
          base={base}
          me={me}
          members={members}
          memberList={list}
          onClose={() => setMoment(null)}
        />
      ) : null}
    </div>
  );
}

function MomentSheet({
  moment,
  d,
  base,
  me,
  members,
  memberList,
  onClose,
}: {
  moment: Moment;
  d: Discussion;
  base: string;
  me: string;
  members: ReturnType<typeof useMembers>["members"];
  memberList: ReturnType<typeof useMembers>["list"];
  onClose: () => void;
}) {
  const inside = (s: number | null) => s != null && s >= moment.start && s < moment.start + 120;
  const posts = [
    ...d.takes.filter((t) => !t.deleted_at && inside(t.at_seconds)).map((t) => ({ id: t.id, takeId: t.id, author: t.author_id, body: t.body, at: t.at_seconds!, kind: "take" as const })),
    ...d.replies.filter((r) => !r.deleted_at && inside(r.at_seconds)).map((r) => ({ id: r.id, takeId: r.take_id, author: r.author_id, body: r.body, at: r.at_seconds!, kind: "reply" as const })),
  ].sort((a, b) => a.at - b.at);
  return (
    <Sheet title={`${formatTime(moment.start)} to ${formatTime(moment.start + 120)}`} onClose={onClose} paper="var(--color-sun)">
      <ul className="flex flex-col gap-3">
        {posts.map((p) => (
          <li key={p.id}>
            <Link href={`${base}/${p.takeId}${p.kind === "reply" ? `#reply-${p.id}` : ""}`} className="flex gap-3 rounded-2xl border-2 border-[#1b1514] bg-[var(--color-chalk)] p-3 text-[#1b1514] hover:shadow-[3px_3px_0_#1b1514]">
              <Face members={members} id={p.author} size={32} />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center gap-2 text-sm">
                  <b>{who(members, p.author, me)}</b>
                  <TimeChip seconds={p.at} />
                  <span className="opacity-60">{p.kind}</span>
                </span>
                <Body text={p.body} members={memberList} className={p.kind === "take" ? "font-display text-xl leading-tight" : ""} />
              </span>
            </Link>
          </li>
        ))}
        {!posts.length ? <p>Nothing pinned to this moment yet.</p> : null}
      </ul>
    </Sheet>
  );
}

function Gate({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-text/40 p-8">
      <p className="font-display text-4xl uppercase leading-none">{heading}</p>
      <Scribble className="w-48 text-marker" />
      <p className="max-w-md text-lg">{body}</p>
    </div>
  );
}
