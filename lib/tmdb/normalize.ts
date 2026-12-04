// Pure functions that turn TMDB responses into the app's shapes. No network, no secrets:
// unit-tested in tests/tmdb.test.ts.

import type {
  CatalogueRow,
  DataSource,
  ImageOption,
  MovieDetails,
  MovieResult,
  Provider,
  SearchResult,
} from "./types";

// --- Raw TMDB shapes (only the fields we read) ---------------------------------------------

export type RawMultiItem = {
  id: number;
  media_type: "movie" | "tv" | "person";
  title?: string;
  original_title?: string;
  name?: string;
  release_date?: string;
  poster_path?: string | null;
  profile_path?: string | null;
  popularity?: number;
  known_for_department?: string;
  known_for?: RawMultiItem[];
  adult?: boolean;
};

export type RawSearch = { results: RawMultiItem[] };

type RawImage = { file_path: string; iso_639_1: string | null; width: number; height: number; vote_average?: number };
type RawProvider = { provider_id: number; provider_name: string; logo_path: string | null; display_priority?: number };
type RawCountryProviders = { link?: string; flatrate?: RawProvider[]; rent?: RawProvider[]; buy?: RawProvider[]; free?: RawProvider[]; ads?: RawProvider[] };

export type RawMovie = {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  runtime?: number | null;
  genres?: { id: number; name: string }[];
  overview?: string;
  tagline?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  credits?: {
    cast?: { id: number; name: string; character?: string; profile_path?: string | null; order?: number }[];
    crew?: { id: number; name: string; job: string; department: string; profile_path?: string | null }[];
  };
  videos?: { results?: { key: string; name: string; site: string; type: string; official?: boolean; published_at?: string; iso_639_1?: string }[] };
  release_dates?: { results?: { iso_3166_1: string; release_dates: { certification: string; type: number }[] }[] };
  "watch/providers"?: { results?: Record<string, RawCountryProviders> };
  images?: { posters?: RawImage[]; backdrops?: RawImage[]; logos?: RawImage[] };
};

// --- Search ------------------------------------------------------------------------------------

/** Lower case, no accents, no punctuation: "Amélie!" and "amelie" match. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function yearOf(date: string | undefined | null): number | null {
  const y = date ? Number(date.slice(0, 4)) : NaN;
  return Number.isFinite(y) && y > 1800 ? y : null;
}

function movieFrom(item: RawMultiItem): MovieResult {
  return {
    kind: "movie",
    tmdbId: item.id,
    title: item.title ?? item.name ?? "",
    year: yearOf(item.release_date),
    posterPath: item.poster_path ?? null,
    director: null,
    popularity: item.popularity ?? 0,
  };
}

/**
 * Rank a multi-search for the MVP (movies only, plus people as a way in). PRD 7.7 step 1:
 * exact title matches first, then popularity. A person who is the best match comes first,
 * followed by their best-known films.
 */
export function rankSearch(raw: RawSearch, query: string, limit = 20): SearchResult[] {
  const q = fold(query);
  const items = raw.results.filter((r) => !r.adult);
  const movies = items.filter((r) => r.media_type === "movie" && (r.title ?? "").length > 0).map(movieFrom);
  const people = items.filter((r) => r.media_type === "person");

  const exact = (m: MovieResult) => (fold(m.title) === q ? 1 : 0);
  movies.sort((a, b) => exact(b) - exact(a) || b.popularity - a.popularity);

  const out: SearchResult[] = [];
  const topPerson = people[0];
  // A person leads only when TMDB ranked them first and no film title matches exactly.
  const personLeads =
    topPerson && items[0]?.media_type === "person" && !movies.some((m) => exact(m) === 1);
  const seen = new Set<number>();
  if (personLeads) {
    out.push({
      kind: "person",
      tmdbId: topPerson.id,
      name: topPerson.name ?? "",
      profilePath: topPerson.profile_path ?? null,
      department: topPerson.known_for_department ?? null,
    });
    const known = (topPerson.known_for ?? [])
      .filter((k) => k.media_type === "movie" && !k.adult)
      .map(movieFrom)
      .sort((a, b) => b.popularity - a.popularity);
    for (const m of known) {
      if (!seen.has(m.tmdbId)) {
        seen.add(m.tmdbId);
        out.push(m);
      }
    }
  }
  for (const m of movies) {
    if (!seen.has(m.tmdbId)) {
      seen.add(m.tmdbId);
      out.push(m);
    }
  }
  return out.slice(0, limit);
}

// --- Details -----------------------------------------------------------------------------------

const KEY_JOBS: { job: MovieDetails["keyCrew"][number]["job"]; match: string[] }[] = [
  { job: "Director", match: ["Director"] },
  { job: "Writer", match: ["Screenplay", "Writer", "Story", "Novel", "Author"] },
  { job: "Cinematography", match: ["Director of Photography", "Cinematography"] },
  { job: "Music", match: ["Original Music Composer", "Music", "Composer"] },
];

export function keyCrew(crew: NonNullable<RawMovie["credits"]>["crew"] = []): MovieDetails["keyCrew"] {
  return KEY_JOBS.map(({ job, match }) => {
    const names: string[] = [];
    for (const m of match) {
      for (const c of crew) if (c.job === m && !names.includes(c.name)) names.push(c.name);
    }
    return { job, names: names.slice(0, 3) };
  }).filter((k) => k.names.length > 0);
}

