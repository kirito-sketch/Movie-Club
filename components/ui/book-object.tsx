"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/**
 * A book lying on the grainy table, seen from above at an angle (DESIGN.md, after
 * howtotalktowhitekidsaboutracism.com). CSS 3D transforms only, no WebGL.
 * When `open` turns true the cover swings open to show `inside`.
 */
export function BookObject({
  title,
  coverUrl,
  subtitle,
  open = false,
  inside,
  size = 260,
}: {
  title: string;
  coverUrl?: string | null;
  subtitle?: string | null;
  open?: boolean;
  inside?: ReactNode;
  size?: number;
}) {
  const reduce = useReducedMotion();
  const w = size;
  const h = Math.round(size * 1.32);

  return (
    <div className="flex justify-center" style={{ perspective: 1400 }} aria-hidden>
      <motion.div
        className="relative"
        style={{ width: w, height: h, transformStyle: "preserve-3d" }}
        initial={reduce ? false : { rotateX: 58, rotateZ: -24, y: 30, opacity: 0 }}
        animate={{ rotateX: open ? 38 : 52, rotateZ: open ? -8 : -22, y: 0, opacity: 1 }}
        transition={{ duration: reduce ? 0 : 0.9, ease: [0.2, 0.7, 0.2, 1] }}
      >
        {/* page block and shadow */}
        <div
          className="absolute inset-0 rounded-[10px] bg-[#e9e2d6]"
          style={{
            transform: "translateZ(-1px)",
            boxShadow:
              "1px 1px 0 #cfc6b6, 2px 2px 0 #e9e2d6, 3px 3px 0 #cfc6b6, 4px 4px 0 #d8cfbf, 5px 5px 0 #b9ae9b, 30px 40px 60px rgba(0,0,0,0.65)",
          }}
        />
        {/* inside page */}
        <div className="absolute inset-0 overflow-hidden rounded-[10px] bg-[#efe9df] p-5 text-[#1b1714]">{inside}</div>
        {/* cover */}
        <motion.div
          className="absolute inset-0 origin-left overflow-hidden rounded-[10px] bg-[#f4dc3b]"
          style={{ transformStyle: "preserve-3d", backfaceVisibility: "hidden" }}
          animate={{ rotateY: open ? -160 : 0 }}
          transition={{ duration: reduce ? 0 : 0.7, ease: [0.4, 0, 0.2, 1], delay: open && !reduce ? 0.15 : 0 }}
        >
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- group cover from Storage
            <img src={coverUrl} alt="" className="absolute inset-0 size-full object-cover opacity-80" />
          ) : null}
          {coverUrl ? <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" /> : null}
          <div
            className={`absolute inset-x-4 bottom-5 flex flex-col gap-1 text-center ${coverUrl ? "text-[#fbf6ea]" : "text-[#1b1514]"}`}
          >
            <span className="font-display uppercase leading-[0.9] [text-wrap:balance]" style={{ fontSize: Math.round(w / 7.5) }}>
              {title}
            </span>
            {subtitle ? <span className="font-hand text-lg leading-tight opacity-85">{subtitle}</span> : null}
          </div>
          {/* the spine's shadow */}
          <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 to-transparent" />
        </motion.div>
      </motion.div>
    </div>
  );
}
