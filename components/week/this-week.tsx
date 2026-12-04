"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { fetchRecommendationFor, type WishlistEntry } from "@/lib/wishlist";
import {
  fetchMine,
  fetchProgress,
  stars,
  weekError,
  type Member,
  type Mine,
  type Progress,
  type Week,
} from "@/lib/week";
import type { Group, Role } from "@/components/group/group-context";
import { Avatar } from "@/components/avatar/avatar";
import { BookCover } from "@/components/film/poster";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { Arrow, Note, Sparkle } from "@/components/ui/hand";
import { ChooseSheet } from "./choose-sheet";
import { RateSheet } from "./rate-sheet";

type Film = { title: TitleRow; gt: GroupTitleRow | null; rec: WishlistEntry | null };
type State = { film: Film | null; progress: Progress[]; mine: Mine };

async function loadFilm(groupId: string, titleId: string): Promise<Film> {
  const db = supabase();
  const [{ data: title }, { data: gt }, rec] = await Promise.all([
    db.from("titles").select(TITLE_COLUMNS).eq("id", titleId).single(),
    db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", groupId).eq("title_id", titleId).maybeSingle(),
    fetchRecommendationFor(groupId, titleId),
  ]);
  return { title: title as TitleRow, gt: (gt as GroupTitleRow) ?? null, rec };
}