/** The official YouTube trailer: official before fan uploads, English first, then newest. */
export function pickTrailer(videos: RawMovie["videos"]): MovieDetails["trailer"] {
  const list = (videos?.results ?? []).filter((v) => v.site === "YouTube" && /^[A-Za-z0-9_-]{6,20}$/.test(v.key));
  const score = (v: (typeof list)[number]) =>
    (v.type === "Trailer" ? 100 : v.type === "Teaser" ? 50 : 0) + (v.official ? 20 : 0) + (v.iso_639_1 === "en" ? 5 : 0);
  const best = [...list].sort(
    (a, b) => score(b) - score(a) || (b.published_at ?? "").localeCompare(a.published_at ?? ""),
  )[0];
  return best && score(best) >= 50 ? { key: best.key, name: best.name } : null;
}

/** Age certificate for a country, preferring the theatrical release (type 3). */
export function certificationFor(raw: RawMovie, country: string): string | null {
  const entry = raw.release_dates?.results?.find((r) => r.iso_3166_1 === country);
  if (!entry) return null;
  const withCert = entry.release_dates.filter((d) => d.certification.trim());
  const theatrical = withCert.find((d) => d.type === 3);
  return (theatrical ?? withCert[0])?.certification.trim() ?? null;
}

function providers(list: RawProvider[] | undefined): Provider[] {
  return [...(list ?? [])]
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path }));
}

function images(list: RawImage[] | undefined, max: number): ImageOption[] {
  return [...(list ?? [])]
    .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))
    .slice(0, max)
    .map((i) => ({ path: i.file_path, lang: i.iso_639_1, width: i.width, height: i.height }));
}

/** English logo first, then a language-free one, then any. */
export function bestLogo(raw: RawMovie): string | null {
  const logos = raw.images?.logos ?? [];
  return (
    logos.find((l) => l.iso_639_1 === "en")?.file_path ??
    logos.find((l) => l.iso_639_1 === null)?.file_path ??
    logos[0]?.file_path ??
    null
  );
}

export function normalizeMovie(raw: RawMovie, country: string, source: DataSource): MovieDetails {
  const crewRaw = raw.credits?.crew ?? [];
  const where = raw["watch/providers"]?.results?.[country];
  const directors = crewRaw.filter((c) => c.job === "Director").map((c) => c.name);
  return {
    tmdbId: raw.id,
    title: raw.title,
    originalTitle: raw.original_title && raw.original_title !== raw.title ? raw.original_title : null,
    year: yearOf(raw.release_date),
    releaseDate: raw.release_date || null,
    runtime: raw.runtime || null,
    genres: (raw.genres ?? []).map((g) => g.name),
    overview: raw.overview || null,
    tagline: raw.tagline || null,
    posterPath: raw.poster_path ?? null,
    backdropPath: raw.backdrop_path ?? null,
    logoPath: bestLogo(raw),
    textlessPosterPath: (raw.images?.posters ?? []).find((p) => p.iso_639_1 === null)?.file_path ?? null,
    tmdbRating: raw.vote_count && raw.vote_count >= 10 && raw.vote_average ? Math.round(raw.vote_average * 10) / 10 : null,
    certification: certificationFor(raw, country),
    director: directors.length ? directors.slice(0, 2).join(" and ") : null,
    keyCrew: keyCrew(crewRaw),
    cast: [...(raw.credits?.cast ?? [])]
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 20)
      .map((c) => ({ id: c.id, name: c.name, character: c.character || null, profilePath: c.profile_path ?? null })),
    crew: crewRaw
      .slice(0, 60)
      .map((c) => ({ id: c.id, name: c.name, job: c.job, department: c.department, profilePath: c.profile_path ?? null })),
    trailer: pickTrailer(raw.videos),
    whereToWatch: {
      country,
      link: where?.link ?? null,
      stream: providers([...(where?.flatrate ?? []), ...(where?.free ?? []), ...(where?.ads ?? [])]),
      rent: providers(where?.rent),
      buy: providers(where?.buy),
    },
    images: {
      posters: images(raw.images?.posters, 30),
      backdrops: images(raw.images?.backdrops, 20),
      logos: images(raw.images?.logos, 12),
    },
    source,
  };
}

/** Core fields saved in the catalogue, so Wishlist and History load without TMDB (8.18). */
export function catalogueRow(raw: RawMovie, now = new Date()): CatalogueRow {
  const certs: Record<string, string> = {};
  for (const r of raw.release_dates?.results ?? []) {
    const c = certificationFor(raw, r.iso_3166_1);
    if (c) certs[r.iso_3166_1] = c;
  }
  const streaming: CatalogueRow["streaming_by_country"] = {};
  for (const [country, p] of Object.entries(raw["watch/providers"]?.results ?? {})) {
    const list = providers(p.flatrate).map(({ id, name }) => ({ id, name }));
    if (list.length) streaming[country] = list;
  }
  const n = normalizeMovie(raw, "IN", "tmdb");
  return {
    tmdb_id: raw.id,
    media_type: "movie",
    title: n.title,
    original_title: n.originalTitle,
    year: n.year,
    runtime: n.runtime,
    director: n.director,
    genres: n.genres,
    overview: n.overview,
    poster_path: n.posterPath,
    backdrop_path: n.backdropPath,
    logo_path: n.logoPath,
    textless_poster_path: n.textlessPosterPath,
    tmdb_rating: n.tmdbRating,
    certification_by_country: certs,
    streaming_by_country: streaming,
    tmdb_synced_at: now.toISOString(),
  };
}
