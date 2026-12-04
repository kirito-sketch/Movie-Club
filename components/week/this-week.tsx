"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { formatLocal } from "@/lib/time";
import {
  fetchMyRating,
  fetchMyVotes,
  fetchPicks,
  fetchProgress,
  hasWatched,
  stars,
  weekError,
  type Member,
  type MyRating,
  type Pick,
  type Progress,
  type Week,
} from "@/lib/week";
import type { Group, Role } from "@/components/group/group-context";
import { Avatar } from "@/components/avatar/avatar";
import { BookCover } from "@/components/film/poster";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { Arrow, Note, Sparkle } from "@/components/ui/hand";
import { PickSheet } from "./pick-sheet";
import { RateSheet } from "./rate-sheet";
import { VoteSheet } from "./vote-sheet";

const when = (iso: string) => formatLocal(new Date(iso));

export const DECIDED_BY: Record<string, string> = {
  points: "won the vote",
  t1: "tied on points, won on first places",
  me_too: "tied, won on Me too",
  waited: "tied, went to whoever waited longest",
  draw: "tied all the way, won the draw",
};

type State = {
  picks: Pick[];
  progress: Progress[];
  myVotes: { pick_id: string; rank: number | null; stars: number | null }[];
  myRating: MyRating;
  watched: boolean;
};

