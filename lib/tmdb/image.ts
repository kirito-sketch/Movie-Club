// TMDB images load straight from TMDB's CDN at the size shown; they are never copied (8.18).
export type ImageSize = "w92" | "w154" | "w185" | "w300" | "w342" | "w500" | "w780" | "w1280" | "original" | "h632";

export function tmdbImage(path: string | null | undefined, size: ImageSize): string | null {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}
