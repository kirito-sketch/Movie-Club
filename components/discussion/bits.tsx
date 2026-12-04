"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/browser";
import { REACTION_NAMES, REACTIONS, STEPS, formatTime, splitScore } from "@/lib/discussion-rules";
import { discussionError, signedImage, type Attachment, type Reaction, type Response } from "@/lib/discussion";
import type { Member } from "@/lib/week";
import { Avatar } from "@/components/avatar/avatar";
import { TmdbImg } from "@/components/film/poster";

/** Slider colours: red for no, green for yes, plain paper for unsure. */
export const STEP_BG: Record<number, string> = {
  [-2]: "bg-[var(--color-tomato)] text-[#1b1514]",
  [-1]: "bg-[var(--color-blush)] text-[#1b1514]",
  0: "bg-[var(--color-chalk)] text-[#1b1514]",
  1: "bg-[var(--color-lime)] text-[#1b1514]",
  2: "bg-[var(--color-teal)] text-[#1b1514]",
};

export function who(members: Map<string, Member>, id: string, me: string | null) {
  return id === me ? "You" : (members.get(id)?.display_name ?? "A former member");
}

export function Face({ members, id, size = 28 }: { members: Map<string, Member>; id: string; size?: number }) {
  const m = members.get(id);
  return <Avatar name={m?.display_name ?? "A former member"} path={m?.avatar_path ?? null} preset={m?.avatar_preset ?? null} size={size} />;
}

export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function TimeChip({ seconds, onClick }: { seconds: number; onClick?: () => void }) {
  const inner = (
    <>
      <svg viewBox="0 0 16 16" aria-hidden className="size-3.5">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {formatTime(seconds)}
    </>
  );
  const cls = "inline-flex items-center gap-1 rounded-full border-2 border-[#1b1514] bg-[var(--color-sun)] px-2 py-0.5 text-sm font-bold text-[#1b1514]";
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:shadow-[2px_2px_0_#1b1514]`} aria-label={`At ${formatTime(seconds)} in the film`}>
      {inner}
    </button>
  ) : (
    <span className={cls} aria-label={`At ${formatTime(seconds)} in the film`}>
      {inner}
    </span>
  );
}

/** The agree/disagree spread as one bar of five colours, with the split score. */
export function SpreadBar({ responses, big }: { responses: Response[]; big?: boolean }) {
  const counts = STEPS.map((s) => responses.filter((r) => r.step === s.step).length);
  const total = responses.length;
  const split = splitScore(responses.map((r) => r.step));
  const agree = responses.filter((r) => r.step > 0).length;
  const disagree = responses.filter((r) => r.step < 0).length;
  const summary = total
    ? `${agree} agree, ${disagree} disagree, ${counts[2]} unsure`
    : "No answers yet";
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={summary}
        className={`flex w-full overflow-hidden rounded-full border-2 border-[#1b1514] ${big ? "h-5" : "h-3"} ${total ? "" : "bg-[var(--color-chalk)]/50"}`}
      >
        {total
          ? STEPS.map((s, i) =>
              counts[i] ? <span key={s.step} className={STEP_BG[s.step]} style={{ width: `${(counts[i] / total) * 100}%` }} /> : null,
            )
          : null}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
        <span>{summary}</span>
        {split != null && split >= 0.6 ? <span className="note text-lg text-[var(--ink-note,var(--color-marker))]">split!</span> : null}
      </p>
    </div>
  );
}

/**
 * Your answer on the 5-step slider (8.9). Any step except unsure opens a 140-character reason.
 */
