"use client";

// Discussion data as the app reads it. The gate is RLS: before you pass it these queries come
// back empty, so the screens check the gate first and explain how to get in.

import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase/browser";
import type { Week } from "@/lib/week";

export type Attachment =
  | { id: string; kind: "person"; payload: { name: string; character?: string; job?: string; profilePath?: string | null } }
  | { id: string; kind: "film"; payload: { title: string; year?: number | null; tmdbId?: number; posterPath?: string | null } }
  | { id: string; kind: "link"; payload: { url: string; title?: string } }
  | { id: string; kind: "image"; payload: { path: string } };

export type NewAttachment =
  | { kind: "person"; name: string; character?: string; job?: string; profilePath?: string | null }
  | { kind: "film"; title: string; year?: number | null; tmdbId?: number; posterPath?: string | null }
  | { kind: "link"; url: string; title?: string }
  | { kind: "image"; path: string };

export type Response = { take_id: string; profile_id: string; step: number; reason: string | null; updated_at: string };

export type Take = {
  id: string;
  week_id: string;
  title_id: string;
  author_id: string;
  body: string;
  at_seconds: number | null;
  is_callout_answer: boolean;
  deleted_at: string | null;
  edited_at: string | null;
  created_at: string;
  responses: Response[];
  attachments: Attachment[];
};

export type Reply = {
  id: string;
  take_id: string;
  parent_id: string | null;
  quoted_reply_id: string | null;
  depth: number;
  author_id: string;
  body: string;
  mentions: string[];
  at_seconds: number | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  attachments: Attachment[];
};

export type Reaction = { profile_id: string; target_type: "take" | "reply"; target_id: string; emoji: string };
export type Credit = { profile_id: string; credited_profile_id: string; take_id: string | null; reply_id: string | null };

const TAKE_SELECT = `id, week_id, title_id, author_id, body, at_seconds, is_callout_answer, deleted_at, edited_at, created_at,
  responses:take_responses(take_id, profile_id, step, reason, updated_at), attachments(id, kind, payload)`;
const REPLY_SELECT = `id, take_id, parent_id, quoted_reply_id, depth, author_id, body, mentions, at_seconds, edited_at, deleted_at, created_at,
  attachments(id, kind, payload)`;

/** The week a title was the group's film (latest first), or null if it never was. */
export async function fetchTitleWeek(groupId: string, titleId: string): Promise<Week | null> {
  const { data } = await supabase()
    .from("weeks")
    .select("*")
    .eq("group_id", groupId)
    .eq("winner_title_id", titleId)
    .in("status", ["watching", "revealed"])
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Week) ?? null;
}

export async function fetchTakes(weekId: string): Promise<Take[]> {
  const { data } = await supabase().from("takes").select(TAKE_SELECT).eq("week_id", weekId).order("created_at", { ascending: false });
  return (data ?? []) as unknown as Take[];
}

export async function fetchTake(takeId: string): Promise<Take | null> {
  const { data } = await supabase().from("takes").select(TAKE_SELECT).eq("id", takeId).maybeSingle();
  return (data as unknown as Take) ?? null;
}

/** Every reply in the week (for the timeline and reply counts) or in one take. */
export async function fetchReplies(filter: { weekId?: string; takeId?: string }): Promise<Reply[]> {
  let q = supabase().from("replies").select(REPLY_SELECT).order("created_at");
  if (filter.takeId) q = q.eq("take_id", filter.takeId);
  else if (filter.weekId) q = q.eq("week_id", filter.weekId);
  const { data } = await q;
  return (data ?? []) as unknown as Reply[];
}

export async function fetchReactions(weekId: string): Promise<Reaction[]> {
  const { data } = await supabase().from("reactions").select("profile_id, target_type, target_id, emoji").eq("week_id", weekId);
  return (data ?? []) as Reaction[];
}

export async function fetchCredits(weekId: string): Promise<Credit[]> {
  const { data } = await supabase()
    .from("persuasion_credits")
    .select("profile_id, credited_profile_id, take_id, reply_id")
    .eq("week_id", weekId);
  return (data ?? []) as Credit[];
}

export async function fetchMyCallout(weekId: string, me: string) {
  const { data } = await supabase()
    .from("callouts")
    .select("score, others_average, dismissed_at, answered_take_id")
    .eq("week_id", weekId)
    .eq("profile_id", me)
    .maybeSingle();
  return (data as { score: number; others_average: number; dismissed_at: string | null; answered_take_id: string | null } | null) ?? null;
}

/** My changes of mind this week that I have not credited yet. */
export async function fetchUncreditedChange(weekId: string, me: string) {
  const db = supabase();
  const [{ data: changes }, { data: credits }] = await Promise.all([
    db.from("mind_changes").select("id, from_score, to_score, created_at").eq("week_id", weekId).eq("profile_id", me).order("created_at", { ascending: false }),
    db.from("persuasion_credits").select("mind_change_id").eq("week_id", weekId).eq("profile_id", me),
  ]);
  const used = new Set(((credits ?? []) as { mind_change_id: string }[]).map((c) => c.mind_change_id));
  return (((changes ?? []) as { id: string; from_score: number; to_score: number }[]).find((c) => !used.has(c.id)) ?? null);
}

export async function signedImage(path: string): Promise<string | null> {
  const { data } = await supabase().storage.from("reply-images").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/**
 * Live updates (9.6 step 4): any change to these tables for this week reloads the view.
 * Realtime checks the same RLS, so nobody receives rows they could not read.
 */
export function useLive(key: string | null, tables: string[], filter: string, onChange: () => void) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  const tableKey = tables.join(",");
  useEffect(() => {
    if (!key) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 250);
    };
    let channel = supabase().channel(`live:${key}`);
    for (const table of tableKey.split(",")) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table, filter }, fire);
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      supabase().removeChannel(channel);
    };
  }, [key, tableKey, filter]);
}

/** Plain-language errors for the discussion RPCs. */
export function discussionError(message: string | undefined): string {
  switch (message) {
    case "not_yet":
      return "Watch it and rate it first, or wait for the reveal.";
    case "take_too_long":
      return "Keep a take to 200 characters.";
    case "reply_too_long":
      return "Keep a reply to 2,000 characters.";
    case "reason_too_long":
      return "Keep the reason to 140 characters.";
    case "bad_timestamp":
      return "That time is not inside the film.";
    case "locked":
      return "Someone has answered this take, so it can no longer be edited.";
    case "edit_window":
      return "Replies can be edited for 15 minutes.";
    case "slow_down":
      return "That is a lot of posts in a short time. Try again in a little while.";
    case "no_change":
      return "Change your rating first, then credit what changed your mind.";
    case "own_post":
    case "own_take":
      return "That one is yours.";
    case "no_callout":
      return "You have already made your case.";
    case "bad_url":
      return "That does not look like a web link.";
    case "pick_a_tag":
      return "Pick a tag first.";
    case "note_too_long":
      return "Keep the note to 140 characters.";
    case "three_pins":
      return "Three links are pinned already. Unpin one first.";
    case "too_many_attachments":
      return "Up to 4 attachments.";
    case "empty":
      return "Write something first.";
    default:
      return "Something went wrong. Check your connection and try again.";
  }
}
