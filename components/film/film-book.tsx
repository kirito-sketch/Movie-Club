"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, runtimeText, type GroupTitleRow, type TitleRow } from "@/lib/films";
import type { MovieDetails } from "@/lib/tmdb/types";
import { findOnWishlist, setMeToo, type WishlistEntry } from "@/lib/wishlist";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Button, Notice, Splash } from "@/components/ui";
import { Arrow, Circled, Note, Scribble } from "@/components/ui/hand";
import { pageTint } from "@/lib/color";
import { CastRow, KeyCrew, SampleDataNote, TrailerOverlay, useCountryName, WhereToWatch } from "./film-bits";
import { BookCover, TmdbImg } from "./poster";
import { CoverChooser } from "./cover-chooser";

type Loaded = {
  title: TitleRow;
  gt: GroupTitleRow;
  names: Record<string, string>;
};

type Tab = "verdict" | "discussion" | "making-of" | "people";
const TABS: { id: Tab; label: string }[] = [
  { id: "verdict", label: "Verdict" },
  { id: "discussion", label: "Discussion" },
  { id: "making-of", label: "Making Of" },
  { id: "people", label: "People" },
];

async function loadBook(groupId: string, titleId: string): Promise<Loaded | null> {
  const db = supabase();
  const [{ data: title }, { data: gt }] = await Promise.all([
    db.from("titles").select(TITLE_COLUMNS).eq("id", titleId).maybeSingle(),
    db.from("group_titles").select(GROUP_TITLE_COLUMNS).eq("group_id", groupId).eq("title_id", titleId).maybeSingle(),
  ]);
  if (!title || !gt) return null;
  const ids = [gt.recommended_by, gt.changed_by].filter(Boolean) as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const names = Object.fromEntries((people ?? []).map((p) => [p.id, p.display_name as string]));
  return { title: title as TitleRow, gt: gt as GroupTitleRow, names };
}

const WIDE = "(min-width: 1024px)";

/** Desktop shows the spread, phones one page at a time: render only the one in use. */
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(WIDE);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

/** The first time someone opens a film, the cover swings open (about 400 ms). Tap skips it. */
function OpeningCover({ cover, onDone }: { cover: ReactNode; onDone: () => void }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const t = setTimeout(onDone, reduce ? 250 : 900);
    return () => clearTimeout(t);
  }, [onDone, reduce]);
  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/80 backdrop-blur-sm [perspective:1600px]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onDone}
      aria-hidden
    >
      <motion.div
        className="w-48 origin-left [transform-style:preserve-3d] sm:w-60"
        initial={{ rotateY: 0 }}
        animate={reduce ? { opacity: 0 } : { rotateY: -105 }}
        transition={{ delay: reduce ? 0 : 0.35, duration: reduce ? 0.25 : 0.4, ease: [0.4, 0, 0.2, 1] }}
      >
        {cover}
      </motion.div>
    </motion.div>
  );
}

/** Muted, looping trailer behind the backdrop on the left page only (D32). */
function BackdropTrailer({ trailerKey }: { trailerKey: string }) {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  const saveData =
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  useEffect(() => {
    if (reduce || saveData) return;
    const t = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(t);
  }, [reduce, saveData]);
  if (reduce || saveData || !show) return null;
  return (
    <motion.iframe
      title="Trailer, playing without sound"
      aria-hidden
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2, delay: 1.5 }}
      src={`https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&mute=1&loop=1&playlist=${trailerKey}&controls=0&disablekb=1&modestbranding=1&playsinline=1&rel=0&iv_load_policy=3`}
      allow="autoplay; encrypted-media"
      className="pointer-events-none absolute left-1/2 top-1/2 aspect-video w-[180%] -translate-x-1/2 -translate-y-1/2 sm:w-[140%]"
    />
  );
}

