"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { weekError, type Pick, type Week } from "@/lib/week";
import { BookCover } from "@/components/film/poster";
import { Button, Notice } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";

type Who = (id: string | null) => string;

/**
 * Vote (7.8, 8.5). Ranked: put every other pick in order with Up and Down. Stars: spread
 * exactly 3 stars, none on your own pick. Votes can change until the deadline and are never
 * shown to anyone before close.
 */
export function VoteSheet({
  week,
  picks,
  myId,
  mine,
  who,
  onClose,
  onDone,
}: {
  week: Week;
  picks: Pick[];
  myId: string;
  mine: { pick_id: string; rank: number | null; stars: number | null }[];
  who: Who;
  onClose: () => void;
  onDone: () => void;
}) {
  const own = (p: Pick) => p.profile_id === myId || p.also_picked_by.includes(myId);
  const options = picks.filter((p) => p.shortlisted && !own(p));
  const ownPick = picks.find((p) => p.shortlisted && own(p));

  const [order, setOrder] = useState<string[]>(() => {
    const ranked = [...mine].filter((v) => v.rank).sort((a, b) => a.rank! - b.rank!).map((v) => v.pick_id);
    const rest = options.map((p) => p.id).filter((id) => !ranked.includes(id));
    return [...ranked.filter((id) => options.some((p) => p.id === id)), ...rest];
  });
  const [budget, setBudget] = useState<Record<string, number>>(() =>
    Object.fromEntries(mine.filter((v) => v.stars).map((v) => [v.pick_id, v.stars!])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const used = Object.values(budget).reduce((a, b) => a + b, 0);
  const byId = new Map(options.map((p) => [p.id, p]));

  function move(i: number, d: -1 | 1) {
    setOrder((o) => {
      const n = [...o];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    const ballot = week.vote_mode === "ranked" ? order : Object.fromEntries(Object.entries(budget).filter(([, s]) => s > 0));
    const { error: err } = await supabase().rpc("cast_vote", { p_week: week.id, p_ballot: ballot });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone();
  }

  const ready = week.vote_mode === "ranked" ? order.length === options.length : used === 3;

  return (
    <Sheet
      title={mine.length ? "Change your vote" : "Vote"}
      onClose={onClose}
      wide
      paper="var(--color-blush)"
      footer={
        <>
          <Button variant="primary" onClick={save} busy={busy} disabled={!ready}>
            {mine.length ? "Save my vote" : "Cast my vote"}
          </Button>
          {week.vote_mode === "stars" ? (
            <span className="font-hand text-2xl font-semibold" aria-live="polite">
              {3 - used === 0 ? "all 3 stars used" : `${3 - used} of 3 stars left`}
            </span>
          ) : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Note tilt={-2} className="text-2xl">
          {week.vote_mode === "ranked" ? "best at the top. you can change it until the vote closes" : "spread 3 stars however you like"}
        </Note>
        {week.vote_mode === "ranked" ? (
          <ol className="flex flex-col gap-3" aria-label="Your ranking">
            {order.map((id, i) => {
              const p = byId.get(id)!;
              return (
                <li key={id} className="flex items-center gap-4 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-3 text-[#1b1514] shadow-[4px_4px_0_#1b1514]">
                  <span className="font-display text-4xl leading-none" aria-hidden>
                    {i + 1}
                  </span>
                  <BookCover title={p.title} groupTitle={p.gt} size="w92" className="w-12 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-bold leading-tight">{p.title.title}</span>
                    <span className="text-sm text-muted">{p.profile_id ? `Picked by ${who(p.profile_id)}` : "From the Wishlist"}</span>
                  </span>
                  <span className="flex flex-col gap-1">
                    <button type="button" className="btn btn-sm min-h-9 px-3" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${p.title.title} up`}>
                      ↑
                    </button>
                    <button type="button" className="btn btn-sm min-h-9 px-3" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${p.title.title} down`}>
                      ↓
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <ul className="flex flex-col gap-3">
            {options.map((p) => {
              const s = budget[p.id] ?? 0;
              return (
                <li key={p.id} className="flex items-center gap-4 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-3 text-[#1b1514] shadow-[4px_4px_0_#1b1514]">
                  <BookCover title={p.title} groupTitle={p.gt} size="w92" className="w-12 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-bold leading-tight">{p.title.title}</span>
                    <span className="text-sm text-muted">{p.profile_id ? `Picked by ${who(p.profile_id)}` : "From the Wishlist"}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <button type="button" className="btn btn-sm min-h-9 px-3" disabled={s === 0} onClick={() => setBudget((b) => ({ ...b, [p.id]: s - 1 }))} aria-label={`One star less for ${p.title.title}`}>
                      −
                    </button>
                    <span className="w-14 text-center text-2xl" aria-label={`${s} stars`}>
                      {"★".repeat(s) || "·"}
                    </span>
                    <button type="button" className="btn btn-sm min-h-9 px-3" disabled={used >= 3} onClick={() => setBudget((b) => ({ ...b, [p.id]: s + 1 }))} aria-label={`One more star for ${p.title.title}`}>
                      +
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {ownPick ? (
          <p className="text-muted">
            <span className="font-semibold">{ownPick.title.title}</span> is your own pick, so it is not on your ballot.
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
