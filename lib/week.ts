"use client";

// The weekly loop as the app reads it. Sealing is done by RLS: these queries only ever get
// back what the person is allowed to see at this point in the week.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";

export type WeekStatus = "picks" | "voting" | "watching" | "revealed" | "skipped";

export type Week = {
  id: string;
  group_id: string;
  number: number;
  status: WeekStatus;
  size_preset: "small" | "medium" | "large";
  pick_mode: "everyone" | "rotation" | "nominate";
  vote_mode: "ranked" | "stars";
  reveal_rule: string;
  week_start_at: string;
  picks_close_at: string;
  vote_close_at: string;
  reveal_at: string;
  picks_extended: boolean;
  reveal_extended: boolean;
  shortlist_revealed_at: string | null;
  vote_closed_at: string | null;
  revealed_at: string | null;
  ended_at: string | null;
  winner_pick_id: string | null;
  winner_title_id: string | null;
  winner_method: "vote" | "only_pick" | "admin" | null;
  tiebreak: Tiebreak | null;
  skip_reason: "no_picks" | "nobody_rated" | "admin" | null;
};

export type Tiebreak = {
  winner: string;
  decided_by: "points" | "t1" | "me_too" | "waited" | "draw";
  tied: string[];
  candidates: { pick_id: string; points: number; t1: number; me_too: number; waited: number; draw: string }[];
};

export type Pick = {
  id: string;
  week_id: string;
  profile_id: string | null;
  title_id: string;
  pitch: string | null;
  source: "wishlist" | "search" | "fill";
  shortlisted: boolean;
  also_picked_by: string[];
  created_at: string;
  title: TitleRow;
  gt: GroupTitleRow | null;
  upvotes: { profile_id: string }[];
};

export type Progress = {
  profile_id: string;
  expected_picker: boolean;
  can_vote: boolean;
  counts_for_reveal: boolean;
  picked: boolean;
  voted: boolean;
  watched: boolean;
  rated: boolean;
  skipped: boolean;
};

export type Crafts = Partial<Record<CraftKey, number | null>>;
export const CRAFTS = [
  { key: "direction", label: "Direction" },
  { key: "writing", label: "Writing" },
  { key: "cinematography", label: "Cinematography" },
  { key: "music", label: "Music and sound" },
  { key: "editing", label: "Editing" },
  { key: "performances", label: "Performances" },
] as const;
export type CraftKey = (typeof CRAFTS)[number]["key"];

export type MyRating = {
  score: number | null;
  review: { body: string | null; crafts: Crafts } | null;
};

export type Verdict = {
  week_id: string;
  title_id: string;
  count: number;
  average: number | null;
  low: number | null;
  high: number | null;
  fans: string[] | null;
  critics: string[] | null;
  crafts: { craft: CraftKey; n: number; average: number; spread: number }[];
  craft_split: { craft: CraftKey; spread: number } | null;
  entries: { profile_id: string; sealed: number; score: number; late: boolean; review: string | null; crafts: Crafts }[];
  callouts: { profile_id: string; score: number; others_average: number; dismissed: boolean }[];
  mind_changes: { profile_id: string; from: number; to: number; at: string }[];
};

const PICK_SELECT = `id, week_id, profile_id, title_id, pitch, source, shortlisted, also_picked_by, created_at,
  title:titles(${TITLE_COLUMNS}), upvotes:pick_upvotes(profile_id)`;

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

export async function fetchWeekByNumber(groupId: string, n: number): Promise<Week | null> {
  const { data } = await supabase().from("weeks").select("*").eq("group_id", groupId).eq("number", n).maybeSingle();
  return (data as Week) ?? null;
}

export async function fetchWeek(weekId: string): Promise<Week | null> {
  const { data } = await supabase().from("weeks").select("*").eq("id", weekId).maybeSingle();
  return (data as Week) ?? null;
}

