"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { supabase } from "@/lib/supabase/browser";
import { runtimeText } from "@/lib/films";
import { fetchWishlist, setMeToo, type WishlistEntry } from "@/lib/wishlist";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Button, Notice, Splash } from "@/components/ui";
import { AddTitleSheet } from "./add-title-sheet";
import { BookCover } from "./poster";

type Sort = "newest" | "me_too" | "shortest" | "longest";

const SORTS: { id: Sort; label: string }[] = [
  { id: "newest", label: "Newest" },
  { id: "me_too", label: "Most Me too" },
  { id: "shortest", label: "Shortest first" },
  { id: "longest", label: "Longest first" },
];

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="label">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tap rounded-lg border border-line bg-surface px-3 text-sm"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Card({
  e,
  groupId,
  myId,
  canRemove,
  fresh,
  onMeToo,
  onRemove,
}: {
  e: WishlistEntry;
  groupId: string;
  myId: string;
  canRemove: boolean;
  fresh: boolean;
  onMeToo: (e: WishlistEntry) => void;
  onRemove: (e: WishlistEntry) => void;
}) {
  const mine = e.me_toos.some((m) => m.profile_id === myId);
  const own = e.added_by === myId;
  const adder = own ? "you" : (e.adder?.display_name ?? "a former member");
  return (
    <motion.li layout="position" className="flex flex-col gap-3" transition={{ duration: 0.25 }}>
      <Link href={`/g/${groupId}/t/${e.title.id}`} className="group relative block rounded-[var(--radius-frame)] focus-visible:outline-offset-4">
        <motion.span layoutId={fresh ? `poster-${e.title.tmdb_id}` : undefined} className="block" transition={{ duration: 0.3, ease: "easeOut" }}>
          <BookCover title={e.title} groupTitle={e.gt} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none" />
        </motion.span>
        {fresh ? (
          <span className="absolute left-2 top-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-ink">New</span>
        ) : null}
        {e.lost_votes > 0 ? (
          <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-xs text-text backdrop-blur">
            Lost a vote
          </span>
        ) : null}
        <span className="sr-only">
          {e.title.title}
          {e.title.year ? ` (${e.title.year})` : ""}
        </span>
      </Link>
      <div className="flex flex-col gap-1">
        <p className="font-serif text-lg leading-tight">
          {e.title.title} {e.title.year ? <span className="text-sm text-muted">{e.title.year}</span> : null}
        </p>
        <p className="text-xs text-muted">
          {[runtimeText(e.title.runtime), `Added by ${adder}`].filter(Boolean).join(" · ")}
        </p>
        {e.pitch ? <p className="line-clamp-3 font-serif text-sm italic text-text/80">&ldquo;{e.pitch}&rdquo;</p> : null}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {own ? (
          <span className="text-xs text-muted">
            {e.me_toos.length ? `${e.me_toos.length} Me too` : "No Me too yet"}
          </span>
        ) : (
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => onMeToo(e)}
            className={`tap rounded-full border px-4 text-sm transition ${
              mine ? "border-accent/60 bg-accent/10 text-accent" : "border-line text-text hover:border-white/25"
            }`}
          >
            Me too{e.me_toos.length ? ` · ${e.me_toos.length}` : ""}
          </button>
        )}
        {canRemove || own ? (
          <button
            type="button"
            onClick={() => onRemove(e)}
            className="tap rounded-full px-3 text-xs text-muted hover:text-danger"
            aria-label={`Remove ${e.title.title} from the Wishlist`}
          >
            Remove
          </button>
        ) : null}
      </div>
    </motion.li>
  );
}

