"use client";

// Colours read from TMDB images in the browser (TMDB's CDN allows it with CORS), so the
// server never downloads or keeps an image (8.18).

export type Sample = { hex: string; luminance: number };

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed"));
    // A separate URL: an <img> may already hold this image in the cache without CORS headers.
    img.src = url + (url.includes("?") ? "&" : "?") + "cors=1";
  });
}

const toHex = (n: number) => Math.round(n).toString(16).padStart(2, "0");

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * The main colour of an image (for the spine) and the brightness of one band of it (for
 * picking a light or dark title logo). Saturated pixels count more, so a poster's colour
 * wins over its black borders.
 */
export async function sampleImage(url: string, band: "top" | "centre" | "bottom" | "all" = "all"): Promise<Sample | null> {
  try {
    const img = await loadImage(url);
    const w = 32;
    const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const y0 = band === "top" ? 0 : band === "centre" ? Math.floor(h / 3) : band === "bottom" ? Math.floor((2 * h) / 3) : 0;
    const y1 = band === "all" ? h : Math.min(h, y0 + Math.ceil(h / 3));
    const data = ctx.getImageData(0, y0, w, y1 - y0).data;
    let r = 0, g = 0, b = 0, weight = 0, lum = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [pr, pg, pb] = [data[i], data[i + 1], data[i + 2]];
      const max = Math.max(pr, pg, pb);
      const min = Math.min(pr, pg, pb);
      const sat = max === 0 ? 0 : (max - min) / max;
      const wgt = 0.15 + sat * (max / 255);
      r += pr * wgt;
      g += pg * wgt;
      b += pb * wgt;
      weight += wgt;
      lum += luminance(pr, pg, pb);
      n += 1;
    }
    if (!weight) return null;
    // Spines sit on a dark shelf: keep the colour, cap the brightness.
    let [cr, cg, cb] = [r / weight, g / weight, b / weight];
    const l = luminance(cr, cg, cb);
    if (l > 0.45) {
      const k = Math.sqrt(0.45 / l);
      [cr, cg, cb] = [cr * k, cg * k, cb * k];
    }
    return { hex: `#${toHex(cr)}${toHex(cg)}${toHex(cb)}`, luminance: lum / n };
  } catch {
    return null;
  }
}

/** Light logo on dark art, dark logo on light art. */
export function toneFor(sample: Sample | null): "light" | "dark" | "auto" {
  if (!sample) return "auto";
  return sample.luminance > 0.45 ? "dark" : "light";
}

/**
 * The film book's left page colour: the poster's spine colour pushed to a bold, light tint so
 * dark ink text on it passes WCAG AA (lightness 0.7 keeps contrast with #1b1514 above 7:1).
 */
export function pageTint(hex: string | null | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#eec5b8";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l0 = (max + min) / 2;
  const s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
  const s = Math.min(0.75, Math.max(0.38, s0 * 1.15));
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% 72%)`;
}
