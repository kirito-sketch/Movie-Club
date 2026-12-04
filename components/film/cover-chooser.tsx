"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { supabase } from "@/lib/supabase/browser";
import { sampleImage, toneFor } from "@/lib/color";
import { coverLayers, type CoverLayers, type GroupTitleRow, type TitleRow } from "@/lib/films";
import { tmdbImage } from "@/lib/tmdb/image";
import type { MovieDetails } from "@/lib/tmdb/types";
import { Button, Notice } from "@/components/ui";
import { BookCover, HOUSE_STYLE_NAMES, TmdbImg } from "./poster";

type Art = { source: "tmdb_poster" | "tmdb_backdrop"; path: string };
type Logo = { source: "tmdb_logo"; path: string } | { source: "house"; style: 1 | 2 | 3 | 4 } | { source: "none" };
type Tone = "auto" | "light" | "dark";

function langName(code: string | null) {
  if (!code) return "No text";
  try {
    return new Intl.DisplayNames(undefined, { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function Choice({
  selected,
  onClick,
  label,
  children,
  className = "",
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={onClick}
      className={`relative overflow-hidden rounded-md border-2 transition ${selected ? "border-text ring-2 ring-marker ring-offset-2 ring-offset-[var(--paper)]" : "border-transparent hover:border-text/40"} ${className}`}
    >
      {children}
    </button>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-display text-xl uppercase leading-none">{label}</legend>
      <div role="radiogroup" className="inline-flex w-fit rounded-full border-2 border-text/80 p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`tap rounded-full px-4 text-sm ${value === o.value ? "bg-text font-semibold text-chalk" : "text-muted hover:text-text"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Change this group's cover and title logo for a film (PRD 14). Two layers, changed
 * separately; "Use the original" puts the system's choice back.
 */
export function CoverChooser({
  title,
  groupTitle,
  details,
  onClose,
  onSaved,
}: {
  title: TitleRow;
  groupTitle: GroupTitleRow;
  details: MovieDetails | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const current = coverLayers(title, groupTitle);
  const [art, setArt] = useState<Art | null>(() =>
    current.art ? { source: current.artKind === "backdrop" ? "tmdb_backdrop" : "tmdb_poster", path: current.art } : null,
  );
  const [logo, setLogo] = useState<Logo>(() =>
    !current.logo
      ? { source: "none" }
      : current.logo.kind === "image"
        ? { source: "tmdb_logo", path: current.logo.path }
        : { source: "house", style: current.logo.style },
  );
  const [position, setPosition] = useState(current.position);
  const [tone, setTone] = useState<Tone>(current.tone);
  const [logoTouched, setLogoTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const posters = details?.images.posters ?? (title.poster_path ? [{ path: title.poster_path, lang: "en", width: 2, height: 3 }] : []);
  const backdrops = details?.images.backdrops ?? (title.backdrop_path ? [{ path: title.backdrop_path, lang: null, width: 16, height: 9 }] : []);
  const logos = details?.images.logos ?? [];

  const layers: CoverLayers = {
    art: art?.path ?? null,
    artKind: art?.source === "tmdb_backdrop" ? "backdrop" : "poster",
    logo: logo.source === "none" ? null : logo.source === "house" ? { kind: "house", style: logo.style } : { kind: "image", path: logo.path },
    position,
    tone,
  };

  function chooseArt(next: Art, hasText: boolean) {
    setArt(next);
    // Art that already carries the title needs no logo on top, unless one was chosen by hand.
    if (!logoTouched) {
      setLogo(
        hasText
          ? { source: "none" }
          : logos[0]
            ? { source: "tmdb_logo", path: logos[0].path }
            : { source: "house", style: 1 },
      );
    }
  }

  function chooseLogo(next: Logo) {
    setLogo(next);
    setLogoTouched(true);
  }

  async function save(reset: boolean) {
    setBusy(true);
    setError(null);
    try {
      const artPath = reset ? (title.textless_poster_path ?? title.poster_path) : art?.path;
      const [spine, band] = await Promise.all([
        artPath ? sampleImage(tmdbImage(artPath, "w92")!) : Promise.resolve(null),
        !reset && artPath && tone === "auto" ? sampleImage(tmdbImage(artPath, "w92")!, position) : Promise.resolve(null),
      ]);
      const args = reset
        ? { p_group: groupTitle.group_id, p_title: title.id, p_spine_color: spine?.hex ?? null }
        : {
            p_group: groupTitle.group_id,
            p_title: title.id,
            p_cover_source: art?.source ?? "tmdb_poster",
            p_cover_path: art?.path ?? null,
            p_logo_source: logo.source,
            p_logo_path: logo.source === "tmdb_logo" ? logo.path : null,
            p_house_style: logo.source === "house" ? logo.style : 1,
            p_logo_position: position,
            // "Automatic" picks light or dark for contrast with the art behind the logo.
            p_logo_tone: tone === "auto" ? toneFor(band) : tone,
            p_spine_color: spine?.hex ?? null,
          };
      const { error: err } = await supabase().rpc("set_cover", args);
      if (err) throw err;
      onSaved();
    } catch {
      setError("Could not save the cover. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-6" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Change the cover"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        onClick={(e) => e.stopPropagation()}
        className="paper flex h-[100dvh] w-full flex-col overflow-hidden sm:page sm:h-[min(56rem,92dvh)] sm:max-w-4xl sm:rounded-[var(--radius-page)]"
        style={{ ["--paper" as string]: "var(--color-cream)" }}
      >
        <header className="flex items-center justify-between border-b-2 border-text/80 px-5 py-3">
          <h2 className="font-display text-2xl uppercase leading-none">Cover for {title.title}</h2>
          <button type="button" onClick={onClose} className="tap rounded-full px-3 font-hand text-2xl font-semibold text-muted hover:text-text">
            Cancel
          </button>
        </header>
        <div className="grid min-h-0 flex-1 grid-rows-[auto_1fr] sm:grid-cols-[16rem_1fr] sm:grid-rows-1">
          <div className="flex justify-center border-b-2 border-text/30 p-5 sm:border-b-0 sm:border-r-2">
            <div className="w-32 sm:w-52">
              <BookCover title={title} groupTitle={groupTitle} layers={layers} size="w500" eager />
              <p className="note mt-3 text-center text-xl">Only this group&rsquo;s copy changes.</p>
            </div>
          </div>
          <div className="flex min-h-0 flex-col gap-8 overflow-y-auto p-5">
            <section className="flex flex-col gap-3">
              <h3 className="font-display text-xl uppercase leading-none">Cover art</h3>
              <div role="radiogroup" aria-label="Posters" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {posters.map((p) => (
                  <Choice
                    key={p.path}
                    label={`Poster, ${langName(p.lang)}`}
                    selected={art?.path === p.path}
                    onClick={() => chooseArt({ source: "tmdb_poster", path: p.path }, p.lang !== null)}
                  >
                    <TmdbImg path={p.path} size="w154" alt="" className="aspect-[2/3] w-full" />
                    <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-[0.65rem] text-chalk">{langName(p.lang)}</span>
                  </Choice>
                ))}
              </div>
              {backdrops.length ? (
                <div role="radiogroup" aria-label="Stills" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {backdrops.map((b) => (
                    <Choice
                      key={b.path}
                      label="Still from the film"
                      selected={art?.path === b.path}
                      onClick={() => chooseArt({ source: "tmdb_backdrop", path: b.path }, b.lang !== null)}
                    >
                      <TmdbImg path={b.path} size="w300" alt="" className="aspect-video w-full" />
                    </Choice>
                  ))}
                </div>
              ) : null}
              <p className="text-sm text-muted">Uploading your own art comes in a later update.</p>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="font-display text-xl uppercase leading-none">Title</h3>
              <div role="radiogroup" aria-label="Title logo" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {logos.map((l) => (
                  <Choice
                    key={l.path}
                    label={`Film logo, ${langName(l.lang)}`}
                    selected={logo.source === "tmdb_logo" && logo.path === l.path}
                    onClick={() => chooseLogo({ source: "tmdb_logo", path: l.path })}
                    className="flex h-20 items-center justify-center bg-[#3a3a40] p-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- TMDB logo */}
                    <img src={tmdbImage(l.path, "w300")!} alt="" className="max-h-full max-w-full object-contain" />
                  </Choice>
                ))}
                {([1, 2, 3, 4] as const).map((s) => (
                  <Choice
                    key={s}
                    label={`${HOUSE_STYLE_NAMES[s]} type`}
                    selected={logo.source === "house" && logo.style === s}
                    onClick={() => chooseLogo({ source: "house", style: s })}
                    className="flex h-20 items-center justify-center bg-white/50 p-2 [container-type:inline-size]"
                  >
                    <span
                      className={
                        s === 1
                          ? "font-blackletter text-2xl"
                          : s === 2
                            ? "font-serif text-xl italic"
                            : s === 3
                              ? "text-xs font-semibold uppercase tracking-[0.25em]"
                              : "font-serif text-xl font-semibold uppercase tracking-tight"
                      }
                    >
                      {title.title.length > 16 ? title.title.slice(0, 14) + "…" : title.title}
                    </span>
                  </Choice>
                ))}
                <Choice
                  label="No title (the art already shows it)"
                  selected={logo.source === "none"}
                  onClick={() => chooseLogo({ source: "none" })}
                  className="flex h-20 items-center justify-center bg-white/50 p-2 text-sm text-muted"
                >
                  No title
                </Choice>
              </div>
              {!logos.length ? <p className="text-sm text-muted">TMDB has no title logo for this film, so it is set in type.</p> : null}
            </section>

            {logo.source !== "none" ? (
              <div className="flex flex-wrap gap-8">
                <Segmented
                  label="Position"
                  value={position}
                  onChange={setPosition}
                  options={[
                    { value: "top", label: "Top" },
                    { value: "centre", label: "Centre" },
                    { value: "bottom", label: "Bottom" },
                  ]}
                />
                <Segmented
                  label="Colour"
                  value={tone}
                  onChange={setTone}
                  options={[
                    { value: "auto", label: "Automatic" },
                    { value: "light", label: "Light" },
                    { value: "dark", label: "Dark" },
                  ]}
                />
              </div>
            ) : null}
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-text/80 px-5 py-3">
          <Button variant="ghost" busy={busy} onClick={() => save(true)}>
            Use the original
          </Button>
          <div className="flex items-center gap-3">
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button variant="primary" busy={busy} onClick={() => save(false)} disabled={!art}>
              Save cover
            </Button>
          </div>
        </footer>
      </motion.div>
    </div>
  );
}