/** Who has done this phase's thing: faces with a tick. Never what they chose. */
function Faces({ list, done, label, who }: { list: Progress[]; done: (p: Progress) => boolean; label: string; who: (id: string) => Member | undefined }) {
  if (!list.length) return null;
  const n = list.filter(done).length;
  return (
    <section className="flex flex-col gap-2" aria-label={label}>
      <p className="font-hand text-2xl font-semibold">
        {n} of {list.length} {label}
      </p>
      <ul className="flex flex-wrap gap-3">
        {list.map((p) => {
          const m = who(p.profile_id);
          const ok = done(p);
          return (
            <li key={p.profile_id} className={`relative flex flex-col items-center gap-1 text-sm font-semibold ${ok ? "" : "opacity-55"}`}>
              <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={44} />
              {ok ? (
                <span aria-hidden className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-[#1b1514] text-xs text-chalk">
                  ✓
                </span>
              ) : null}
              <span>
                {m?.display_name ?? "Someone"}
                <span className="sr-only">{ok ? ", done" : ", not yet"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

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
  const [sheet, setSheet] = useState<"pick" | "vote" | "rate" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justWatched, setJustWatched] = useState(false);

  const router = useRouter();
  const fetchState = useCallback(async (): Promise<State> => {
    const [picks, progress, myVotes, myRating, watched] = await Promise.all([
      fetchPicks(week),
      fetchProgress(week.id),
      fetchMyVotes(week.id, me),
      week.winner_title_id ? fetchMyRating(week.id, week.winner_title_id, me) : Promise.resolve({ score: null, review: null }),
      week.winner_title_id ? hasWatched(week.winner_title_id, me) : Promise.resolve(false),
    ]);
    return { picks, progress, myVotes, myRating, watched };
  }, [week, me]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);

  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);

  const who = (id: string) => members.get(id);
  const name = (id: string | null) => (id === me ? "you" : id ? (members.get(id)?.display_name ?? "a former member") : "the Wishlist");

  async function act(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().rpc(fn, args);
    setBusy(false);
    if (err) {
      setError(err.message === "too_late" ? "It is too late to undo that." : weekError(err.message));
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

  const mine = s.progress.find((p) => p.profile_id === me);
  const myPick = s.picks.find((p) => p.profile_id === me) ?? null;
  const winner = s.picks.find((p) => p.id === week.winner_pick_id) ?? null;
  const shortlist = s.picks.filter((p) => p.shortlisted);

  const heading = "font-heavy text-[clamp(1.6rem,4vw,2.4rem)] uppercase leading-[0.95]";

  return (
    <section className="flex flex-col gap-5" aria-labelledby="this-week">
      {week.status === "picks" ? (
        <>
          <h2 id="this-week" className={heading}>
            Picks close {when(week.picks_close_at)}
          </h2>
          {week.picks_extended ? <Notice>Not enough picks yet, so the deadline moved back a day.</Notice> : null}
          {!mine ? (
            <p className="text-lg">You joined partway through the week. You take part from the vote.</p>
          ) : week.pick_mode === "rotation" && !mine.expected_picker ? (
            <p className="text-lg">Not your turn to pick this week. Four of you pick each week, by rotation; you vote on the shortlist.</p>
          ) : myPick ? (
            <div className="flex items-center gap-5">
              <BookCover title={myPick.title} groupTitle={myPick.gt} size="w185" className="w-28 shrink-0 -rotate-2 shadow-[6px_8px_0_rgb(0_0_0/0.22)]" />
              <div className="flex flex-col items-start gap-2">
                <p className="label">Your {week.pick_mode === "nominate" ? "nomination" : "pick"}</p>
                <p className="text-2xl font-extrabold leading-tight">{myPick.title.title}</p>
                {myPick.pitch ? <p className="note text-2xl">&ldquo;{myPick.pitch}&rdquo;</p> : null}
                {week.pick_mode !== "nominate" ? <Note tilt={-3} className="text-xl">only you can see this</Note> : null}
                <Button className="btn-sm" onClick={() => setSheet("pick")}>
                  Change it
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={() => setSheet("pick")}>
                {week.pick_mode === "nominate" ? "Nominate a film" : "Pick a film"}
              </Button>
              <Note tilt={-5} className="flex items-center gap-1 text-2xl">
                <Arrow dir="left" className="w-8" /> your turn!
              </Note>
            </div>
          )}

          {week.pick_mode === "nominate" ? (
            <Nominations picks={s.picks} me={me} name={name} onUpvote={async (p, on) => (await act("set_upvote", { p_pick: p.id, p_on: on })) && load()} />
          ) : (
            <Faces list={s.progress.filter((p) => p.expected_picker)} done={(p) => p.picked} label="have picked" who={who} />
          )}
        </>
      ) : null}

      {week.status === "voting" ? (
        <>
          <h2 id="this-week" className={heading}>
            The vote closes {when(week.vote_close_at)}
          </h2>
          <Shortlist picks={shortlist} name={name} groupId={group.id} />
          {mine?.can_vote ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={() => setSheet("vote")}>
                {s.myVotes.length ? "Change your vote" : week.vote_mode === "ranked" ? "Rank them" : "Give out 3 stars"}
              </Button>
              {s.myVotes.length ? <Note tilt={-3} className="text-2xl">voted ✓ sealed till close</Note> : null}
            </div>
          ) : (
            <p className="text-lg">You joined during the vote, so you watch and rate this week&rsquo;s winner with everyone.</p>
          )}
          <Faces list={s.progress.filter((p) => p.can_vote)} done={(p) => p.voted} label="have voted" who={who} />
        </>
      ) : null}

      {(week.status === "watching" || week.status === "revealed") && winner ? (
        <>
          <p className="label" id="this-week">
            {week.status === "watching" ? "This week we watch" : "This week's film, revealed"}
          </p>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <Link href={`/g/${group.id}/t/${winner.title_id}`} className="relative w-40 shrink-0 self-start sm:w-48">
              <BookCover title={winner.title} groupTitle={winner.gt} size="w342" className="-rotate-2 shadow-[8px_10px_0_rgb(0_0_0/0.25)]" eager />
              <Note tilt={8} className="absolute -right-6 -top-5 rounded-full bg-marker px-3 py-1 text-2xl" as="span">
                <span style={{ color: "#fbf6ea" }}>Winner!</span>
              </Note>
              <Sparkle className="absolute -left-4 bottom-6 size-6" />
            </Link>
            <div className="flex flex-col items-start gap-3">
              <h2 className="font-display text-[clamp(2.2rem,6vw,3.6rem)] uppercase leading-[0.9]">{winner.title.title}</h2>
              <p className="text-lg">
                Picked by <span className="font-bold">{name(winner.profile_id)}</span>
                {winner.also_picked_by.length ? ` and ${winner.also_picked_by.map(name).join(" and ")}` : ""} ·{" "}
                {week.winner_method === "only_pick"
                  ? "the only pick, so no vote"
                  : week.winner_method === "admin"
                    ? "chosen by admin"
                    : (DECIDED_BY[week.tiebreak?.decided_by ?? "points"] ?? "won the vote")}
              </p>
              {winner.pitch ? <p className="note text-2xl">&ldquo;{winner.pitch}&rdquo;</p> : null}

              {week.status === "watching" ? (
                <>
                  {!s.watched ? (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button
                        variant="primary"
                        busy={busy}
                        onClick={async () => {
                          if (await act("mark_watched", { p_title: winner.title_id, p_group: group.id })) {
                            setJustWatched(true);
                            await changed();
                          }
                        }}
                      >
                        Mark watched
                      </Button>
                      {mine?.counts_for_reveal && !mine.skipped ? (
                        <Button variant="ghost" onClick={async () => (await act("skip_rating", { p_week: week.id, p_on: true })) && changed()}>
                          Skip this week
                        </Button>
                      ) : null}
                    </div>
                  ) : s.myRating.score == null ? (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button variant="primary" onClick={() => setSheet("rate")}>
                        Rate it
                      </Button>
                      {justWatched ? (
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            if (await act("unmark_watched", { p_title: winner.title_id })) {
                              setJustWatched(false);
                              await changed();
                            }
                          }}
                        >
                          Undo Mark watched
                        </Button>
                      ) : null}
                      <Note tilt={-4} className="text-2xl">rate it to open the discussion</Note>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <span className="rounded-xl border-[2.5px] border-[#1b1514] bg-raised px-3 py-2 font-bold text-[#1b1514]">
                        You gave it {stars(s.myRating.score)} ★
                      </span>
                      <Button className="btn-sm" onClick={() => setSheet("rate")}>
                        Change it
                      </Button>
                      <Note tilt={-3} className="text-2xl">sealed till the reveal</Note>
                    </div>
                  )}
                  {mine?.skipped && s.myRating.score == null ? (
                    <p className="text-muted">
                      You are skipping this week.{" "}
                      <button type="button" className="link" onClick={async () => (await act("skip_rating", { p_week: week.id, p_on: false })) && changed()}>
                        Undo
                      </button>
                    </p>
                  ) : null}
                  <p className="text-muted">
                    Ratings are revealed {when(week.reveal_at)}
                    {week.reveal_rule === "all_or_deadline" ? ", or as soon as everyone has rated or skipped." : ", or once 60% of you have rated."}
                    {week.reveal_extended ? " (Waiting 48 hours for more ratings.)" : ""}
                  </p>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {s.myRating.score != null ? (
                    <ButtonLink href={`/g/${group.id}/reveal/${week.id}`} variant="primary">
                      See the reveal
                    </ButtonLink>
                  ) : (
                    <>
                      <Button variant="primary" onClick={() => setSheet("rate")}>
                        Rate it to see the reveal
                      </Button>
                      {!s.watched ? (
                        <Button variant="ghost" onClick={async () => (await act("mark_watched", { p_title: winner.title_id, p_group: group.id })) && changed()}>
                          Mark watched
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              )}
              {error ? <Notice tone="danger">{error}</Notice> : null}
            </div>
          </div>
          {week.status === "watching" ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <Faces list={s.progress.filter((p) => p.counts_for_reveal)} done={(p) => p.watched} label="have watched" who={who} />
              <Faces list={s.progress.filter((p) => p.counts_for_reveal)} done={(p) => p.rated || p.skipped} label="have rated or skipped" who={who} />
            </div>
          ) : null}
        </>
      ) : null}

      {week.status === "skipped" ? (
        <>
          <h2 id="this-week" className={heading}>
            Week {week.number} was skipped
          </h2>
          <p className="text-lg">
            {week.skip_reason === "no_picks"
              ? "Nobody picked a film and the Wishlist was empty."
              : week.skip_reason === "nobody_rated"
                ? "Nobody rated the film in time."
                : "An admin skipped this week."}{" "}
            The next week starts on the next week-start day.
          </p>
        </>
      ) : null}

      {role !== "member" && ["picks", "voting", "watching"].includes(week.status) ? (
        <button
          type="button"
          className="link self-start text-sm text-muted"
          onClick={async () => {
            if (window.confirm(`Skip week ${week.number}? It is marked Skipped in History.`)) {
              if (await act("admin_skip_week", { p_week: week.id })) await changed();
            }
          }}
        >
          Skip this whole week (admins)
        </button>
      ) : null}
      {error && !(week.status === "watching" || week.status === "revealed") ? <Notice tone="danger">{error}</Notice> : null}

      {sheet === "pick" ? (
        <PickSheet
          week={week}
          myPick={myPick}
          myId={me}
          country={country}
          allowRewatches={group.allow_rewatches}
          onClose={() => setSheet(null)}
          onDone={changed}
        />
      ) : null}
      {sheet === "vote" ? (
        <VoteSheet week={week} picks={s.picks} myId={me} mine={s.myVotes} who={name} onClose={() => setSheet(null)} onDone={changed} />
      ) : null}
      {sheet === "rate" && winner ? (
        <RateSheet
          week={week}
          title={winner.title.title}
          mine={s.myRating}
          onClose={() => setSheet(null)}
          onDone={async (revealed) => {
            await changed();
            if (revealed) router.push(`/g/${group.id}/reveal/${week.id}`);
          }}
        />
      ) : null}
    </section>
  );
}

/** The sealed shortlist, revealed together with each recommender's pitch (8.4). */
export function Shortlist({ picks, name, groupId }: { picks: Pick[]; name: (id: string | null) => string; groupId: string }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3">
      {picks.map((p, i) => (
        <li key={p.id} className="flex flex-col gap-2">
          <Link href={`/g/${groupId}/t/${p.title_id}`} className="block transition-transform hover:-translate-y-1" style={{ transform: `rotate(${(i % 3) - 1}deg)` }}>
            <BookCover title={p.title} groupTitle={p.gt} size="w342" className="shadow-[6px_8px_0_rgb(0_0_0/0.22)]" />
          </Link>
          <p className="font-bold leading-tight">{p.title.title}</p>
          <p className="text-sm text-muted">
            {p.source === "fill" ? "Filled from the Wishlist" : `Picked by ${[p.profile_id, ...p.also_picked_by].map(name).join(" and ")}`}
          </p>
          {p.pitch ? <p className="note text-xl">&ldquo;{p.pitch}&rdquo;</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Large groups: nominations are open so members can upvote; the top 4 go to the vote. */
function Nominations({
  picks,
  me,
  name,
  onUpvote,
}: {
  picks: Pick[];
  me: string;
  name: (id: string | null) => string;
  onUpvote: (p: Pick, on: boolean) => void;
}) {
  const sorted = [...picks].sort((a, b) => b.upvotes.length - a.upvotes.length);
  if (!sorted.length) return <p className="text-muted">No nominations yet.</p>;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-heavy text-lg uppercase">Nominations · the top 4 go to the vote</h3>
      <ol className="flex flex-col gap-3">
        {sorted.map((p, i) => {
          const up = p.upvotes.some((u) => u.profile_id === me);
          return (
            <li key={p.id} className={`flex items-center gap-4 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised p-3 text-[#1b1514] ${i < 4 ? "shadow-[4px_4px_0_#1b1514]" : "opacity-70"}`}>
              <BookCover title={p.title} groupTitle={p.gt} size="w92" className="w-12 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold leading-tight">{p.title.title}</span>
                <span className="text-sm text-muted">Nominated by {name(p.profile_id)}</span>
              </span>
              {p.profile_id === me ? (
                <span className="font-hand text-xl font-semibold">{p.upvotes.length} up</span>
              ) : (
                <button type="button" aria-pressed={up} onClick={() => onUpvote(p, !up)} className={`btn btn-sm ${up ? "btn-on" : ""}`}>
                  ▲ {p.upvotes.length}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
