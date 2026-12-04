"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { CRAFTS, weekError, type CraftKey, type Crafts, type MyRating, type Week } from "@/lib/week";
import { Button, Notice } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";
import { StarInput } from "./stars";

/**
 * Rate (7.10, 8.7, 8.8): half stars, an optional review and six optional craft ratings.
 * Sealed until the reveal; after it, a change shows as "changed my mind" (8.12).
 */
export function RateSheet({
  week,
  title,
  mine,
  onClose,
  onDone,
}: {
  week: Week;
  title: string;
  mine: MyRating;
  onClose: () => void;
  onDone: (revealed: boolean) => void;
}) {
  const [score, setScore] = useState<number | null>(mine.score);
  const [review, setReview] = useState(mine.review?.body ?? "");
  const [crafts, setCrafts] = useState<Crafts>(mine.review?.crafts ?? {});
  const [showCrafts, setShowCrafts] = useState(Object.values(mine.review?.crafts ?? {}).some((v) => v != null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revealed = week.status === "revealed";

  async function save() {
    if (score == null) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc("rate_title", {
      p_week: week.id,
      p_score: score,
      p_review: review.trim() || null,
      p_crafts: Object.fromEntries(Object.entries(crafts).filter(([, v]) => v != null)),
    });
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone(revealed);
  }

  return (
    <Sheet
      title={mine.score != null ? "Your rating" : `Rate ${title}`}
      onClose={onClose}
      paper="var(--color-lime)"
      footer={
        <>
          <Button variant="primary" onClick={save} busy={busy} disabled={score == null}>
            {mine.score != null ? "Save" : "Seal my rating"}
          </Button>
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <Note tilt={-2} className="text-2xl">
          {revealed
            ? mine.score != null
              ? "changing it now shows as changed my mind"
              : "the group has revealed: yours joins the average"
            : "sealed until the reveal. you can change it until then"}
        </Note>
        <div className="flex flex-col items-start gap-2">
          <span className="label" id="score-label">
            Stars
          </span>
          <StarInput value={score} onChange={setScore} label="Your rating, in half stars" half size={52} game />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="label">Review (optional)</span>
          <textarea
            value={review}
            onChange={(e) => setReview(e.target.value.slice(0, 5000))}
            rows={5}
            placeholder="What stayed with you?"
            className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-4 py-3 font-serif text-lg text-[#1b1514] placeholder:text-[#1b1514]/45 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none"
          />
          {review.length > 4500 ? <span className="self-end text-sm text-muted">{5000 - review.length} left</span> : null}
        </label>

        {showCrafts ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="label mb-2">Craft (optional, tap a star again to clear)</legend>
            {CRAFTS.map((c) => (
              <div key={c.key} className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-line pb-2">
                <span className="font-semibold">{c.label}</span>
                <StarInput
                  value={crafts[c.key as CraftKey] ?? null}
                  onChange={(v) => setCrafts((x) => ({ ...x, [c.key]: v }))}
                  label={c.label}
                  size={28}
                  clearable
                />
              </div>
            ))}
          </fieldset>
        ) : (
          <button type="button" className="link self-start" onClick={() => setShowCrafts(true)}>
            Rate the craft too (direction, writing, music...)
          </button>
        )}
      </div>
    </Sheet>
  );
}
