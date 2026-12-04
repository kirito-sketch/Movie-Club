"use client";

// The weekly film as the app reads it (D76 to D84). One film a week, chosen by whoever's turn
// it is; everyone watches it whenever they can and rates it. Nothing is sealed: stars show
// straight away, and thoughts (which may have spoilers) only to people who have watched it.
// RLS decides what comes back.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";

export type WeekStatus = "choosing" | "watching" | "skipped";

export type Week = {
  id: string;
  group_id: string;
  number: number;
  status: WeekStatus;
  scheduled_start: string;
  week_start_at: string;
  chooser_id: string | null;
  chosen_by: string | null;
  chosen_at: string | null;
  winner_title_id: string | null;
  winner_method: "turn" | "admin" | null;
  skip_reason: "no_choice" | "admin" | "no_picks" | "nobody_rated" | null;
  ended_at: string | null;
};

/** Each member's progress with one film: watched, and their stars if they have rated. */
export type Progress = { profile_id: string; watched: boolean; score: number | null };

/** What I have said about a film: my stars and my thoughts. */
export type Mine = { watched: boolean; score: number | null; thoughts: string | null };

export type Thought = { profile_id: string; body: string; updated_at: string };

export type MindChange = { profile_id: string; from_score: number; to_score: number; created_at: string };

/** Start the week if it is due (the clock runs every minute; this saves the wait). */
export async function catchUp(groupId: string) {
  await supabase().rpc("catch_up", { p_group: groupId });
}

/** The group's latest week, or null before week 1. */
export async function fetchCurrentWeek(groupId: string): Promise<Week | null> {
  const { data } = await supabase()
    .from("weeks")
    .select("*")
    .eq("group_id", groupId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Week) ?? null;
}

export async function fetchWeek(weekId: string): Promise<Week | null> {
  const { data } = await supabase().from("weeks").select("*").eq("id", weekId).maybeSingle();
  return (data as Week) ?? null;
}

/** The latest week this film was chosen in, if it ever was. */
export async function fetchWeekForTitle(groupId: string, titleId: string): Promise<Week | null> {
  const { data } = await supabase()
    .from("weeks")
    .select("*")
    .eq("group_id", groupId)
    .eq("winner_title_id", titleId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Week) ?? null;
}

export async function fetchProgress(groupId: string, titleId: string): Promise<Progress[]> {
  const { data } = await supabase().rpc("film_progress", { p_group: groupId, p_title: titleId });
  return ((data ?? []) as Progress[]).map((p) => ({ ...p, score: p.score == null ? null : Number(p.score) }));
}

export async function fetchMine(groupId: string, titleId: string, me: string): Promise<Mine> {
  const db = supabase();
  const [{ data: w }, { data: r }, { data: t }] = await Promise.all([
    db.from("watch_log").select("title_id").eq("profile_id", me).eq("title_id", titleId).maybeSingle(),
    db.from("ratings").select("score").eq("profile_id", me).eq("title_id", titleId).maybeSingle(),
    db.from("thoughts").select("body").eq("group_id", groupId).eq("title_id", titleId).eq("profile_id", me).maybeSingle(),
  ]);
  return { watched: !!w, score: r ? Number(r.score) : null, thoughts: (t?.body as string | undefined) ?? null };
}

/** Everyone's thoughts on a film in this group. Only comes back once you have watched it. */
export async function fetchThoughts(groupId: string, titleId: string): Promise<Thought[]> {
  const { data } = await supabase()
    .from("thoughts")
    .select("profile_id, body, updated_at")
    .eq("group_id", groupId)
    .eq("title_id", titleId)
    .order("updated_at", { ascending: false });
  return (data ?? []) as Thought[];
}

export async function fetchMindChanges(groupId: string, titleId: string): Promise<MindChange[]> {
  const db = supabase();
  const { data: weeks } = await db.from("weeks").select("id").eq("group_id", groupId).eq("winner_title_id", titleId);
  const ids = ((weeks ?? []) as { id: string }[]).map((w) => w.id);
  if (!ids.length) return [];
  const { data } = await db
    .from("mind_changes")
    .select("profile_id, from_score, to_score, created_at")
    .in("week_id", ids)
    .order("created_at");
  return ((data ?? []) as MindChange[]).map((m) => ({ ...m, from_score: Number(m.from_score), to_score: Number(m.to_score) }));
}

