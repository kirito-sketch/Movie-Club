// Pure rules for the Discussion tab, shared by the screens and the unit tests (PRD 8.9, 8.10, 8.14).

export const STEPS = [
  { step: -2, label: "Strongly disagree", short: "Strongly no" },
  { step: -1, label: "Disagree", short: "No" },
  { step: 0, label: "Unsure", short: "Unsure" },
  { step: 1, label: "Agree", short: "Yes" },
  { step: 2, label: "Strongly agree", short: "Strongly yes" },
] as const;

export const REACTIONS = ["👍", "😂", "😮", "🔥", "❤️", "🍿"] as const;
export const REACTION_NAMES: Record<string, string> = {
  "👍": "Thumbs up",
  "😂": "Laughing",
  "😮": "Surprised",
  "🔥": "Fire",
  "❤️": "Love",
  "🍿": "Popcorn",
};

export const LINK_TAGS = [
  { id: "interview", label: "Interview" },
  { id: "bts", label: "BTS footage" },
  { id: "article", label: "Article" },
  { id: "trivia", label: "Trivia" },
  { id: "theory", label: "Theory" },
  { id: "review", label: "Review" },
  { id: "clip", label: "Clip" },
  { id: "podcast", label: "Podcast" },
  { id: "essay", label: "Video essay" },
] as const;
export type LinkTag = (typeof LINK_TAGS)[number]["id"];

/** How evenly agree and disagree split (1 = 50/50). Null under 3 responses. Same as private.split_score. */
export function splitScore(steps: number[]): number | null {
  const agree = steps.filter((s) => s > 0).length;
  const disagree = steps.filter((s) => s < 0).length;
  if (steps.length < 3 || agree + disagree === 0) return null;
  return 1 - Math.abs(agree - disagree) / (agree + disagree);
}

/** Default sort (8.9): most split first, then newest. Takes without a score go after scored ones. */
export function sortTakes<T extends { created_at: string; steps: number[] }>(takes: T[]): T[] {
  return [...takes].sort((a, b) => {
    const sa = splitScore(a.steps);
    const sb = splitScore(b.steps);
    if (sa !== sb) return (sb ?? -1) - (sa ?? -1);
    return b.created_at.localeCompare(a.created_at);
  });
}

/** "1:02:03" or "42:10". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Reads "mm:ss", "h:mm:ss" or plain minutes. Null when it does not parse. */
export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) return Number(t) * 60;
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

export const BUCKET_SECONDS = 120;

export type Moment = { start: number; count: number; ids: string[] };

/** The film timeline (8.10): posts in 2-minute buckets, in time order. */
export function buckets(posts: { id: string; at_seconds: number | null }[]): Moment[] {
  const map = new Map<number, Moment>();
  for (const p of posts) {
    if (p.at_seconds == null) continue;
    const start = Math.floor(p.at_seconds / BUCKET_SECONDS) * BUCKET_SECONDS;
    const m = map.get(start) ?? { start, count: 0, ids: [] };
    m.count += 1;
    m.ids.push(p.id);
    map.set(start, m);
  }
  return [...map.values()].sort((a, b) => a.start - b.start);
}

/** The busiest moments: most posts first, earlier first on a tie. */
export function peaks(moments: Moment[], n = 5): Moment[] {
  return [...moments].sort((a, b) => b.count - a.count || a.start - b.start).slice(0, n);
}

export type Embed = { kind: "youtube"; id: string } | { kind: "vimeo"; id: string } | { kind: "instagram"; url: string } | null;

/** What a Making Of URL can play inline (8.14). */
export function embedFor(url: string): Embed {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, "").toLowerCase();
  const path = u.pathname;
  if (host === "youtu.be") {
    const id = path.slice(1).split("/")[0];
    return /^[\w-]{6,}$/.test(id) ? { kind: "youtube", id } : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v");
    if (v && /^[\w-]{6,}$/.test(v)) return { kind: "youtube", id: v };
    const m = path.match(/^\/(shorts|embed|live)\/([\w-]{6,})/);
    return m ? { kind: "youtube", id: m[2] } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = path.match(/(\d{5,})/);
    return m ? { kind: "vimeo", id: m[1] } : null;
  }
  if (host === "instagram.com" && /^\/(p|reel|reels|tv)\//.test(path)) return { kind: "instagram", url };
  return null;
}

/** "@Name" mentions in a body, matched against the members' names, longest first. */
export function findMentions(body: string, members: { id: string; display_name: string }[]): string[] {
  const found = new Set<string>();
  const sorted = [...members].sort((a, b) => b.display_name.length - a.display_name.length);
  const lower = body.toLowerCase();
  for (const m of sorted) {
    const at = `@${m.display_name.toLowerCase()}`;
    let i = lower.indexOf(at);
    while (i !== -1) {
      const next = lower[i + at.length];
      if (next === undefined || !/[\p{L}\p{N}_]/u.test(next)) {
        found.add(m.id);
        break;
      }
      i = lower.indexOf(at, i + 1);
    }
  }
  return [...found];
}
