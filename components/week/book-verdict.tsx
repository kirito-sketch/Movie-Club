"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import {
  average,
  fetchMindChanges,
  fetchMine,
  fetchProgress,
  fetchThoughts,
  stars,
  useMembers,
  type MindChange,
  type Mine,
  type Progress,
  type Thought,
} from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { Button } from "@/components/ui";
import { Note, Scribble } from "@/components/ui/hand";
import { RateSheet } from "./rate-sheet";
import { StarRow } from "./stars";

type State = { mine: Mine; progress: Progress[]; thoughts: Thought[]; changes: MindChange[] };

/**
 * The Ratings page of a film's book (D79). Stars show to everyone straight away: they are
 * not spoilers. Thoughts can be, so they open once you have watched it. Anyone can rate any
 * film in the group's library, including one they saw long before it was recommended.
 */
export function BookVerdict({ groupId, titleId, title }: { groupId: string; titleId: string; title: string }) {
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members } = useMembers(groupId);
  const [s, setS] = useState<State | null>(null);
  const [rating, setRating] = useState(false);

  const fetchState = useCallback(async (): Promise<State | null> => {
    if (!me) return null;
    const [mine, progress, thoughts, changes] = await Promise.all([
      fetchMine(groupId, titleId, me),
      fetchProgress(groupId, titleId),
      fetchThoughts(groupId, titleId),
      fetchMindChanges(groupId, titleId),
    ]);
    return { mine, progress, thoughts, changes };
  }, [groupId, titleId, me]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);

  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);

  if (!s || !me) return null;
  const who = (id: string) => (id === me ? "You" : (members.get(id)?.display_name ?? "A former member"));
  const rated = s.progress.filter((p) => p.score != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const avg = average(rated.map((p) => p.score));
  const thoughtOf = new Map(s.thoughts.map((t) => [t.profile_id, t]));

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <p className="label">Group average</p>
          <p className="font-display text-8xl leading-[0.85]">{avg != null ? stars(avg) : "?"}</p>
        </div>
        <p className="text-lg">
          {rated.length ? `${rated.length} ${rated.length === 1 ? "rating" : "ratings"}` : "Nobody has rated it yet."}
        </p>
        {s.mine.score != null ? (
          <Button className="btn-sm" onClick={() => setRating(true)}>
            Change my rating
          </Button>
        ) : (
          <Button variant="primary" onClick={() => setRating(true)}>
            {s.mine.watched ? "Rate it" : "Seen it? Rate it"}
          </Button>
        )}
      </section>

      {!s.mine.watched ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl border-2 border-dashed border-text/40 p-6">
          <p className="font-display text-3xl uppercase leading-none">Thoughts open once you have watched it</p>
          <Scribble className="w-40 text-marker" />
          <p className="max-w-md text-lg">
            Everyone&rsquo;s stars are below. What they wrote may have spoilers, so it waits until you have seen it.
          </p>
          <Button
            variant="primary"
            onClick={async () => {
              await supabase().rpc("mark_watched", { p_title: titleId, p_group: groupId });
              await load();
            }}
          >
            Mark watched
          </Button>
        </div>
      ) : null}

      {rated.length ? (
        <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
          {rated.map((p) => {
            const m = members.get(p.profile_id);
            const t = thoughtOf.get(p.profile_id);
            return (
              <li key={p.profile_id} className="flex gap-4 py-5">
                <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={44} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-lg font-extrabold">{who(p.profile_id)}</span>
                    <StarRow value={p.score} size={18} />
                    <span className="font-bold">{stars(p.score)}</span>
                  </div>
                  {t ? <p className="max-w-prose whitespace-pre-line font-serif text-lg leading-relaxed">{t.body}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {s.mine.watched && rated.length === 0 ? <Note tilt={-2} className="text-2xl">be the first to rate it!</Note> : null}

      {s.changes.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-display text-3xl uppercase">Changed my mind</h3>
          <ul>
            {s.changes.map((m) => (
              <li key={`${m.profile_id}-${m.created_at}`} className="note text-2xl">
                {who(m.profile_id)}: {stars(m.from_score)} to {stars(m.to_score)} stars
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {rating ? (
        <RateSheet
          groupId={groupId}
          titleId={titleId}
          title={title}
          mine={s.mine}
          onClose={() => setRating(false)}
          onDone={async () => {
            setRating(false);
            await load();
          }}
        />
      ) : null}
    </div>
  );
}
