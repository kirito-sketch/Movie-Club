"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { supabase } from "@/lib/supabase/browser";
import { GROUP_TITLE_COLUMNS, TITLE_COLUMNS, runtimeText, type GroupTitleRow, type TitleRow } from "@/lib/films";
import type { MovieDetails } from "@/lib/tmdb/types";
import { fetchRecommendationFor, type WishlistEntry } from "@/lib/wishlist";
import { fetchCurrentWeek, stars, type Week } from "@/lib/week";
import { useSession } from "@/components/session/session-provider";
import { useReadyGroup } from "@/components/group/group-context";
import { Button, Notice, Splash } from "@/components/ui";
import { Arrow, Circled, Note } from "@/components/ui/hand";
import { pageTint } from "@/lib/color";
import { CastRow, KeyCrew, SampleDataNote, TrailerOverlay, useCountryName, WhereToWatch } from "./film-bits";
import { BookCover, TmdbImg } from "./poster";
import { CoverChooser } from "./cover-chooser";
import { BookVerdict } from "@/components/week/book-verdict";
import { DiscussionTab } from "@/components/discussion/discussion-tab";
import { MakingOf } from "@/components/discussion/making-of";
import { ChooseSheet } from "@/components/week/choose-sheet";

type Loaded = {
  title: TitleRow;
  gt: GroupTitleRow;
  names: Record<string, string>;
};

type Tab = "verdict" | "discussion" | "making-of" | "people";
const TABS: { id: Tab; label: string }[] = [
  { id: "verdict", label: "Ratings" },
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

const SETTLE = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 } as const;

/**
 * Opening a film (D84): the book is set down on the table, dropping a little and
 * straightening as it lands. Flat paper, no 3D, nothing waits on images loading.
 */
