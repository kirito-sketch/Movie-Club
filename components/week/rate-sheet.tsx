"use client";

import { useState } from "react";
import { rateFilm, weekError, type Mine } from "@/lib/week";
import { Button, Notice } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";
import { StarInput } from "./stars";

/**
 * Rate a film (D79): half stars and, if you like, your thoughts. Nothing is sealed: the group
 * sees your stars straight away, and your thoughts once they have watched it too. Rating
 * also marks it watched. Change it any time; a new score counts as changing your mind.
 */
export function RateSheet({
  groupId,
  titleId,
  title,
  mine,
  onClose,
  onDone,
}: {
  groupId: string;
  titleId: string;
  title: string;
  mine: Mine;
  onClose: () => void;
  onDone: () => void;
}) {
  const [score, setScore] = useState<number | null>(mine.score);
  const [thoughts, setThoughts] = useState(mine.thoughts ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (score == null) return;
    setBusy(true);
    setError(null);
    // An emptied box clears your thoughts; one you never filled leaves nothing to clear.
    const { error: err } = await rateFilm(groupId, titleId, score, thoughts.trim() || (mine.thoughts ? "" : null));
    setBusy(false);
    if (err) return setError(weekError(err.message));
    onDone();
  }

  return (
    <Sheet
      title={mine.score != null ? "Your rating" : `Rate ${title}`}
      onClose={onClose}
      paper="var(--color-lime)"
      footer={
        <>
          <Button variant="primary" onClick={save} busy={busy} disabled={score == null}>
            {mine.score != null ? "Save" : "Rate it"}
          </Button>
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <Note tilt={-2} className="text-2xl">
          {mine.score != null ? "changed your mind? the group sees the new one" : "the group sees your stars straight away"}
        </Note>
        <div className="flex flex-col items-start gap-2">
          <span className="label" id="score-label">
            Stars
          </span>
          <StarInput value={score} onChange={setScore} label="Your rating, in half stars" half size={52} game />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="label">My thoughts (optional, spoilers are fine)</span>
          <textarea
            value={thoughts}
            onChange={(e) => setThoughts(e.target.value.slice(0, 5000))}
            rows={5}
            placeholder="What stayed with you?"
            className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-4 py-3 font-serif text-lg text-[#1b1514] placeholder:text-[#1b1514]/45 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none"
          />
          <span className="text-sm text-muted">Only people who have watched it can read your thoughts.</span>
          {thoughts.length > 4500 ? <span className="self-end text-sm text-muted">{5000 - thoughts.length} left</span> : null}
        </label>
      </div>
    </Sheet>
  );
}
