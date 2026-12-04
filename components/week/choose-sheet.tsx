"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { fetchWishlist, type WishlistEntry } from "@/lib/wishlist";
import { fetchGroupWatched, stars, weekError, type Week } from "@/lib/week";
import { AddTitleSheet } from "@/components/film/add-title-sheet";
import { BookCover } from "@/components/film/poster";
import { Button, Notice, Splash } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";

/**
 * Choose this week's film (D78): from the group's Recommendations or any film you search
 * for. Whoever's turn it is chooses; an admin can choose for them. Everyone sees it at once.
 */
export function ChooseSheet({
  week,
  myId,
  country,
  allowRewatches,
  forName,
  initialTitleId,
  onClose,
  onDone,
}: {
  week: Week;
  myId: string;
  country: string;
  allowRewatches: boolean;
  /** Set when an admin is choosing on someone else's turn. */
  forName?: string | null;
  initialTitleId?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [items, setItems] = useState<WishlistEntry[] | null>(null);
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(initialTitleId ?? null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchWishlist(week.group_id), fetchGroupWatched(week.group_id)]).then(([list, w]) => {
      setItems(list ?? []);
      setWatched(w);
    });
  }, [week.group_id]);

  const chosenEntry = useMemo(() => items?.find((e) => e.title.id === chosen) ?? null, [items, chosen]);
  const choosable = (items ?? []).filter((e) => allowRewatches || !watched.has(e.title.id));
  const who = (e: WishlistEntry) => (e.added_by === myId ? "you" : (e.adder?.display_name ?? "a former member"));

  async function save() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc("choose_film", {
      p_week: week.id,
      p_title: chosen,
      p_spine_color: chosenEntry?.gt?.spine_color ?? null,
    });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone();
  }

  return (
    <>
      <Sheet
        title={forName ? `Choose for ${forName}` : "Choose this week's film"}
        onClose={onClose}
        wide
        paper="var(--color-sun)"
        footer={
          <>
            <Button variant="primary" onClick={save} busy={busy} disabled={!chosen}>
              {chosenEntry ? `Choose ${chosenEntry.title.title}` : "Choose it"}
            </Button>
            {error ? <Notice tone="danger">{error}</Notice> : null}
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <Note tilt={-2} className="text-2xl">
            everyone sees it as soon as you choose
          </Note>

          <div className="flex items-center justify-between gap-3">
            <h3 className="font-heavy text-xl uppercase">Recommendations</h3>
            <Button className="btn-sm" onClick={() => setSearching(true)}>
              Search for another film
            </Button>
          </div>

          {!items ? (
            <Splash />
          ) : choosable.length === 0 ? (
            <p className="text-muted">
              {(items ?? []).length > 0
                ? "The group has watched everything recommended so far. Search for a film instead."
                : "Nothing recommended yet. Search for a film instead."}
            </p>
          ) : (
            <ul role="radiogroup" aria-label="Recommended films" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {choosable.map((e) => {
                const on = chosen === e.title.id;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setChosen(e.title.id)}
                      className={`flex w-full flex-col gap-1.5 rounded-xl p-1.5 text-left transition ${on ? "bg-[#1b1514] text-chalk shadow-[4px_4px_0_var(--color-marker)]" : "hover:-translate-y-0.5"}`}
                    >
                      <BookCover title={e.title} groupTitle={e.gt} size="w185" />
                      <span className="line-clamp-2 text-sm font-bold leading-tight">
                        {on ? "✓ " : ""}
                        {e.title.title}
                      </span>
                      <span className="text-xs opacity-80">
                        {e.adderScore != null ? `${who(e)}: ★ ${stars(e.adderScore)}` : `${who(e)} wants to see it`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Sheet>
      {searching ? (
        <AddTitleSheet
          groupId={week.group_id}
          country={country}
          myProfileId={myId}
          onClose={() => setSearching(false)}
          onAdded={(entry) => {
            setItems((l) => [entry, ...(l ?? []).filter((x) => x.id !== entry.id)]);
            setChosen(entry.title.id);
            setSearching(false);
          }}
        />
      ) : null}
    </>
  );
}
