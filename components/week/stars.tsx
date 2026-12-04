"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { KeyboardEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { scoreFanfare, setSoundOn, soundOn, starBlip, tick } from "@/lib/sfx";
import { Sparkle } from "@/components/ui/hand";

const STAR = "M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z";

/** One star, filled 0, half or whole. Outlined in ink so it reads on any page colour. */
function Star({ fill, size, color = "currentColor" }: { fill: 0 | 0.5 | 1; size: number; color?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className="shrink-0 overflow-visible">
      <defs>
        <clipPath id={id}>
          <rect x="0" y="0" width={fill === 0.5 ? 12 : 24} height="24" />
        </clipPath>
      </defs>
      {fill ? <path d={STAR} fill={color} clipPath={`url(#${id})`} /> : null}
      <path d={STAR} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/** A score shown as stars, with the number for screen readers. */
export function StarRow({ value, size = 20, className = "" }: { value: number | null; size?: number; className?: string }) {
  const v = value ?? 0;
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={value == null ? "No rating" : `${v} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} fill={v >= i ? 1 : v >= i - 0.5 ? 0.5 : 0} />
      ))}
    </span>
  );
}

/** What a score says, game style. */
export const SCORE_WORDS: Record<string, string> = {
  "0.5": "Ouch.",
  "1": "Nope.",
  "1.5": "Rough.",
  "2": "Meh.",
  "2.5": "Mixed bag.",
  "3": "Decent!",
  "3.5": "Good!",
  "4": "Great!",
  "4.5": "Loved it!",
  "5": "Masterpiece!",
};

const fillOf = (v: number, i: number): 0 | 0.5 | 1 => (v >= i ? 1 : v >= i - 0.5 ? 0.5 : 0);

/**
 * A star input. Half steps for the main rating (0.5 to 5), whole steps for crafts (1 to 5).
 * It is a radio group: tap a half or whole star, or use the arrow keys.
 *
 * With `game`, a tap tallies the stars in one at a time like the end of a game level, each
 * with a rising blip, then a fanfare that fits the score, a word and a burst of sparkles.
 * Reduced motion skips the tally; sound can be switched off and stays off on this device.
 */
export function StarInput({
  value,
  onChange,
  label,
  half = false,
  size = 40,
  clearable = false,
  game = false,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  half?: boolean;
  size?: number;
  clearable?: boolean;
  game?: boolean;
}) {
  const reduce = useReducedMotion();
  const step = half ? 0.5 : 1;
  const min = step;
  const values = Array.from({ length: 5 / step }, (_, i) => (i + 1) * step);
  const [shown, setShown] = useState(value ?? 0);
  const [burst, setBurst] = useState(0);
  const [settled, setSettled] = useState<number | null>(value);
  const [sound, setSound] = useState(true);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => setSound(soundOn()), 0);
    const list = timers.current;
    return () => {
      window.clearTimeout(t);
      list.forEach((x) => window.clearTimeout(x));
    };
  }, []);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  /** A tap: count the stars up from nothing, then celebrate. */
  function play(target: number | null) {
    timers.current.forEach((x) => window.clearTimeout(x));
    timers.current = [];
    onChange(target);
    if (!game) {
      if (target != null) tick();
      return;
    }
    setSettled(null);
    if (target == null) {
      setShown(0);
      return;
    }
    if (reduce) {
      setShown(target);
      setSettled(target);
      setBurst((b) => b + 1);
      scoreFanfare(target);
      return;
    }
    setShown(0);
    const n = Math.round(target / 0.5);
    const gap = n > 6 ? 95 : 130;
    for (let i = 1; i <= n; i++) {
      later(() => {
        setShown(i * 0.5);
        starBlip(i);
      }, i * gap);
    }
    later(() => {
      setSettled(target);
      setBurst((b) => b + 1);
      scoreFanfare(target);
    }, n * gap + 120);
  }

  /** Arrow keys: one step, one blip, no tally. */
  function nudge(next: number | null) {
    timers.current.forEach((x) => window.clearTimeout(x));
    timers.current = [];
    onChange(next);
    setShown(next ?? 0);
    setSettled(next);
    if (next != null && game) starBlip(Math.round(next / 0.5));
    else if (next != null) tick();
  }

  function onKey(e: KeyboardEvent) {
    const cur = value ?? 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      nudge(Math.min(5, Math.max(min, cur + step)));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      nudge(cur - step < min ? (clearable ? null : min) : cur - step);
    } else if ((e.key === "Backspace" || e.key === "Delete") && clearable) {
      nudge(null);
    } else if (e.key === "Enter" && game && value != null) {
      play(value);
    }
  }

  const display = game ? shown : (value ?? 0);
  const word = settled != null ? SCORE_WORDS[String(settled)] : null;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="relative">
        <div
          role="radiogroup"
          aria-label={label}
          tabIndex={0}
          onKeyDown={onKey}
          className="inline-flex items-center rounded-lg focus-visible:outline-3"
        >
          {[1, 2, 3, 4, 5].map((i) => {
            const fill = fillOf(display, i);
            return (
              <span key={i} className="relative inline-flex" style={{ padding: size > 30 ? 2 : 1 }}>
                {game ? (
                  <motion.span
                    key={`${i}-${fill}`}
                    className="inline-flex"
                    initial={fill && !reduce ? { scale: 0.3, rotate: -35 } : false}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 14 }}
                  >
                    <Star size={size} fill={fill} color="var(--color-sun)" />
                  </motion.span>
                ) : (
                  <Star size={size} fill={fill} />
                )}
                {values
                  .filter((x) => x > i - 1 && x <= i)
                  .map((x) => (
                    <button
                      key={x}
                      type="button"
                      role="radio"
                      tabIndex={-1}
                      aria-checked={value === x}
                      aria-label={`${x} ${x === 1 ? "star" : "stars"}`}
                      onClick={() => play(clearable && value === x ? null : x)}
                      className={`absolute inset-y-0 ${half && x % 1 !== 0 ? "left-0 w-1/2" : half ? "right-0 w-1/2" : "inset-x-0"}`}
                    />
                  ))}
              </span>
            );
          })}
        </div>

        {/* The burst: sparkles fly out from the stars when the score lands. */}
        {game && !reduce ? (
          <AnimatePresence>
            {burst > 0 && settled != null && settled >= 3 ? (
              <span key={burst} aria-hidden className="pointer-events-none absolute inset-0">
                {Array.from({ length: settled >= 4.5 ? 12 : 8 }, (_, k) => {
                  const angle = (k / (settled >= 4.5 ? 12 : 8)) * Math.PI * 2;
                  const dist = 70 + (k % 3) * 22;
                  return (
                    <motion.span
                      key={k}
                      className="absolute left-1/2 top-1/2 text-marker"
                      initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
                      animate={{ x: Math.cos(angle) * dist * 1.6, y: Math.sin(angle) * dist * 0.7, opacity: 0, scale: 1.2, rotate: 180 }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                    >
                      <Sparkle className="size-6" />
                    </motion.span>
                  );
                })}
              </span>
            ) : null}
          </AnimatePresence>
        ) : null}
      </div>

      {game ? (
        <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1">
          <AnimatePresence mode="wait">
            {word ? (
              <motion.span
                key={`${burst}-${settled}`}
                initial={reduce ? false : { scale: 0.2, rotate: -12, opacity: 0 }}
                animate={{ scale: 1, rotate: -3, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 12 }}
                className="font-display text-[2.6rem] uppercase leading-none"
                aria-live="polite"
              >
                {word} <span className="font-hand text-3xl normal-case">{settled} / 5</span>
              </motion.span>
            ) : value == null ? (
              <span className="font-hand text-3xl font-semibold">tap a star!</span>
            ) : null}
          </AnimatePresence>
          <button
            type="button"
            aria-pressed={sound}
            onClick={() => {
              setSoundOn(!sound);
              setSound(!sound);
            }}
            className="link ml-auto text-sm"
          >
            {sound ? "🔊 Sound on" : "🔇 Sound off"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
