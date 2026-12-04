"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion } from "motion/react";
import { supabase } from "@/lib/supabase/browser";
import { runtimeText } from "@/lib/films";
import type { MovieDetails, MovieResult, SearchResponse, SearchResult } from "@/lib/tmdb/types";
import { ensureTitle, fetchWishlistEntry, findOnWishlist, type WishlistEntry } from "@/lib/wishlist";
import { rateFilm, stars, weekError } from "@/lib/week";
import { StarInput } from "@/components/week/stars";
import { Button, Notice, Spinner } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { CastRow, KeyCrew, SampleDataNote, TrailerOverlay, useCountryName, WhereToWatch } from "./film-bits";
import { TmdbImg } from "./poster";

const WHY_MAX = 280;
const THOUGHTS_MAX = 5000;

const box =
  "resize-none rounded-2xl border-2 border-text/70 bg-raised px-4 py-3 text-text placeholder:text-faint focus:border-text focus:outline-none";

/** "I've seen it" or "I want to see it": the first thing anyone says about a film (D77). */
function SeenChoice({ seen, onChange }: { seen: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="Have you seen it?" className="grid grid-cols-2 gap-2">
      {[
        { v: true, label: "I've seen it" },
        { v: false, label: "I want to see it" },
      ].map((o) => (
        <button
          key={o.label}
          type="button"
          role="radio"
          aria-checked={seen === o.v}
          onClick={() => onChange(o.v)}
          className={`btn ${seen === o.v ? "btn-on" : ""}`}
        >
          {seen === o.v ? <span aria-hidden>✓</span> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Stars and "my thoughts", for someone who has seen the film. */
function SeenFields({
  score,
  setScore,
  thoughts,
  setThoughts,
}: {
  score: number | null;
  setScore: (v: number | null) => void;
  thoughts: string;
  setThoughts: (v: string) => void;
}) {
  return (
    <>
      <div className="flex flex-col items-start gap-1">
        <span className="label">Your stars</span>
        <StarInput value={score} onChange={setScore} label="Your rating, in half stars" half size={40} />
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="label">My thoughts (optional, spoilers are fine)</span>
        <textarea
          value={thoughts}
          maxLength={THOUGHTS_MAX}
          rows={3}
          onChange={(e) => setThoughts(e.target.value)}
          placeholder="What stayed with you?"
          className={`${box} font-serif text-lg`}
        />
        <span className="text-sm text-muted">Only people who have watched it can read this.</span>
      </label>
    </>
  );
}

type SearchState =
  | { status: "idle" }
  | { status: "loading"; query: string }
  | { status: "done"; query: string; data: SearchResponse }
  | { status: "down"; query: string };

/** Search as you type: 2 characters, 250 ms after the last keystroke (7.7 step 1). */
function useSearch(query: string) {
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState({ status: "loading", query: q });
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return setState({ status: "down", query: q });
        setState({ status: "done", query: q, data: (await res.json()) as SearchResponse });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState({ status: "down", query: q });
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return q.length < 2 ? ({ status: "idle" } as const) : state;
}

function ResultRow({
  r,
  active,
  id,
  onOpen,
  onHover,
}: {
  r: MovieResult;
  active: boolean;
  id: string;
  onOpen: () => void;
  onHover: () => void;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onClick={onOpen}
      onMouseMove={onHover}
      className={`flex cursor-pointer items-center gap-4 rounded-2xl px-3 py-2 ${active ? "bg-sun" : ""}`}
    >
      <motion.span layoutId={`poster-${r.tmdbId}`} className="block w-11 shrink-0">
        <TmdbImg path={r.posterPath} size="w92" alt="" className="aspect-[2/3] w-11 rounded-md shadow-[2px_3px_0_rgb(0_0_0/0.25)]" fallbackTitle={r.title.slice(0, 1)} />
      </motion.span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-lg font-semibold leading-tight">{r.title}</span>
        <span className="truncate text-sm text-muted">
          {[r.year, r.director].filter(Boolean).join(" · ") || " "}
        </span>
      </span>
    </li>
  );
}

function SkeletonRows() {
  return (
    <ul aria-hidden className="flex flex-col gap-1 px-3">
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="flex items-center gap-4 py-2">
          <span className="aspect-[2/3] w-11 animate-pulse rounded bg-text/10 motion-reduce:animate-none" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-4 w-1/2 animate-pulse rounded bg-text/10 motion-reduce:animate-none" />
            <span className="h-3 w-1/3 animate-pulse rounded bg-text/10 motion-reduce:animate-none" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function SearchStep({
  query,
  setQuery,
  active,
  setActive,
  onOpen,
}: {
  query: string;
  setQuery: (q: string) => void;
  active: number;
  setActive: (i: number) => void;
  onOpen: (r: MovieResult) => void;
}) {
  const state = useSearch(query);
  const listId = useId();
  const results = state.status === "done" ? state.data.results : [];
  const movies = results.filter((r): r is MovieResult => r.kind === "movie");
  const person = results[0]?.kind === "person" ? results[0] : null;
  const current = Math.min(active, Math.max(0, movies.length - 1));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b-2 border-text/80 px-5 pb-4">
        <label htmlFor={`${listId}-q`} className="sr-only">
          Search for a film
        </label>
        <input
          id={`${listId}-q`}
          autoFocus
          role="combobox"
          aria-expanded={movies.length > 0}
          aria-controls={listId}
          aria-activedescendant={movies.length ? `${listId}-${current}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search for a film or a director"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive(Math.min(current + 1, movies.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive(Math.max(current - 1, 0));
            } else if (e.key === "Enter" && movies[current]) {
              e.preventDefault();
              onOpen(movies[current]);
            }
          }}
          className="tap w-full rounded-2xl border-2 border-text bg-raised px-4 text-xl text-text shadow-[3px_3px_0_rgb(0_0_0/0.2)] placeholder:text-faint focus:outline-none"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-3" aria-live="polite">
        {state.status === "idle" ? (
          <p className="note px-5 py-6 text-2xl">Type at least 2 letters.</p>
        ) : state.status === "loading" ? (
          <SkeletonRows />
        ) : state.status === "down" ? (
          <p className="note px-5 py-6 text-2xl">Search is down, try again soon.</p>
        ) : movies.length === 0 && state.data.source === "sample" ? (
          <p className="note px-5 py-6 text-2xl">
            Film search isn&rsquo;t connected yet, so only 8 sample films can be found. Whoever runs this app needs to add a
            TMDB key (TMDB_API_KEY) to the server.
          </p>
        ) : movies.length === 0 ? (
          <p className="note px-5 py-6 text-2xl">
            Nothing found for &lsquo;{state.query}&rsquo;. Check the spelling or try the original title.
          </p>
        ) : (
          <>
            {person ? (
              <div className="flex items-center gap-3 px-5 pb-2 pt-1">
                <TmdbImg path={person.profilePath} size="w185" alt="" className="size-10 rounded-full" fallbackTitle={person.name.slice(0, 1)} />
                <span className="text-sm">
                  <span className="text-lg font-semibold">{person.name}</span>
                  <span className="text-muted"> · films</span>
                </span>
              </div>
            ) : null}
            <ul id={listId} role="listbox" aria-label="Films" className="flex flex-col px-2">
              {movies.map((r, i) => (
                <ResultRow
                  key={r.tmdbId}
                  r={r}
                  id={`${listId}-${i}`}
                  active={i === current}
                  onHover={() => setActive(i)}
                  onOpen={() => onOpen(r)}
                />
              ))}
            </ul>
            <div className="px-5 pt-3">
              <SampleDataNote source={state.data.source} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

type Added = { entry: WishlistEntry };

function PreviewStep({
  basic,
  groupId,
  country,
  myProfileId,
  onBack,
  onAdded,
}: {
  basic: MovieResult;
  groupId: string;
  country: string;
  myProfileId: string;
  onBack: () => void;
  onAdded: (a: Added) => void;
}) {
  const countryName = useCountryName(country);
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [existing, setExisting] = useState<WishlistEntry | null | undefined>(undefined);
  const [seen, setSeen] = useState<boolean | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [why, setWhy] = useState("");
  const [thoughts, setThoughts] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trailerOpen, setTrailerOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    // Basics show at once from the search row; cast and streaming fill in as they arrive.
    fetch(`/api/tmdb/movie/${basic.tmdbId}?country=${country}`)
      .then(async (res) => {
        if (!alive) return;
        if (!res.ok) return setDetailsError(res.status === 503 ? "Film details are down, try again soon." : "Could not load this film.");
        setDetails((await res.json()) as MovieDetails);
      })
      .catch(() => alive && setDetailsError("Could not load this film."));
    findOnWishlist(groupId, basic.tmdbId).then((e) => alive && setExisting(e));
    return () => {
      alive = false;
    };
  }, [basic.tmdbId, country, groupId]);

  const year = details?.year ?? basic.year;
  const meta = [year, runtimeText(details?.runtime), ...(details?.genres.slice(0, 3) ?? [])].filter(Boolean).join(" · ");
  const ready = !!details && seen !== null && (!seen || score != null);

  async function add() {
    if (!details || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const t = await ensureTitle(details);
      const { data, error: err } = await supabase().rpc("recommend", {
        p_group: groupId,
        p_title: t.titleId,
        p_why: why.trim() || null,
        p_score: seen ? score : null,
        p_thoughts: seen ? thoughts.trim() || null : null,
        p_spine_color: t.spine,
        p_logo_tone: t.tone,
      });
      if (err) throw err;
      const result = data as { status: "ok" | "duplicate"; item_id: string };
      const entry = await fetchWishlistEntry(result.item_id);
      if (!entry) throw new Error("entry");
      if (result.status === "duplicate") {
        // Someone beat you to it: your stars still saved.
        setExisting(entry);
        if (seen) setSaved(`Your ${stars(score)} stars are saved.`);
        setBusy(false);
        return;
      }
      onAdded({ entry });
    } catch (e) {
      setError(weekError((e as { message?: string }).message));
      setBusy(false);
    }
  }

  /** Already recommended by someone else: add your own stars to it. */
  async function rateExisting() {
    if (!existing || score == null) return;
    setBusy(true);
    setError(null);
    const { error: err } = await rateFilm(groupId, existing.title.id, score, thoughts.trim() || null);
    setBusy(false);
    if (err) return setError(weekError(err.message));
    setSaved(`Your ${stars(score)} stars are saved. The group can see them.`);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="relative">
        <div className="relative aspect-[16/8] w-full overflow-hidden bg-raised sm:aspect-[16/7]">
          {details?.backdropPath ? (
            <TmdbImg path={details.backdropPath} size="w780" alt="" className="absolute inset-0 size-full" eager />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--paper)] via-[var(--paper)]/30 to-transparent" />
        </div>
        <button
          type="button"
          onClick={onBack}
          className="tap absolute left-3 top-3 rounded-full bg-black/60 px-4 text-sm text-chalk backdrop-blur hover:bg-black/75"
        >
          ← Results
        </button>
        <div className="relative -mt-24 flex items-end gap-4 px-5 sm:-mt-28">
          <motion.span layoutId={`poster-${basic.tmdbId}`} className="block w-28 shrink-0 sm:w-32">
            <TmdbImg
              path={basic.posterPath}
              size="w342"
              alt={`${basic.title} poster`}
              className="aspect-[2/3] w-full rounded-[var(--radius-frame)] shadow-[0_12px_30px_-10px_rgba(0,0,0,0.9)]"
              fallbackTitle={basic.title}
              eager
            />
          </motion.span>
          <div className="flex min-w-0 flex-col gap-1 pb-1">
            <h2 className="font-display text-4xl uppercase leading-[0.92] [overflow-wrap:anywhere] [text-wrap:balance]">{details?.title ?? basic.title}</h2>
            {details?.originalTitle ? <p className="font-serif text-sm italic text-muted">{details.originalTitle}</p> : null}
            <p className="text-sm text-muted">{meta}</p>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {details?.certification ? (
                <span className="rounded-md border-2 border-text px-1.5 font-heavy text-xs" title={`Age rating in ${countryName}`}>
                  {details.certification}
                </span>
              ) : null}
              {details?.tmdbRating ? <span className="text-muted">TMDB {details.tmdbRating.toFixed(1)}</span> : null}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6 px-5 py-6">
        {detailsError ? <Notice tone="danger">{detailsError}</Notice> : null}
        {details?.trailer ? (
          <div>
            <Button onClick={() => setTrailerOpen(true)}>
              <span aria-hidden>▶</span> Play trailer
            </Button>
          </div>
        ) : null}
        {details ? (
          <>
            <KeyCrew crew={details.keyCrew} />
            <CastRow cast={details.cast} />
            <WhereToWatch where={details.whereToWatch} countryName={countryName} />
            {details.overview ? <p className="font-serif text-lg leading-relaxed">{details.overview}</p> : null}
            <SampleDataNote source={details.source} />
          </>
        ) : !detailsError ? (
          <div className="flex items-center gap-3 text-sm text-muted">
            <Spinner /> Loading cast and where to watch
          </div>
        ) : null}
      </div>

      <div className="sticky bottom-0 flex flex-col gap-3 border-t-2 border-text/80 bg-[var(--paper)] px-5 py-4">
        {existing === undefined ? (
          <div className="h-11" />
        ) : existing ? (
          <>
            <p>
              Already recommended by <b>{existing.added_by === myProfileId ? "you" : (existing.adder?.display_name ?? "a former member")}</b>
              {existing.adderScore != null ? `, who gave it ${stars(existing.adderScore)} stars` : ""}.
            </p>
            {existing.added_by !== myProfileId && !saved ? (
              <>
                <p className="note text-2xl">Seen it too? Add your stars.</p>
                <SeenFields score={score} setScore={setScore} thoughts={thoughts} setThoughts={setThoughts} />
                <Button variant="primary" busy={busy} disabled={score == null} onClick={rateExisting}>
                  Save my stars
                </Button>
              </>
            ) : null}
            {saved ? <Note tilt={-2} className="text-2xl">{saved}</Note> : null}
          </>
        ) : (
          <>
            <p className="note text-2xl">Have you seen it?</p>
            <SeenChoice seen={seen} onChange={setSeen} />
            {seen ? <SeenFields score={score} setScore={setScore} thoughts={thoughts} setThoughts={setThoughts} /> : null}
            {seen !== null ? (
              <label className="flex flex-col gap-1.5">
                <span className="label">{seen ? "Why watch it (no spoilers)" : "Why you want to see it"} (optional)</span>
                <textarea
                  value={why}
                  maxLength={WHY_MAX}
                  rows={2}
                  onChange={(e) => setWhy(e.target.value)}
                  placeholder={seen ? "Go in knowing nothing." : "Everyone keeps telling me to."}
                  className={`${box} font-hand text-2xl font-semibold`}
                />
                <span className="self-end text-sm text-muted">
                  {why.length}/{WHY_MAX}
                </span>
              </label>
            ) : null}
            <Button variant="primary" busy={busy} disabled={!ready} onClick={add}>
              Recommend it
            </Button>
          </>
        )}
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>

      <TrailerOverlay trailer={trailerOpen ? (details?.trailer ?? null) : null} onClose={() => setTrailerOpen(false)} />
    </div>
  );
}

/** Recommend a film: search, preview, say whether you have seen it (PRD 7.7, D77). */
export function AddTitleSheet({
  groupId,
  country,
  myProfileId,
  onClose,
  onAdded,
  initialQuery = "",
  title = "Recommend a film",
}: {
  groupId: string;
  country: string;
  myProfileId: string;
  onClose: () => void;
  onAdded: (entry: WishlistEntry) => void;
  /** Start searching for this straight away (from a search box on Home). */
  initialQuery?: string;
  title?: string;
}) {
  const [picked, setPicked] = useState<MovieResult | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [active, setActive] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"][role="dialog"] iframe')) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const open = useCallback((r: SearchResult) => r.kind === "movie" && setPicked(r), []);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-6" onClick={onClose}>
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        className="paper flex h-[100dvh] w-full flex-col overflow-hidden sm:page sm:h-[min(52rem,92dvh)] sm:max-w-2xl sm:rounded-[var(--radius-page)]"
        style={{ ["--paper" as string]: "var(--color-cream)" }}
      >
        <header className="flex items-center justify-between px-5 pb-3 pt-4">
          <h2 className="font-display text-3xl uppercase leading-none">{title}</h2>
          <button type="button" onClick={onClose} className="tap rounded-full px-3 font-hand text-2xl font-semibold text-muted hover:text-text">
            Close
          </button>
        </header>
        {picked ? (
          <PreviewStep
            key={picked.tmdbId}
            basic={picked}
            groupId={groupId}
            country={country}
            myProfileId={myProfileId}
            onBack={() => setPicked(null)}
            onAdded={({ entry }) => onAdded(entry)}
          />
        ) : (
          <SearchStep query={query} setQuery={setQuery} active={active} setActive={setActive} onOpen={open} />
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
