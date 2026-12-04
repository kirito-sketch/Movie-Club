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
import { Arrow, Note } from "@/components/ui/hand";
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
    <label className="flex shrink-0 flex-col gap-1">
      <span className="label">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tap rounded-full border-2 border-text/80 bg-transparent px-4 font-semibold"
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
  // A slight, stable tilt per card, like posters pinned to a board.
  const tilt = ((e.id.charCodeAt(0) + e.id.charCodeAt(e.id.length - 1)) % 5) - 2;
  return (
    <motion.li layout="position" className="flex flex-col gap-3" transition={{ duration: 0.25 }}>
      <Link href={`/g/${groupId}/t/${e.title.id}`} className="group relative block rounded-[var(--radius-frame)] focus-visible:outline-offset-4">
        <motion.span layoutId={fresh ? `poster-${e.title.tmdb_id}` : undefined} className="block" transition={{ duration: 0.3, ease: "easeOut" }}>
          <span className="block transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-0 motion-reduce:transition-none" style={{ transform: `rotate(${tilt * 0.6}deg)` }}>
            <BookCover title={e.title} groupTitle={e.gt} className="shadow-[6px_8px_0_rgb(0_0_0/0.22)]" />
          </span>
        </motion.span>
        {fresh ? (
          <span className="note absolute -right-2 -top-4 rotate-6 rounded-full bg-marker px-3 py-0.5 text-xl text-chalk" style={{ color: "#fbf6ea" }}>
            New!
          </span>
        ) : null}
        {e.lost_votes > 0 ? (
          <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2 py-0.5 text-xs text-chalk backdrop-blur">
            Lost a vote
          </span>
        ) : null}
        <span className="sr-only">
          {e.title.title}
          {e.title.year ? ` (${e.title.year})` : ""}
        </span>
      </Link>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold leading-tight">
          {e.title.title} {e.title.year ? <span className="font-normal text-muted">{e.title.year}</span> : null}
        </p>
        <p className="text-sm text-muted">
          {[runtimeText(e.title.runtime), `Added by ${adder}`].filter(Boolean).join(" · ")}
        </p>
        {e.pitch ? <p className="note line-clamp-3 text-xl">&ldquo;{e.pitch}&rdquo;</p> : null}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {own ? (
          <span className="font-hand text-lg font-semibold text-muted">
            {e.me_toos.length ? `${e.me_toos.length} Me too` : "No Me too yet"}
          </span>
        ) : (
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => onMeToo(e)}
            className={`tap rounded-full border-2 px-4 font-heavy text-[0.72rem] uppercase tracking-[0.06em] transition ${
              mine ? "border-text bg-text text-chalk" : "border-text/80 text-text hover:bg-text/10"
            }`}
          >
            Me too{e.me_toos.length ? ` · ${e.me_toos.length}` : ""}
          </button>
        )}
        {canRemove || own ? (
          <button
            type="button"
            onClick={() => onRemove(e)}
            className="tap rounded-full px-2 text-sm text-muted underline decoration-current/40 underline-offset-4 hover:text-danger"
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
    <main className="flex w-full flex-col gap-7 px-6 py-8 sm:px-10 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="relative">
          <h1 className="font-display text-[clamp(3.4rem,10vw,6.5rem)] uppercase leading-[0.86]">Wishlist</h1>
          {items ? (
            <Note tilt={-3} className="mt-1 flex items-center gap-1 text-2xl sm:absolute sm:-right-4 sm:top-2 sm:mt-0 sm:translate-x-full sm:whitespace-nowrap">
              <Arrow dir="up" className="w-8 sm:hidden" />
              <Arrow dir="left" className="hidden w-10 sm:inline-block" />
              {items.length} {items.length === 1 ? "film" : "films"} to watch someday
            </Note>
          ) : null}
        </div>
        <Button variant="primary" onClick={() => setAdding(true)}>
          Add a film
        </Button>
      </header>

      {failed ? <Notice tone="danger">Could not load the Wishlist. Check your connection.</Notice> : null}

      {items && items.length > 0 ? (
        <div className="-mx-6 flex gap-3 overflow-x-auto px-6 pb-1 sm:mx-0 sm:flex-wrap sm:gap-4 sm:px-0">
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
        <section className="flex flex-col items-start gap-4 rounded-3xl border-2 border-dashed border-text/50 p-8">
          <p className="font-display text-3xl uppercase">No films yet</p>
          <p className="max-w-md text-muted">
            Add the films you want the group to watch someday. Each week&rsquo;s picks can come straight from here.
          </p>
          <Button variant="primary" onClick={() => setAdding(true)}>
            Add the first film
          </Button>
        </section>
      ) : (
        <LayoutGroup>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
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
              className="pointer-events-auto flex items-center gap-4 rounded-full bg-[#1b1514] py-2 pl-5 pr-2 font-semibold text-chalk shadow-[4px_5px_0_rgb(0_0_0/0.35)]"
            >
              {toast.text}
              {toast.undo ? (
                <button type="button" onClick={toast.undo} className="tap rounded-full px-4 font-heavy text-sm uppercase text-sun hover:bg-white/10">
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
