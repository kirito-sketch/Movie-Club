"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { runtimeText } from "@/lib/films";
import { stars } from "@/lib/week";
import type { WishlistEntry } from "@/lib/wishlist";
import { StarRow } from "@/components/week/stars";
import { BookCover } from "./poster";

/**
 * One recommendation, like a poster pinned to a board: the cover, who recommended it and
 * whether they have seen it (with their stars), and why. The actions underneath depend on
 * where it is shown, so they come in as children.
 */
export function RecommendationCard({
  e,
  groupId,
  myId,
  fresh = false,
  watched = false,
  compact = false,
  children,
}: {
  e: WishlistEntry;
  groupId: string;
  myId: string;
  fresh?: boolean;
  watched?: boolean;
  /** On a shelf: no runtime and a shorter pitch. */
  compact?: boolean;
  children?: ReactNode;
}) {
  const own = e.added_by === myId;
  const adder = own ? "You" : (e.adder?.display_name ?? "A former member");
  // A slight, stable tilt per card.
  const tilt = ((e.id.charCodeAt(0) + e.id.charCodeAt(e.id.length - 1)) % 5) - 2;
  return (
    <motion.li layout="position" className="flex min-w-0 flex-col gap-3" transition={{ duration: 0.25 }}>
      <Link href={`/g/${groupId}/t/${e.title.id}`} className="group relative block rounded-[var(--radius-frame)] focus-visible:outline-offset-4">
        <motion.span layoutId={fresh ? `poster-${e.title.tmdb_id}` : undefined} className="block" transition={{ duration: 0.3, ease: "easeOut" }}>
          <span
            className="block transition-transform duration-200 group-hover:-translate-y-1 group-hover:rotate-0 motion-reduce:transition-none"
            style={{ transform: `rotate(${tilt * 0.6}deg)` }}
          >
            <BookCover title={e.title} groupTitle={e.gt} className="shadow-[6px_8px_0_rgb(0_0_0/0.22)]" />
          </span>
        </motion.span>
        {fresh ? (
          <span className="note absolute -right-2 -top-4 rotate-6 rounded-full bg-marker px-3 py-0.5 text-xl" style={{ color: "#fbf6ea" }}>
            New!
          </span>
        ) : null}
        {watched ? (
          <span className="absolute bottom-2 left-2 rounded-full border-2 border-[#1b1514] bg-lime px-2 py-0.5 text-xs font-extrabold text-[#1b1514]">
            Watched by the group
          </span>
        ) : null}
        <span className="sr-only">
          {e.title.title}
          {e.title.year ? ` (${e.title.year})` : ""}
        </span>
      </Link>
      <div className="flex flex-col gap-1">
        <p className={`${compact ? "text-base" : "text-lg"} font-semibold leading-tight`}>
          {e.title.title} {e.title.year ? <span className="font-normal text-muted">{e.title.year}</span> : null}
        </p>
        {e.adderScore != null ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
            <span>
              {adder} {own ? "have" : "has"} seen it
            </span>
            <StarRow value={e.adderScore} size={15} />
            <span className="sr-only">{stars(e.adderScore)} stars</span>
          </p>
        ) : (
          <p className="text-sm font-semibold">
            {adder} {own ? "want" : "wants"} to see it
          </p>
        )}
        {!compact && runtimeText(e.title.runtime) ? <p className="text-sm text-muted">{runtimeText(e.title.runtime)}</p> : null}
        {e.pitch ? <p className={`note ${compact ? "line-clamp-2 text-lg" : "line-clamp-3 text-xl"}`}>&ldquo;{e.pitch}&rdquo;</p> : null}
      </div>
      {children ? <div className="mt-auto flex flex-wrap items-center gap-2">{children}</div> : null}
    </motion.li>
  );
}
