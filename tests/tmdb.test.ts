import { describe, expect, it } from "vitest";
import { sampleMovie, sampleSearch } from "@/lib/tmdb/fixtures";
import {
  catalogueRow,
  certificationFor,
  fold,
  keyCrew,
  normalizeMovie,
  pickTrailer,
  rankSearch,
  type RawSearch,
} from "@/lib/tmdb/normalize";

describe("rankSearch", () => {
  const raw: RawSearch = {
    results: [
      { id: 1, media_type: "movie", title: "Avengers: Endgame", popularity: 200, release_date: "2019-04-24" },
      { id: 2, media_type: "movie", title: "The Avengers", popularity: 150, release_date: "2012-04-25" },
      { id: 3, media_type: "movie", title: "Avengers", popularity: 5 },
      { id: 4, media_type: "tv", name: "Avengers Assemble", popularity: 300 },
      { id: 5, media_type: "movie", title: "Adult film", popularity: 999, adult: true },
    ],
  };

  it("puts exact title matches first, then popularity, and leaves out shows and adult titles", () => {
    expect(rankSearch(raw, "avengers").map((r) => r.tmdbId)).toEqual([3, 1, 2]);
  });

  it("matches without accents or punctuation", () => {
    expect(fold("Amélie!")).toBe(fold("amelie"));
  });

  it("shows a person first, then their films", () => {
    const r = rankSearch(sampleSearch("nolan"), "nolan");
    expect(r[0]).toMatchObject({ kind: "person", name: "Christopher Nolan" });
    expect(r.slice(1).map((m) => (m.kind === "movie" ? m.title : ""))).toEqual(["Interstellar", "The Dark Knight", "Inception"]);
  });

  it("a film title that matches exactly beats a person", () => {
    const r = rankSearch(
      {
        results: [
          { id: 9, media_type: "person", name: "Heat Person", known_for: [] },
          { id: 10, media_type: "movie", title: "Heat", popularity: 1 },
        ],
      },
      "heat",
    );
    expect(r[0]).toMatchObject({ kind: "movie", tmdbId: 10 });
  });
});

describe("film details", () => {
  const raw = sampleMovie(155)!;

  it("picks the official YouTube trailer over teasers and other sites", () => {
    expect(
      pickTrailer({
        results: [
          { key: "teaser12345", name: "Teaser", site: "YouTube", type: "Teaser", official: true },
          { key: "vimeo123456", name: "Trailer", site: "Vimeo", type: "Trailer", official: true },
          { key: "fan12345678", name: "Fan trailer", site: "YouTube", type: "Trailer", official: false },
          { key: "real1234567", name: "Official trailer", site: "YouTube", type: "Trailer", official: true },
        ],
      }),
    ).toEqual({ key: "real1234567", name: "Official trailer" });
    expect(pickTrailer({ results: [{ key: "clip1234567", name: "Clip", site: "YouTube", type: "Clip" }] })).toBeNull();
  });

  it("uses the member's country for the age certificate, preferring the theatrical release", () => {
    expect(certificationFor(raw, "IN")).toBe("UA");
    expect(certificationFor(raw, "US")).toBe("PG-13");
    expect(certificationFor(raw, "FR")).toBeNull();
    expect(
      certificationFor(
        { id: 1, title: "x", release_dates: { results: [{ iso_3166_1: "GB", release_dates: [{ certification: "15", type: 4 }, { certification: "12A", type: 3 }] }] } },
        "GB",
      ),
    ).toBe("12A");
  });

  it("builds the key crew line", () => {
    expect(keyCrew(raw.credits?.crew)).toEqual([
      { job: "Director", names: ["Christopher Nolan"] },
      { job: "Writer", names: ["Jonathan Nolan", "Christopher Nolan"] },
      { job: "Cinematography", names: ["Wally Pfister"] },
      { job: "Music", names: ["Hans Zimmer"] },
    ]);
  });

  it("shows where to watch for the country asked, with nothing for other countries", () => {
    expect(normalizeMovie(raw, "IN", "sample").whereToWatch.stream.map((p) => p.name)).toEqual(["Netflix"]);
    expect(normalizeMovie(raw, "JP", "sample").whereToWatch.stream).toEqual([]);
  });

  it("stores only core fields and paths in the catalogue", () => {
    const row = catalogueRow(raw, new Date("2026-12-04T00:00:00Z"));
    expect(row).toMatchObject({
      tmdb_id: 155,
      title: "The Dark Knight",
      year: 2008,
      runtime: 152,
      director: "Christopher Nolan",
      poster_path: "/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
      certification_by_country: { US: "PG-13", IN: "UA" },
      streaming_by_country: { IN: [{ id: 8, name: "Netflix" }], US: [{ id: 1899, name: "Max" }] },
    });
  });
});
