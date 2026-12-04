// Renders the app icon to PNG at the sizes the manifest and iOS need.
// Run: node scripts/make-icons.mjs  (uses the pre-installed Playwright Chromium)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const html = (size, maskable) => `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@600&display=block" rel="stylesheet">
<style>html,body{margin:0;background:#0b0b0c}
.i{width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
background:radial-gradient(circle at 50% 30%,#2a2416 0%,#0b0b0c 70%);}
.b{width:${maskable ? 52 : 64}%;aspect-ratio:3/4;border-radius:${size * 0.03}px;background:#141416;
box-shadow:${size * 0.012}px ${size * 0.012}px 0 #e9e2d6, ${size * 0.024}px ${size * 0.024}px 0 #b9ae9b;
display:flex;align-items:center;justify-content:center;border-left:${size * 0.02}px solid #f5c518}
.t{font-family:'Grenze Gotisch';font-weight:600;color:#f5c518;font-size:${size * (maskable ? 0.27 : 0.33)}px;line-height:1}
</style></head><body><div class="i"><div class="b"><span class="t">MC</span></div></div></body></html>`;

mkdirSync("public/icons", { recursive: true });
// Use the system Chromium when one is provided (CHROMIUM_PATH), else Playwright's own.
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ["--headless", "--no-sandbox"] } : {},
);
for (const [name, size, maskable] of [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, false],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(html(size, maskable), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/icons/${name}` });
  await page.close();
}
await browser.close();
console.log("icons written");
