"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { fetchPicks, fetchVerdict, fetchVotes, fetchWeekByNumber, stars, useMembers, type Pick, type Verdict, type Week } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { BookCover } from "@/components/film/poster";
import { ButtonLink, Splash } from "@/components/ui";
import { Circled, Note } from "@/components/ui/hand";
import { DECIDED_BY } from "./this-week";

type Loaded = {
  week: Week;
  picks: Pick[];
  votes: { profile_id: string; pick_id: string; rank: number | null; stars: number | null }[];
  verdict: Verdict | null;
};

/** One week in History: the winner, every pick with its pitch, how everyone voted, the verdict. */
export function WeekDetail({ params }: { params: Promise<{ number: string }> }) {
  const { number } = use(params);
  const { group } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members } = useMembers(group.id);
  const [data, setData] = useState<Loaded | null | "missing">(null);

  useEffect(() => {
    (async () => {
      const week = await fetchWeekByNumber(group.id, Number(number));
      if (!week) return setData("missing");
      const [picks, votes, verdict] = await Promise.all([
        fetchPicks(week),
        fetchVotes(week.id),
        week.status === "revealed" ? fetchVerdict(week.id) : Promise.resolve(null),
      ]);
      setData({ week, picks: picks.filter((p) => p.shortlisted), votes, verdict });
    })();
  }, [group.id, number]);

  if (data === null || !me) return <Splash />;
  if (data === "missing") {
    return (
      <main className="flex flex-col gap-4 px-6 py-10 sm:px-10">
        <h1 className="font-display text-5xl uppercase">No such week</h1>
        <ButtonLink href={`/g/${group.id}/history`}>Back to History</ButtonLink>
      </main>
    );
  }

  const { week, picks, votes, verdict } = data;
  const name = (id: string | null) => (id === me ? "you" : id ? (members.get(id)?.display_name ?? "a former member") : "the Wishlist");
  const winner = picks.find((p) => p.id === week.winner_pick_id) ?? null;
  const points = new Map((week.tiebreak?.candidates ?? []).map((c) => [c.pick_id, c]));
  const ordered = [...picks].sort((a, b) => (a.id === week.winner_pick_id ? -1 : b.id === week.winner_pick_id ? 1 : (points.get(b.id)?.points ?? 0) - (points.get(a.id)?.points ?? 0)));
  const voters = [...new Set(votes.map((v) => v.profile_id))];

  return (
    <main className="flex flex-col gap-10 px-6 py-8 sm:px-10 lg:py-10">
      <header className="flex flex-col gap-2">
        <Link href={`/g/${group.id}/history`} className="link self-start text-sm">
          ← History
        </Link>
        <p className="label">Week {week.number}{week.ended_at ? ` · ${new Date(week.ended_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}` : ""}</p>
        <h1 className="font-display text-[clamp(2.8rem,9vw,6rem)] uppercase leading-[0.86]">
          {winner ? winner.title.title : week.status === "skipped" ? "Skipped" : `Week ${week.number}`}
        </h1>
        {winner ? (
          <Note tilt={-2} className="text-2xl">
            {week.winner_method === "only_pick"
              ? "the only pick that week"
              : week.winner_method === "admin"
                ? "chosen by admin"
                : (DECIDED_BY[week.tiebreak?.decided_by ?? "points"] ?? "won the vote")}
            {week.status === "skipped" ? ", but nobody rated it" : ""}
          </Note>
        ) : null}
      </header>

      {verdict ? (
        <section className="flex flex-wrap items-end gap-8">
          <div>
            <p className="label">Group average</p>
            <p className="font-display text-8xl leading-[0.85]">{stars(verdict.average)}</p>
          </div>
          <ul className="flex flex-col gap-1 text-lg">
            <li>
              {verdict.count} ratings, {stars(verdict.low)} to {stars(verdict.high)}
            </li>
            {verdict.fans ? <li>Biggest fan: <b>{verdict.fans.map(name).join(", ")}</b></li> : null}
            {verdict.critics ? <li>Harshest critic: <b>{verdict.critics.map(name).join(", ")}</b></li> : null}
          </ul>
          <ButtonLink href={`/g/${group.id}/reveal/${week.id}`} variant="primary">
            Replay the reveal
          </ButtonLink>
        </section>
      ) : week.status === "revealed" ? (
        <p className="text-lg">Watch it and rate it to see the group&rsquo;s verdict. Nothing here until then, so no spoilers.</p>
      ) : null}

      {picks.length ? (
        <section className="flex flex-col gap-5">
          <h2 className="font-display text-4xl uppercase">All the picks</h2>
          <ul className="flex flex-col gap-5">
            {ordered.map((p) => {
              const c = points.get(p.id);
              const won = p.id === week.winner_pick_id;
              return (
                <li key={p.id} className="flex gap-4">
                  <Link href={`/g/${group.id}/t/${p.title_id}`} className="w-20 shrink-0 sm:w-24">
                    <BookCover title={p.title} groupTitle={p.gt} size="w185" className="shadow-[5px_6px_0_rgb(0_0_0/0.22)]" />
                  </Link>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-xl font-extrabold leading-tight">
                      {won ? <Circled>{p.title.title}</Circled> : p.title.title}
                    </p>
                    <p className="text-sm">
                      {p.source === "fill" ? "Filled from the Wishlist" : `Picked by ${[p.profile_id, ...p.also_picked_by].map(name).join(" and ")}`}
                      {c ? ` · ${c.points} ${c.points === 1 ? "point" : "points"}` : ""}
                    </p>
                    {p.pitch ? <p className="note text-2xl">&ldquo;{p.pitch}&rdquo;</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {voters.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-4xl uppercase">How everyone voted</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-text/80">
                  <th scope="col" className="py-2 pr-4 label">Member</th>
                  {ordered.map((p) => (
                    <th key={p.id} scope="col" className="py-2 pr-4 text-sm font-bold">
                      {p.title.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {voters.map((v) => (
                  <tr key={v} className="border-b-2 border-dashed border-line">
                    <th scope="row" className="py-2 pr-4 font-semibold">{name(v)}</th>
                    {ordered.map((p) => {
                      const x = votes.find((y) => y.profile_id === v && y.pick_id === p.id);
                      return (
                        <td key={p.id} className="py-2 pr-4">
                          {x ? (x.rank ? `#${x.rank}` : "★".repeat(x.stars ?? 0)) : <span className="text-muted">·</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {week.tiebreak && week.tiebreak.decided_by === "draw" ? (
            <p className="text-sm">
              Every rule tied, so it went to a draw everyone can check: the lowest code wins.{" "}
              {week.tiebreak.candidates
                .filter((c) => week.tiebreak!.tied.includes(c.pick_id))
                .map((c) => `${picks.find((p) => p.id === c.pick_id)?.title.title}: ${c.draw.slice(0, 8)}`)
                .join(" · ")}
            </p>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
