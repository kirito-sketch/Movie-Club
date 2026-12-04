"use client";

import { useEffect, useId, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { findMentions, formatTime, parseTime } from "@/lib/discussion-rules";
import type { NewAttachment } from "@/lib/discussion";
import type { Member } from "@/lib/week";
import type { CastMember, MovieResult, SearchResponse } from "@/lib/tmdb/types";
import { Chip } from "./bits";

type Tool = "time" | "person" | "film" | "link" | null;

export type ComposerResult = { body: string; atSeconds: number | null; attachments: NewAttachment[]; mentions: string[] };

/**
 * Write a take or a reply (8.9, 8.13): the text, then optional extras. Takes are a claim of
 * 200 characters with a timestamp, a person or a link (9.6); replies add a film and an image.
 */
export function Composer({
  kind,
  groupId,
  runtime,
  cast,
  members,
  me,
  placeholder,
  submitLabel,
  autoFocus,
  initialTime,
  onSubmit,
  onCancel,
}: {
  kind: "take" | "reply";
  groupId: string;
  runtime: number | null;
  cast: CastMember[];
  members: Member[];
  me: string | null;
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  initialTime?: number | null;
  onSubmit: (r: ComposerResult) => Promise<string | null>;
  onCancel?: () => void;
}) {
  const id = useId();
  const max = kind === "take" ? 200 : 2000;
  const [body, setBody] = useState("");
  const [tool, setTool] = useState<Tool>(null);
  const [timeText, setTimeText] = useState(initialTime != null ? formatTime(initialTime) : "");
  const [atts, setAtts] = useState<NewAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caret, setCaret] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);

  const others = members.filter((m) => m.id !== me);
  const at = parseTime(timeText);
  const timeBad = timeText.trim() !== "" && (at == null || (runtime ? at > runtime * 60 : false));

  // @mention suggestions for the word being typed.
  const before = body.slice(0, caret);
  const mentionQuery = before.match(/(?:^|\s)@([\p{L}\p{N}_ ]{0,20})$/u)?.[1];
  const suggestions =
    mentionQuery != null ? others.filter((m) => m.display_name.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 5) : [];

  function insertMention(m: Member) {
    const start = before.lastIndexOf("@");
    const next = `${body.slice(0, start)}@${m.display_name} ${body.slice(caret)}`;
    setBody(next.slice(0, max));
    setCaret(start + m.display_name.length + 2);
    requestAnimationFrame(() => {
      const pos = start + m.display_name.length + 2;
      area.current?.focus();
      area.current?.setSelectionRange(pos, pos);
    });
  }

  function add(a: NewAttachment) {
    if (atts.length >= 4) return setError("Up to 4 attachments.");
    setAtts((xs) => [...xs, a]);
    setTool(null);
  }

  async function submit() {
    if (!body.trim()) return setError("Write something first.");
    if (timeBad) return setError("That time is not inside the film.");
    setBusy(true);
    setError(null);
    const err = await onSubmit({ body: body.trim(), atSeconds: at, attachments: atts, mentions: findMentions(body, others) });
    setBusy(false);
    if (err) return setError(err);
    setBody("");
    setAtts([]);
    setTimeText("");
    setTool(null);
  }

  const tools: { id: Exclude<Tool, null>; label: string }[] = [
    { id: "time", label: "Time" },
    { id: "person", label: "Person" },
    ...(kind === "reply" ? [{ id: "film" as const, label: "Film" }] : []),
    { id: "link", label: "Link" },
  ];

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <div className="relative">
        <textarea
          id={id}
          ref={area}
          value={body}
          autoFocus={autoFocus}
          maxLength={max}
          rows={kind === "take" ? 2 : 3}
          onChange={(e) => {
            setBody(e.target.value);
            setCaret(e.target.selectionStart);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            if (e.key === "Escape" && onCancel) onCancel();
          }}
          placeholder={placeholder}
          className={`w-full resize-y rounded-2xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-4 py-3 text-[#1b1514] placeholder:text-[#1b1514]/50 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none ${
            kind === "take" ? "font-display text-2xl leading-tight" : "text-base"
          }`}
        />
        <span aria-live="polite" className={`absolute bottom-2 right-3 text-xs font-bold ${body.length > max - 20 ? "text-[var(--color-marker)]" : "text-[#1b1514]/50"}`}>
          {max - body.length}
        </span>
        {suggestions.length ? (
          <ul role="listbox" aria-label="Mention someone" className="absolute left-3 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-xl border-2 border-[#1b1514] bg-[var(--color-chalk)] text-[#1b1514] shadow-[3px_3px_0_#1b1514]">
            {suggestions.map((m) => (
              <li key={m.id}>
                <button type="button" role="option" aria-selected={false} onClick={() => insertMention(m)} className="w-full px-4 py-2 text-left font-semibold hover:bg-[var(--color-sun)]">
                  @{m.display_name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {atts.length || at != null ? (
        <ul className="flex flex-wrap gap-2" aria-label="Attached">
          {at != null && !timeBad ? (
            <li>
              <Chip main={formatTime(at)} sub="in the film" after={<Remove label="Remove the time" onClick={() => setTimeText("")} />} />
            </li>
          ) : null}
          {atts.map((a, i) => (
            <li key={i}>
              <Chip
                img={a.kind === "person" ? a.profilePath : a.kind === "film" ? a.posterPath : null}
                round={a.kind === "person"}
                main={a.kind === "person" ? a.name : a.kind === "film" ? a.title : a.kind === "link" ? a.url.replace(/^https?:\/\/(www\.)?/, "") : "Image"}
                sub={a.kind === "person" ? (a.character ?? "") : a.kind === "film" && a.year ? String(a.year) : a.kind}
                after={<Remove label="Remove" onClick={() => setAtts((xs) => xs.filter((_, j) => j !== i))} />}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label mr-1">Add</span>
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-expanded={tool === t.id}
            onClick={() => setTool(tool === t.id ? null : t.id)}
            className={`btn btn-sm ${tool === t.id ? "btn-on" : ""}`}
          >
            {t.label}
          </button>
        ))}
        {kind === "reply" ? <ImageButton groupId={groupId} onAdd={(path) => add({ kind: "image", path })} onError={setError} /> : null}
        <span className="ml-auto flex gap-2">
          {onCancel ? (
            <button type="button" className="link text-sm" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {submitLabel}
          </button>
        </span>
      </div>

      {tool === "time" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm font-semibold" htmlFor={`${id}-time`}>
            Where in the film? (h:mm:ss or mm:ss)
          </label>
          <input
            id={`${id}-time`}
            value={timeText}
            inputMode="numeric"
            onChange={(e) => setTimeText(e.target.value)}
            placeholder="1:12:30"
            aria-invalid={timeBad || undefined}
            className="tap w-28 rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-3 text-[#1b1514] focus:outline-none"
          />
          {timeBad ? <span className="text-sm font-semibold text-[var(--color-marker)]">Not inside the film{runtime ? ` (${runtime} min)` : ""}</span> : null}
        </div>
      ) : tool === "person" ? (
        cast.length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="From the credits">
            {cast.slice(0, 16).map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => add({ kind: "person", name: c.name, character: c.character ?? undefined, profilePath: c.profilePath })}>
                  <Chip img={c.profilePath} round main={c.name} sub={c.character ?? ""} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">The credits are not loaded yet.</p>
        )
      ) : tool === "film" ? (
        <FilmSearch onPick={(m) => add({ kind: "film", title: m.title, year: m.year, tmdbId: m.tmdbId, posterPath: m.posterPath })} />
      ) : tool === "link" ? (
        <LinkInput onAdd={(url) => add({ kind: "link", url })} />
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-semibold text-[var(--color-marker)]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="ml-1 flex size-6 items-center justify-center rounded-full text-base font-bold hover:bg-[#1b1514]/10">
      ×
    </button>
  );
}

function LinkInput({ onAdd }: { onAdd: (url: string) => void }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const ok = /^https?:\/\/\S+\.\S+/i.test(url.trim());
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Link
      </label>
      <input
        id={id}
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (ok) onAdd(url.trim());
          }
        }}
        placeholder="https://"
        className="tap min-w-0 flex-1 rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-3 text-[#1b1514] focus:outline-none"
      />
      <button type="button" className="btn btn-sm" disabled={!ok} onClick={() => onAdd(url.trim())}>
        Attach
      </button>
    </div>
  );
}

function FilmSearch({ onPick }: { onPick: (m: MovieResult) => void }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MovieResult[]>([]);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as SearchResponse;
        setResults(data.results.filter((r): r is MovieResult => r.kind === "movie").slice(0, 6));
      } catch {
        /* aborted or offline: keep the last results */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="sr-only">
        Search for a film
      </label>
      <input
        id={id}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search for a film"
        className="tap rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-3 text-[#1b1514] focus:outline-none"
      />
      {q.trim().length >= 2 ? (
        <ul className="flex flex-wrap gap-1.5">
          {results.map((m) => (
            <li key={m.tmdbId}>
              <button type="button" onClick={() => onPick(m)}>
                <Chip img={m.posterPath} main={m.title} sub={m.year ? String(m.year) : ""} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ImageButton({ groupId, onAdd, onError }: { groupId: string; onAdd: (path: string) => void; onError: (e: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Uploading" : "Image"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 5 * 1024 * 1024) return onError("Images can be up to 5 MB.");
          setBusy(true);
          const { data } = await supabase().auth.getSession();
          const uid = data.session?.user.id;
          const ext = file.type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
          const path = `${groupId}/${uid}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase().storage.from("reply-images").upload(path, file, { contentType: file.type });
          setBusy(false);
          if (error) return onError("That image did not upload. Try again.");
          onAdd(path);
        }}
      />
    </>
  );
}
