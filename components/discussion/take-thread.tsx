"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { STEPS } from "@/lib/discussion-rules";
import {
  discussionError,
  fetchCredits,
  fetchReactions,
  fetchReplies,
  fetchTake,
  useLive,
  type Credit,
  type Reaction,
  type Reply,
  type Take,
} from "@/lib/discussion";
import { TITLE_COLUMNS, type TitleRow } from "@/lib/films";
import { fetchWeek, useMembers, type Member, type Week } from "@/lib/week";
import type { CastMember, MovieDetails } from "@/lib/tmdb/types";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Arrow, Note, Scribble } from "@/components/ui/hand";
import { ButtonLink } from "@/components/ui";
import { Composer } from "./composer";
import { TakeCard } from "./take-card";
import { AttachmentList, Body, Face, Reactions, STEP_BG, TimeChip, ago, who } from "./bits";
import { ChangedMindSheet } from "./changed-mind-sheet";
import { LIVE_TABLES } from "./discussion-tab";

type State = {
  title: TitleRow | null;
  take: Take | null;
  week: Week | null;
  replies: Reply[];
  reactions: Reaction[];
  credits: Credit[];
};

async function loadThread(titleId: string, takeId: string): Promise<State> {
  const db = supabase();
  const [{ data: title }, take] = await Promise.all([db.from("titles").select(TITLE_COLUMNS).eq("id", titleId).maybeSingle(), fetchTake(takeId)]);
  if (!take) return { title: (title as TitleRow) ?? null, take: null, week: null, replies: [], reactions: [], credits: [] };
  const [week, replies, reactions, credits] = await Promise.all([
    fetchWeek(take.week_id),
    fetchReplies({ takeId }),
    fetchReactions(take.week_id),
    fetchCredits(take.week_id),
  ]);
  return { title: (title as TitleRow) ?? null, take, week, replies, reactions, credits };
}

/** The cast from TMDB, for the Person attachment. */
function useCast(tmdbId: number | null | undefined): CastMember[] {
  const [cast, setCast] = useState<CastMember[]>([]);
  useEffect(() => {
    if (!tmdbId) return;
    let alive = true;
    fetch(`/api/tmdb/movie/${tmdbId}`)
      .then((r) => (r.ok ? (r.json() as Promise<MovieDetails>) : null))
      .then((d) => alive && d && setCast(d.cast))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tmdbId]);
  return cast;
}

/**
 * A take's thread (7.12): the take and its spread, reasons grouped by side, replies two levels
 * deep with attachments and reactions, and "changed my mind" on anyone else's post.
 */
