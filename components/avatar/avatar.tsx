"use client";

import { publicUrl } from "@/lib/supabase/browser";
import { presetFor, type AvatarPreset } from "./presets";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function PresetArt({ preset, name, size }: { preset: AvatarPreset; name: string; size: number }) {
  const { bg, fg, motif } = preset;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="block">
      <rect width="64" height="64" fill={bg} />
      {motif === "beam" && <path d="M8 0 L56 0 L40 64 L24 64 Z" fill={fg} opacity="0.18" />}
      {motif === "ring" && <circle cx="32" cy="32" r="22" fill="none" stroke={fg} strokeWidth="3" opacity="0.35" />}
      {motif === "split" && <path d="M0 64 L64 0 L64 64 Z" fill={fg} opacity="0.16" />}
      {motif === "frame" && <rect x="9" y="14" width="46" height="36" rx="3" fill="none" stroke={fg} strokeWidth="3" opacity="0.3" />}
      <text
        x="32"
        y="33"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-newsreader), serif"
        fontSize="24"
        fontStyle="italic"
        fill={fg}
      >
        {initials(name)}
      </text>
    </svg>
  );
}

export function Avatar({
  name,
  path,
  preset,
  size = 40,
  className = "",
}: {
  name: string;
  path?: string | null;
  preset?: string | null;
  size?: number;
  className?: string;
}) {
  const url = publicUrl("avatars", path);
  return (
    <span
      className={`inline-block shrink-0 overflow-hidden rounded-full bg-raised ${className}`}
      style={{ width: size, height: size }}
      title={name}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- small uploaded avatars, already resized
        <img src={url} alt={name} width={size} height={size} className="size-full object-cover" />
      ) : (
        <>
          <PresetArt preset={presetFor(preset, name)} name={name} size={size} />
          <span className="sr-only">{name}</span>
        </>
      )}
    </span>
  );
}
