"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { discussionError, type Reaction, type Take } from "@/lib/discussion";
import type { Member } from "@/lib/week";
import { AttachmentList, Body, Face, Reactions, SpreadBar, StepPicker, TimeChip, ago, who } from "./bits";

/**
 * One take on the Discussion tab (8.9): the claim, its spread, your slider, reactions and a
 * way into the thread. A take locks once anyone answers; its author can still delete it.
 */
export function TakeCard({
  take,
  href,
  me,
  members,
  memberList,
  reactions,
  replyCount,
  credits,
  onChange,
  onTime,
  full,
}: {
  take: Take;
  href?: string;
  me: string | null;
  members: Map<string, Member>;
  memberList: Member[];
  reactions: Reaction[];
  replyCount: number;
  credits: number;
  onChange: () => void;
  onTime?: (seconds: number) => void;
  full?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(take.body);
  const [error, setError] = useState<string | null>(null);
  const mine = take.author_id === me;
  const myResponse = take.responses.find((r) => r.profile_id === me) ?? null;
  const locked = take.responses.length > 0 || replyCount > 0;
  const deleted = !!take.deleted_at;

  async function remove() {
    if (!window.confirm(locked ? "Delete your take? Its replies stay, and it shows as deleted." : "Delete your take?")) return;
    const { error: e } = await supabase().rpc("delete_take", { p_take: take.id });
    if (e) return setError(discussionError(e.message));
    onChange();
  }

  async function saveEdit() {
    const { error: e } = await supabase().rpc("edit_take", { p_take: take.id, p_body: draft });
    if (e) return setError(discussionError(e.message));
    setEditing(false);
    onChange();
  }

  return (
    <article
      aria-label={`Take by ${who(members, take.author_id, me)}`}
      className={`relative flex flex-col gap-3 rounded-3xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] p-5 text-[#1b1514] shadow-[5px_5px_0_#1b1514] [--ink-note:var(--color-marker)] ${full ? "sm:p-8" : ""}`}
    >
      <header className="flex flex-wrap items-center gap-2">
        <Face members={members} id={take.author_id} size={32} />
        <span className="font-extrabold">{who(members, take.author_id, me)}</span>
        <span className="text-sm opacity-60">{ago(take.created_at)}</span>
        {take.is_callout_answer ? (
          <span className="rounded-full bg-[var(--color-marker)] px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white">made their case</span>
        ) : null}
        {take.at_seconds != null ? <TimeChip seconds={take.at_seconds} onClick={onTime ? () => onTime(take.at_seconds!) : undefined} /> : null}
        {credits ? (
          <span className="note ml-auto -rotate-2 text-xl">changed {credits === 1 ? "a mind" : `${credits} minds`}!</span>
        ) : null}
      </header>

      {deleted ? (
        <p className="italic opacity-60">Deleted by author</p>
      ) : editing ? (
        <div className="flex flex-col gap-2">
          <label className="sr-only" htmlFor={`edit-${take.id}`}>
            Edit your take
          </label>
          <textarea
            id={`edit-${take.id}`}
            value={draft}
            maxLength={200}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full rounded-2xl border-[2.5px] border-[#1b1514] bg-white/60 px-4 py-3 font-display text-2xl leading-tight focus:outline-none"
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={saveEdit}>
              Save
            </button>
            <button type="button" className="link text-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <Body text={take.body} members={memberList} className={`font-display leading-tight ${full ? "text-4xl sm:text-5xl" : "text-3xl"}`} />
      )}

      {!deleted ? <AttachmentList items={take.attachments} /> : null}
      <SpreadBar responses={take.responses} big={full} />

      {deleted ? null : mine ? (
        <p className="note text-xl">your take: the others decide</p>
      ) : (
        <StepPicker key={take.id} takeId={take.id} mine={myResponse} onSaved={onChange} />
      )}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Reactions target={take.id} targetType="take" reactions={reactions} me={me} members={members} onChange={onChange} disabled={deleted} />
        {href ? (
          <Link href={href} className="link text-base">
            {replyCount ? `${replyCount} ${replyCount === 1 ? "reply" : "replies"}` : "Reply"}
            {take.responses.some((r) => r.reason) ? " · reasons" : ""}
          </Link>
        ) : null}
        {mine && !deleted ? (
          <span className="ml-auto flex gap-3">
            {!locked && !editing ? (
              <button type="button" className="link text-sm" onClick={() => setEditing(true)}>
                Edit
              </button>
            ) : null}
            <button type="button" className="link text-sm" onClick={remove}>
              Delete
            </button>
          </span>
        ) : null}
      </footer>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-[var(--color-marker)]">
          {error}
        </p>
      ) : null}
    </article>
  );
}
