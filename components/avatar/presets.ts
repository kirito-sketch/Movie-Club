/** Built-in illustrated avatars (DECISIONS D25): colour pairs and simple film-light motifs. */
export const AVATAR_PRESETS = [
  { id: "p01", bg: "#2b1d12", fg: "#f5c518", motif: "beam" },
  { id: "p02", bg: "#10222b", fg: "#7fd1e8", motif: "ring" },
  { id: "p03", bg: "#2a1020", fg: "#ff8fb1", motif: "split" },
  { id: "p04", bg: "#16261a", fg: "#9be39b", motif: "frame" },
  { id: "p05", bg: "#2b1414", fg: "#ff7a5c", motif: "beam" },
  { id: "p06", bg: "#1b1630", fg: "#b7a6ff", motif: "ring" },
  { id: "p07", bg: "#24210f", fg: "#e9d36c", motif: "frame" },
  { id: "p08", bg: "#0f2422", fg: "#5fe0c8", motif: "split" },
  { id: "p09", bg: "#251a12", fg: "#e6a36b", motif: "ring" },
  { id: "p10", bg: "#141c2b", fg: "#8fb3ff", motif: "beam" },
  { id: "p11", bg: "#261526", fg: "#e59be6", motif: "frame" },
  { id: "p12", bg: "#1c1c1c", fg: "#e8e8e8", motif: "split" },
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

export function presetFor(id: string | null | undefined, fallbackSeed = ""): AvatarPreset {
  const found = AVATAR_PRESETS.find((p) => p.id === id);
  if (found) return found;
  let h = 0;
  for (const c of fallbackSeed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_PRESETS[h % AVATAR_PRESETS.length];
}