export function StepPicker({
  takeId,
  mine,
  onSaved,
}: {
  takeId: string;
  mine: Response | null;
  onSaved: () => void;
}) {
  const name = useId();
  const [step, setStep] = useState<number | null>(mine?.step ?? null);
  const [reason, setReason] = useState(mine?.reason ?? "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(next: number | null, why: string | null) {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase().rpc("respond_take", { p_take: takeId, p_step: next, p_reason: why });
    setBusy(false);
    if (e) return setError(discussionError(e.message));
    onSaved();
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Where do you stand?" className="grid grid-cols-5 gap-1.5">
        {STEPS.map((s) => {
          const on = step === s.step;
          return (
            <label
              key={s.step}
              className={`tap relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-[2.5px] border-[#1b1514] px-1 py-1.5 text-center text-[0.7rem] font-bold leading-tight transition sm:text-xs ${
                on ? `${STEP_BG[s.step]} -translate-y-0.5 shadow-[3px_3px_0_#1b1514]` : "bg-[var(--color-chalk)]/70 text-[#1b1514] hover:bg-[var(--color-chalk)]"
              }`}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={on}
                disabled={busy}
                onChange={() => {
                  setStep(s.step);
                  if (s.step === 0) {
                    setOpen(false);
                    save(0, null);
                  } else {
                    setOpen(true);
                    save(s.step, reason || null);
                  }
                }}
              />
              <span aria-hidden className="text-base leading-none">{["−−", "−", "?", "+", "++"][s.step + 2]}</span>
              <span>{s.label}</span>
            </label>
          );
        })}
      </div>
      {open && step != null && step !== 0 ? (
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            save(step, reason || null).then(() => setOpen(false));
          }}
        >
          <label className="sr-only" htmlFor={`${name}-why`}>
            Why? (optional)
          </label>
          <input
            id={`${name}-why`}
            value={reason}
            maxLength={140}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why? (optional, 140 characters)"
            className="tap flex-1 rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-3 text-[#1b1514] placeholder:text-[#1b1514]/50 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none"
          />
          <button type="submit" className="btn btn-sm" disabled={busy}>
            Add reason
          </button>
        </form>
      ) : null}
      {mine ? (
        <button type="button" className="link self-start text-sm" onClick={() => { setStep(null); setReason(""); setOpen(false); save(null, null); }}>
          Take back my answer
        </button>
      ) : null}
      {error ? <p role="alert" className="text-sm font-semibold text-[var(--color-marker)]">{error}</p> : null}
    </div>
  );
}

/** One tap from the set of 6 (8.13). Shows the counts; your own is ringed. */
export function Reactions({
  target,
  targetType,
  reactions,
  me,
  members,
  onChange,
  disabled,
}: {
  target: string;
  targetType: "take" | "reply";
  reactions: Reaction[];
  me: string | null;
  members: Map<string, Member>;
  onChange: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const mine = reactions.find((r) => r.profile_id === me)?.emoji ?? null;
  const used = REACTIONS.map((e) => ({ e, people: reactions.filter((r) => r.emoji === e).map((r) => r.profile_id) })).filter((x) => x.people.length);

  async function pick(e: string | null) {
    setOpen(false);
    await supabase().rpc("react", { p_target_type: targetType, p_target: target, p_emoji: e });
    onChange();
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {used.map(({ e, people }) => (
        <button
          key={e}
          type="button"
          disabled={disabled}
          onClick={() => pick(mine === e ? null : e)}
          aria-pressed={mine === e}
          title={people.map((p) => who(members, p, me)).join(", ")}
          aria-label={`${REACTION_NAMES[e]}, ${people.length}${mine === e ? ", yours" : ""}`}
          className={`flex h-8 items-center gap-1 rounded-full border-2 px-2 text-sm font-bold ${
            mine === e ? "border-[#1b1514] bg-[var(--color-sun)] text-[#1b1514]" : "border-text/30 hover:border-text"
          }`}
        >
          <span aria-hidden>{e}</span>
          {people.length}
        </button>
      ))}
      {disabled ? null : (
        <div className="relative">
          <button
            type="button"
            aria-expanded={open}
            aria-label="React"
            onClick={() => setOpen((o) => !o)}
            className="flex h-8 w-10 items-center justify-center rounded-full border-2 border-dashed border-text/40 text-sm font-bold hover:border-text"
          >
            <span aria-hidden>☺+</span>
          </button>
          {open ? (
            <div role="menu" className="absolute bottom-full left-0 z-20 mb-1 flex gap-1 rounded-full border-2 border-[#1b1514] bg-[var(--color-chalk)] p-1 shadow-[3px_3px_0_#1b1514]">
              {REACTIONS.map((e) => (
                <button
                  key={e}
                  role="menuitem"
                  type="button"
                  aria-label={REACTION_NAMES[e]}
                  onClick={() => pick(e)}
                  className={`flex size-10 items-center justify-center rounded-full text-xl transition hover:scale-125 ${mine === e ? "bg-[var(--color-sun)]" : ""}`}
                >
                  {e}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ImageAttachment({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    signedImage(path).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [path]);
  if (!url) return <span className="block h-40 w-56 animate-pulse rounded-xl bg-text/10" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      {/* eslint-disable-next-line @next/next/no-img-element -- signed, private upload */}
      <img src={url} alt="Image attached to the post" className="max-h-72 max-w-full rounded-xl border-2 border-[#1b1514] object-contain" />
    </a>
  );
}

export function AttachmentList({ items }: { items: Attachment[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((a) => (
        <li key={a.id}>
          {a.kind === "image" ? (
            <ImageAttachment path={a.payload.path} />
          ) : a.kind === "link" ? (
            <a href={a.payload.url} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-72 items-center gap-2 rounded-xl border-2 border-[#1b1514] bg-[var(--color-chalk)] px-3 py-1.5 text-sm font-semibold text-[#1b1514] hover:shadow-[2px_2px_0_#1b1514]">
              <span aria-hidden>↗</span>
              <span className="truncate">{a.payload.title || new URL(a.payload.url).hostname.replace(/^www\./, "")}</span>
            </a>
          ) : (
            <Chip
              img={a.kind === "person" ? a.payload.profilePath : a.payload.posterPath}
              round={a.kind === "person"}
              main={a.kind === "person" ? a.payload.name : a.payload.title}
              sub={a.kind === "person" ? (a.payload.character ?? a.payload.job ?? "") : a.payload.year ? String(a.payload.year) : ""}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

export function Chip({ img, round, main, sub, after }: { img?: string | null; round?: boolean; main: string; sub?: string; after?: ReactNode }) {
  return (
    <span className="inline-flex max-w-72 items-center gap-2 rounded-xl border-2 border-[#1b1514] bg-[var(--color-chalk)] py-1 pl-1 pr-3 text-sm text-[#1b1514]">
      <TmdbImg path={img} size="w92" alt="" className={`size-8 shrink-0 ${round ? "rounded-full" : "rounded-md"}`} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-bold">{main}</span>
        {sub ? <span className="truncate text-xs opacity-70">{sub}</span> : null}
      </span>
      {after}
    </span>
  );
}

/** Body text with @mentions in bold. */
export function Body({ text, members, className = "" }: { text: string; members: Member[]; className?: string }) {
  const names = [...members].map((m) => m.display_name).sort((a, b) => b.length - a.length);
  if (!names.length) return <p className={`whitespace-pre-line ${className}`}>{text}</p>;
  const re = new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))(?![\\p{L}\\p{N}_])`, "giu");
  const parts = text.split(re);
  return (
    <p className={`whitespace-pre-line ${className}`}>
      {parts.map((p, i) => (i % 2 ? <b key={i} className="rounded bg-[var(--color-sun)]/70 px-0.5 text-[#1b1514]">{p}</b> : p))}
    </p>
  );
}
