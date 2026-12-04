"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { fetchWishlist, type WishlistEntry } from "@/lib/wishlist";
import { fetchGroupWatched, weekError, type Pick, type Week } from "@/lib/week";
import { AddTitleSheet } from "@/components/film/add-title-sheet";
import { BookCover } from "@/components/film/poster";
import { Button, Notice, Splash } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";

/**
 * Pick a film for the week (7.5, 8.3): from the Wishlist or a new search, with a pitch.
 * Your pick stays sealed until the shortlist reveal (Large groups excepted).
 */
export function PickSheet({
  week,
  myPick,
  myId,
  country,
  allowRewatches,
  initialTitleId,
  onClose,
  onDone,
}: {
  week: Week;
  myPick: Pick | null;
  myId: string;
  country: string;
  allowRewatches: boolean;
  initialTitleId?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [items, setItems] = useState<WishlistEntry[] | null>(null);
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(initialTitleId ?? myPick?.title_id ?? null);
  const [pitch, setPitch] = useState(!initialTitleId || initialTitleId === myPick?.title_id ? (myPick?.pitch ?? "") : "");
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
  // Your own Wishlist pitch for a film is a good start for your pick's pitch.
  function choose(e: WishlistEntry) {
    setChosen(e.title.id);
    if (!pitch && e.pitch && e.added_by === myId) setPitch(e.pitch);
  }

  const pickable = (items ?? []).filter((e) => allowRewatches || !watched.has(e.title.id));

  async function save() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc("make_pick", {
      p_week: week.id,
      p_title: chosen,
      p_pitch: pitch.trim() || null,
      p_spine_color: chosenEntry?.gt?.spine_color ?? null,
    });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone();
  }

  async function withdraw() {
    setBusy(true);
    const { error: err } = await supabase().rpc("withdraw_pick", { p_week: week.id });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone();
  }

  const sealed = week.pick_mode !== "nominate";

  return (
    <>
      <Sheet
        title={week.pick_mode === "nominate" ? "Nominate a film" : myPick ? "Change your pick" : "Your pick"}
        onClose={onClose}
        wide
        paper="var(--color-sun)"
        footer={
          <>
            <Button variant="primary" onClick={save} busy={busy} disabled={!chosen}>
              {myPick ? "Save my pick" : week.pick_mode === "nominate" ? "Nominate it" : "Pick it"}
            </Button>
            {myPick ? (
              <Button variant="ghost" onClick={withdraw} disabled={busy}>
                Take my pick back
              </Button>
            ) : null}
            {error ? <Notice tone="danger">{error}</Notice> : null}
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <Note tilt={-2} className="text-2xl">
            {sealed ? "sealed! nobody sees it until picks close" : "everyone sees nominations, so they can upvote"}
          </Note>

          <label className="flex flex-col gap-1.5">
            <span className="label">Your pitch (optional)</span>
            <textarea
              value={pitch}
              onChange={(e) => setPitch(e.target.value.slice(0, 140))}
              rows={2}
              maxLength={140}
              placeholder="Why this one, this week?"
              className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-4 py-3 font-hand text-2xl text-[#1b1514] placeholder:text-[#1b1514]/45 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none"
            />
            <span className="self-end text-sm text-muted" aria-live="polite">
              {140 - pitch.length} left
            </span>
          </label>

          <div className="flex items-center justify-between gap-3">
            <h3 className="font-heavy text-xl uppercase">From the Wishlist</h3>
            <Button className="btn-sm" onClick={() => setSearching(true)}>
              Search for another film
            </Button>
          </div>

          {!items ? (
            <Splash />
          ) : pickable.length === 0 ? (
            <p className="text-muted">The Wishlist is empty. Search for a film instead.</p>
          ) : (
            <ul role="radiogroup" aria-label="Films on the Wishlist" className="grid grid-cols-3 gap-4 sm:grid-cols-4">
              {pickable.map((e) => {
                const on = chosen === e.title.id;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => choose(e)}
                      className={`flex w-full flex-col gap-1.5 rounded-xl p-1.5 text-left transition ${on ? "bg-[#1b1514] text-chalk shadow-[4px_4px_0_var(--color-marker)]" : "hover:-translate-y-0.5"}`}
                    >
                      <BookCover title={e.title} groupTitle={e.gt} size="w185" />
                      <span className="line-clamp-2 text-sm font-bold leading-tight">
                        {on ? "✓ " : ""}
                        {e.title.title}
                      </span>
                      {e.me_toos.length ? <span className="text-xs opacity-75">{e.me_toos.length} Me too</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {chosen && !chosenEntry && items ? (
            <p className="font-semibold">A film from your search is chosen. Pick it to confirm.</p>
          ) : null}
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
          onMeToo={() => {}}
        />
      ) : null}
    </>
  );
}
