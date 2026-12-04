"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { supabase, authHeaders } from "@/lib/supabase/browser";
import { LINK_TAGS, embedFor, type LinkTag } from "@/lib/discussion-rules";
import { discussionError, useLive } from "@/lib/discussion";
import { hasWatched, useMembers, type Member } from "@/lib/week";
import type { TitleRow } from "@/lib/films";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Button } from "@/components/ui";
import { Note } from "@/components/ui/hand";
import { Sheet } from "@/components/ui/sheet";
import { Face, who } from "./bits";

type Preview = { title?: string; site?: string; image?: string; description?: string };

type LinkRow = {
  id: string;
  url: string;
  tag: LinkTag;
  note: string | null;
  contains_spoilers: boolean;
  preview: Preview;
  shared_by: string;
  pinned_at: string | null;
  created_at: string;
  sharers: { profile_id: string }[];
  likes: { profile_id: string }[];
};

type State = { links: LinkRow[]; hidden: number; watched: boolean };

async function loadLinks(groupId: string, titleId: string, me: string): Promise<State> {
  const db = supabase();
  const [{ data }, { data: hidden }, watched] = await Promise.all([
    db
      .from("links")
      .select("id, url, tag, note, contains_spoilers, preview, shared_by, pinned_at, created_at, sharers:link_sharers(profile_id), likes:link_likes(profile_id)")
      .eq("group_id", groupId)
      .eq("title_id", titleId),
    db.rpc("spoiler_link_count", { p_group: groupId, p_title: titleId }),
    hasWatched(titleId, me),
  ]);
  return { links: (data ?? []) as unknown as LinkRow[], hidden: Number(hidden ?? 0), watched };
}

/** Pinned first (in pin order), then most liked, then newest (8.14). */
function sortLinks(links: LinkRow[]) {
  return [...links].sort((a, b) => {
    if (!!a.pinned_at !== !!b.pinned_at) return a.pinned_at ? -1 : 1;
    if (a.pinned_at && b.pinned_at) return a.pinned_at.localeCompare(b.pinned_at);
    return b.likes.length - a.likes.length || b.created_at.localeCompare(a.created_at);
  });
}

/**
 * The Making Of tab (8.14, 9.5): interviews, behind-the-scenes, essays. Spoiler links stay out
 * of reach (RLS) until you have watched; you only see how many are waiting.
 */
