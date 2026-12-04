import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { Screen } from "@/components/ui";

export const metadata: Metadata = { title: "About and credits" };

/** Credits required by TMDB and JustWatch (PRD 8.18). The TMDB logo is added with film data. */
export default function Page() {
  return (
    <Screen>
      <Link href="/" className="link self-start">
        Back to {APP_NAME}
      </Link>
      <h1 className="font-display text-5xl uppercase leading-[0.95]">About and credits</h1>
      <p className="font-serif text-xl">
        {APP_NAME} is a private place for small groups of film lovers. Recommend films, take turns to choose one each
        week, watch it when you can, then rate it and talk about it properly. Every group is private and invisible to
        every other group.
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="label">Film data</h2>
        <p className="text-muted">
          This product uses the TMDB API but is not endorsed or certified by TMDB. Film details, posters and cast come
          from{" "}
          <a className="link" href="https://www.themoviedb.org/">
            The Movie Database (TMDB)
          </a>
          .
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="label">Where to watch</h2>
        <p className="text-muted">
          Streaming availability is provided by{" "}
          <a className="link" href="https://www.justwatch.com/">
            JustWatch
          </a>
          .
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="label">Typefaces</h2>
        <p className="text-muted">
          Permanent Marker, Caveat, Archivo Black, Bricolage Grotesque, Newsreader and Grenze Gotisch, from Google Fonts.
        </p>
      </section>
    </Screen>
  );
}
