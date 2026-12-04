"use client";

import { useReducedMotion } from "motion/react";
import { motion } from "motion/react";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { CRAFTS, fetchVerdict, fetchWeek, stars, useMembers, type Member, type Verdict, type Week } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Avatar } from "@/components/avatar/avatar";
import { BookCover } from "@/components/film/poster";
import { ButtonLink, Splash } from "@/components/ui";
import { Arrow, Circled, Note, Sparkle } from "@/components/ui/hand";
import { StarRow } from "./stars";
import { soundOn, tada, thunk } from "@/lib/sfx";
import { discussionError, fetchMyCallout } from "@/lib/discussion";
import { Composer } from "@/components/discussion/composer";

const craftLabel = (k: string) => CRAFTS.find((c) => c.key === k)?.label.toLowerCase() ?? k;

type Loaded = { week: Week; verdict: Verdict | null; title: TitleRow | null; gt: GroupTitleRow | null };

/**
 * The reveal (7.11): the moment of the week. Small groups see each rating land one at a time
 * with the member's name and photo; larger groups see the spread fill in first, then the named
 * list. Then the average, the fan, the critic, the craft split and the call-outs.
 */
export function Reveal({ params }: { params: Promise<{ groupId: string; weekId: string }> }) {
  const { weekId } = use(params);
  const { group } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members } = useMembers(group.id);
  const [data, setData] = useState<Loaded | null>(null);

  useEffect(() => {
    (async () => {
      const week = await fetchWeek(weekId);
      if (!week) return setData(null);
      const db = supabase();
      const [verdict, { data: title }, { data: gt }] = await Promise.all([
        week.status === "revealed" ? fetchVerdict(week.id) : Promise.resolve(null),
        week.winner_title_id ? db.from("titles").select(TITLE_COLUMNS).eq("id", week.winner_title_id).maybeSingle() : Promise.resolve({ data: null }),
        week.winner_title_id
          ? db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", week.group_id).eq("title_id", week.winner_title_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setData({ week, verdict, title: title as TitleRow | null, gt: gt as GroupTitleRow | null });
    })();
  }, [weekId]);

  if (!data || !me) return <Splash />;
  const { week, verdict, title } = data;

  if (week.status !== "revealed" || !verdict || !title) {
    return (
      <main className="flex flex-1 flex-col items-start justify-center gap-5 px-6 py-14 sm:px-12">
        <h1 className="font-display text-[clamp(3rem,9vw,5.5rem)] uppercase leading-[0.88]">Still sealed</h1>
        <p className="max-w-prose text-lg">
          {week.status !== "revealed"
            ? "The group has not revealed this week yet. Ratings open together, at the reveal."
            : "Mark it watched and rate it to see everyone's ratings. Nothing here until you do, so no spoilers."}
        </p>
        <ButtonLink href={`/g/${group.id}`} variant="primary">
          Back to Home
        </ButtonLink>
      </main>
    );
  }

  return <Sequence week={week} verdict={verdict} title={title} gt={data.gt} me={me} members={members} groupId={group.id} />;
}

function Sequence({
  week,
  verdict,
  title,
  gt,
  me,
  members,
  groupId,
}: {
  week: Week;
  verdict: Verdict;
  title: TitleRow;
  gt: GroupTitleRow | null;
  me: string;
  members: Map<string, Member>;
  groupId: string;
}) {
  const reduce = useReducedMotion();
  const small = verdict.count <= 8;
  // Ratings land lowest first, so the biggest fan comes last.
  const entries = [...verdict.entries].sort((a, b) => a.score - b.score);
  // Steps: (Large: 1 for the spread) + one per entry (Small) or 1 for the list, then summary, then call-outs.
  const entrySteps = small ? entries.length : 2;
  const total = entrySteps + 2;
  const [step, setStep] = useState(reduce ? total : 0);

  useEffect(() => {
    if (step >= total) return;
    const t = window.setTimeout(() => {
      const next = step + 1;
      // A thunk as each rating lands, a fanfare for the average.
      if (soundOn() && !reduce) {
        if (next === entrySteps + 1) tada();
        else if (next <= entrySteps) thunk(next);
      }
      setStep(next);
    }, step === 0 ? 900 : small ? 1100 : 1600);
    return () => window.clearTimeout(t);
  }, [step, total, small, entrySteps, reduce]);

  const shownEntries = small ? entries.slice(0, step) : step >= 2 ? entries : [];
  const summary = step >= entrySteps + 1;
  const callouts = step >= entrySteps + 2;
  const who = (id: string) => (id === me ? "You" : (members.get(id)?.display_name ?? "A former member"));
  const myCallout = verdict.callouts.find((c) => c.profile_id === me && !c.dismissed);

  return (
    <main className="flex flex-col gap-10 px-6 py-8 sm:px-10 lg:py-10">
      <header className="flex flex-wrap items-end gap-6">
        <BookCover title={title} groupTitle={gt} size="w185" className="w-24 -rotate-3 shadow-[6px_8px_0_rgb(0_0_0/0.35)] sm:w-28" />
        <div className="flex flex-col gap-1">
          <p className="label">Week {week.number} · The reveal</p>
          <h1 className="font-display text-[clamp(2.6rem,8vw,5.5rem)] uppercase leading-[0.86]">{title.title}</h1>
          <Note tilt={-2} className="text-2xl">
            {verdict.count} {verdict.count === 1 ? "rating" : "ratings"}, sealed until now
          </Note>
        </div>
        {step < total ? (
          <button type="button" className="link ml-auto" onClick={() => setStep(total)}>
            Show everything
          </button>
        ) : null}
      </header>

      {!small && step >= 1 ? <Spread entries={entries.map((e) => e.score)} /> : null}

      <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite">
        {shownEntries.map((e) => {
          const m = members.get(e.profile_id);
          const changed = Number(e.sealed) !== Number(e.score);
          return (
            <motion.li
              key={e.profile_id}
              initial={reduce ? false : { opacity: 0, y: 18, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="flex flex-col gap-3 rounded-2xl border-[2.5px] border-chalk bg-black/20 p-4 shadow-[4px_4px_0_#fbf6ea]"
            >
              <div className="flex items-center gap-3">
                <Avatar name={m?.display_name ?? "?"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={48} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-lg font-extrabold leading-tight">{who(e.profile_id)}</span>
                  <StarRow value={e.score} size={20} />
                </div>
                <span className="font-display text-4xl leading-none">{stars(e.score)}</span>
              </div>
              {changed ? (
                <p className="note text-xl">
                  changed my mind: {stars(e.sealed)} to {stars(e.score)} stars
                </p>
              ) : null}
              {e.late ? <p className="label">Rated after the reveal</p> : null}
              {e.review ? <p className="line-clamp-6 font-serif text-lg leading-relaxed">{e.review}</p> : null}
            </motion.li>
          );
        })}
      </ol>

      {summary ? (
        <motion.section
          initial={reduce ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="grid gap-6 border-t-2 border-chalk/70 pt-8 sm:grid-cols-[auto_1fr]"
          aria-label="The verdict"
        >
          <div className="flex flex-col items-start">
            <p className="label">Group average</p>
            <p className="font-display text-[clamp(5rem,16vw,9rem)] leading-[0.85]">{stars(verdict.average)}</p>
            <StarRow value={verdict.average ? Math.round(verdict.average * 2) / 2 : null} size={28} />
            <p className="mt-2 text-lg">
              Spread {stars(verdict.low)} to {stars(verdict.high)}
            </p>
          </div>
          <ul className="flex flex-col gap-4 text-xl">
            {verdict.fans ? (
              <li className="flex flex-wrap items-center gap-2">
                <Circled>Biggest fan</Circled>
                <Arrow dir="right" className="w-8" />
                <span className="font-extrabold">{verdict.fans.map(who).join(", ")}</span>
              </li>
            ) : null}
            {verdict.critics ? (
              <li className="flex flex-wrap items-center gap-2">
                <Circled>Harshest critic</Circled>
                <Arrow dir="right" className="w-8" />
                <span className="font-extrabold">{verdict.critics.map(who).join(", ")}</span>
              </li>
            ) : null}
            {!verdict.fans ? <li className="note text-2xl">you all pretty much agreed</li> : null}
            {verdict.craft_split ? (
              <li className="flex flex-wrap items-center gap-2">
                <Sparkle className="size-6" />
                You split on <span className="font-extrabold">{craftLabel(verdict.craft_split.craft)}</span>
              </li>
            ) : null}
          </ul>
        </motion.section>
      ) : null}

      {callouts ? (
        <section className="flex flex-col gap-4">
          {myCallout ? <Callout weekId={week.id} titleId={title.id} runtime={title.runtime} c={myCallout} /> : null}
          {verdict.callouts.filter((c) => c.profile_id !== me).length ? (
            <div className="flex flex-col gap-2">
              <h2 className="font-display text-3xl uppercase">Called out</h2>
              <ul className="flex flex-col gap-1 text-lg">
                {verdict.callouts
                  .filter((c) => c.profile_id !== me)
                  .map((c) => (
                    <li key={c.profile_id}>
                      <span className="font-bold">{who(c.profile_id)}</span> gave it {stars(c.score)}. Everyone else says{" "}
                      {stars(Math.round(c.others_average * 2) / 2)}.
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {verdict.mind_changes.length ? (
            <div className="flex flex-col gap-2">
              <h2 className="font-display text-3xl uppercase">Changed their minds</h2>
              <ul className="flex flex-col gap-1">
                {verdict.mind_changes.map((m) => (
                  <li key={m.at} className="note text-2xl">
                    {who(m.profile_id)}: {stars(m.from)} to {stars(m.to)} stars
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink href={`/g/${groupId}/t/${title.id}`} variant="primary">
              Start discussing
            </ButtonLink>
            <ButtonLink href={`/g/${groupId}/history/${week.number}`}>Week {week.number} in History</ButtonLink>
          </div>
        </section>
      ) : null}
    </main>
  );
}

/** In larger groups the spread fills in before names (7.11). */
function Spread({ entries }: { entries: number[] }) {
  const bins = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);
  const max = Math.max(1, ...bins.map((b) => entries.filter((e) => Number(e) === b).length));
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex h-40 items-end gap-2" role="img" aria-label={`Ratings spread: ${bins.map((b) => `${b} stars ${entries.filter((e) => Number(e) === b).length}`).join(", ")}`}>
        {bins.map((b) => {
          const n = entries.filter((e) => Number(e) === b).length;
          return (
            <motion.span
              key={b}
              initial={{ height: 0 }}
              animate={{ height: `${(n / max) * 100}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="flex-1 rounded-t-md bg-chalk"
            />
          );
        })}
      </div>
      <figcaption className="flex gap-2 text-xs">
        {bins.map((b) => (
          <span key={b} className="flex-1 text-center">
            {stars(b)}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** "You gave it 4.5 stars. The group says 2.5. Make your case." (8.11): the answer posts as a take. */
function Callout({ weekId, titleId, runtime, c }: { weekId: string; titleId: string; runtime: number | null; c: Verdict["callouts"][number] }) {
  const groupId = useReadyGroup().group.id;
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { list } = useMembers(groupId);
  const [gone, setGone] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    fetchMyCallout(weekId, me).then((x) => alive && x?.answered_take_id && setAnswered(x.answered_take_id));
    return () => {
      alive = false;
    };
  }, [weekId, me]);
  if (gone) return null;
  return (
    <div
      className="flex flex-col items-start gap-3 rounded-3xl bg-sun p-6 text-[#1b1514] shadow-[6px_6px_0_#fbf6ea]"
      style={{ ["--color-text" as string]: "#1b1514", ["--color-muted" as string]: "rgb(27 21 20 / 0.7)" }}
    >
      <p className="font-display text-[clamp(1.8rem,5vw,2.8rem)] uppercase leading-[0.95]">
        You gave it {stars(c.score)} stars. The group says {stars(Math.round(c.others_average * 2) / 2)}.
      </p>
      <p className="note text-3xl" style={{ color: "var(--color-marker)" }}>
        {answered ? "case made!" : "make your case!"}
      </p>
      {answered ? (
        <Link className="link" href={`/g/${groupId}/t/${titleId}/takes/${answered}`}>
          See how the group answers
        </Link>
      ) : (
        <>
          <div className="w-full">
            <Composer
              kind="take"
              groupId={groupId}
              runtime={runtime}
              cast={[]}
              members={list}
              me={me}
              placeholder="Why you are right, in 200 characters"
              submitLabel="Post my case"
              onSubmit={async (r) => {
                const { data, error } = await supabase().rpc("post_take", {
                  p_week: weekId,
                  p_body: r.body,
                  p_at_seconds: r.atSeconds,
                  p_attachments: r.attachments,
                  p_callout: true,
                });
                if (error) return discussionError(error.message);
                setAnswered(data as string);
                return null;
              }}
            />
          </div>
          <button
            type="button"
            className="link"
            onClick={async () => {
              setGone(true);
              await supabase().rpc("dismiss_callout", { p_week: weekId });
            }}
          >
            Not now
          </button>
        </>
      )}
    </div>
  );
}
