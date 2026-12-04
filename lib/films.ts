// Film rows as the app reads them from Supabase.

export type TitleRow = {
  id: string;
  tmdb_id: number | null;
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
};

export type GroupTitleRow = {
  group_id: string;
  title_id: string;
  recommended_by: string | null;
  cover_source: "tmdb_poster" | "tmdb_backdrop" | "upload";
  cover_path: string | null;
  logo_source: "tmdb_logo" | "house" | "none";
  logo_path: string | null;
  house_style: 1 | 2 | 3 | 4;
  logo_position: "top" | "centre" | "bottom";
  logo_tone: "auto" | "light" | "dark";
  spine_color: string | null;
  changed_by: string | null;
  changed_at: string | null;
};

export const TITLE_COLUMNS =
  "id, tmdb_id, title, original_title, year, runtime, director, genres, overview, poster_path, backdrop_path, logo_path, textless_poster_path, tmdb_rating, certification_by_country, streaming_by_country";

export const GROUP_TITLE_COLUMNS =
  "group_id, title_id, recommended_by, cover_source, cover_path, logo_source, logo_path, house_style, logo_position, logo_tone, spine_color, changed_by, changed_at";

export type CoverLayers = {
  /** TMDB path of the cover art and how to crop it */
  art: string | null;
  artKind: "poster" | "backdrop";
  /** What sits on top: a TMDB logo, the title typeset, or nothing */
  logo: { kind: "image"; path: string } | { kind: "house"; style: 1 | 2 | 3 | 4 } | null;
  position: GroupTitleRow["logo_position"];
  tone: GroupTitleRow["logo_tone"];
};

/**
 * What a group's book cover shows (PRD 14). Default: the text-free poster with the title logo
 * on it; if TMDB has no text-free poster, the main poster on its own, since it already carries
 * the title (D40). Any explicit choice in the cover chooser wins.
 */
export function coverLayers(title: TitleRow, gt: GroupTitleRow | null): CoverLayers {
  const position = gt?.logo_position ?? "bottom";
  const tone = gt?.logo_tone ?? "auto";
  const isDefault = !gt || (gt.changed_by === null && gt.cover_path === null && gt.cover_source === "tmdb_poster");

  if (isDefault) {
    if (title.textless_poster_path) {
      return {
        art: title.textless_poster_path,
        artKind: "poster",
        logo: title.logo_path ? { kind: "image", path: title.logo_path } : { kind: "house", style: gt?.house_style ?? 1 },
        position,
        tone,
      };
    }
    return { art: title.poster_path, artKind: "poster", logo: title.poster_path ? null : { kind: "house", style: 1 }, position, tone };
  }

  const art =
    gt!.cover_source === "tmdb_backdrop" ? (gt!.cover_path ?? title.backdrop_path) : (gt!.cover_path ?? title.poster_path);
  const logoPath = gt!.logo_path ?? title.logo_path;
  const logo: CoverLayers["logo"] =
    gt!.logo_source === "none"
      ? null
      : gt!.logo_source === "house" || !logoPath
        ? { kind: "house", style: gt!.house_style }
        : { kind: "image", path: logoPath };
  return { art, artKind: gt!.cover_source === "tmdb_backdrop" ? "backdrop" : "poster", logo, position, tone };
}

export function runtimeText(min: number | null | undefined): string | null {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m ? `${m}m` : ""}`.trim() : `${m}m`;
}
