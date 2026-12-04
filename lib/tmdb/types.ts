// Shapes the app works with. TMDB's raw responses are turned into these in normalize.ts.

export type DataSource = "tmdb" | "sample";

export type MovieResult = {
  kind: "movie";
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  director: string | null;
  popularity: number;
};

export type PersonResult = {
  kind: "person";
  tmdbId: number;
  name: string;
  profilePath: string | null;
  department: string | null;
};

export type SearchResult = MovieResult | PersonResult;

export type SearchResponse = { results: SearchResult[]; source: DataSource };

export type CastMember = { id: number; name: string; character: string | null; profilePath: string | null };
export type CrewMember = { id: number; name: string; job: string; department: string; profilePath: string | null };

export type Provider = { id: number; name: string; logoPath: string | null };

export type WhereToWatch = {
  country: string;
  link: string | null;
  stream: Provider[];
  rent: Provider[];
  buy: Provider[];
};

export type ImageOption = { path: string; lang: string | null; width: number; height: number };

export type MovieDetails = {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  releaseDate: string | null;
  runtime: number | null;
  genres: string[];
  overview: string | null;
  tagline: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  logoPath: string | null;
  textlessPosterPath: string | null;
  tmdbRating: number | null;
  certification: string | null;
  director: string | null;
  keyCrew: { job: "Director" | "Writer" | "Cinematography" | "Music"; names: string[] }[];
  cast: CastMember[];
  crew: CrewMember[];
  trailer: { key: string; name: string } | null;
  whereToWatch: WhereToWatch;
  images: { posters: ImageOption[]; backdrops: ImageOption[]; logos: ImageOption[] };
  source: DataSource;
};

/** What the server stores in `titles` when a film is added (8.18). */
export type CatalogueRow = {
  tmdb_id: number;
  media_type: "movie";
  title: string;
  original_title: string | null;
  year: number | null;
  runtime: number | null;
  director: string | null;
  genres: string[];
  overview: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  logo_path: string | null;
  textless_poster_path: string | null;
  tmdb_rating: number | null;
  certification_by_country: Record<string, string>;
  streaming_by_country: Record<string, { id: number; name: string }[]>;
  tmdb_synced_at: string;
};