/** The group's long list of films to watch someday (PRD 7.6). */
export function WishlistPage() {
  const { group, role } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile : null;
  const [items, setItems] = useState<WishlistEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: string; text: string; undo?: () => void } | null>(null);
  const [addedBy, setAddedBy] = useState("all");
  const [service, setService] = useState("all");
  const [sort, setSort] = useState<Sort>("newest");
  const country = me?.country ?? "IN";

  useEffect(() => {
    let alive = true;
    fetchWishlist(group.id).then((list) => {
      if (!alive) return;
      if (list) setItems(list);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [group.id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const adders = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of items ?? []) if (e.added_by) map.set(e.added_by, e.added_by === me?.id ? "You" : (e.adder?.display_name ?? "Former member"));
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [items, me?.id]);

  const services = useMemo(() => {
    const map = new Map<number, string>();
    for (const e of items ?? []) for (const s of e.title.streaming_by_country?.[country] ?? []) map.set(s.id, s.name);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({ value: String(id), label: name }));
  }, [items, country]);

  const shown = useMemo(() => {
    let list = [...(items ?? [])];
    if (addedBy !== "all") list = list.filter((e) => e.added_by === addedBy);
    if (service !== "all") list = list.filter((e) => (e.title.streaming_by_country?.[country] ?? []).some((s) => String(s.id) === service));
    const rt = (e: WishlistEntry) => e.title.runtime ?? 9999;
    if (sort === "me_too") list.sort((a, b) => b.me_toos.length - a.me_toos.length || b.created_at.localeCompare(a.created_at));
    else if (sort === "shortest") list.sort((a, b) => rt(a) - rt(b));
    else if (sort === "longest") list.sort((a, b) => (b.title.runtime ?? 0) - (a.title.runtime ?? 0));
    else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return list;
  }, [items, addedBy, service, sort, country]);

  const closeSheet = useCallback(() => setAdding(false), []);

  const remove = useCallback(async (e: WishlistEntry, quiet = false) => {
    if (!quiet && !window.confirm(`Remove ${e.title.title} from the Wishlist?`)) return;
    const { error } = await supabase().rpc("remove_wishlist_item", { p_item: e.id });
    if (error) return setToast({ id: crypto.randomUUID(), text: "Could not remove it. Try again." });
    setItems((list) => (list ?? []).filter((x) => x.id !== e.id));
    if (!quiet) setToast({ id: crypto.randomUUID(), text: `Removed ${e.title.title}.` });
  }, []);

  const applyMeToo = useCallback(
    (itemId: string, mine: boolean) => {
      if (!me) return;
      setItems((list) =>
        (list ?? []).map((x) =>
          x.id !== itemId
            ? x
            : {
                ...x,
                me_toos: mine
                  ? [...x.me_toos.filter((m) => m.profile_id !== me.id), { profile_id: me.id }]
                  : x.me_toos.filter((m) => m.profile_id !== me.id),
              },
        ),
      );
    },
    [me],
  );

  async function toggleMeToo(e: WishlistEntry) {
    if (!me) return;
    const mine = e.me_toos.some((m) => m.profile_id === me.id);
    applyMeToo(e.id, !mine);
    const count = await setMeToo(e.id, !mine);
    if (count === null) {
      applyMeToo(e.id, mine);
      setToast({ id: crypto.randomUUID(), text: "Could not save that. Try again." });
    }
  }

  if (!me) return <Splash />;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 lg:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl">Wishlist</h1>
          <p className="text-sm text-muted">
            {items ? `${items.length} ${items.length === 1 ? "film" : "films"} to watch someday` : " "}
          </p>
        </div>
        <Button variant="primary" onClick={() => setAdding(true)}>
          Add a film
        </Button>
      </header>

      {failed ? <Notice tone="danger">Could not load the Wishlist. Check your connection.</Notice> : null}

      {items && items.length > 0 ? (
        <div className="flex flex-wrap gap-4">
          <Select label="Added by" value={addedBy} onChange={setAddedBy} options={[{ value: "all", label: "Everyone" }, ...adders]} />
          {services.length ? (
            <Select label="Streaming" value={service} onChange={setService} options={[{ value: "all", label: "Any service" }, ...services]} />
          ) : null}
          <Select label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={SORTS.map((s) => ({ value: s.id, label: s.label }))} />
        </div>
      ) : null}

      {!items && !failed ? (
        <Splash />
      ) : items && items.length === 0 ? (
        <section className="flex flex-col items-start gap-4 rounded-xl border border-line bg-surface p-8">
          <p className="font-serif text-2xl">No films yet</p>
          <p className="max-w-md text-muted">
            Add the films you want the group to watch someday. Each week&rsquo;s picks can come straight from here.
          </p>
          <Button variant="primary" onClick={() => setAdding(true)}>
            Add the first film
          </Button>
        </section>
      ) : (
        <LayoutGroup>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {shown.map((e) => (
              <Card
                key={e.id}
                e={e}
                groupId={group.id}
                myId={me.id}
                canRemove={role !== "member"}
                fresh={fresh === e.id}
                onMeToo={toggleMeToo}
                onRemove={(x) => remove(x)}
              />
            ))}
          </ul>
          {shown.length === 0 && items && items.length > 0 ? <p className="text-sm text-muted">No films match these filters.</p> : null}
        </LayoutGroup>
      )}

      {adding ? (
        <AddTitleSheet
          groupId={group.id}
          country={country}
          myProfileId={me.id}
          onClose={closeSheet}
          onMeToo={(itemId, _count, mine) => applyMeToo(itemId, mine)}
          onAdded={(entry) => {
            // One render: the sheet closes and the new book takes the poster's place (7.7 step 3).
            setSort("newest");
            setAddedBy("all");
            setService("all");
            setItems((list) => [entry, ...(list ?? []).filter((x) => x.id !== entry.id)]);
            setFresh(entry.id);
            setAdding(false);
            setToast({
              id: entry.id,
              text: "Added to the Wishlist",
              undo: () => {
                setToast(null);
                remove(entry, true);
              },
            });
          }}
        />
      ) : null}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 lg:bottom-8">
        <AnimatePresence>
          {toast ? (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center gap-4 rounded-full border border-line bg-raised py-2 pl-5 pr-2 text-sm shadow-xl"
            >
              {toast.text}
              {toast.undo ? (
                <button type="button" onClick={toast.undo} className="tap rounded-full px-4 font-semibold text-accent hover:bg-white/5">
                  Undo
                </button>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </main>
  );
}
