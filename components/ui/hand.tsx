import type { CSSProperties, ReactNode } from "react";

/**
 * Hand-drawn bits (DESIGN.md): margin notes, arrows, circles and scribbled underlines, as on the
 * Big Issue blueprint cover and the lime magazine cover. All decorative: aria-hidden, and the
 * text they point at says the same thing on its own.
 */

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** A quick marker arrow. `dir` is where the head points. */
export function Arrow({
  dir = "left",
  className = "",
  style,
}: {
  dir?: "left" | "right" | "down" | "up" | "down-left" | "down-right";
  className?: string;
  style?: CSSProperties;
}) {
  const rotate = { right: 0, left: 180, down: 90, up: -90, "down-left": 140, "down-right": 40 }[dir];
  return (
    <svg
      viewBox="0 0 80 40"
      aria-hidden
      className={`inline-block ${className}`}
      style={{ transform: `rotate(${rotate}deg)`, ...style }}
    >
      <path {...stroke} strokeWidth="3.2" d="M4 26c14-10 34-14 64-8" />
      <path {...stroke} strokeWidth="3.2" d="M56 8c5 4 9 7 13 10-5 2-10 5-14 10" />
    </svg>
  );
}

/** A loose oval drawn around its children. */
export function Circled({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`relative inline-block px-2 ${className}`}>
      <svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute -inset-x-2 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)]">
        <path {...stroke} strokeWidth="2.6" vectorEffect="non-scaling-stroke"
          d="M150 10C110 0 30 4 12 30c-14 22 30 44 96 42 60-2 92-22 82-44C182 12 140 6 110 9" />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

/** A wobbly underline. */
export function Scribble({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden className={`block h-3 w-full ${className}`}>
      <path {...stroke} strokeWidth="3" vectorEffect="non-scaling-stroke" d="M3 10c40-6 90-8 150-5 14 1 28 2 44 0" />
      <path {...stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" d="M30 14c50-4 100-4 140-2" opacity="0.7" />
    </svg>
  );
}

/** A handwritten margin note, slightly tilted. */
export function Note({
  children,
  tilt = -3,
  className = "",
  as: Tag = "p",
}: {
  children: ReactNode;
  tilt?: number;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  return (
    <Tag className={`note ${className}`} style={{ transform: `rotate(${tilt}deg)` }}>
      {children}
    </Tag>
  );
}

/** Little stars and sparkles scattered on a page, like the chalk butterflies in the picture book. */
export function Sparkle({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`inline-block ${className}`} style={style}>
      <path {...stroke} strokeWidth="2" d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18" opacity="0.9" />
    </svg>
  );
}
