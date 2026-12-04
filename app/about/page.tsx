import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "About and credits" };

/** Credits required by TMDB and JustWatch (PRD 8.18). The TMDB logo is added with film data. */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-10">
      <Link href="/" className="label hover:text-text">
        ← {APP_NAME}
      </Link>
      <h1 className="font-serif text-4xl">About and credits</h1>
      <p className="font-serif text-lg text-muted">
        {APP_NAME} is a private place for small groups of film lovers to pick a film each week, rate it in secret, and
        talk about it properly. Every group is private and invisible to every other group.
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="label">Film data</h2>
        <p className="text-muted">
          This product uses the TMDB API but is not endorsed or certified by TMDB. Film details, posters and cast come
          from <a className="text-text underline underline-offset-4" href="https://www.themoviedb.org/">The Movie Database (TMDB)</a>.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="label">Where to watch</h2>
        <p className="text-muted">
          Streaming availability is provided by <a className="text-text underline underline-offset-4" href="https://www.justwatch.com/">JustWatch</a>.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="label">Typefaces</h2>
        <p className="text-muted">DM Sans, Newsreader and Grenze Gotisch, from Google Fonts.</p>
      </section>
    </main>
  );
}