/** Picks visible to me: my own while sealed, all of them after the shortlist reveal. */
export async function fetchPicks(week: Week): Promise<Pick[]> {
  const db = supabase();
  const { data } = await db.from("picks").select(PICK_SELECT).eq("week_id", week.id).order("created_at");
  const picks = (data ?? []) as unknown as Omit<Pick, "gt">[];
  const ids = picks.map((p) => p.title_id);
  const { data: gts } = ids.length
    ? await db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", week.group_id).in("title_id", ids)
    : { data: [] };
  const byTitle = new Map(((gts ?? []) as GroupTitleRow[]).map((g) => [g.title_id, g]));
  return picks.map((p) => ({ ...p, gt: byTitle.get(p.title_id) ?? null }));
}

export async function fetchProgress(weekId: string): Promise<Progress[]> {
  const { data } = await supabase().rpc("week_progress", { p_week: weekId });
  return (data ?? []) as Progress[];
}

export async function fetchMyVotes(weekId: string, me: string) {
  const { data } = await supabase().from("votes").select("pick_id, rank, stars").eq("week_id", weekId).eq("profile_id", me);
  return (data ?? []) as { pick_id: string; rank: number | null; stars: number | null }[];
}

export async function fetchVotes(weekId: string) {
  const { data } = await supabase().from("votes").select("profile_id, pick_id, rank, stars").eq("week_id", weekId);
  return (data ?? []) as { profile_id: string; pick_id: string; rank: number | null; stars: number | null }[];
}

export async function fetchMyRating(weekId: string, titleId: string, me: string): Promise<MyRating> {
  const db = supabase();
  const [{ data: r }, { data: rv }] = await Promise.all([
    db.from("ratings").select("score").eq("profile_id", me).eq("title_id", titleId).maybeSingle(),
    db.from("reviews").select("*").eq("week_id", weekId).eq("profile_id", me).maybeSingle(),
  ]);
  const row = rv as Record<string, unknown> | null;
  return {
    score: r ? Number(r.score) : null,
    review: row
      ? {
          body: (row.body as string | null) ?? null,
          crafts: Object.fromEntries(
            ["direction", "writing", "cinematography", "music", "editing", "performances"].map((k) => [k, row[`craft_${k}`] as number | null]),
          ) as Crafts,
        }
      : null,
  };
}

export async function hasWatched(titleId: string, me: string): Promise<boolean> {
  const { data } = await supabase().from("watch_log").select("title_id").eq("profile_id", me).eq("title_id", titleId).maybeSingle();
  return !!data;
}

/** The verdict, or null while it is sealed for me. */
export async function fetchVerdict(weekId: string): Promise<Verdict | null> {
  const { data, error } = await supabase().rpc("week_verdict", { p_week: weekId });
  if (error) return null;
  return data as Verdict;
}

/** Titles this group has had as a winner: the "already watched by the group" badge. */
export async function fetchGroupWatched(groupId: string): Promise<Set<string>> {
  const { data } = await supabase()
    .from("weeks")
    .select("winner_title_id")
    .eq("group_id", groupId)
    .in("status", ["watching", "revealed"]);
  return new Set(((data ?? []) as { winner_title_id: string | null }[]).map((w) => w.winner_title_id).filter(Boolean) as string[]);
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

/** Plain-language errors for the weekly RPCs. */
export function weekError(message: string | undefined): string {
  switch (message) {
    case "picks_closed":
      return "Picks have closed for this week.";
    case "voting_closed":
      return "The vote has closed.";
    case "not_your_turn":
      return "It is not your turn to pick this week.";
    case "next_week":
      return "You joined partway through the week. You take part from the next phase.";
    case "already_watched":
      return "The group has already watched this one.";
    case "already_nominated":
      return "Someone nominated this already. Upvote theirs instead.";
    case "rank_every_pick":
      return "Put every film in order first.";
    case "three_stars":
      return "Use all 3 stars.";
    case "pitch_too_long":
      return "Keep the pitch to 140 characters.";
    case "review_too_long":
      return "Keep the review to 5,000 characters.";
    default:
      return "Something went wrong. Check your connection and try again.";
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
