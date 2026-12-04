"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { tmdbImage } from "@/lib/tmdb/image";
import type { CastMember, MovieDetails, Provider, WhereToWatch as Where } from "@/lib/tmdb/types";
import { TmdbImg } from "./poster";

/** The official trailer in an overlay, with sound (7.7). Escape or the backdrop closes it. */
export function TrailerOverlay({ trailer, onClose }: { trailer: { key: string; name: string } | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!trailer) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trailer, onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {trailer ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={trailer.name}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <div className="relative w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="tap absolute -top-12 right-0 rounded-full px-4 font-hand text-2xl font-semibold text-chalk hover:text-sun"
            >
              Close
            </button>
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                title={trailer.name}
                src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="size-full"
              />
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

function ProviderChip({ p }: { p: Provider }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border-2 border-text/70 bg-raised py-1 pl-1 pr-3 text-sm font-semibold text-[#1b1514]">
      {p.logoPath ? (
        // eslint-disable-next-line @next/next/no-img-element -- provider logo from TMDB
        <img src={tmdbImage(p.logoPath, "w92")!} alt="" className="size-6 rounded-md" />
      ) : (
        <span aria-hidden className="flex size-6 items-center justify-center rounded-md bg-black/10 text-[0.65rem] font-semibold">
          {p.name.slice(0, 1)}
        </span>
      )}
      {p.name}
    </span>
  );
}

/** Stream, Rent and Buy rows for the member's country, credited to JustWatch (8.18). */
export function WhereToWatch({ where, countryName }: { where: Where; countryName: string }) {
  const rows: [string, Provider[]][] = [
    ["Stream", where.stream],
    ["Rent", where.rent],
    ["Buy", where.buy],
  ];
  const any = rows.some(([, list]) => list.length > 0);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="where-to-watch">
      <h3 id="where-to-watch" className="font-display text-2xl uppercase leading-none">
        Where to watch in {countryName}
      </h3>
      {any ? (
        <dl className="flex flex-col gap-2">
          {rows
            .filter(([, list]) => list.length)
            .map(([label, list]) => (
              <div key={label} className="flex flex-wrap items-center gap-2">
                <dt className="w-16 font-heavy text-xs uppercase text-muted">{label}</dt>
                {list.slice(0, 6).map((p) => (
                  <dd key={p.id}>
                    <ProviderChip p={p} />
                  </dd>
                ))}
              </div>
            ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">Not streaming in {countryName} right now.</p>
      )}
      <p className="text-sm text-muted">
        Streaming data from{" "}
        {where.link ? (
          <a href={where.link} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-text">
            JustWatch
          </a>
        ) : (
          "JustWatch"
        )}
        .
      </p>
    </section>
  );
}

/** Top cast as round photos with names and roles, scrolling sideways (7.7). */
export function CastRow({ cast, max = 8 }: { cast: CastMember[]; max?: number }) {
  if (!cast.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="cast-row">
      <h3 id="cast-row" className="font-display text-2xl uppercase leading-none">
        Cast
      </h3>
      <ul className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
        {cast.slice(0, max).map((c) => (
          <li key={c.id} className="flex w-20 shrink-0 flex-col items-center gap-1.5 text-center">
            <TmdbImg
              path={c.profilePath}
              size="w185"
              alt=""
              className="size-16 rounded-full border-2 border-text/80"
              fallbackTitle={c.name
                .split(" ")
                .map((w) => w[0])
                .slice(0, 2)
                .join("")}
            />
            <span className="text-sm font-semibold leading-tight">{c.name}</span>
            {c.character ? <span className="text-xs leading-tight text-muted">{c.character}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const CREW_LABEL: Record<MovieDetails["keyCrew"][number]["job"], string> = {
  Director: "Directed by",
  Writer: "Written by",
  Cinematography: "Shot by",
  Music: "Music by",
};

export function KeyCrew({ crew }: { crew: MovieDetails["keyCrew"] }) {
  if (!crew.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {crew.map((c) => (
        <div key={c.job} className="contents">
          <dt className="text-muted">{CREW_LABEL[c.job]}</dt>
          <dd>{c.names.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Country name from its code, in the reader's language. */
export function useCountryName(code: string) {
  const [name] = useState(() => {
    try {
      return new Intl.DisplayNames(undefined, { type: "region" }).of(code) ?? code;
    } catch {
      return code;
    }
  });
  return name;
}

export function SampleDataNote({ source }: { source: "tmdb" | "sample" | undefined }) {
  if (source !== "sample") return null;
  return (
    <p className="note -rotate-1 self-start rounded-xl border-2 border-dashed border-current px-3 py-1 text-lg">
      Sample film data: no TMDB key is set on this server, so search covers a handful of films.
    </p>
  );
}
