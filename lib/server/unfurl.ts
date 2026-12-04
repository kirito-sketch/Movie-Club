import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { embedFor } from "@/lib/discussion-rules";

export type Preview = { title?: string; site?: string; image?: string; description?: string };

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;

/** True for addresses a server should never fetch for a user: loopback, private, link-local, etc. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::" || x === "::1") return true;
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x) || x.startsWith("64:ff9b:") || x.startsWith("2001:db8:");
  }
  return true;
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("bad_url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("bad_url");
  if (url.username || url.password) throw new Error("bad_url");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) throw new Error("bad_url");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("bad_url");
}

/** Fetch a public page: no private addresses, at most 3 redirects (each checked), 512 KB, 5 s. */
async function safeFetch(start: string, accept: string): Promise<{ url: URL; body: string; type: string }> {
  let url = new URL(start);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: accept, "User-Agent": "MovieClubBot/1.0 (link preview)" },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("no_preview");
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok || !res.body) throw new Error("no_preview");
    const type = res.headers.get("content-type") ?? "";
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    return { url, body: new TextDecoder().decode(Buffer.concat(chunks)).slice(0, MAX_BYTES), type };
  }
  throw new Error("no_preview");
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .trim();

function meta(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
    const tag = html.match(re)?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (content) return decode(content);
  }
  return undefined;
}

const clip = (s: string | undefined, n: number) => (s ? (s.length > n ? `${s.slice(0, n - 1)}…` : s) : undefined);

/** Title, site and image for a Making Of card (8.14). YouTube and Vimeo use their oEmbed. */
export async function unfurl(raw: string): Promise<Preview> {
  const embed = embedFor(raw);
  if (embed?.kind === "youtube") {
    const p: Preview = { site: "YouTube", image: `https://i.ytimg.com/vi/${embed.id}/hqdefault.jpg` };
    try {
      const { body } = await safeFetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${embed.id}`)}`, "application/json");
      const j = JSON.parse(body) as { title?: string; author_name?: string };
      return { ...p, title: clip(j.title, 200), description: clip(j.author_name, 100) };
    } catch {
      return p;
    }
  }
  if (embed?.kind === "vimeo") {
    try {
      const { body } = await safeFetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${embed.id}`)}`, "application/json");
      const j = JSON.parse(body) as { title?: string; thumbnail_url?: string; author_name?: string };
      return { site: "Vimeo", title: clip(j.title, 200), image: j.thumbnail_url, description: clip(j.author_name, 100) };
    } catch {
      return { site: "Vimeo" };
    }
  }
  if (embed?.kind === "instagram") return { site: "Instagram" };

  const { url, body, type } = await safeFetch(raw, "text/html,application/xhtml+xml");
  const site = meta(body, ["og:site_name"]) ?? url.hostname.replace(/^www\./, "");
  if (!/html/i.test(type)) return { site };
  const title = meta(body, ["og:title", "twitter:title"]) ?? (body.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ? decode(body.match(/<title[^>]*>([^<]*)<\/title>/i)![1]) : undefined);
  let image = meta(body, ["og:image:secure_url", "og:image", "twitter:image"]);
  if (image) {
    try {
      const u = new URL(image, url);
      image = u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
    } catch {
      image = undefined;
    }
  }
  return { site: clip(site, 80), title: clip(title, 200), image: clip(image, 1000), description: clip(meta(body, ["og:description", "description"]), 200) };
}
