"use client";

import { useState } from "react";
import { tmdbImage, type ImageSize } from "@/lib/tmdb/image";
import { coverLayers, type CoverLayers, type GroupTitleRow, type TitleRow } from "@/lib/films";

/**
 * A TMDB image that fades in over a quiet placeholder, so lists never jump (7.7). A missing
 * image becomes a designed card with the title set in type, never a broken image.
 */
export function TmdbImg({
  path,
  size,
  alt,
  className = "",
  fallbackTitle,
  eager,
}: {
  path: string | null | undefined;
  size: ImageSize;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  eager?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const src = tmdbImage(path, size);
  if (!src || failed) {
    return fallbackTitle ? (
      <span className={`flex items-center justify-center bg-raised p-3 text-center font-serif text-text/80 ${className}`}>
        <span className="line-clamp-4 text-balance text-sm italic">{fallbackTitle}</span>
      </span>
    ) : (
      <span aria-hidden className={`block bg-raised ${className}`} />
    );
  }
  return (
    <span className={`relative block overflow-hidden bg-raised ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- TMDB serves the right size itself (D26) */}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`size-full object-cover transition-[opacity,filter] duration-500 motion-reduce:transition-none ${
          loaded ? "opacity-100 blur-0" : "opacity-0 blur-md"
        }`}
      />
    </span>
  );
}

const HOUSE: Record<1 | 2 | 3 | 4, string> = {
  1: "font-blackletter text-[clamp(1.2rem,18cqw,3.5rem)] leading-[0.95]",
  2: "font-serif italic text-[clamp(1rem,14cqw,2.75rem)] leading-tight",
  3: "font-sans font-semibold uppercase tracking-[0.25em] text-[clamp(0.6rem,7cqw,1.25rem)] leading-snug",
  4: "font-serif font-semibold uppercase tracking-tight text-[clamp(1rem,15cqw,3rem)] leading-[0.9]",
};

export const HOUSE_STYLE_NAMES: Record<1 | 2 | 3 | 4, string> = {
  1: "Blackletter",
  2: "Serif italic",
  3: "Spaced capitals",
  4: "Bold serif",
};

function LogoLayer({ layers, title }: { layers: CoverLayers; title: string }) {
  if (!layers.logo) return null;
  const place =
    layers.position === "top" ? "items-start pt-[10%]" : layers.position === "centre" ? "items-center" : "items-end pb-[10%]";
  const filter =
    layers.tone === "light"
      ? "brightness-0 invert drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]"
      : layers.tone === "dark"
        ? "brightness-0 drop-shadow-[0_1px_6px_rgba(255,255,255,0.35)]"
        : "drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]";
  const textColor = layers.tone === "dark" ? "text-ink [text-shadow:0_1px_8px_rgba(255,255,255,0.4)]" : "text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.75)]";
  return (
    <span className={`absolute inset-0 flex justify-center px-[8%] ${place}`}>
      {layers.logo.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- TMDB logo at display size
        <img src={tmdbImage(layers.logo.path, "w500")!} alt="" className={`max-h-[30%] max-w-full object-contain ${filter}`} />
      ) : (
        <span aria-hidden className={`text-balance text-center ${HOUSE[layers.logo.style]} ${textColor}`}>
          {title}
        </span>
      )}
    </span>
  );
}

/** A group's book cover: cover art plus a separate title layer (PRD 14). Always 2:3. */
export function BookCover({
  title,
  groupTitle,
  layers: given,
  size = "w342",
  className = "",
  eager,
}: {
  title: TitleRow;
  groupTitle: GroupTitleRow | null;
  layers?: CoverLayers;
  size?: ImageSize;
  className?: string;
  eager?: boolean;
}) {
  const layers = given ?? coverLayers(title, groupTitle);
  return (
    <span
      className={`relative block aspect-[2/3] overflow-hidden rounded-[var(--radius-frame)] bg-raised shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] [container-type:inline-size] ${className}`}
    >
      <TmdbImg
        path={layers.art}
        size={layers.artKind === "backdrop" ? "w780" : size}
        alt={`${title.title} cover`}
        className="absolute inset-0 size-full"
        fallbackTitle={layers.logo ? undefined : title.title}
        eager={eager}
      />
      <LogoLayer layers={layers} title={title.title} />
      {/* spine edge */}
      <span aria-hidden className="absolute inset-y-0 left-0 w-[4%] bg-gradient-to-r from-black/40 to-transparent" />
    </span>
  );
}