function LeftPage({
  data,
  details,
  wish,
  myId,
  canEdit,
  canRemove,
  country,
  onChangeCover,
  onMeToo,
  onRemove,
  onTurn,
}: {
  data: Loaded;
  details: MovieDetails | null;
  wish: WishlistEntry | null | undefined;
  myId: string;
  canEdit: boolean;
  canRemove: boolean;
  country: string;
  onChangeCover: () => void;
  onMeToo: () => void;
  onRemove: () => void;
  onTurn: () => void;
}) {
  const { title, gt, names } = data;
  const countryName = useCountryName(country);
  const [trailer, setTrailer] = useState(false);
  const cert = details?.certification ?? title.certification_by_country?.[country] ?? null;
  const meta = [title.year, runtimeText(title.runtime), ...(title.genres ?? []).slice(0, 3)].filter(Boolean).join(" · ");
  const recommender = gt.recommended_by ? (gt.recommended_by === myId ? "you" : (names[gt.recommended_by] ?? "a former member")) : null;
  const mine = wish?.me_toos.some((m) => m.profile_id === myId) ?? false;

  return (
    <article className="@container flex flex-col gap-7 px-5 pb-10 pt-5 sm:px-8 sm:pt-8">
      {/* The still, framed like an illustration on the page. */}
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[18px] bg-black/20 shadow-[0_2px_0_rgb(255_255_255/0.3)_inset]">
        <TmdbImg path={title.backdrop_path} size="w1280" alt="" className="absolute inset-0 size-full" eager />
        {details?.trailer ? <BackdropTrailer trailerKey={details.trailer.key} /> : null}
      </div>

      <div className="flex flex-col gap-6">
        <h1 className="font-display text-[clamp(2rem,9.5cqw,3.8rem)] uppercase leading-[0.9] [overflow-wrap:break-word] [text-wrap:balance]">
          {title.title}
        </h1>
        <div className="flex items-start gap-5">
          <div className="w-28 shrink-0 -rotate-3 sm:w-36">
            <BookCover title={title} groupTitle={gt} size="w500" eager className="shadow-[6px_8px_0_rgb(0_0_0/0.25)]" />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 pt-1">
            {title.original_title && title.original_title !== title.title ? (
              <p className="font-serif text-xl italic">{title.original_title}</p>
            ) : null}
            <p className="text-muted">{meta}</p>
            <p className="flex flex-wrap items-center gap-2">
              {cert ? (
                <span className="rounded-md border-2 border-text px-1.5 font-heavy text-xs" title={`Age rating in ${countryName}`}>
                  {cert}
                </span>
              ) : null}
              {title.tmdb_rating ? <span className="text-muted">TMDB {Number(title.tmdb_rating).toFixed(1)}</span> : null}
            </p>
            {title.director ? <p className="font-semibold">Directed by {title.director}</p> : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {details?.trailer ? (
            <Button onClick={() => setTrailer(true)}>
              <span aria-hidden>▶</span> Play trailer
            </Button>
          ) : null}
          {canEdit ? <Button variant="ghost" onClick={onChangeCover}>Change cover</Button> : null}
          {gt.changed_by ? (
            <span className="note text-lg">Cover by {gt.changed_by === myId ? "you" : (names[gt.changed_by] ?? "a former member")}</span>
          ) : null}
        </div>

        {recommender ? (
          <section className="flex flex-col gap-2">
            <Note tilt={-2} className="flex items-center gap-1 text-xl">
              Recommended by {recommender}
              <Arrow dir="down-right" className="w-8" />
            </Note>
            {wish?.pitch ? <p className="note text-[1.9rem] leading-[1.05]">&ldquo;{wish.pitch}&rdquo;</p> : null}
            {wish ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {wish.added_by !== myId ? (
                  <button
                    type="button"
                    aria-pressed={mine}
                    onClick={onMeToo}
                    className={`tap rounded-full border-2 px-4 font-heavy text-[0.72rem] uppercase tracking-[0.06em] ${mine ? "border-text bg-text text-chalk" : "border-text/80 hover:bg-text/10"}`}
                  >
                    Me too{wish.me_toos.length ? ` · ${wish.me_toos.length}` : ""}
                  </button>
                ) : (
                  <span className="font-hand text-lg font-semibold text-muted">{wish.me_toos.length ? `${wish.me_toos.length} Me too` : "On the Wishlist"}</span>
                )}
                {canRemove || wish.added_by === myId ? (
                  <button type="button" onClick={onRemove} className="tap rounded-full px-3 text-sm text-muted underline decoration-current/40 underline-offset-4 hover:text-danger">
                    Remove from Wishlist
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {title.overview ? <p className="text-xl leading-relaxed">{title.overview}</p> : null}

        {details ? (
          <>
            <KeyCrew crew={details.keyCrew} />
            <CastRow cast={details.cast} />
            <WhereToWatch where={details.whereToWatch} countryName={countryName} />
            <SampleDataNote source={details.source} />
          </>
        ) : null}

        <button
          type="button"
          onClick={onTurn}
          className="tap flex items-center gap-2 self-end font-hand text-2xl font-semibold lg:hidden"
        >
          What the group thinks <Arrow dir="right" className="w-9" />
        </button>
      </div>
      <TrailerOverlay trailer={trailer ? (details?.trailer ?? null) : null} onClose={() => setTrailer(false)} />
    </article>
  );
}

function People({ details }: { details: MovieDetails | null }) {
  const groups = useMemo(() => {
    if (!details) return [];
    const map = new Map<string, { name: string; role: string; profilePath: string | null; id: number }[]>();
    map.set(
      "Cast",
      details.cast.map((c) => ({ id: c.id, name: c.name, role: c.character ?? "", profilePath: c.profilePath })),
    );
    for (const c of details.crew) {
      const list = map.get(c.department) ?? [];
      if (!list.some((x) => x.id === c.id && x.role === c.job)) list.push({ id: c.id, name: c.name, role: c.job, profilePath: c.profilePath });
      map.set(c.department, list);
    }
    return [...map.entries()].filter(([, l]) => l.length);
  }, [details]);
  if (!details) return <Splash />;
  return (
    <div className="flex flex-col gap-8">
      {groups.map(([dept, list]) => (
        <section key={dept} className="flex flex-col gap-3">
          <h3 className="font-display text-2xl uppercase leading-none">{dept}</h3>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {list.map((p) => (
              <li key={`${p.id}-${p.role}`} className="flex items-center gap-3">
                <TmdbImg
                  path={p.profilePath}
                  size="w185"
                  alt=""
                  className="size-12 shrink-0 rounded-full border-2 border-text/80"
                  fallbackTitle={p.name
                    .split(" ")
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join("")}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{p.name}</span>
                  <span className="truncate text-sm text-muted">{p.role}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-sm text-muted">Cast and crew from TMDB.</p>
    </div>
  );
}

function Shell({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-text/40 p-8">
      <p className="font-display text-4xl uppercase leading-none">{heading}</p>
      <Scribble className="w-48 text-marker" />
      <p className="max-w-md text-lg">{body}</p>
    </div>
  );
}

function RightPage({
  data,
  details,
  tab,
  setTab,
  onBack,
}: {
  data: Loaded;
  details: MovieDetails | null;
  tab: Tab;
  setTab: (t: Tab) => void;
  onBack: () => void;
}) {
  return (
    <section className="flex min-h-full flex-col" aria-label="What the group thinks">
      <div className="sticky top-0 z-10 bg-[var(--paper)]">
        {/* Mobile: a thin strip so you never lose which film you are in. */}
        <button type="button" onClick={onBack} className="flex w-full items-center gap-3 px-5 pt-3 text-left lg:hidden">
          <TmdbImg path={data.title.poster_path} size="w92" alt="" className="aspect-[2/3] w-7 rounded-sm" />
          <span className="truncate font-semibold">{data.title.title}</span>
          <span className="ml-auto flex items-center gap-1 font-hand text-xl font-semibold">
            <Arrow dir="left" className="w-6" /> Film
          </span>
        </button>
        <div role="tablist" aria-label="Sections" className="flex gap-1 overflow-x-auto border-b-2 border-text/80 px-4 pb-2 pt-4 [scrollbar-width:none] lg:px-8 lg:pt-7">
          {TABS.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={active}
                aria-controls={`panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`tap shrink-0 whitespace-nowrap px-3 py-2 font-display text-xl uppercase leading-none transition ${active ? "text-text" : "text-faint hover:text-text"}`}
              >
                {active ? <Circled className="text-marker [&>span]:text-text">{t.label}</Circled> : t.label}
              </button>
            );
          })}
        </div>
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex-1 px-5 py-8 lg:px-10">
        {tab === "verdict" ? (
          <Shell heading="Not picked yet" body="Once the group picks and watches this film, everyone's sealed ratings and reviews open here at the reveal." />
        ) : tab === "discussion" ? (
          <Shell heading="Not picked yet" body="Takes, replies and the film timeline open here after the group watches it." />
        ) : tab === "making-of" ? (
          <Shell heading="Not picked yet" body="Interviews, video essays and behind-the-scenes links shared by the group will collect here." />
        ) : (
          <People details={details} />
        )}
      </div>
    </section>
  );
}

/** A film as a book: the left page is the film, the right page is the group (PRD 7.9, 14). */
export function FilmBook({ params }: { params: Promise<{ titleId: string }> }) {
  const { titleId } = use(params);
  const { group, role } = useReadyGroup();
  const session = useSession();
  const me = session.status === "ready" ? session.profile : null;
  const country = me?.country ?? "IN";
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const [wish, setWish] = useState<WishlistEntry | null | undefined>(undefined);
  const [page, setPage] = useState<"left" | "right">("left");
  const [tab, setTab] = useState<Tab>("verdict");
  const [choosing, setChoosing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const wide = useWide();
  const reload = useCallback(async () => setData(await loadBook(group.id, titleId)), [group.id, titleId]);

  useEffect(() => {
    let alive = true;
    loadBook(group.id, titleId).then((d) => {
      if (!alive) return;
      setData(d);
      if (!d) return;
      const key = `mc-opened:${group.id}:${titleId}`;
      try {
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          setOpening(true);
        }
      } catch {
        // Private browsing: just open the book.
      }
      if (d.title.tmdb_id) {
        fetch(`/api/tmdb/movie/${d.title.tmdb_id}?country=${country}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((m) => alive && setDetails(m as MovieDetails | null));
        findOnWishlist(group.id, d.title.tmdb_id).then((w) => alive && setWish(w));
      } else setWish(null);
    });
    return () => {
      alive = false;
    };
  }, [group.id, titleId, country]);

  const doneOpening = useCallback(() => setOpening(false), []);

  if (!me || data === undefined) return <Splash />;
  if (data === null) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 py-16">
        <h1 className="font-display text-4xl uppercase">This film isn&rsquo;t in this group</h1>
        <p className="text-muted">It may have been removed, or it belongs to another group.</p>
        <Link href={`/g/${group.id}/wishlist`} className="text-accent underline-offset-4 hover:underline">
          Back to the Wishlist
        </Link>
      </main>
    );
  }

  const canEdit = data.gt.recommended_by === me.id || role !== "member";

  async function meToo() {
    if (!wish || !me) return;
    const mine = wish.me_toos.some((m) => m.profile_id === me.id);
    const count = await setMeToo(wish.id, !mine);
    if (count === null) return setMessage("Could not save that. Try again.");
    setWish({
      ...wish,
      me_toos: mine ? wish.me_toos.filter((m) => m.profile_id !== me.id) : [...wish.me_toos, { profile_id: me.id }],
    });
  }

  async function remove() {
    if (!wish || !data || !window.confirm(`Remove ${data.title.title} from the Wishlist?`)) return;
    const { error } = await supabase().rpc("remove_wishlist_item", { p_item: wish.id });
    if (error) return setMessage("Could not remove it. Try again.");
    setWish(null);
    setMessage("Removed from the Wishlist.");
  }

  const left = (
    <LeftPage
      data={data}
      details={details}
      wish={wish}
      myId={me.id}
      canEdit={canEdit}
      canRemove={role !== "member"}
      country={country}
      onChangeCover={() => setChoosing(true)}
      onMeToo={meToo}
      onRemove={remove}
      onTurn={() => setPage("right")}
    />
  );
  const right = <RightPage data={data} details={details} tab={tab} setTab={setTab} onBack={() => setPage("left")} />;

  const leftPaper = { ["--paper" as string]: pageTint(data.gt.spine_color) };
  const rightPaper = { ["--paper" as string]: "var(--color-cream)" };

  return (
    <main className="flex flex-1 flex-col">
      {message ? (
        <div className="px-5 pt-4 lg:px-8">
          <Notice>{message}</Notice>
        </div>
      ) : null}

      {wide ? (
        // Desktop: an open book on the table, an uneven spread, each page scrolling on its own.
        <div className="h-dvh py-5 pr-5">
          <div className="page relative grid h-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] overflow-hidden">
            <div className="paper overflow-y-auto rounded-l-[var(--radius-page)]" style={leftPaper}>{left}</div>
            <div className="paper overflow-y-auto rounded-r-[var(--radius-page)]" style={rightPaper}>{right}</div>
            {/* The gutter where the pages meet. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-[40%] w-10 -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgb(0_0_0/0.16)_45%,rgb(0_0_0/0.28)_50%,rgb(0_0_0/0.1)_56%,transparent)]"
            />
          </div>
        </div>
      ) : (
      // Mobile: one page at a time; swipe or tap the corner to turn.
      <div className="overflow-hidden px-2.5 pb-3">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={page}
            initial={{ x: page === "right" ? "100%" : "-100%", opacity: 0.4 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: page === "right" ? "-100%" : "100%", opacity: 0.4 }}
            transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.15}
            dragDirectionLock
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 && page === "left") setPage("right");
              if (info.offset.x > 80 && page === "right") setPage("left");
            }}
          >
            <div className="paper page min-h-[80dvh] overflow-hidden" style={page === "left" ? leftPaper : rightPaper}>
              {page === "left" ? left : right}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      )}

      <AnimatePresence>
        {opening ? (
          <OpeningCover
            cover={<BookCover title={data.title} groupTitle={data.gt} size="w500" eager />}
            onDone={doneOpening}
          />
        ) : null}
      </AnimatePresence>

      {choosing ? (
        <CoverChooser
          title={data.title}
          groupTitle={data.gt}
          details={details}
          onClose={() => setChoosing(false)}
          onSaved={() => {
            setChoosing(false);
            reload();
          }}
        />
      ) : null}
    </main>
  );
}
