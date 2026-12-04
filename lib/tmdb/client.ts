import "server-only";
import { cacheLife } from "next/cache";
import { sampleMovie, sampleSearch } from "./fixtures";
import { rankSearch, type RawMovie, type RawSearch } from "./normalize";
import type { DataSource, SearchResponse } from "./types";

// The browser never calls TMDB: these run only in server routes, with the key from the
// environment (8.18). TMDB's "API Read Access Token" goes in a Bearer header.

const API = "https://api.themoviedb.org/3";

export class TmdbDown extends Error {}
export class TmdbNotFound extends Error {}

export function tmdbSource(): DataSource {
  return process.env.TMDB_API_KEY?.trim() ? "tmdb" : "sample";
}

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  // Either key TMDB offers works: the long "API Read Access Token" as a Bearer header, or the
  // short 32-character "API Key" as a query parameter (easy to paste by mistake).
  const key = (process.env.TMDB_API_KEY ?? "").trim();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (/^[0-9a-f]{32}$/i.test(key)) url.searchParams.set("api_key", key);
  else headers.Authorization = `Bearer ${key}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new TmdbDown("TMDB did not answer");
  }
  if (res.status === 404) throw new TmdbNotFound();
  if (!res.ok) throw new TmdbDown(`TMDB answered ${res.status}`);
  return (await res.json()) as T;
}

// Cached for 24 hours: search results and the whole title response (8.18). A failed call
// throws, and errors are not cached.
async function searchRaw(query: string): Promise<RawSearch> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 86400, expire: 2 * 86400 });
  return get<RawSearch>("/search/multi", { query, include_adult: "false", language: "en-US", page: "1" });
}

async function movieRaw(id: number): Promise<RawMovie> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 86400, expire: 2 * 86400 });
  return get<RawMovie>(`/movie/${id}`, {
    language: "en-US",
    append_to_response: "credits,videos,release_dates,watch/providers,images",
    // Posters in other languages too, for choosing a cover (14).
    include_image_language: "en,null,hi,ta,te,ml,ja,ko,fr,es,de,it",
  });
}

export async function getMovieRaw(id: number): Promise<RawMovie> {
  if (tmdbSource() === "sample") {
    const m = sampleMovie(id);
    if (!m) throw new TmdbNotFound();
    return m;
  }
  return movieRaw(id);
}

/** Search with directors filled in for the top results (7.7 step 1). */
export async function searchMovies(query: string): Promise<SearchResponse> {
  const source = tmdbSource();
  const raw = source === "sample" ? sampleSearch(query) : await searchRaw(query);
  const results = rankSearch(raw, query);
  const top = results.filter((r) => r.kind === "movie").slice(0, 8);
  await Promise.all(
    top.map(async (r) => {
      try {
        const m = await getMovieRaw(r.tmdbId);
        const directors = (m.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => c.name);
        if (r.kind === "movie") r.director = directors.slice(0, 2).join(" and ") || null;
      } catch {
        // A missing director never blocks search.
      }
    }),
  );
  return { results, source };
}
