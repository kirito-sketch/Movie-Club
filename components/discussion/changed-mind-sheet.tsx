"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { discussionError, fetchUncreditedChange } from "@/lib/discussion";
import { fetchMyRating, stars, type MyRating, type Week } from "@/lib/week";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { StarInput, StarRow } from "@/components/week/stars";

type Loaded = { mine: MyRating; change: { id: string; from_score: number; to_score: number } | null };

/**
 * "This changed my mind" (8.12): move your rating, then the take or reply that did it gets
 * the credit and its author a persuasion point. A change already made can be credited too.
 */
export function ChangedMindSheet({
  week,
  me,
  target,
  authorName,
  onClose,
  onDone,
}: {
  week: Week;
  me: string;
  target: { take?: string; reply?: string };
  authorName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [s, setS] = useState<Loaded | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([fetchMyRating(week.id, week.winner_title_id!, me), fetchUncreditedChange(week.id, me)]).then(([mine, change]) => {
      if (!alive) return;
      setS({ mine, change });
      setScore(mine.score);
    });
    return () => {
      alive = false;
    };
  }, [week.id, week.winner_title_id, me]);

  async function credit() {
    const { error: e } = await supabase().rpc("credit_mind_change", {
      p_week: week.id,
      p_take: target.take ?? null,
      p_reply: target.reply ?? null,
    });
    if (e) throw new Error(e.message);
  }

  async function save(changeFirst: boolean) {
    if (!s) return;
    setBusy(true);
    setError(null);
    try {
      if (changeFirst) {
        // Keep the review and craft ratings as they are: rate_title saves them all together.
        const crafts = s.mine.review?.crafts ?? {};
        const { error: e } = await supabase().rpc("rate_title", {
          p_week: week.id,
          p_score: score,
          p_review: s.mine.review?.body ?? null,
          p_crafts: Object.fromEntries(Object.entries(crafts).filter(([, v]) => v != null)),
        });
        if (e) throw new Error(e.message);
      }
      await credit();
      onDone();
    } catch (e) {
      setError(discussionError((e as Error).message));
      setBusy(false);
    }
  }

  const changed = s && score != null && s.mine.score != null && Number(score) !== Number(s.mine.score);

  return (
    <Sheet
      title="Changed my mind"
      onClose={onClose}
      paper="var(--color-lime)"
      footer={
        s ? (
          <>
            <Button variant="primary" busy={busy} disabled={!changed} onClick={() => save(true)}>
              Save and credit {authorName}
            </Button>
            {s.change ? (
              <Button busy={busy} onClick={() => save(false)}>
                Credit my change from {stars(s.change.from_score)} to {stars(s.change.to_score)}
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      {s ? (
        <div className="flex flex-col gap-5">
          <p className="text-lg">
            Did this change how you feel about the film? Move your rating and <b>{authorName}</b> gets a persuasion point.
          </p>
          {s.mine.score != null ? (
            <div className="flex items-center gap-3">
              <span className="label">You have it at</span>
              <StarRow value={s.mine.score} size={20} />
              <b>{stars(s.mine.score)}</b>
            </div>
          ) : null}
          <StarInput value={score} onChange={setScore} label="Your rating now" half size={44} />
          {changed ? (
            <Note tilt={-2} className="text-2xl">
              {stars(s.mine.score)} to {stars(score)} stars
            </Note>
          ) : null}
          <p className="text-sm text-muted">Your original sealed rating stays in the reveal record; the new one counts from now on.</p>
          {error ? (
            <p role="alert" className="font-semibold text-[var(--color-marker)]">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}
