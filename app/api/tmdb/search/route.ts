import type { NextRequest } from "next/server";
import { searchMovies, TmdbDown } from "@/lib/tmdb/client";

// Film data is public, so responses are cached at the edge for a day (8.18).
const CACHE = "public, max-age=300, s-maxage=86400, stale-while-revalidate=3600";

/** Search as you type (7.7 step 1). Queries under 2 characters return nothing. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ results: [], source: "tmdb" });
  try {
    return Response.json(await searchMovies(q), { headers: { "Cache-Control": CACHE } });
  } catch (e) {
    if (e instanceof TmdbDown) return Response.json({ error: "tmdb_down" }, { status: 503 });
    throw e;
  }
}
