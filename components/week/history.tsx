"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { stars, useMembers } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { BookCover } from "@/components/film/poster";
import { Splash } from "@/components/ui";
import { Arrow, Note } from "@/components/ui/hand";

export type HistoryRow = {
  week_id: string;
  number: number;
  status: "revealed" | "skipped";
  skip_reason: string | null;
  ended_at: string | null;
  winner_title_id: string | null;
  winner_pick_id: string | null;
  winner_method: string | null;
  recommended_by: string | null;
  average: number | null;
  ratings: number;
  watched: boolean;
  picks: { pick_id: string; title_id: string; profile_id: string | null; also_picked_by: string[]; source: string; pitch: string | null }[];
};

type Film = { title: TitleRow; gt: GroupTitleRow | null };

/** Load the History rows and every film they mention. */
export async function loadHistory(groupId: string) {
  const db = supabase();
  const { data } = await db.rpc("history_weeks", { p_group: groupId });
  const rows = (data ?? []) as HistoryRow[];
  const ids = [...new Set(rows.flatMap((r) => r.picks.map((p) => p.title_id)))];
  const [{ data: titles }, { data: gts }] = ids.length
    ? await Promise.all([
        db.from("titles").select(TITLE_COLUMNS).in("id", ids),
        db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", groupId).in("title_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const gtBy = new Map(((gts ?? []) as GroupTitleRow[]).map((g) => [g.title_id, g]));
  const films = new Map<string, Film>(((titles ?? []) as TitleRow[]).map((t) => [t.id, { title: t, gt: gtBy.get(t.id) ?? null }]));
  return { rows, films };
}

/**
 * History (7.15): every week on a shelf, newest first, with the winner's cover, the week
 * number, the group average (only if you watched it) and all the picks.
 */
export function HistoryShelf() {
  const { group } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const { members } = useMembers(group.id);
  const [data, setData] = useState<Awaited<ReturnType<typeof loadHistory>> | null>(null);
  const [year, setYear] = useState("all");
  const [by, setBy] = useState("all");
  const [genre, setGenre] = useState("all");
  const [rating, setRating] = useState("all");

  useEffect(() => {
    loadHistory(group.id).then(setData);
  }, [group.id]);

  const name = (id: string | null) => (id === me ? "you" : id ? (members.get(id)?.display_name ?? "a former member") : "the Wishlist");

  const options = useMemo(() => {
    const rows = data?.rows ?? [];
    const years = [...new Set(rows.map((r) => (r.ended_at ? new Date(r.ended_at).getFullYear() : null)).filter(Boolean))] as number[];
    const recs = [...new Set(rows.map((r) => r.recommended_by).filter(Boolean))] as string[];
    const genres = [...new Set(rows.flatMap((r) => (r.winner_title_id ? (data?.films.get(r.winner_title_id)?.title.genres ?? []) : [])))].sort();
    return { years, recs, genres };
  }, [data]);

  if (!data) return <Splash />;

  const shown = data.rows.filter((r) => {
    if (year !== "all" && (!r.ended_at || String(new Date(r.ended_at).getFullYear()) !== year)) return false;
    if (by !== "all" && r.recommended_by !== by) return false;
    const film = r.winner_title_id ? data.films.get(r.winner_title_id) : null;
    if (genre !== "all" && !film?.title.genres.includes(genre)) return false;
    if (rating !== "all" && (r.average == null || r.average < Number(rating))) return false;
    return true;
  });
  const filtering = year !== "all" || by !== "all" || genre !== "all" || rating !== "all";

  return (
    <main className="flex flex-col gap-8 px-6 py-8 sm:px-10 lg:py-10">
      <header className="relative flex flex-col gap-1">
        <h1 className="font-display text-[clamp(3.4rem,10vw,6.5rem)] uppercase leading-[0.86]">History</h1>
        <Note tilt={-2} className="flex items-center gap-1 text-2xl">
          <Arrow dir="down" className="w-7" />
          {data.rows.length ? `${data.rows.length} ${data.rows.length === 1 ? "week" : "weeks"} on the shelf` : "every week lands here after its reveal"}
        </Note>
      </header>

      {data.rows.length ? (
        <div className="-mx-6 flex gap-3 overflow-x-auto px-6 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Filter label="Year" value={year} onChange={setYear} options={[{ value: "all", label: "Any year" }, ...options.years.map((y) => ({ value: String(y), label: String(y) }))]} />
          <Filter label="Picked by" value={by} onChange={setBy} options={[{ value: "all", label: "Anyone" }, ...options.recs.map((r) => ({ value: r, label: name(r) }))]} />
          <Filter label="Genre" value={genre} onChange={setGenre} options={[{ value: "all", label: "Any genre" }, ...options.genres.map((g) => ({ value: g, label: g }))]} />
          <Filter label="Rating" value={rating} onChange={setRating} options={[{ value: "all", label: "Any rating" }, ...[4, 3, 2].map((n) => ({ value: String(n), label: `${n}+ stars` }))]} />
        </div>
      ) : null}

      {data.rows.length === 0 ? (
        <div className="flex flex-col gap-2 pt-10" aria-hidden>
          <div className="flex items-end gap-2 px-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="h-32 w-10 rounded-t-md border-2 border-dashed border-text/35 sm:h-40 sm:w-12" style={{ opacity: i === 0 ? 1 : 0.55 }} />
            ))}
          </div>
          <div className="h-3 rounded-full bg-text/80" />
        </div>
      ) : (
        <ol className="flex flex-col gap-0">
          {chunk(shown, 4).map((row, i) => (
            <li key={i} className="flex flex-col">
              <ul className="grid grid-cols-2 items-end gap-x-5 gap-y-6 px-2 pt-6 sm:grid-cols-4">
                {row.map((r) => {
                  const film = r.winner_title_id ? data.films.get(r.winner_title_id) : null;
                  return (
                    <li key={r.week_id}>
                      <Link href={`/g/${group.id}/history/${r.number}`} className="group flex flex-col gap-2">
                        <span className="font-display text-2xl leading-none">Week {r.number}</span>
                        {film ? (
                          <span className="block transition-transform group-hover:-translate-y-1.5 motion-reduce:transition-none">
                            <BookCover title={film.title} groupTitle={film.gt} className="shadow-[6px_8px_0_rgb(0_0_0/0.25)]" />
                          </span>
                        ) : (
                          <span className="flex aspect-[2/3] items-center justify-center rounded-[var(--radius-frame)] border-2 border-dashed border-text/45 p-3 text-center font-hand text-2xl font-semibold">
                            skipped
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="h-3 rounded-full bg-[#1b1514] shadow-[0_6px_0_rgb(0_0_0/0.18)]" aria-hidden />
              <ul className="grid grid-cols-2 gap-x-5 px-2 pb-4 pt-3 sm:grid-cols-4">
                {row.map((r) => {
                  const film = r.winner_title_id ? data.films.get(r.winner_title_id) : null;
                  return (
                    <li key={r.week_id} className="flex flex-col gap-0.5 text-sm">
                      {film ? (
                        <>
                          <span className="text-base font-bold leading-tight">{film.title.title}</span>
                          <span>
                            {r.recommended_by ? `Picked by ${name(r.recommended_by)}` : r.winner_method === "admin" ? "Chosen by admin" : "From the Wishlist"}
                          </span>
                          <span className="font-semibold">
                            {r.status === "skipped"
                              ? "Skipped: nobody rated"
                              : r.average != null
                                ? `${stars(r.average)} ★ · ${r.ratings} ${r.ratings === 1 ? "rating" : "ratings"}`
                                : r.watched
                                  ? "Rate it to see the average"
                                  : "Watch it to see the average"}
                          </span>
                          <span className="opacity-80">{r.picks.length} {r.picks.length === 1 ? "pick" : "picks"}</span>
                        </>
                      ) : (
                        <span>{r.skip_reason === "admin" ? "Skipped by an admin" : "No picks that week"}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {filtering && shown.length === 0 ? <p>No weeks match these filters.</p> : null}
    </main>
  );
}

function chunk<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="btn btn-sm shrink-0 gap-1 pr-2">
      <span className="font-semibold opacity-70">{label}:</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent font-extrabold focus:outline-none">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
