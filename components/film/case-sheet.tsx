"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { runtimeText } from "@/lib/films";
import { average, fetchProgress, stars, useMembers, type Progress } from "@/lib/week";
import type { WishlistEntry } from "@/lib/wishlist";
import { Sheet } from "@/components/ui/sheet";
import { StarRow } from "@/components/week/stars";
import { BookCover, TmdbImg } from "./poster";

type Tab = "film" | "why" | "ratings";
const TABS: { id: Tab; label: string }[] = [
  { id: "film", label: "Film" },
  { id: "why", label: "Why" },
  { id: "ratings", label: "Ratings" },
];

const INK = "#1b1514";

/** The disc: silver, with the film's still printed on the label and a hole in the middle. */
function Disc({ path }: { path: string | null }) {
  return (
    <span
      aria-hidden
      className="absolute inset-0 rounded-full border-2 shadow-[0_10px_24px_-10px_rgb(0_0_0/0.7)]"
      style={{
        borderColor: INK,
        background:
          "repeating-radial-gradient(circle at 50% 50%, rgb(255 255 255/0.10) 0 1px, transparent 1px 3px), conic-gradient(from 20deg, #cfd3d8, #f6f3ee, #b9c7d8, #efe0cf, #d3d9e2, #f7f4ef, #c7cdd6, #e9dccb, #cfd3d8)",
      }}
    >
      <span className="absolute inset-[24%] overflow-hidden rounded-full border-2" style={{ borderColor: INK }}>
        <TmdbImg path={path} size="w300" alt="" className="size-full" />
      </span>
      <span className="absolute inset-[44%] rounded-full border-2" style={{ borderColor: INK, background: "var(--color-ink)" }} />
    </span>
  );
}

/** The case with its disc sliding out to the right, like a record peeking from its sleeve. */
function CaseAndDisc({ e }: { e: WishlistEntry }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto w-[min(86vw,21rem)] shrink-0 landscape:mx-0 landscape:w-[min(46vw,58dvh,22rem)]">
      {/* The case takes the left 56%; the rest is room for the disc to come out. */}
      <div className="relative w-[56%]">
        <motion.div
          className="absolute left-[4%] top-1/2 aspect-square w-[92%] -translate-y-1/2"
          initial={reduce ? false : { x: "0%", rotate: -40 }}
          animate={{ x: "52%", rotate: 0 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 140, damping: 18 }}
        >
          <Disc path={e.title.backdrop_path ?? e.title.poster_path} />
        </motion.div>
        <BookCover
          title={e.title}
          groupTitle={e.gt}
          size="w500"
          eager
          className="relative border-2 border-[#1b1514] shadow-[6px_8px_0_rgb(0_0_0/0.25)]"
        />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 border-b-2 border-dashed border-text/25 py-2 last:border-b-0">
      <dt className="w-24 shrink-0 font-hand text-lg font-semibold leading-6 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 font-bold leading-6">{children}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-2 py-3">
      <span className="font-hand text-lg font-semibold leading-none opacity-70">{label}</span>
      <span className="font-display text-3xl leading-none">{value == null ? "–" : `★${stars(value)}`}</span>
    </div>
  );
}

/**
 * A film from the shelf, opened (D87): the case with its disc out, a few facts in a table,
 * why it was recommended, and the group's lowest, average and highest stars along the bottom.
 * Side by side in landscape, stacked in portrait.
 */
