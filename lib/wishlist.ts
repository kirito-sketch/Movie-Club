"use client";

import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";

export type WishlistEntry = {
  id: string;
  created_at: string;
  pitch: string | null;
  lost_votes: number;
  added_by: string | null;
  adder: { display_name: string } | null;
  title: TitleRow;
  gt: GroupTitleRow | null;
  me_toos: { profile_id: string }[];
};

const SELECT = `id, created_at, pitch, lost_votes, added_by,
  adder:profiles!wishlist_items_added_by_fkey(display_name),
  title:titles(${TITLE_COLUMNS}),
  gt:group_titles(${GROUP_TITLE_COLUMNS}),
  me_toos(profile_id)`;

export async function fetchWishlist(groupId: string): Promise<WishlistEntry[] | null> {
  const { data, error } = await supabase()
    .from("wishlist_items")
    .select(SELECT)
    .eq("group_id", groupId)
    .is("removed_at", null)
    .order("created_at", { ascending: false });
  if (error) return null;
  return data as unknown as WishlistEntry[];
}

export async function fetchWishlistEntry(itemId: string): Promise<WishlistEntry | null> {
  const { data } = await supabase().from("wishlist_items").select(SELECT).eq("id", itemId).maybeSingle();
  return (data as unknown as WishlistEntry) ?? null;
}

/** Is this TMDB film already on the group's Wishlist? (7.7, duplicate) */
export async function findOnWishlist(groupId: string, tmdbId: number): Promise<WishlistEntry | null> {
  const { data } = await supabase()
    .from("wishlist_items")
    .select(SELECT.replace("title:titles(", "title:titles!inner("))
    .eq("group_id", groupId)
    .is("removed_at", null)
    .eq("title.tmdb_id", tmdbId)
    .maybeSingle();
  return (data as unknown as WishlistEntry) ?? null;
}

export async function setMeToo(itemId: string, on: boolean): Promise<number | null> {
  const { data, error } = await supabase().rpc("set_me_too", { p_item: itemId, p_on: on });
  return error ? null : (data as number);
}
