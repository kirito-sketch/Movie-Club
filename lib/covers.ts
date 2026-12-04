"use client";

import { resizeImage } from "@/lib/image";
import { supabase } from "@/lib/supabase/browser";

/** Group cover upload: resized to 1600 px WebP, stored in the uploader's own folder. */
export async function uploadGroupCover(file: File): Promise<string> {
  const db = supabase();
  const { data } = await db.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new Error("Not signed in");
  const blob = await resizeImage(file, 1600);
  const path = `${uid}/${crypto.randomUUID()}.webp`;
  const { error } = await db.storage.from("group-covers").upload(path, blob, { contentType: "image/webp" });
  if (error) throw error;
  return path;
}