export function CaseSheet({
  e,
  groupId,
  me,
  country,
  watched = false,
  onClose,
  children,
}: {
  e: WishlistEntry;
  groupId: string;
  me: string;
  country: string;
  watched?: boolean;
  onClose: () => void;
  /** Actions for where it was opened from, such as Choose this. */
  children?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("film");
  const [progress, setProgress] = useState<Progress[] | null>(null);
  const { members } = useMembers(groupId);
  const t = e.title;

  useEffect(() => {
    let alive = true;
    fetchProgress(groupId, t.id).then((p) => alive && setProgress(p));
    return () => {
      alive = false;
    };
  }, [groupId, t.id]);

  const rated = (progress ?? []).filter((p) => p.score != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  // The recommender's stars count too, even before the group has watched it.
  const scores = rated.map((p) => p.score as number);
  if (e.adderScore != null && !rated.some((p) => p.profile_id === e.added_by)) scores.push(e.adderScore);
  const low = scores.length ? Math.min(...scores) : null;
  const high = scores.length ? Math.max(...scores) : null;
  const avg = average(scores);
  const adder = e.added_by === me ? "You" : (e.adder?.display_name ?? "A former member");
  const streaming = (t.streaming_by_country?.[country] ?? []).map((s) => s.name);
  const name = (id: string) => (id === me ? "You" : (members.get(id)?.display_name ?? "A former member"));

  return (
    <Sheet
      title={t.title}
      onClose={onClose}
      wide
      footer={
        <>
          {children}
          <Link href={`/g/${groupId}/t/${t.id}`} className="btn btn-sm">
            Open the film
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-6 landscape:flex-row landscape:items-start landscape:gap-8">
        <CaseAndDisc e={e} />

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {watched ? (
              <span className="rounded-full border-2 border-[#1b1514] bg-lime px-2.5 py-0.5 text-xs font-extrabold text-[#1b1514]">
                Watched by the group
              </span>
            ) : null}
            {t.genres.slice(0, 3).map((g) => (
              <span key={g} className="rounded-full border-2 border-text/70 px-2.5 py-0.5 text-xs font-bold">
                {g}
              </span>
            ))}
          </div>

          <div
            className="grid grid-cols-3 divide-x-2 divide-dashed divide-[#1b1514]/30 rounded-2xl border-[2.5px] border-[#1b1514] bg-raised text-[#1b1514]"
            aria-label="The group's stars"
          >
            <Stat label="Lowest" value={low} />
            <Stat label="Average" value={avg} />
            <Stat label="Highest" value={high} />
          </div>

          <div role="tablist" aria-label="About this film" className="flex gap-1 border-b-2 border-text/80">
            {TABS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={`tap -mb-[2px] rounded-t-xl border-2 border-b-0 px-4 font-display text-lg uppercase ${
                  tab === x.id ? "border-text/80 bg-[var(--paper)]" : "border-transparent text-muted"
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="min-h-40">
            {tab === "film" ? (
              <dl>
                {t.director ? <Row label="Director">{t.director}</Row> : null}
                {t.year ? <Row label="Released">{t.year}</Row> : null}
                {t.runtime ? <Row label="Runtime">{runtimeText(t.runtime)}</Row> : null}
                {t.certification_by_country?.[country] ? <Row label="Rated">{t.certification_by_country[country]}</Row> : null}
                {t.genres.length ? <Row label="Genres">{t.genres.join(", ")}</Row> : null}
                {streaming.length ? <Row label="Streaming">{streaming.join(", ")}</Row> : null}
                {t.overview ? (
                  <Row label="Story">
                    <span className="font-normal">{t.overview}</span>
                  </Row>
                ) : null}
              </dl>
            ) : tab === "why" ? (
              <div className="flex flex-col gap-3">
                <p className="text-lg">
                  <b>{adder}</b>{" "}
                  {e.adderScore != null ? (
                    <>
                      {e.added_by === me ? "have" : "has"} seen it: <b>★ {stars(e.adderScore)}</b>
                    </>
                  ) : (
                    <>{e.added_by === me ? "want" : "wants"} to see it</>
                  )}
                </p>
                {e.pitch ? <p className="note text-3xl leading-tight">&ldquo;{e.pitch}&rdquo;</p> : <p className="text-muted">No reason given.</p>}
              </div>
            ) : progress === null ? (
              <p className="text-muted">Loading ratings</p>
            ) : rated.length ? (
              <ul className="flex flex-col gap-2.5">
                {rated.map((p) => (
                  <li key={p.profile_id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate font-bold">{name(p.profile_id)}</span>
                    <StarRow value={p.score} size={16} />
                    <span className="w-8 text-right font-bold">{stars(p.score)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Nobody in the group has rated it yet.</p>
            )}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
