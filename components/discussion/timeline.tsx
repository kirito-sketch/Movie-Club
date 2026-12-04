"use client";

import { BUCKET_SECONDS, buckets, formatTime, peaks, type Moment } from "@/lib/discussion-rules";

/**
 * The film timeline (8.10): every timestamped take and reply in 2-minute buckets. Desktop draws
 * a strip across the runtime with peaks; phones get the 5 busiest moments, then all in order.
 */
export function Timeline({
  posts,
  runtime,
  onOpen,
}: {
  posts: { id: string; at_seconds: number | null }[];
  runtime: number | null;
  onOpen: (m: Moment) => void;
}) {
  const moments = buckets(posts);
  if (!moments.length) return null;
  const length = Math.max((runtime ?? 0) * 60, moments[moments.length - 1].start + BUCKET_SECONDS);
  const top = Math.max(...moments.map((m) => m.count));
  const busiest = peaks(moments);
  const label = (m: Moment) => `${formatTime(m.start)} to ${formatTime(m.start + BUCKET_SECONDS)}, ${m.count} ${m.count === 1 ? "comment" : "comments"}`;

  return (
    <section aria-labelledby="timeline-h" className="flex flex-col gap-3">
      <h3 id="timeline-h" className="font-display text-3xl uppercase leading-none">
        Film timeline
      </h3>

      {/* Desktop: the strip. */}
      <div className="hidden sm:block">
        <ul className="relative h-24 rounded-2xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)]/60" aria-label="Moments across the film">
          {moments.map((m) => {
            const left = (m.start / length) * 100;
            const h = 20 + (m.count / top) * 70;
            const peak = busiest[0] === m;
            return (
              <li key={m.start} className="absolute bottom-0" style={{ left: `${left}%`, width: `${Math.max((BUCKET_SECONDS / length) * 100, 1.8)}%` }}>
                <button
                  type="button"
                  onClick={() => onOpen(m)}
                  aria-label={label(m)}
                  title={label(m)}
                  className={`group block w-full rounded-t-md border-2 border-b-0 border-[#1b1514] transition hover:-translate-y-0.5 ${peak ? "bg-[var(--color-marker)]" : "bg-[var(--color-sun)]"}`}
                  style={{ height: `${h}px` }}
                >
                  <span className="sr-only">{label(m)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-1 flex justify-between text-xs font-bold text-muted">
          <span>0:00</span>
          <span>{formatTime(length / 2)}</span>
          <span>{formatTime(length)}</span>
        </div>
      </div>

      {/* Phones: busiest first, then every moment in time order. */}
      <div className="flex flex-col gap-3 sm:hidden">
        <p className="label">Busiest moments</p>
        <MomentList moments={busiest} onOpen={onOpen} label={label} />
        {moments.length > busiest.length ? (
          <details>
            <summary className="link text-sm">All {moments.length} moments in order</summary>
            <MomentList moments={moments} onOpen={onOpen} label={label} />
          </details>
        ) : null}
      </div>
    </section>
  );
}

function MomentList({ moments, onOpen, label }: { moments: Moment[]; onOpen: (m: Moment) => void; label: (m: Moment) => string }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {moments.map((m) => (
        <li key={m.start}>
          <button
            type="button"
            onClick={() => onOpen(m)}
            aria-label={label(m)}
            className="tap flex w-full items-center gap-3 rounded-xl border-2 border-[#1b1514] bg-[var(--color-chalk)] px-3 text-left text-[#1b1514]"
          >
            <b className="w-16 tabular-nums">{formatTime(m.start)}</b>
            <span className="h-3 rounded-full bg-[var(--color-marker)]" style={{ width: `${Math.min(m.count * 14, 140)}px` }} aria-hidden />
            <span className="ml-auto text-sm font-semibold">{m.count}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