function Landing({ play, className, children }: { play: boolean; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`origin-bottom ${className ?? ""}`}
      initial={play && !reduce ? { opacity: 0, y: 36, rotate: -1.8, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1, transition: { ...SETTLE, opacity: { duration: 0.18 } } }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Changing tab on the right page (D84): the new sheet is laid on top, dropping a few pixels
 * and straightening as it lands.
 */
function TabSheet({ turnKey, children }: { turnKey: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key={turnKey}
        className="flex-1 origin-top-left"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18, rotate: -0.8 }}
        animate={{ opacity: 1, y: 0, rotate: 0, transition: reduce ? { duration: 0.15 } : SETTLE }}
        exit={{ opacity: 0, transition: { duration: 0.08 } }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Phones: the two pages are a stack of paper (D84). Forward, the film page slides off to the
 * left with a tilt and the group's page underneath straightens up. Back, the film page
 * slides back on top.
 */
const STACK: Variants = {
  enter: (dir: number) =>
    dir < 0 ? { x: "-112%", rotate: -7, scale: 1, zIndex: 2 } : { x: 0, rotate: 1.6, scale: 0.96, zIndex: 1 },
  center: (dir: number) => ({ x: 0, rotate: 0, scale: 1, zIndex: dir < 0 ? 2 : 1, transition: SETTLE }),
  exit: (dir: number) =>
    dir > 0
      ? { x: "-112%", rotate: -7, zIndex: 2, transition: { duration: 0.34, ease: [0.4, 0, 0.7, 0.3] } }
      : { rotate: 1.6, scale: 0.96, zIndex: 1, transition: { duration: 0.34 } },
};

function PaperStack({ turnKey, dir, children }: { turnKey: string; dir: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
      <AnimatePresence initial={false} custom={reduce ? 0 : dir}>
        <motion.div
          key={turnKey}
          custom={reduce ? 0 : dir}
          variants={reduce ? undefined : STACK}
          initial={reduce ? { opacity: 0 } : "enter"}
          animate={reduce ? { opacity: 1 } : "center"}
          exit={reduce ? { opacity: 0 } : "exit"}
          className="relative origin-bottom"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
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
  canChoose,
  onChangeCover,
  onChoose,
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
  canChoose: boolean;
  onChangeCover: () => void;
  onChoose: () => void;
  onRemove: () => void;
  onTurn: () => void;
}) {
  const { title, gt, names } = data;
  const countryName = useCountryName(country);
  const [trailer, setTrailer] = useState(false);
  const cert = details?.certification ?? title.certification_by_country?.[country] ?? null;
  const meta = [title.year, runtimeText(title.runtime), ...(title.genres ?? []).slice(0, 3)].filter(Boolean).join(" · ");
  const recommender = gt.recommended_by ? (gt.recommended_by === myId ? "you" : (names[gt.recommended_by] ?? "a former member")) : null;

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
            {wish ? (
              <p className="font-hand text-xl font-semibold">
                {wish.adderScore != null
                  ? `${recommender === "you" ? "You have" : `${recommender} has`} seen it: ★ ${stars(wish.adderScore)}`
                  : `${recommender === "you" ? "You want" : `${recommender} wants`} to see it`}
              </p>
            ) : null}
            {wish?.pitch ? <p className="note text-[1.9rem] leading-[1.05]">&ldquo;{wish.pitch}&rdquo;</p> : null}
            {wish && !wish.removed_at ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {canChoose ? (
                  <Button variant="primary" className="btn-sm" onClick={onChoose}>
                    Choose this
                  </Button>
                ) : null}
                {canRemove || wish.added_by === myId ? (
                  <button type="button" onClick={onRemove} className="link px-2 text-sm text-muted hover:text-danger">
                    Remove from Recommendations
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {title.overview ? <p className="font-serif text-xl leading-relaxed">{title.overview}</p> : null}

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
  const groupId = useReadyGroup().group.id;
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
      <TabSheet turnKey={tab}>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="px-5 py-8 lg:px-10">
        {tab === "verdict" ? (
          <BookVerdict groupId={groupId} titleId={data.title.id} title={data.title.title} />
        ) : tab === "discussion" ? (
          <DiscussionTab groupId={groupId} title={data.title} cast={details?.cast ?? []} />
        ) : tab === "making-of" ? (
          <MakingOf groupId={groupId} title={data.title} />
        ) : (
          <People details={details} />
        )}
      </div>
      </TabSheet>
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
  // ?tab=discussion (back from a take's thread) opens straight onto that tab.
  const asked = useSearchParams().get("tab");
  const askedTab = TABS.find((t) => t.id === asked)?.id ?? null;
  const [page, setPageState] = useState<{ at: "left" | "right"; dir: number }>({ at: askedTab ? "right" : "left", dir: 0 });
  const [tab, setTab] = useState<Tab>(askedTab ?? "verdict");
  const setPage = (at: "left" | "right") => {
    if (page.at === at) return;
    // Turn from the top of the page, so the sheet you are turning to is the part you see.
    window.scrollTo({ top: 0 });
    setPageState({ at, dir: at === "right" ? 1 : -1 });
  };
  const [choosing, setChoosing] = useState(false);
  const [choosingFilm, setChoosingFilm] = useState(false);
  const [week, setWeek] = useState<Week | null>(null);
  // Opening a film sets the book down, every time; not when coming back to a tab from a thread.
  const [landing] = useState(!askedTab);
  const [message, setMessage] = useState<string | null>(null);

  const wide = useWide();
  const reload = useCallback(async () => setData(await loadBook(group.id, titleId)), [group.id, titleId]);

  useEffect(() => {
    let alive = true;
    loadBook(group.id, titleId).then((d) => {
      if (!alive) return;
      setData(d);
      if (!d) return;
      if (d.title.tmdb_id) {
        fetch(`/api/tmdb/movie/${d.title.tmdb_id}?country=${country}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((m) => alive && setDetails(m as MovieDetails | null));
      }
      fetchRecommendationFor(group.id, titleId).then((w) => alive && setWish(w));
      fetchCurrentWeek(group.id).then((w) => alive && setWeek(w));
    });
    return () => {
      alive = false;
    };
  }, [group.id, titleId, country]);


  if (!me || data === undefined) return <Splash />;
  if (data === null) {
    return (
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 py-16">
        <h1 className="font-display text-4xl uppercase">This film isn&rsquo;t in this group</h1>
        <p className="text-muted">It may have been removed, or it belongs to another group.</p>
        <Link href={`/g/${group.id}/wishlist`} className="link">
          Back to the Recommendations
        </Link>
      </main>
    );
  }

  const canEdit = data.gt.recommended_by === me.id || role !== "member";
  const canChoose = !!wish && !wish.removed_at && week?.status === "choosing" && (week.chooser_id === me.id || role !== "member");

  async function remove() {
    if (!wish || !data || !window.confirm(`Remove ${data.title.title} from the Recommendations?`)) return;
    const { error } = await supabase().rpc("remove_wishlist_item", { p_item: wish.id });
    if (error) return setMessage("Could not remove it. Try again.");
    setWish(null);
    setMessage("Removed from the Recommendations.");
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
      canChoose={canChoose}
      onChangeCover={() => setChoosing(true)}
      onChoose={() => setChoosingFilm(true)}
      onRemove={remove}
      onTurn={() => setPage("right")}
    />
  );
  const right = (
    <RightPage data={data} details={details} tab={tab} setTab={setTab} onBack={() => setPage("left")} />
  );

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
        <Landing play={landing} className="h-dvh py-5 pr-5">
          <div className="page relative grid h-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] overflow-hidden">
            <div className="paper overflow-y-auto rounded-l-[var(--radius-page)]" style={leftPaper}>{left}</div>
            <div className="paper overflow-y-auto rounded-r-[var(--radius-page)]" style={rightPaper}>{right}</div>
            {/* The gutter where the pages meet. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-[40%] w-10 -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgb(0_0_0/0.16)_45%,rgb(0_0_0/0.28)_50%,rgb(0_0_0/0.1)_56%,transparent)]"
            />
          </div>
        </Landing>
      ) : (
      // Mobile: one page at a time, a stack of paper; swipe or tap to turn.
      <motion.div
        className="overflow-hidden px-2.5 pb-3"
        style={{ touchAction: "pan-y" }}
        onPanEnd={(_, info) => {
          if (Math.abs(info.offset.y) > Math.abs(info.offset.x)) return;
          if (info.offset.x < -70 && page.at === "left") setPage("right");
          if (info.offset.x > 70 && page.at === "right") setPage("left");
        }}
      >
        <Landing play={landing}>
        <PaperStack turnKey={page.at} dir={page.dir}>
          <div
            className="paper page min-h-[80dvh] overflow-hidden shadow-[6px_8px_0_rgb(0_0_0/0.35)]"
            style={page.at === "left" ? leftPaper : rightPaper}
          >
            {page.at === "left" ? left : right}
          </div>
        </PaperStack>
        </Landing>
      </motion.div>
      )}


      {choosingFilm && week ? (
        <ChooseSheet
          week={week}
          myId={me.id}
          country={country}
          allowRewatches={group.allow_rewatches}
          forName={null}
          initialTitleId={data.title.id}
          onClose={() => setChoosingFilm(false)}
          onDone={() => {
            setChoosingFilm(false);
            setWish(null);
            setMessage(`${data.title.title} is this week's film.`);
            fetchCurrentWeek(group.id).then(setWeek);
          }}
        />
      ) : null}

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
