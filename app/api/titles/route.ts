import { adminClient, requestAuthUid } from "@/lib/supabase/admin";
import { getMovieRaw, TmdbDown, TmdbNotFound } from "@/lib/tmdb/client";
import { catalogueRow } from "@/lib/tmdb/normalize";

const FRESH_MS = 24 * 60 * 60 * 1000;

/**
 * Make sure a TMDB film is in the catalogue and return its id. Only signed-in devices with a
 * profile may call it; the catalogue is written by the server alone (8.18).
 */
export async function POST(request: Request) {
  const authUid = await requestAuthUid(request);
  if (!authUid) return Response.json({ error: "not_signed_in" }, { status: 401 });
  const db = adminClient();
  const { count } = await db.from("profile_sessions").select("auth_uid", { count: "exact", head: true }).eq("auth_uid", authUid);
  if (!count) return Response.json({ error: "no_profile" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { tmdbId?: unknown } | null;
  const tmdbId = Number(body?.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return Response.json({ error: "bad_id" }, { status: 400 });

  const { data: existing } = await db
    .from("titles")
    .select("id, tmdb_synced_at")
    .eq("tmdb_id", tmdbId)
    .eq("media_type", "movie")
    .maybeSingle();
  if (existing && existing.tmdb_synced_at && Date.now() - new Date(existing.tmdb_synced_at).getTime() < FRESH_MS) {
    return Response.json({ titleId: existing.id });
  }

  try {
    const row = catalogueRow(await getMovieRaw(tmdbId));
    const { data, error } = await db.from("titles").upsert(row, { onConflict: "tmdb_id,media_type" }).select("id").single();
    if (error) return Response.json({ error: "server_error" }, { status: 500 });
    return Response.json({ titleId: data.id });
  } catch (e) {
    // TMDB down but the film is already known: the stored copy is good enough.
    if (existing) return Response.json({ titleId: existing.id });
    if (e instanceof TmdbNotFound) return Response.json({ error: "not_found" }, { status: 404 });
    if (e instanceof TmdbDown) return Response.json({ error: "tmdb_down" }, { status: 503 });
    throw e;
  }
}
