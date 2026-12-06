"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import type { GroupTitleRow, TitleRow } from "@/lib/films";
import { BookCover } from "./poster";

export type ShelfItem = {
  key: string;
  title: TitleRow;
  gt: GroupTitleRow | null;
  /** A short handwritten line under the case in the middle, e.g. "Kiran has seen it ★ 4.5". */
  caption?: ReactNode;
};

const INK = "#1b1514";

/**
 * One case on the shelf: a box with the cover on the front and the spine on each side. Its
 * angle comes from how far it is from the middle (`d`, in slots): flat and forward in the
 * middle, turned to show its spine further out, like flicking through a video shop shelf.
 */
function ShelfCase({
  item,
  index,
  slot,
  scroll,
  width,
  onTap,
}: {
  item: ShelfItem;
  index: number;
  slot: number;
  scroll: MotionValue<number>;
  width: number;
  onTap: (index: number, centred: boolean) => void;
}) {
  const reduce = useReducedMotion();
  const d = useTransform(scroll, (x) => (slot ? (index * slot - x) / slot : 0));
  const clampD = (v: number) => Math.max(-1, Math.min(1, v));
  const rotateY = useTransform(d, (v) => (reduce ? 0 : clampD(v) * 62));
  const z = useTransform(d, (v) => (reduce ? 0 : -Math.min(Math.abs(v), 3) * width * 0.22));
  // Push the neighbours out of the way of the case in the middle.
  const x = useTransform(d, (v) => clampD(v) * width * 0.34);
  const zIndex = useTransform(d, (v) => 100 - Math.round(Math.abs(v) * 10));
  const shade = useTransform(d, (v) => Math.min(Math.abs(v) * 0.45, 0.55));
  const depth = Math.round(width * 0.11);
  const spine = item.gt?.spine_color ?? "#d8cfbf";

  const spineFace = (side: "left" | "right") => (
    <span
      aria-hidden
      className="absolute top-0 flex h-full items-center justify-center overflow-hidden rounded-[3px] border-y-2 [backface-visibility:hidden]"
      style={{
        width: depth,
        background: spine,
        borderColor: INK,
        [side]: 0,
        transformOrigin: side,
        transform: `rotateY(${side === "left" ? -90 : 90}deg)`,
      }}
    >
      <span
        className="whitespace-nowrap font-display uppercase leading-none"
        style={{ writingMode: "vertical-rl", fontSize: Math.max(10, depth * 0.55), color: INK }}
      >
        {item.title.title}
      </span>
    </span>
  );

  return (
    <div className="relative shrink-0 snap-center" style={{ width: slot }}>
      <motion.button
        type="button"
        onClick={() => onTap(index, Math.abs(d.get()) < 0.5)}
        className="absolute left-1/2 top-0 block rounded-[var(--radius-frame)] focus-visible:outline-offset-4"
        style={{
          width,
          marginLeft: -width / 2,
          x,
          z,
          rotateY,
          zIndex,
          transformStyle: "preserve-3d",
          transformPerspective: Math.max(700, width * 4),
        }}
        aria-label={`${item.title.title}${item.title.year ? `, ${item.title.year}` : ""}`}
      >
        <span className="relative block [transform-style:preserve-3d]">
          <BookCover
            title={item.title}
            groupTitle={item.gt}
            size="w342"
            className="shadow-[0_18px_30px_-14px_rgb(0_0_0/0.7)] [backface-visibility:hidden]"
          />
          <motion.span aria-hidden className="absolute inset-0 rounded-[var(--radius-frame)] bg-black" style={{ opacity: shade }} />
          {spineFace("left")}
          {spineFace("right")}
        </span>
      </motion.button>
    </div>
  );
}

/**
 * A shelf of films to flick through (D87), after record-crate apps: swipe sideways, the
 * case in the middle faces you, tap it to open it. Works in portrait and landscape: the
 * cases size themselves to the shorter side of the screen.
 */
export function Shelf({
  items,
  label,
  onOpen,
  initialKey,
}: {
  items: ShelfItem[];
  label: string;
  onOpen: (item: ShelfItem) => void;
  initialKey?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = useMotionValue(0);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [centre, setCentre] = useState(0);

  // Case width: about half the screen across, but short enough in landscape to leave room
  // for the bars at the top and bottom of the screen.
  const width = Math.round(Math.max(110, Math.min(250, box.width * 0.5, ((box.height || 800) - 150) / 1.75)));
  const slot = Math.round(width * 0.46);
  const height = Math.round(width * 1.5);

  useEffect(() => {
    const measure = () => setBox({ width: ref.current?.clientWidth ?? 0, height: window.innerHeight });
    measure();
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Start on a given film (for example the last one opened).
  useEffect(() => {
    if (!slot || !ref.current || !initialKey) return;
    const i = items.findIndex((x) => x.key === initialKey);
    if (i > 0) ref.current.scrollLeft = i * slot;
    // Only when the shelf first gets its size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot]);

  function goTo(i: number) {
    ref.current?.scrollTo({ left: i * slot, behavior: "smooth" });
  }

  const current = items[Math.min(items.length - 1, Math.max(0, centre))];

  return (
    <section aria-label={label} className="flex flex-col items-center gap-3">
      <div
        ref={ref}
        onScroll={(e) => {
          const left = e.currentTarget.scrollLeft;
          scroll.set(left);
          const c = slot ? Math.round(left / slot) : 0;
          if (c !== centre) setCentre(c);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") goTo(Math.min(items.length - 1, centre + 1));
          if (e.key === "ArrowLeft") goTo(Math.max(0, centre - 1));
        }}
        className="flex w-full snap-x snap-mandatory overflow-x-auto overflow-y-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingInline: `calc(50% - ${slot / 2}px)`,
          paddingBlock: Math.round(height * 0.08),
          height: height + Math.round(height * 0.16),
        }}
      >
        {items.map((item, i) => (
          <ShelfCase
            key={item.key}
            item={item}
            index={i}
            slot={slot}
            scroll={scroll}
            width={width}
            onTap={(index, centred) => (centred ? onOpen(items[index]) : goTo(index))}
          />
        ))}
      </div>
      {/* The shelf the cases stand on. */}
      <div aria-hidden className="-mt-4 h-2.5 w-[92%] rounded-full bg-[#1b1514]/80 shadow-[0_8px_14px_-6px_rgb(0_0_0/0.6)]" />
      {current ? (
        <div className="flex min-h-14 flex-col items-center gap-0.5 px-6 text-center" aria-live="polite">
          <p className="font-display text-2xl uppercase leading-none">{current.title.title}</p>
          {current.caption ? <div className="font-hand text-xl font-semibold">{current.caption}</div> : null}
        </div>
      ) : null}
      <p className="px-6 text-center text-sm text-muted">Swipe to flick through. Tap the one in the middle to open it.</p>
    </section>
  );
}
