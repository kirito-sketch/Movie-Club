import type { NextRequest } from "next/server";
import { getMovieRaw, tmdbSource, TmdbDown, TmdbNotFound } from "@/lib/tmdb/client";
import { normalizeMovie } from "@/lib/tmdb/normalize";
import { DEFAULT_COUNTRY } from "@/lib/config";

const CACHE = "public, max-age=300, s-maxage=86400, stale-while-revalidate=3600";

/** One film with credits, trailer, certificate and where to watch for a country (7.7 step 2). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/tmdb/movie/[id]">) {
  const { id } = await ctx.params;
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return Response.json({ error: "bad_id" }, { status: 400 });
  const c = (request.nextUrl.searchParams.get("country") ?? DEFAULT_COUNTRY).toUpperCase();
  const country = /^[A-Z]{2}$/.test(c) ? c : DEFAULT_COUNTRY;
  try {
    const raw = await getMovieRaw(tmdbId);
    return Response.json(normalizeMovie(raw, country, tmdbSource()), { headers: { "Cache-Control": CACHE } });
  } catch (e) {
    if (e instanceof TmdbNotFound) return Response.json({ error: "not_found" }, { status: 404 });
    if (e instanceof TmdbDown) return Response.json({ error: "tmdb_down" }, { status: 503 });
    throw e;
  }
}
