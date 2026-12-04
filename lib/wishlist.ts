"use client";

// Recommendations (D76). The table is still called wishlist_items: each row is one member
// recommending a film, with "why watch it". If the recommender has seen it, their stars show
// on the card ("Kiran has seen it, 4.5 stars"); if not, they want to see it.

import { useCallback, useEffect, useState } from "react";
import { authHeaders, supabase } from "@/lib/supabase/browser";
import { sampleImage, toneFor } from "@/lib/color";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { tmdbImage } from "@/lib/tmdb/image";
import type { MovieDetails } from "@/lib/tmdb/types";

export type WishlistEntry = {
  id: string;
  created_at: string;
  pitch: string | null;
  added_by: string | null;
  /** Set once the film was chosen for a week or taken off the Recommendations. */
  removed_at: string | null;
  adder: { display_name: string } | null;
  title: TitleRow;
  gt: GroupTitleRow | null;
  /** The recommender's stars, when they have seen it. */
  adderScore: number | null;
};

const SELECT = `id, created_at, pitch, added_by, removed_at,
  adder:profiles!wishlist_items_added_by_fkey(display_name),
  title:titles(${TITLE_COLUMNS}),
  gt:group_titles(${GROUP_TITLE_COLUMNS})`;

type Row = Omit<WishlistEntry, "adderScore">;

/** Add each recommender's own stars (visible to the group straight away). */
async function withScores(rows: Row[]): Promise<WishlistEntry[]> {
  const people = [...new Set(rows.map((r) => r.added_by).filter(Boolean))] as string[];
  const titles = [...new Set(rows.map((r) => r.title.id))];
  const { data } = people.length
    ? await supabase().from("ratings").select("profile_id, title_id, score").in("profile_id", people).in("title_id", titles)
    : { data: [] };
  const by = new Map(((data ?? []) as { profile_id: string; title_id: string; score: number }[]).map((r) => [`${r.profile_id}:${r.title_id}`, Number(r.score)]));
  return rows.map((r) => ({ ...r, adderScore: r.added_by ? (by.get(`${r.added_by}:${r.title.id}`) ?? null) : null }));
}

export async function fetchWishlist(groupId: string): Promise<WishlistEntry[] | null> {
  const { data, error } = await supabase()
    .from("wishlist_items")
    .select(SELECT)
    .eq("group_id", groupId)
    .is("removed_at", null)
    .order("created_at", { ascending: false });
  if (error) return null;
  return withScores(data as unknown as Row[]);
}

/**
 * The group's recommendations, newest first, shared by Home and the Recommend page.
 * `items` is null while loading; `failed` is set when they could not be read.
 */
export function useRecommendations(groupId: string) {
  const [items, setItems] = useState<WishlistEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    const list = await fetchWishlist(groupId);
    if (list) setItems(list);
    else setFailed(true);
  }, [groupId]);
  useEffect(() => {
    let alive = true;
    fetchWishlist(groupId).then((list) => {
      if (!alive) return;
      if (list) setItems(list);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [groupId]);
  return { items, setItems, failed, reload };
}

export async function fetchWishlistEntry(itemId: string): Promise<WishlistEntry | null> {
  const { data } = await supabase().from("wishlist_items").select(SELECT).eq("id", itemId).maybeSingle();
  return data ? (await withScores([data as unknown as Row]))[0] : null;
}

/** The latest recommendation of a film in this group, even once it has been chosen. */
export async function fetchRecommendationFor(groupId: string, titleId: string): Promise<WishlistEntry | null> {
  const { data } = await supabase()
    .from("wishlist_items")
    .select(SELECT)
    .eq("group_id", groupId)
    .eq("title_id", titleId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? (await withScores([data as unknown as Row]))[0] : null;
}

/** Is this TMDB film already recommended in the group? (7.7, duplicate) */
export async function findOnWishlist(groupId: string, tmdbId: number): Promise<WishlistEntry | null> {
  const { data } = await supabase()
    .from("wishlist_items")
    .select(SELECT.replace("title:titles(", "title:titles!inner("))
    .eq("group_id", groupId)
    .is("removed_at", null)
    .eq("title.tmdb_id", tmdbId)
    .maybeSingle();
  return data ? (await withScores([data as unknown as Row]))[0] : null;
}

/**
 * Put a TMDB film in the catalogue (server side, so the TMDB key never reaches the browser)
 * and measure its cover for the spine colour and logo tone.
 */
export async function ensureTitle(details: MovieDetails) {
  const art = details.textlessPosterPath ?? details.posterPath;
  const [res, spine, band] = await Promise.all([
    fetch("/api/titles", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ tmdbId: details.tmdbId }),
    }),
    art ? sampleImage(tmdbImage(art, "w92")!) : Promise.resolve(null),
    details.textlessPosterPath ? sampleImage(tmdbImage(details.textlessPosterPath, "w92")!, "bottom") : Promise.resolve(null),
  ]);
  if (!res.ok) throw new Error("title");
  const { titleId } = (await res.json()) as { titleId: string };
  return { titleId, spine: spine?.hex ?? null, tone: toneFor(band) };
}
