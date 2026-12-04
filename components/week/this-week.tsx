"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, runtimeText, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { fetchRecommendationFor, type WishlistEntry } from "@/lib/wishlist";
import { average, fetchMine, stars, weekError, type Member, type Mine, type Progress, type Week } from "@/lib/week";
import { Avatar } from "@/components/avatar/avatar";
import { BookCover } from "@/components/film/poster";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { Note, Sparkle } from "@/components/ui/hand";
import { RateSheet } from "./rate-sheet";
import { StarRow } from "./stars";

type Film = { title: TitleRow; gt: GroupTitleRow | null; rec: WishlistEntry | null };
type State = { film: Film; mine: Mine };

async function loadFilm(groupId: string, titleId: string): Promise<Film> {
  const db = supabase();
  const [{ data: title }, { data: gt }, rec] = await Promise.all([
    db.from("titles").select(TITLE_COLUMNS).eq("id", titleId).single(),
    db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", groupId).eq("title_id", titleId).maybeSingle(),
    fetchRecommendationFor(groupId, titleId),
  ]);
  return { title: title as TitleRow, gt: (gt as GroupTitleRow) ?? null, rec };
}

/**
 * This week's film on Home (D78, D79): the poster big, who chose it and who recommended it,
 * and your own buttons: Mark watched, then Rate. Nothing is sealed.
 */
export function WatchingHero({
  week,
  me,
  members,
  onChanged,
}: {
  week: Week;
  me: string;
  members: Map<string, Member>;
  onChanged: () => void;
}) {
  const [s, setS] = useState<State | null>(null);
  const [rating, setRating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justWatched, setJustWatched] = useState(false);
  const titleId = week.winner_title_id!;

  const fetchState = useCallback(async (): Promise<State> => {
    const [film, mine] = await Promise.all([loadFilm(week.group_id, titleId), fetchMine(week.group_id, titleId, me)]);
    return { film, mine };
  }, [week.group_id, titleId, me]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);

  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);

  const name = (id: string | null) => (id === me ? "you" : id ? (members.get(id)?.display_name ?? "a former member") : "someone");

  async function act(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc(fn, args);
    setBusy(false);
    if (err) {
      setError(weekError(err.message));
      return false;
    }
    return true;
  }

  async function changed() {
    setRating(false);
    await load();
    onChanged();
  }

  if (!s) return <div className="h-72 animate-pulse rounded-3xl bg-text/5" aria-label="Loading this week's film" />;
  const { film, mine } = s;
  const rec = film.rec;
  const recommender = film.gt?.recommended_by ?? rec?.added_by ?? null;
  const meta = [film.title.year, runtimeText(film.title.runtime)].filter(Boolean).join(" · ");
  const book = `/g/${week.group_id}/t/${film.title.id}`;

  return (
    <section className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8" aria-label="This week's film">
      <Link href={book} className="relative w-44 shrink-0 self-center sm:w-56 sm:self-start">
        <BookCover title={film.title} groupTitle={film.gt} size="w342" className="-rotate-2 shadow-[8px_10px_0_rgb(0_0_0/0.25)]" eager />
        <Sparkle className="absolute -left-4 bottom-6 size-6" />
        <span className="sr-only">Open {film.title.title}</span>
      </Link>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="font-display text-[clamp(2.2rem,6vw,3.8rem)] uppercase leading-[0.9] [overflow-wrap:anywhere]">{film.title.title}</h2>
        {meta ? <p className="text-muted">{meta}</p> : null}
        <p className="text-lg">
          Chosen by <b>{name(week.chosen_by)}</b>
          {week.winner_method === "admin" ? ` for ${name(week.chooser_id)}` : ""}
          {recommender && recommender !== week.chosen_by ? (
            <>
              {" "}
              · recommended by <b>{name(recommender)}</b>
            </>
          ) : null}
          {rec?.adderScore != null ? <> · ★ {stars(rec.adderScore)}</> : null}
        </p>
        {rec?.pitch ? <p className="note text-2xl">&ldquo;{rec.pitch}&rdquo;</p> : null}

        {!mine.watched ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="primary"
              busy={busy}
              onClick={async () => {
                if (await act("mark_watched", { p_title: film.title.id, p_group: week.group_id })) {
                  setJustWatched(true);
                  await changed();
                }
              }}
            >
              Mark watched
            </Button>
            <Button onClick={() => setRating(true)}>Seen it already? Rate it</Button>
            <Note tilt={-3} className="text-2xl">
              no rush, watch it when you can
            </Note>
          </div>
        ) : mine.score == null ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button variant="primary" onClick={() => setRating(true)}>
              Rate it
            </Button>
            <ButtonLink href={`${book}?tab=discussion`}>Open the discussion</ButtonLink>
            {justWatched ? (
              <button
                type="button"
                className="link text-sm text-muted"
                onClick={async () => {
                  if (await act("unmark_watched", { p_title: film.title.id })) {
                    setJustWatched(false);
                    await changed();
                  }
                }}
              >
                Undo Mark watched
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 py-2 font-bold text-[#1b1514]">
              You gave it {stars(mine.score)} ★
            </span>
            <Button className="btn-sm" onClick={() => setRating(true)}>
              Change it
            </Button>
            <ButtonLink href={`${book}?tab=discussion`} variant="primary">
              Open the discussion
            </ButtonLink>
          </div>
        )}
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
      {rating ? (
        <RateSheet
          groupId={week.group_id}
          titleId={film.title.id}
          title={film.title.title}
          mine={mine}
          onClose={() => setRating(false)}
          onDone={changed}
        />
      ) : null}
    </section>
  );
}

/** Stars so far for this week's film, best first. Stars are not spoilers, so everyone sees them. */
export function RatingsSoFar({
  groupId,
  titleId,
  progress,
  members,
  me,
}: {
  groupId: string;
  titleId: string;
  progress: Progress[];
  members: Map<string, Member>;
  me: string;
}) {
  const rated = progress.filter((p) => p.score != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const avg = average(rated.map((p) => p.score));
  return (
    <section className="flex flex-col gap-4" aria-labelledby="ratings-so-far">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-1">
        <h2 id="ratings-so-far" className="font-display text-3xl uppercase leading-none">
          Ratings so far
        </h2>
        {avg != null ? (
          <p className="font-hand text-2xl font-semibold">
            average ★ {stars(avg)} from {rated.length}
          </p>
        ) : null}
      </div>
      {rated.length ? (
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {rated.map((p) => {
            const m = members.get(p.profile_id);
            return (
              <li key={p.profile_id} className="flex items-center gap-3">
                <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={36} />
                <span className="min-w-0 flex-1 truncate font-bold">{p.profile_id === me ? "You" : (m?.display_name ?? "A former member")}</span>
                <StarRow value={p.score} size={16} />
                <span className="w-8 text-right font-bold">{stars(p.score)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted">Nobody has rated it yet. Be the first.</p>
      )}
      <Link href={`/g/${groupId}/t/${titleId}?tab=verdict`} className="link self-start text-sm">
        Everyone&rsquo;s thoughts
      </Link>
    </section>
  );
}
