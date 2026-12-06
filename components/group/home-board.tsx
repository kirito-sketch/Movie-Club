"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import type { WishlistEntry } from "@/lib/wishlist";
import { fetchMine, stars, weekError, type Member, type Mine, type Week } from "@/lib/week";
import { AddTitleSheet } from "@/components/film/add-title-sheet";
import { RecommendationCard } from "@/components/film/recommendation-card";
import { CaseSheet } from "@/components/film/case-sheet";
import { Shelf } from "@/components/film/shelf";
import { RateSheet } from "@/components/week/rate-sheet";
import { Button, Notice } from "@/components/ui";
import { Arrow, Note } from "@/components/ui/hand";
import type { Group, Role } from "./group-context";

/**
 * - choose: it is my turn, every card has Choose this, and a search box chooses any film.
 * - browse: someone else is choosing (or no week is on): recommend, or rate one you have seen.
 *   Admins also get "Choose for <name>" while someone is choosing.
 */
type Mode = "choose" | "browse";

/** Home's recommendations grid (D85). Same cards and data as the Recommend page. */
export function HomeBoard({
  mode,
  group,
  role,
  me,
  country,
  week,
  members,
  items,
  watched,
  onChosen,
  onRecommended,
}: {
  mode: Mode;
  group: Group;
  role: Role;
  me: string;
  country: string;
  week: Week | null;
  members: Map<string, Member>;
  items: WishlistEntry[] | null;
  watched: Set<string>;
  onChosen: (titleId: string) => void;
  onRecommended: (entry: WishlistEntry) => void;
}) {
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ kind: "search"; query: string } | { kind: "recommend" } | null>(null);
  const [rating, setRating] = useState<{ e: WishlistEntry; mine: Mine } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<WishlistEntry | null>(null);

  const admin = role !== "member";
  const choosing = week?.status === "choosing";
  const chooserName = week?.chooser_id ? (members.get(week.chooser_id)?.display_name ?? "the chooser") : "the chooser";
  // Admins can choose on someone else's turn (D78).
  const canChoose = choosing && (mode === "choose" || admin);
  const choosable = (e: WishlistEntry) => group.allow_rewatches || !watched.has(e.title.id);

  async function choose(e: WishlistEntry) {
    if (!week) return;
    const forWhom = mode === "choose" ? "" : ` for ${chooserName}`;
    if (!window.confirm(`Choose ${e.title.title}${forWhom} for week ${week.number}? Everyone sees it straight away.`)) return;
    setBusy(e.title.id);
    setError(null);
    const { error: err } = await supabase().rpc("choose_film", {
      p_week: week.id,
      p_title: e.title.id,
      p_spine_color: e.gt?.spine_color ?? null,
    });
    setBusy(null);
    if (err) return setError(weekError(err.message));
    onChosen(e.title.id);
  }

  async function rate(e: WishlistEntry) {
    setRating({ e, mine: await fetchMine(group.id, e.title.id, me) });
  }

  const empty = items && items.length === 0;

  return (
    <section className="flex flex-col gap-6" aria-labelledby="board-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="board-title" className="font-display text-3xl uppercase leading-none">
            Recommendations
          </h2>
          {mode === "choose" ? (
            <Note tilt={-2} className="flex items-center gap-1 text-2xl">
              <Arrow dir="down" className="w-7" /> choose this week&rsquo;s film
            </Note>
          ) : choosing ? (
            <p className="text-muted">{chooserName} chooses from these. Add yours to give them ideas.</p>
          ) : (
            <p className="text-muted">Whoever&rsquo;s turn it is chooses from these.</p>
          )}
        </div>
        <Button variant={mode === "choose" ? "secondary" : "primary"} onClick={() => setSheet({ kind: "recommend" })}>
          Recommend a film
        </Button>
      </div>

      {mode === "choose" ? (
        <form
          role="search"
          className="flex max-w-xl gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            setSheet({ kind: "search", query: query.trim() });
          }}
        >
          <label htmlFor="choose-search" className="sr-only">
            Search for any other film
          </label>
          <input
            id="choose-search"
            type="search"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder="Or search for any other film"
            className="tap min-w-0 flex-1 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised px-4 text-lg text-[#1b1514] shadow-[3px_3px_0_#1b1514] placeholder:text-[#1b1514]/45 focus:outline-none"
          />
          <Button type="submit">Search</Button>
        </form>
      ) : null}

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {!items ? (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 xl:grid-cols-4" aria-label="Loading recommendations">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="aspect-[2/3] animate-pulse rounded-[var(--radius-frame)] bg-text/10" />
          ))}
        </ul>
      ) : empty ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl border-2 border-dashed border-text/50 p-6">
          <p className="font-display text-2xl uppercase">No recommendations yet</p>
          <p className="max-w-md text-muted">
            {mode === "choose"
              ? "Search for any film above, or recommend one first."
              : "Recommend a film you loved, with your stars, or one you want to see."}
          </p>
        </div>
      ) : (
        <>
          {/* Phones flick through a shelf; tap the middle case to open it (D87). */}
          <div className="-mx-5 hidden phone:block">
            <Shelf
              label="Recommendations shelf"
              items={items.map((e) => ({
                key: e.id,
                title: e.title,
                gt: e.gt,
                caption:
                  e.adderScore != null
                    ? `${e.added_by === me ? "You have" : `${e.adder?.display_name ?? "Someone"} has`} seen it ★ ${stars(e.adderScore)}`
                    : `${e.added_by === me ? "You want" : `${e.adder?.display_name ?? "Someone"} wants`} to see it`,
              }))}
              onOpen={(item) => setOpened(items.find((e) => e.id === item.key) ?? null)}
            />
          </div>
          <ul className="grid grid-cols-2 gap-x-5 gap-y-9 phone:hidden sm:grid-cols-3 xl:grid-cols-4">
            {items.map((e) => (
              <RecommendationCard key={e.id} e={e} groupId={group.id} myId={me} watched={watched.has(e.title.id)}>
                {canChoose && choosable(e) ? (
                  <Button
                    variant={mode === "choose" ? "primary" : "secondary"}
                    className="btn-sm"
                    busy={busy === e.title.id}
                    disabled={!!busy}
                    onClick={() => choose(e)}
                  >
                    {mode === "choose" ? "Choose this" : `Choose for ${chooserName}`}
                  </Button>
                ) : null}
                {mode === "browse" ? (
                  <button type="button" className="link text-sm" onClick={() => rate(e)}>
                    Seen it? Rate it
                  </button>
                ) : null}
              </RecommendationCard>
            ))}
          </ul>
        </>
      )}

      {opened ? (
        <CaseSheet e={opened} groupId={group.id} me={me} country={country} watched={watched.has(opened.title.id)} onClose={() => setOpened(null)}>
          {canChoose && choosable(opened) ? (
            <Button
              variant="primary"
              className="btn-sm"
              busy={busy === opened.title.id}
              disabled={!!busy}
              onClick={async () => {
                const e = opened;
                setOpened(null);
                await choose(e);
              }}
            >
              {mode === "choose" ? "Choose this" : `Choose for ${chooserName}`}
            </Button>
          ) : null}
          {mode === "browse" ? (
            <button
              type="button"
              className="link text-sm"
              onClick={() => {
                const e = opened;
                setOpened(null);
                rate(e);
              }}
            >
              Seen it? Rate it
            </button>
          ) : null}
        </CaseSheet>
      ) : null}

      {sheet ? (
        <AddTitleSheet
          groupId={group.id}
          country={country}
          myProfileId={me}
          initialQuery={sheet.kind === "search" ? sheet.query : ""}
          title={sheet.kind === "search" ? "Choose any film" : "Recommend a film"}
          onClose={() => setSheet(null)}
          onAdded={(entry) => {
            const searching = sheet.kind === "search";
            setSheet(null);
            onRecommended(entry);
            // A film found by search joins the Recommendations, then is chosen (D61).
            if (searching) choose(entry);
          }}
        />
      ) : null}

      {rating ? (
        <RateSheet
          groupId={group.id}
          titleId={rating.e.title.id}
          title={rating.e.title.title}
          mine={rating.mine}
          onClose={() => setRating(null)}
          onDone={() => setRating(null)}
        />
      ) : null}
    </section>
  );
}

/** While a film is on: the next few recommendations on a shelf, to keep ideas coming (D85). */
export function UpNextShelf({ groupId, me, items }: { groupId: string; me: string; items: WishlistEntry[] | null }) {
  if (!items) return null;
  return (
    <section className="flex flex-col gap-4" aria-labelledby="up-next">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="up-next" className="font-display text-3xl uppercase leading-none">
          Up next: recommendations
        </h2>
        <Link href={`/g/${groupId}/wishlist`} className="link text-sm">
          {items.length ? `All ${items.length}` : "Recommend a film"}
        </Link>
      </div>
      {items.length ? (
        <ul className="-mx-5 flex gap-5 overflow-x-auto px-5 pb-3 sm:mx-0 sm:px-0 [&>li]:w-36 [&>li]:shrink-0 sm:[&>li]:w-40">
          {items.slice(0, 12).map((e) => (
            <RecommendationCard key={e.id} e={e} groupId={groupId} myId={me} compact />
          ))}
        </ul>
      ) : (
        <p className="text-muted">Nothing recommended yet. Recommend one for next week&rsquo;s chooser.</p>
      )}
    </section>
  );
}