export async function hasWatched(titleId: string, me: string): Promise<boolean> {
  const { data } = await supabase().from("watch_log").select("title_id").eq("profile_id", me).eq("title_id", titleId).maybeSingle();
  return !!data;
}

/** Films this group has chosen: the "watched by the group" badge. */
export async function fetchGroupWatched(groupId: string): Promise<Set<string>> {
  const { data } = await supabase().from("weeks").select("winner_title_id").eq("group_id", groupId).eq("status", "watching");
  return new Set(((data ?? []) as { winner_title_id: string | null }[]).map((w) => w.winner_title_id).filter(Boolean) as string[]);
}

/** Save my stars, and my thoughts if given ("" clears them). Rating marks it watched. */
export async function rateFilm(groupId: string, titleId: string, score: number, thoughts: string | null) {
  return supabase().rpc("rate_film", { p_group: groupId, p_title: titleId, p_score: score, p_thoughts: thoughts });
}

export type Member = { id: string; display_name: string; avatar_path: string | null; avatar_preset: string | null };

/** Active members, keyed by profile id. Former members fall back to "A former member". */
export function useMembers(groupId: string) {
  const [members, setMembers] = useState<Map<string, Member>>(new Map());
  const [list, setList] = useState<Member[]>([]);
  useEffect(() => {
    supabase()
      .from("memberships")
      .select("profile:profiles!memberships_profile_id_fkey(id, display_name, avatar_path, avatar_preset)")
      .eq("group_id", groupId)
      .eq("status", "active")
      .order("joined_at")
      .then(({ data }) => {
        const rows = ((data ?? []) as unknown as { profile: Member | null }[]).map((r) => r.profile).filter(Boolean) as Member[];
        setList(rows);
        setMembers(new Map(rows.map((m) => [m.id, m])));
      });
  }, [groupId]);
  return { members, list };
}

/**
 * When the app is newer or older than the database, calls hit functions that do not exist.
 * Say so plainly instead of blaming the connection.
 */
export function outOfStep(message: string | undefined): string | null {
  if (!message) return null;
  if (/could not find the function|schema cache|does not exist/i.test(message)) {
    console.error("Database out of step with the app:", message);
    return "The app and the database are on different versions. An admin needs to run the latest database update (see docs/DEPLOY.md).";
  }
  return null;
}

/** Plain-language errors for the weekly RPCs. */
export function weekError(message: string | undefined): string {
  switch (message) {
    case "not_your_turn":
      return "It is not your turn to choose this week.";
    case "already_chosen":
      return "This week's film has already been chosen.";
    case "already_watched":
      return "The group has already watched this one.";
    case "nobody_else":
      return "There is nobody else to pass the turn to.";
    case "why_too_long":
      return "Keep it to 280 characters.";
    case "thoughts_too_long":
      return "Keep your thoughts to 5,000 characters.";
    case "bad_score":
      return "Choose a star rating first.";
    case "too_late":
      return "It is too late to undo that.";
    default:
      return outOfStep(message) ?? "Something went wrong. Check your connection and try again.";
  }
}

/** Reload helper: a value plus a reload function. Pass a memoised loader. */
export function useLoader<T>(run: () => Promise<T>) {
  const [value, setValue] = useState<T | undefined>(undefined);
  const reload = useCallback(async () => setValue(await run()), [run]);
  useEffect(() => {
    let alive = true;
    run().then((v) => alive && setValue(v));
    return () => {
      alive = false;
    };
  }, [run]);
  return [value, reload] as const;
}

export function stars(n: number | null | undefined): string {
  if (n == null) return "";
  return Number(n).toFixed(1).replace(/\.0$/, "");
}

/** The average of the given scores, to one decimal place. */
export function average(scores: (number | null)[]): number | null {
  const s = scores.filter((x): x is number => x != null);
  return s.length ? Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10 : null;
}