export function TakeThread({ params }: { params: Promise<{ titleId: string; takeId: string }> }) {
  const { titleId, takeId } = use(params);
  const ready = useReadyGroup();
  const groupId = ready.group.id;
  const isAdmin = ready.role !== "member";
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members, list } = useMembers(groupId);
  const [s, setS] = useState<State | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [credit, setCredit] = useState<{ take?: string; reply?: string; author: string } | null>(null);
  const cast = useCast(s?.title?.tmdb_id);
  // The clock for the 15-minute edit window, ticking each half minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const fetchState = useCallback(() => loadThread(titleId, takeId), [titleId, takeId]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);
  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);
  useLive(s?.take ? `thread:${takeId}` : null, LIVE_TABLES, `week_id=eq.${s?.take?.week_id}`, load);

  const back = `/g/${groupId}/t/${titleId}?tab=discussion`;
  if (!s || !me) return null;

  if (!s.take || !s.week) {
    return (
      <div className="flex flex-col items-start gap-4 p-6 sm:p-10">
        <div className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-text/40 p-8">
          <p className="font-display text-4xl uppercase leading-none">Not open to you yet</p>
          <Scribble className="w-48 text-marker" />
          <p className="max-w-md text-lg">This take is behind the discussion gate: watch the film and rate it, or wait for the reveal. It may also have been deleted.</p>
        </div>
        <ButtonLink href={back}>Back to the film</ButtonLink>
      </div>
    );
  }

  const take = s.take;
  const week = s.week;
  const revealed = week.status === "revealed";
  const byParent = (parent: string | null) => s.replies.filter((r) => r.parent_id === parent);
  const reactionsFor = (type: "take" | "reply", id: string) => s.reactions.filter((r) => r.target_type === type && r.target_id === id);
  const sides = [
    { title: "Agree", items: take.responses.filter((r) => r.step > 0).sort((a, b) => b.step - a.step) },
    { title: "Disagree", items: take.responses.filter((r) => r.step < 0).sort((a, b) => a.step - b.step) },
  ];
  const unsure = take.responses.filter((r) => r.step === 0);

  async function postReply(body: string, parent: string | null, atSeconds: number | null, attachments: unknown[], mentions: string[]) {
    const { error } = await supabase().rpc("post_reply", {
      p_take: take.id,
      p_body: body,
      p_parent: parent,
      p_at_seconds: atSeconds,
      p_mentions: mentions,
      p_attachments: attachments,
    });
    if (error) return discussionError(error.message);
    setReplyTo(null);
    await load();
    return null;
  }

  const composerProps = { groupId, runtime: s.title?.runtime ?? null, cast, members: list, me } as const;

  const ctx: Ctx = { s, now, me, members, list, revealed, isAdmin, replyTo, setReplyTo, setCredit, load, postReply, composerProps, byParent, reactionsFor };

  return (
    <div className="flex flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10 lg:px-12">
      <Link href={back} className="flex items-center gap-2 self-start font-hand text-2xl font-semibold">
        <Arrow dir="left" className="w-7" /> {s.title?.title ?? "The film"}: all takes
      </Link>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <TakeCard
          take={take}
          full
          me={me}
          members={members}
          memberList={list}
          reactions={reactionsFor("take", take.id)}
          replyCount={s.replies.length}
          credits={s.credits.filter((c) => c.take_id === take.id).length}
          onChange={load}
        />
        {take.author_id !== me && !take.deleted_at && revealed ? (
          <button type="button" className="btn btn-sm self-start" onClick={() => setCredit({ take: take.id, author: who(members, take.author_id, me) })}>
            This changed my mind
          </button>
        ) : null}

        {take.responses.length ? (
          <section aria-labelledby="sides-h" className="flex flex-col gap-4">
            <h2 id="sides-h" className="font-display text-3xl uppercase leading-none">
              Where everyone stands
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {sides.map((side) => (
                <div key={side.title} className="flex flex-col gap-2">
                  <h3 className="label">
                    {side.title} · {side.items.length}
                  </h3>
                  <ul className="flex flex-col gap-2">
                    {side.items.map((r) => (
                      <Stance key={r.profile_id} members={members} me={me} profileId={r.profile_id} step={r.step} reason={r.reason} />
                    ))}
                    {!side.items.length ? <li className="text-sm text-muted">Nobody yet</li> : null}
                  </ul>
                </div>
              ))}
            </div>
            {unsure.length ? (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="label">Unsure</span>
                {unsure.map((r) => (
                  <span key={r.profile_id} className="flex items-center gap-1">
                    <Face members={members} id={r.profile_id} size={24} />
                    {who(members, r.profile_id, me)}
                  </span>
                ))}
              </p>
            ) : null}
          </section>
        ) : null}

        <section aria-labelledby="replies-h" className="flex flex-col gap-5">
          <h2 id="replies-h" className="font-display text-3xl uppercase leading-none">
            Replies
          </h2>
          {take.deleted_at ? null : (
            <Composer
              {...composerProps}
              kind="reply"
              placeholder="Add to the argument. @name to bring someone in."
              submitLabel="Reply"
              onSubmit={(c) => postReply(c.body, null, c.atSeconds, c.attachments, c.mentions)}
            />
          )}
          {byParent(null).length ? (
            <ul className="flex flex-col gap-6">
              {byParent(null).map((r) => (
                <ReplyItem key={r.id} r={r} ctx={ctx} />
              ))}
            </ul>
          ) : (
            <Note tilt={-2} className="text-2xl">
              be the first to reply
            </Note>
          )}
        </section>
      </div>

      {credit ? (
        <ChangedMindSheet
          week={week}
          me={me}
          target={{ take: credit.take, reply: credit.reply }}
          authorName={credit.author}
          onClose={() => setCredit(null)}
          onDone={async () => {
            setCredit(null);
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

type Ctx = {
  s: State;
  now: number;
  me: string;
  members: Map<string, Member>;
  list: Member[];
  revealed: boolean;
  isAdmin: boolean;
  replyTo: string | null;
  setReplyTo: (id: string | null) => void;
  setCredit: (c: { take?: string; reply?: string; author: string }) => void;
  load: () => Promise<void>;
  postReply: (body: string, parent: string | null, atSeconds: number | null, attachments: unknown[], mentions: string[]) => Promise<string | null>;
  composerProps: { groupId: string; runtime: number | null; cast: CastMember[]; members: Member[]; me: string };
  byParent: (parent: string | null) => Reply[];
  reactionsFor: (type: "take" | "reply", id: string) => Reaction[];
};

function ReplyItem({ r, ctx }: { r: Reply; ctx: Ctx }) {
  const { s, now, me, members, list, revealed, isAdmin, replyTo, setReplyTo, setCredit, load, postReply, composerProps, byParent, reactionsFor } = ctx;
  const quoted = r.quoted_reply_id ? s.replies.find((x) => x.id === r.quoted_reply_id) : null;
  const mine = r.author_id === me;
  const deleted = !!r.deleted_at;
  const canEdit = mine && !deleted && now - new Date(r.created_at).getTime() < 15 * 60 * 1000;
  const credited = s.credits.filter((c) => c.reply_id === r.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(r.body);
  const [error, setError] = useState<string | null>(null);
  const children = byParent(r.id);
  return (
    <li id={`reply-${r.id}`} className="flex flex-col gap-3">
      <div className="flex gap-3">
        <Face members={members} id={r.author_id} size={r.depth ? 30 : 36} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <b className="text-base">{who(members, r.author_id, me)}</b>
            <span className="text-muted">{ago(r.created_at)}</span>
            {r.edited_at ? <span className="text-muted">edited</span> : null}
            {r.at_seconds != null ? <TimeChip seconds={r.at_seconds} /> : null}
            {credited.length ? <span className="note -rotate-2 text-xl">changed {credited.map((c) => who(members, c.profile_id, me)).join(", ")}&apos;s mind!</span> : null}
          </div>
          {quoted ? (
            <a href={`#reply-${quoted.id}`} className="block border-l-4 border-text/40 pl-3 text-sm text-muted">
              <b>{who(members, quoted.author_id, me)}:</b> {quoted.deleted_at ? "deleted" : quoted.body.slice(0, 120)}
              {quoted.body.length > 120 ? "…" : ""}
            </a>
          ) : null}
          {deleted ? (
            <p className="italic text-muted">Deleted</p>
          ) : editing ? (
            <div className="flex flex-col gap-2">
              <label htmlFor={`e-${r.id}`} className="sr-only">
                Edit your reply
              </label>
              <textarea
                id={`e-${r.id}`}
                value={draft}
                maxLength={2000}
                onChange={(e) => setDraft(e.target.value)}
                className="w-full rounded-2xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-3 py-2 text-[#1b1514] focus:outline-none"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    const { error: e } = await supabase().rpc("edit_reply", { p_reply: r.id, p_body: draft });
                    if (e) return setError(discussionError(e.message));
                    setEditing(false);
                    load();
                  }}
                >
                  Save
                </button>
                <button type="button" className="link text-sm" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <Body text={r.body} members={list} className="max-w-prose text-lg leading-snug" />
          )}
          {!deleted ? <AttachmentList items={r.attachments} /> : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Reactions target={r.id} targetType="reply" reactions={reactionsFor("reply", r.id)} me={me} members={members} onChange={load} disabled={deleted} />
            {!deleted ? (
              <button type="button" className="link text-sm" onClick={() => setReplyTo(replyTo === r.id ? null : r.id)} aria-expanded={replyTo === r.id}>
                Reply
              </button>
            ) : null}
            {!mine && !deleted && revealed ? (
              <button type="button" className="link text-sm" onClick={() => setCredit({ reply: r.id, author: who(members, r.author_id, me) })}>
                Changed my mind
              </button>
            ) : null}
            {canEdit && !editing ? (
              <button type="button" className="link text-sm" onClick={() => setEditing(true)}>
                Edit
              </button>
            ) : null}
            {(mine || isAdmin) && !deleted ? (
              <button
                type="button"
                className="link text-sm"
                onClick={async () => {
                  if (!window.confirm("Delete this reply?")) return;
                  const { error: e } = await supabase().rpc("delete_reply", { p_reply: r.id });
                  if (e) return setError(discussionError(e.message));
                  load();
                }}
              >
                Delete
              </button>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm font-semibold text-[var(--color-marker)]">
              {error}
            </p>
          ) : null}
          {replyTo === r.id ? (
            <Composer
              {...composerProps}
              kind="reply"
              autoFocus
              placeholder={`Reply to ${who(members, r.author_id, me)}`}
              submitLabel="Reply"
              onCancel={() => setReplyTo(null)}
              onSubmit={(c) => postReply(c.body, r.id, c.atSeconds, c.attachments, c.mentions)}
            />
          ) : null}
        </div>
      </div>
      {children.length ? (
        <ul className="ml-5 flex flex-col gap-5 border-l-[2.5px] border-dashed border-text/40 pl-4 sm:ml-8 sm:pl-6">
          {children.map((c) => (
            <ReplyItem key={c.id} r={c} ctx={ctx} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}


function Stance({ members, me, profileId, step, reason }: { members: Map<string, Member>; me: string; profileId: string; step: number; reason: string | null }) {
  const label = STEPS.find((s) => s.step === step)?.label;
  return (
    <li className="flex gap-2 rounded-2xl border-2 border-[#1b1514] bg-[var(--color-chalk)] p-3 text-[#1b1514]">
      <Face members={members} id={profileId} size={28} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <b>{who(members, profileId, me)}</b>
          <span className={`rounded-full border border-[#1b1514] px-2 text-xs font-bold ${STEP_BG[step]}`}>{label}</span>
        </span>
        {reason ? <p className="text-base leading-snug">{reason}</p> : null}
      </div>
    </li>
  );
}
