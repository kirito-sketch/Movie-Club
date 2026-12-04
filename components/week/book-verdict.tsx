"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { CRAFTS, fetchMyRating, fetchVerdict, hasWatched, stars, useMembers, type MyRating, type Verdict, type Week } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { Avatar } from "@/components/avatar/avatar";
import { Button, ButtonLink } from "@/components/ui";
import { Circled, Note, Scribble } from "@/components/ui/hand";
import { RateSheet } from "./rate-sheet";
import { StarRow } from "./stars";

type State = { week: Week | null; watched: boolean; mine: MyRating; verdict: Verdict | null };

/**
 * The Verdict tab of a film's book (7.9). Behind the spoiler gate: Mark watched first, then
 * your own rating (sealed) until the reveal, then everyone's ratings and reviews.
 */
export function BookVerdict({ groupId, titleId, title }: { groupId: string; titleId: string; title: string }) {
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members } = useMembers(groupId);
  const [s, setS] = useState<State | null>(null);
  const [rating, setRating] = useState(false);

  const fetchState = useCallback(async (): Promise<State | null> => {
    if (!me) return null;
    const { data } = await supabase()
      .from("weeks")
      .select("*")
      .eq("group_id", groupId)
      .eq("winner_title_id", titleId)
      .in("status", ["watching", "revealed"])
      .order("number", { ascending: false })
      .limit(1)
      .maybeSingle();
    const week = (data as Week) ?? null;
    const [watched, mine, verdict] = await Promise.all([
      hasWatched(titleId, me),
      week ? fetchMyRating(week.id, titleId, me) : Promise.resolve({ score: null, review: null }),
      week?.status === "revealed" ? fetchVerdict(week.id) : Promise.resolve(null),
    ]);
    return { week, watched, mine, verdict };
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

  if (!s.week) {
    return (
      <Box heading="Not picked yet" body="Once the group picks and watches this film, everyone's sealed ratings and reviews open here at the reveal." />
    );
  }

  const sheet = rating ? (
    <RateSheet
      week={s.week}
      title={title}
      mine={s.mine}
      onClose={() => setRating(false)}
      onDone={async () => {
        setRating(false);
        await load();
      }}
    />
  ) : null;

  if (!s.watched) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Box heading="Mark watched to open" body="Ratings and reviews stay hidden until you have seen it, so nothing gets spoiled." />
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
    );
  }

  if (!s.verdict) {
    return (
      <div className="flex flex-col items-start gap-4">
        {s.mine.score != null ? (
          <>
            <p className="label">Your rating, sealed</p>
            <div className="flex items-center gap-3">
              <StarRow value={s.mine.score} size={30} />
              <span className="font-display text-4xl">{stars(s.mine.score)}</span>
            </div>
            {s.mine.review?.body ? <p className="max-w-prose font-serif text-lg leading-relaxed">{s.mine.review.body}</p> : null}
            <Note tilt={-2} className="text-2xl">
              {s.week.status === "revealed" ? "opening..." : "everyone's opens together at the reveal"}
            </Note>
            <Button className="btn-sm" onClick={() => setRating(true)}>
              Change it
            </Button>
          </>
        ) : (
          <>
            <Box
              heading={s.week.status === "revealed" ? "Rate it to see the verdict" : "Rate it"}
              body={s.week.status === "revealed" ? "The group has revealed. Add your rating and you see everyone's straight away." : "Your rating stays sealed until the reveal."}
            />
            <Button variant="primary" onClick={() => setRating(true)}>
              Rate it
            </Button>
          </>
        )}
        {sheet}
      </div>
    );
  }

  const v = s.verdict;
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <p className="label">Group average · week {s.week.number}</p>
          <p className="font-display text-8xl leading-[0.85]">{stars(v.average)}</p>
        </div>
        <ul className="flex flex-col gap-1 text-lg">
          <li>
            Spread {stars(v.low)} to {stars(v.high)}
          </li>
          {v.fans ? <li>Biggest fan: <b>{v.fans.map(who).join(", ")}</b></li> : null}
          {v.critics ? <li>Harshest critic: <b>{v.critics.map(who).join(", ")}</b></li> : null}
          {v.craft_split ? (
            <li>
              You split on <b>{CRAFTS.find((c) => c.key === v.craft_split!.craft)?.label.toLowerCase()}</b>
            </li>
          ) : null}
        </ul>
        <ButtonLink href={`/g/${groupId}/reveal/${s.week.id}`} className="btn-sm">
          Replay the reveal
        </ButtonLink>
      </section>

      <ul className="flex flex-col divide-y-2 divide-dashed divide-line">
        {[...v.entries]
          .sort((a, b) => b.score - a.score)
          .map((e) => {
            const m = members.get(e.profile_id);
            return (
              <li key={e.profile_id} className="flex gap-4 py-5">
                <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={44} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-lg font-extrabold">{who(e.profile_id)}</span>
                    <StarRow value={e.score} size={18} />
                    <span className="font-bold">{stars(e.score)}</span>
                    {Number(e.sealed) !== Number(e.score) ? (
                      <span className="note text-xl">
                        was {stars(e.sealed)}, changed my mind
                      </span>
                    ) : null}
                    {e.late ? <span className="label">late</span> : null}
                  </div>
                  {e.review ? <p className="max-w-prose whitespace-pre-line font-serif text-lg leading-relaxed">{e.review}</p> : null}
                </div>
                {e.profile_id === me ? (
                  <button type="button" className="link self-start text-sm" onClick={() => setRating(true)}>
                    Change
                  </button>
                ) : null}
              </li>
            );
          })}
      </ul>

      {v.crafts.length ? (
        <section className="flex flex-col gap-3">
          <h3 className="font-display text-3xl uppercase">Craft</h3>
          <ul className="flex flex-col gap-2">
            {v.crafts.map((c) => (
              <li key={c.craft} className="flex flex-wrap items-center gap-3">
                <span className="w-40 font-semibold">
                  {v.craft_split?.craft === c.craft ? <Circled>{CRAFTS.find((x) => x.key === c.craft)?.label}</Circled> : CRAFTS.find((x) => x.key === c.craft)?.label}
                </span>
                <StarRow value={Math.round(c.average * 2) / 2} size={18} />
                <span className="text-sm text-muted">
                  {c.average} avg · {c.n} ratings
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {v.mind_changes.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="font-display text-3xl uppercase">Changed my mind</h3>
          <ul>
            {v.mind_changes.map((m) => (
              <li key={m.at} className="note text-2xl">
                {who(m.profile_id)}: {stars(m.from)} to {stars(m.to)} stars
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="text-sm text-muted">
        See the whole week in <Link className="link" href={`/g/${groupId}/history/${s.week.number}`}>History</Link>.
      </p>
      {sheet}
    </div>
  );
}

function Box({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-text/40 p-8">
      <p className="font-display text-4xl uppercase leading-none">{heading}</p>
      <Scribble className="w-48 text-marker" />
      <p className="max-w-md text-lg">{body}</p>
    </div>
  );
}