/** Everyone's face, with a tick once they have watched and their stars once they have rated. */
export function Faces({ list, who, me }: { list: Progress[]; who: (id: string) => Member | undefined; me: string }) {
  if (!list.length) return null;
  const watched = list.filter((p) => p.watched).length;
  return (
    <section className="flex flex-col gap-2" aria-label="Who has watched it">
      <p className="font-hand text-2xl font-semibold">
        {watched} of {list.length} have watched it
      </p>
      <ul className="flex flex-wrap gap-4">
        {list.map((p) => {
          const m = who(p.profile_id);
          return (
            <li key={p.profile_id} className={`relative flex flex-col items-center gap-1 text-sm font-semibold ${p.watched ? "" : "opacity-55"}`}>
              <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={44} />
              {p.watched ? (
                <span aria-hidden className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-[#1b1514] text-xs text-chalk">
                  ✓
                </span>
              ) : null}
              <span>{p.profile_id === me ? "You" : (m?.display_name ?? "Someone")}</span>
              <span className="font-hand text-lg leading-none">
                {p.score != null ? `★ ${stars(p.score)}` : p.watched ? "watched" : "not yet"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * This week on Home (D78, D79). Choosing: whose turn it is, and the chooser's buttons.
 * Watching: the film, who chose it and who recommended it, and your own watched and stars.
 */
export function ThisWeek({
  week,
  group,
  role,
  me,
  country,
  members,
  onChanged,
}: {
  week: Week;
  group: Group;
  role: Role;
  me: string;
  country: string;
  members: Map<string, Member>;
  onChanged: () => void;
}) {
  const [s, setS] = useState<State | null>(null);
  const [sheet, setSheet] = useState<"choose" | "rate" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justWatched, setJustWatched] = useState(false);

  const fetchState = useCallback(async (): Promise<State> => {
    if (!week.winner_title_id) return { film: null, progress: [], mine: { watched: false, score: null, thoughts: null } };
    const [film, progress, mine] = await Promise.all([
      loadFilm(group.id, week.winner_title_id),
      fetchProgress(group.id, week.winner_title_id),
      fetchMine(group.id, week.winner_title_id, me),
    ]);
    return { film, progress, mine };
  }, [week, group.id, me]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);

  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);

  const who = (id: string) => members.get(id);
  const name = (id: string | null) => (id === me ? "you" : id ? (members.get(id)?.display_name ?? "a former member") : "someone");
  const admin = role !== "member";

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
    setSheet(null);
    await load();
    onChanged();
  }

  if (!s) return <p className="text-muted">Loading this week…</p>;
  const heading = "font-heavy text-[clamp(1.8rem,5vw,2.8rem)] uppercase leading-[0.95]";

  if (week.status === "choosing") {
    const mine = week.chooser_id === me;
    return (
      <section className="flex flex-col gap-5" aria-labelledby="this-week">
        <p className="label">Week {week.number}</p>
        <h2 id="this-week" className={heading}>
          {mine ? "Your turn to choose!" : `It's ${name(week.chooser_id)}'s turn to choose`}
        </h2>
        {week.chooser_id ? (
          <div className="flex items-center gap-3">
            <Avatar
              name={who(week.chooser_id)?.display_name ?? "?"}
              path={who(week.chooser_id)?.avatar_path ?? null}
              preset={who(week.chooser_id)?.avatar_preset ?? null}
              size={56}
            />
            <p className="max-w-prose text-lg leading-relaxed">
              {mine
                ? "Pick this week's film from the Recommendations, or search for anything. Everyone sees it straight away."
                : `${name(week.chooser_id)} picks this week's film. Recommend films to give them ideas.`}
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          {mine ? (
            <>
              <Button variant="primary" onClick={() => setSheet("choose")}>
                Choose the film
              </Button>
              <Note tilt={-5} className="flex items-center gap-1 text-2xl">
                <Arrow dir="left" className="w-8" /> your turn!
              </Note>
            </>
          ) : (
            <>
              <ButtonLink href={`/g/${group.id}/wishlist`} variant="primary">
                Recommend a film
              </ButtonLink>
              {admin ? <Button onClick={() => setSheet("choose")}>Choose for {name(week.chooser_id)}</Button> : null}
            </>
          )}
        </div>
        {mine || admin ? (
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <button
              type="button"
              className="link text-muted"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm(mine ? "Pass your turn to the next person?" : `Pass ${name(week.chooser_id)}'s turn to the next person?`)) return;
                if (await act("pass_turn", { p_week: week.id })) onChanged();
              }}
            >
              {mine ? "Not this week? Pass to the next person" : "Pass the turn on"}
            </button>
            {admin ? (
              <button
                type="button"
                className="link text-muted"
                onClick={async () => {
                  if (window.confirm(`Skip week ${week.number}? No film this week.`) && (await act("admin_skip_week", { p_week: week.id }))) onChanged();
                }}
              >
                Skip this week (admins)
              </button>
            ) : null}
          </div>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {sheet === "choose" ? (
          <ChooseSheet
            week={week}
            myId={me}
            country={country}
            allowRewatches={group.allow_rewatches}
            forName={mine ? null : (who(week.chooser_id ?? "")?.display_name ?? null)}
            onClose={() => setSheet(null)}
            onDone={changed}
          />
        ) : null}
      </section>
    );
  }

  if (week.status === "skipped" || !s.film) {
    return (
      <section className="flex flex-col gap-3" aria-labelledby="this-week">
        <h2 id="this-week" className={heading}>
          Week {week.number} was skipped
        </h2>
        <p className="text-lg">
          {week.skip_reason === "admin" ? "An admin skipped this week." : "Nobody chose a film in time."} A new week starts on the
          group&rsquo;s day, with the next person&rsquo;s turn.
        </p>
      </section>
    );
  }

  const { film, mine } = s;
  const rec = film.rec;
  const recommender = film.gt?.recommended_by ?? rec?.added_by ?? null;
  return (
    <section className="flex flex-col gap-5" aria-labelledby="this-week">
      <p className="label" id="this-week">
        Week {week.number} · Now watching
      </p>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <Link href={`/g/${group.id}/t/${film.title.id}`} className="relative w-40 shrink-0 self-start sm:w-48">
          <BookCover title={film.title} groupTitle={film.gt} size="w342" className="-rotate-2 shadow-[8px_10px_0_rgb(0_0_0/0.25)]" eager />
          <Sparkle className="absolute -left-4 bottom-6 size-6" />
        </Link>
        <div className="flex min-w-0 flex-col items-start gap-3">
          <h2 className="font-display text-[clamp(2.2rem,6vw,3.6rem)] uppercase leading-[0.9] [overflow-wrap:anywhere]">{film.title.title}</h2>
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
                  if (await act("mark_watched", { p_title: film.title.id, p_group: group.id })) {
                    setJustWatched(true);
                    await changed();
                  }
                }}
              >
                Mark watched
              </Button>
              <Button onClick={() => setSheet("rate")}>Seen it already? Rate it</Button>
              <Note tilt={-3} className="text-2xl">
                no rush, watch it when you can
              </Note>
            </div>
          ) : mine.score == null ? (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="primary" onClick={() => setSheet("rate")}>
                Rate it
              </Button>
              {justWatched ? (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (await act("unmark_watched", { p_title: film.title.id })) {
                      setJustWatched(false);
                      await changed();
                    }
                  }}
                >
                  Undo Mark watched
                </Button>
              ) : null}
              <ButtonLink href={`/g/${group.id}/t/${film.title.id}?tab=discussion`}>Open the discussion</ButtonLink>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 py-2 font-bold text-[#1b1514]">
                You gave it {stars(mine.score)} ★
              </span>
              <Button className="btn-sm" onClick={() => setSheet("rate")}>
                Change it
              </Button>
              <ButtonLink href={`/g/${group.id}/t/${film.title.id}?tab=discussion`} variant="primary">
                Open the discussion
              </ButtonLink>
            </div>
          )}
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </div>
      </div>
      <Faces list={s.progress} who={who} me={me} />
      {sheet === "rate" ? (
        <RateSheet
          groupId={group.id}
          titleId={film.title.id}
          title={film.title.title}
          mine={mine}
          onClose={() => setSheet(null)}
          onDone={changed}
        />
      ) : null}
    </section>
  );
}
