/** Built-in illustrated avatars (DECISIONS D25): colour pairs and simple film-light motifs. */
export const AVATAR_PRESETS = [
  // Bold flat colours from the colour box (DESIGN.md) with ink lettering.
  { id: "p01", bg: "#f4dc3b", fg: "#1b1514", motif: "beam" },
  { id: "p02", bg: "#2f9ba6", fg: "#1b1514", motif: "ring" },
  { id: "p03", bg: "#eec5b8", fg: "#1b1514", motif: "split" },
  { id: "p04", bg: "#d8e45a", fg: "#1b1514", motif: "frame" },
  { id: "p05", bg: "#d9553f", fg: "#fbf6ea", motif: "beam" },
  { id: "p06", bg: "#1f5fc4", fg: "#fbf6ea", motif: "ring" },
  { id: "p07", bg: "#f3ead8", fg: "#1b1514", motif: "frame" },
  { id: "p08", bg: "#8fd3b8", fg: "#1b1514", motif: "split" },
  { id: "p09", bg: "#f2a65a", fg: "#1b1514", motif: "ring" },
  { id: "p10", bg: "#9ec1e8", fg: "#1b1514", motif: "beam" },
  { id: "p11", bg: "#c9a3e0", fg: "#1b1514", motif: "frame" },
  { id: "p12", bg: "#1b1514", fg: "#fbf6ea", motif: "split" },
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

export function presetFor(id: string | null | undefined, fallbackSeed = ""): AvatarPreset {
  const found = AVATAR_PRESETS.find((p) => p.id === id);
  if (found) return found;
  let h = 0;
  for (const c of fallbackSeed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_PRESETS[h % AVATAR_PRESETS.length];
}