export function MakingOf({ groupId, title }: { groupId: string; title: TitleRow }) {
  const session = useSession();
  const me = session.status === "ready" ? session.profile.id : null;
  const isAdmin = useReadyGroup().role !== "member";
  const { members } = useMembers(groupId);
  const [s, setS] = useState<State | null>(null);
  const [sharing, setSharing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const fetchState = useCallback(async () => (me ? loadLinks(groupId, title.id, me) : null), [groupId, title.id, me]);
  const load = useCallback(async () => setS(await fetchState()), [fetchState]);
  useEffect(() => {
    let alive = true;
    fetchState().then((v) => alive && setS(v));
    return () => {
      alive = false;
    };
  }, [fetchState]);
  useLive(me ? `links:${groupId}:${title.id}` : null, ["links", "link_likes", "link_sharers"], `group_id=eq.${groupId}`, load);

  if (!s || !me) return null;
  const links = sortLinks(s.links);
  const pins = links.filter((l) => l.pinned_at).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-4xl uppercase leading-none">Making Of</h3>
          <p className="text-sm text-muted">Interviews, behind the scenes, essays. Most liked first.</p>
        </div>
        <Button variant="primary" onClick={() => setSharing(true)}>
          Share a link
        </Button>
      </div>
      {flash ? (
        <p role="status" className="note text-2xl">
          {flash}
        </p>
      ) : null}

      {links.length ? (
        <ul className="grid gap-5 xl:grid-cols-2">
          {links.map((l) => (
            <li key={l.id}>
              <LinkCard
                link={l}
                me={me}
                members={members}
                isAdmin={isAdmin}
                canPin={pins < 3 || !!l.pinned_at}
                onChange={load}
              />
            </li>
          ))}
        </ul>
      ) : !s.hidden ? (
        <div className="flex flex-col items-start gap-2">
          <Note tilt={-2} className="text-3xl">
            nothing here yet
          </Note>
          <p className="max-w-md text-muted">Found a great interview or video essay about this film? Share it with the group.</p>
        </div>
      ) : null}

      {s.hidden ? (
        <div className="relative overflow-hidden rounded-3xl border-[2.5px] border-dashed border-text/50 p-6">
          <div aria-hidden className="pointer-events-none absolute inset-0 flex gap-4 p-4 opacity-40 blur-md">
            {Array.from({ length: Math.min(s.hidden, 3) }).map((_, i) => (
              <span key={i} className="h-full flex-1 rounded-2xl bg-[var(--color-marker)]" />
            ))}
          </div>
          <p className="relative font-display text-2xl uppercase leading-tight">
            {s.hidden} {s.hidden === 1 ? "link has" : "links have"} spoilers
          </p>
          <p className="relative text-muted">{s.watched ? "" : "Mark the film watched to see them."}</p>
        </div>
      ) : null}

      {sharing ? (
        <ShareLinkSheet
          groupId={groupId}
          title={title}
          onClose={() => setSharing(false)}
          onDone={async (merged) => {
            setSharing(false);
            setFlash(merged ? "already here! added you as “also shared by”" : "shared!");
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

function LinkCard({
  link,
  me,
  members,
  isAdmin,
  canPin,
  onChange,
}: {
  link: LinkRow;
  me: string;
  members: Map<string, Member>;
  isAdmin: boolean;
  canPin: boolean;
  onChange: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const embed = embedFor(link.url);
  const p = link.preview ?? {};
  const host = (() => {
    try {
      return new URL(link.url).hostname.replace(/^www\./, "");
    } catch {
      return link.url;
    }
  })();
  const liked = link.likes.some((l) => l.profile_id === me);
  const mine = link.shared_by === me;
  const tag = LINK_TAGS.find((t) => t.id === link.tag)?.label ?? link.tag;
  const heading = p.title || host;

  async function rpc(name: string, args: Record<string, unknown>) {
    setError(null);
    const { error: e } = await supabase().rpc(name, args);
    if (e) setError(discussionError(e.message));
    onChange();
  }

  const thumb = p.image && imgOk ? (
    // eslint-disable-next-line @next/next/no-img-element -- image from the linked page's own metadata
    <img src={p.image} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setImgOk(false)} className="aspect-video w-full object-cover" />
  ) : (
    <span className="flex aspect-video w-full items-center justify-center bg-[var(--color-sun)] p-6 text-center font-display text-3xl uppercase leading-none text-[#1b1514]">
      {tag}
    </span>
  );

  return (
    <article
      aria-label={heading}
      className="flex h-full flex-col overflow-hidden rounded-3xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] text-[#1b1514] shadow-[5px_5px_0_#1b1514]"
    >
      <div className="relative border-b-[2.5px] border-[#1b1514] bg-black">
        {embed && embed.kind !== "instagram" && playing ? (
          <iframe
            src={embed.kind === "youtube" ? `https://www.youtube-nocookie.com/embed/${embed.id}?autoplay=1` : `https://player.vimeo.com/video/${embed.id}?autoplay=1`}
            title={heading}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="aspect-video w-full"
          />
        ) : embed && embed.kind !== "instagram" ? (
          <button type="button" onClick={() => setPlaying(true)} className="group relative block w-full" aria-label={`Play ${heading}`}>
            {thumb}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-16 items-center justify-center rounded-full border-[3px] border-[#1b1514] bg-[var(--color-marker)] text-white shadow-[3px_3px_0_#1b1514] transition group-hover:scale-110">
                <svg viewBox="0 0 24 24" aria-hidden className="ml-1 size-7 fill-current">
                  <path d="M6 4l15 8-15 8z" />
                </svg>
              </span>
            </span>
          </button>
        ) : (
          <a href={link.url} target="_blank" rel="noreferrer noopener" className="block" aria-label={`Open ${heading} on ${host}`}>
            {thumb}
          </a>
        )}
        {link.pinned_at ? (
          <span className="absolute left-3 top-3 rotate-[-4deg] rounded-md border-2 border-[#1b1514] bg-[var(--color-sun)] px-2 py-0.5 text-xs font-bold uppercase">Pinned</span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide">
          <span className="rounded-full bg-[#1b1514] px-2 py-0.5 text-[var(--color-chalk)]">{tag}</span>
          {link.contains_spoilers ? <span className="rounded-full bg-[var(--color-marker)] px-2 py-0.5 text-white">Spoilers</span> : null}
          <span className="opacity-60">{p.site || host}</span>
        </div>
        <a href={link.url} target="_blank" rel="noreferrer noopener" className="text-lg font-extrabold leading-snug hover:underline">
          {heading}
        </a>
        {link.note ? <p className="font-hand text-2xl font-semibold leading-none text-[var(--color-marker)]">“{link.note}”</p> : null}
        <p className="mt-auto flex flex-wrap items-center gap-1.5 pt-2 text-sm">
          <Face members={members} id={link.shared_by} size={22} />
          <span>
            Shared by <b>{who(members, link.shared_by, me)}</b>
            {link.sharers.length ? (
              <>
                , also shared by <b>{link.sharers.map((x) => who(members, x.profile_id, me)).join(", ")}</b>
              </>
            ) : null}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={liked}
            disabled={mine}
            onClick={() => rpc("like_link", { p_link: link.id, p_on: !liked })}
            aria-label={`${liked ? "Unlike" : "Like"}, ${link.likes.length} ${link.likes.length === 1 ? "like" : "likes"}`}
            title={mine ? "Your link" : undefined}
            className={`btn btn-sm ${liked ? "btn-on" : ""}`}
          >
            <span aria-hidden>{liked ? "♥" : "♡"}</span> {link.likes.length}
          </button>
          {isAdmin ? (
            <button type="button" className="link text-sm" disabled={!canPin} onClick={() => rpc("pin_link", { p_link: link.id, p_on: !link.pinned_at })}>
              {link.pinned_at ? "Unpin" : "Pin"}
            </button>
          ) : null}
          {mine || isAdmin ? (
            <button
              type="button"
              className="link text-sm"
              onClick={() => window.confirm("Remove this link?") && rpc("delete_link", { p_link: link.id })}
            >
              Remove
            </button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="text-sm font-semibold text-[var(--color-marker)]">
            {error}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function ShareLinkSheet({
  groupId,
  title,
  onClose,
  onDone,
}: {
  groupId: string;
  title: TitleRow;
  onClose: () => void;
  onDone: (merged: boolean) => void;
}) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<{ url: string; data: Preview } | null>(null);
  const [tag, setTag] = useState<LinkTag | null>(null);
  const [note, setNote] = useState("");
  const [spoilers, setSpoilers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = url.trim();
  const valid = /^https?:\/\/\S+\.\S+/i.test(clean);

  // Fetch the preview a moment after the URL settles (9.5 step 2).
  useEffect(() => {
    if (!valid) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/links/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ url: clean }),
          signal: ctrl.signal,
        });
        const j = (await res.json()) as { preview?: Preview };
        setPreview({ url: clean, data: j.preview ?? {} });
      } catch {
        /* aborted or offline: post without a preview */
      }
    }, 450);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [clean, valid]);

  const shown = preview?.url === clean ? preview.data : null;

  async function post() {
    if (!valid) return setError("Paste a web link first.");
    if (!tag) return setError("Choose a tag first.");
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase().rpc("share_link", {
      p_group: groupId,
      p_title: title.id,
      p_url: clean,
      p_tag: tag,
      p_note: note || null,
      p_spoilers: spoilers,
      p_preview: shown ?? {},
    });
    setBusy(false);
    if (e) return setError(discussionError(e.message));
    onDone(!!(data as { merged?: boolean } | null)?.merged);
  }

  return (
    <Sheet
      title="Share a link"
      onClose={onClose}
      paper="var(--color-sun)"
      footer={
        <Button variant="primary" busy={busy} onClick={post}>
          Post
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-url`} className="label">
            Link about {title.title}
          </label>
          <input
            id={`${id}-url`}
            type="url"
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a YouTube, Vimeo, Instagram or article link"
            className="tap rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-4 text-[#1b1514] placeholder:text-[#1b1514]/50 focus:shadow-[3px_3px_0_#1b1514] focus:outline-none"
          />
        </div>

        {valid ? (
          <div className="flex gap-3 rounded-2xl border-2 border-[#1b1514] bg-[var(--color-chalk)] p-3 text-[#1b1514]" aria-live="polite">
            {shown?.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- preview from the linked page
              <img src={shown.image} alt="" referrerPolicy="no-referrer" className="aspect-video w-32 shrink-0 rounded-lg object-cover" />
            ) : null}
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-bold uppercase opacity-60">{shown?.site ?? "Fetching preview"}</span>
              <span className="line-clamp-2 font-bold">{shown?.title ?? clean}</span>
            </div>
          </div>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-1.5">Tag (choose one)</legend>
          <div className="flex flex-wrap gap-1.5">
            {LINK_TAGS.map((t) => (
              <label key={t.id} className={`btn btn-sm cursor-pointer ${tag === t.id ? "btn-on" : ""}`}>
                <input type="radio" name={`${id}-tag`} className="sr-only" checked={tag === t.id} onChange={() => setTag(t.id)} />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-note`} className="label">
            Why it is worth it (optional)
          </label>
          <input
            id={`${id}-note`}
            value={note}
            maxLength={140}
            onChange={(e) => setNote(e.target.value)}
            placeholder="The bit at 12:00 about the diner scene"
            className="tap rounded-xl border-[2.5px] border-[#1b1514] bg-[var(--color-chalk)] px-4 text-[#1b1514] placeholder:text-[#1b1514]/50 focus:outline-none"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-lg font-semibold">
          <input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} className="size-6 accent-[var(--color-marker)]" />
          Contains spoilers
          <span className="text-sm font-normal text-muted">(hidden from anyone who has not watched)</span>
        </label>

        {error ? (
          <p role="alert" className="font-semibold text-[var(--color-marker)]">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
