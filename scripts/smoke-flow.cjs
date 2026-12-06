// Smoke run of the main flow: recommend a film you've seen (with stars) or want to see,
// take turns to choose, watch whenever, rate any time, then the Discussion and the book.
// Home shows the recommendations; the chooser taps Choose this on a card.
// Run against `npm run dev` after `npx supabase db reset`. Usage: node scripts/smoke-flow.cjs [dir]
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const D = process.argv[2] || 'test-results/smoke-flow';
require('fs').mkdirSync(D, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:3000';
const G = '22222222-0000-4000-8000-000000000001';
const W4 = '55555555-0000-4000-8000-000000000004';
const DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (q) => execSync(`psql ${DB} -Atc "${q}"`).toString().trim();
const IGNORE = /youtube|ERR_BLOCKED|doubleclick|googlevideo|compute-pressure|tunnel/i;

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const errors = [];
  async function person(code, viewport = { width: 1360, height: 900 }) {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
    const p = await ctx.newPage();
    p.on('dialog', (d) => d.accept());
    p.on('pageerror', (e) => errors.push(`${code}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(`${code}: ${m.text().slice(0, 300)}`));
    await p.goto(BASE + '/device');
    await p.locator('#device-code').fill(code);
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
    await p.goto(`${BASE}/g/${G}`);
    return p;
  }

  // Kiran: not their turn. Recommend a film they've seen, with stars and thoughts.
  const kiran = await person('SEEDKRAN');
  await kiran.getByRole('heading', { name: /Sam is choosing this week/ }).waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(600);
  await kiran.screenshot({ path: `${D}/01-home-sams-turn.png`, fullPage: true });
  await kiran.goto(`${BASE}/g/${G}/wishlist`);
  await kiran.getByRole('button', { name: 'Recommend a film', exact: true }).first().click();
  await kiran.getByRole('combobox', { name: 'Search for a film' }).fill('interstellar');
  await kiran.getByRole('listbox', { name: 'Films' }).getByRole('option').first().waitFor({ timeout: 15000 });
  await kiran.getByRole('listbox', { name: 'Films' }).getByRole('option').first().click();
  await kiran.getByRole('radio', { name: "I've seen it", exact: true }).click();
  await kiran.getByRole('radio', { name: '4.5 stars', exact: true }).click();
  await kiran.getByPlaceholder('Go in knowing nothing.').fill('Bring tissues. Watch it on the biggest screen you can.');
  await kiran.getByPlaceholder('What stayed with you?').fill('The docking scene. The bookshelf.');
  await kiran.screenshot({ path: `${D}/02-recommend-seen.png` });
  await kiran.getByRole('button', { name: 'Recommend it', exact: true }).click();
  await kiran.getByText('You have seen it').or(kiran.getByText(/You.*seen it/)).first().waitFor({ timeout: 15000 }).catch(() => {});
  await kiran.waitForTimeout(1200);
  await kiran.screenshot({ path: `${D}/03-recommendations.png`, fullPage: true });
  const ks = sql(`select r.score from ratings r join titles t on t.id = r.title_id join profiles p on p.id = r.profile_id where t.title = 'Interstellar' and p.display_name = 'Kiran'`);
  if (ks !== '4.5') throw new Error(`Kiran's stars on Interstellar: ${ks}`);

  // Sam (phone): their turn. Choose Interstellar from the Recommendations.
  const sam = await person('SEEDSAM2', { width: 390, height: 844 });
  await sam.getByRole('heading', { name: /Your turn to choose/ }).waitFor({ timeout: 20000 });
  // On a phone the recommendations are a shelf: tap a case to bring it to the middle, tap again to open it.
  const shelf = sam.getByRole('region', { name: 'Recommendations shelf' });
  const caseBtn = shelf.getByRole('button', { name: /^Interstellar/ });
  await caseBtn.waitFor({ timeout: 20000 });
  await sam.waitForTimeout(800);
  await sam.screenshot({ path: `${D}/04-mobile-your-turn.png`, fullPage: true });
  await caseBtn.click({ force: true });
  await sam.waitForTimeout(900);
  await caseBtn.click({ force: true });
  await sam.getByRole('dialog', { name: 'Interstellar' }).waitFor({ timeout: 10000 });
  await sam.waitForTimeout(900);
  await sam.screenshot({ path: `${D}/05-mobile-case-open.png` });
  await sam.getByRole('dialog').getByRole('button', { name: 'Choose this' }).click();
  await sam.getByText('Now watching').waitFor({ timeout: 15000 });
  if (sql(`select status from weeks where id = '${W4}'`) !== 'watching') throw new Error('week 4 not watching');
  await sam.waitForTimeout(600);
  await sam.screenshot({ path: `${D}/06-mobile-now-watching.png`, fullPage: true });

  // Sam has not watched it: stars show, thoughts and the Discussion wait.
  await sam.getByRole('link', { name: /Interstellar/ }).first().click();
  await sam.waitForURL(/\/t\//);
  await sam.waitForTimeout(500);
  await sam.screenshot({ path: `${D}/07-mobile-book-opening.png` });
  await sam.getByRole('heading', { name: 'Interstellar' }).waitFor({ timeout: 20000 });
  await sam.waitForTimeout(1200);
  await sam.getByRole('button', { name: /What the group thinks/ }).click();
  await sam.waitForTimeout(150);
  await sam.screenshot({ path: `${D}/08-mobile-page-turning.png` });
  await sam.getByText('Thoughts open once you have watched it').waitFor({ timeout: 15000 });
  await sam.screenshot({ path: `${D}/09-mobile-ratings-gate.png`, fullPage: true });
  await sam.getByRole('tab', { name: 'Discussion' }).click();
  await sam.getByText(/Mark it watched|Not open|watched/).first().waitFor({ timeout: 15000 });

  // Back home: mark watched, rate it.
  await sam.goto(`${BASE}/g/${G}`);
  await sam.getByRole('button', { name: 'Mark watched', exact: true }).click();
  await sam.getByRole('button', { name: 'Rate it', exact: true }).click();
  await sam.getByRole('dialog').getByRole('radio', { name: '4 stars', exact: true }).click();
  await sam.getByRole('dialog').getByPlaceholder('What stayed with you?').fill('The water planet waves.');
  await sam.getByRole('dialog').getByRole('button', { name: 'Rate it', exact: true }).click();
  await sam.getByText(/You gave it 4/).waitFor({ timeout: 15000 });
  await sam.screenshot({ path: `${D}/10-mobile-rated.png`, fullPage: true });

  // Kiran's book on desktop: the spread, the Ratings page, a tab turned like a page.
  await kiran.goto(`${BASE}/g/${G}/t/${sql(`select id from titles where title = 'Interstellar'`)}`);
  await kiran.waitForTimeout(700);
  await kiran.screenshot({ path: `${D}/11-desktop-book-opening.png` });
  await kiran.getByRole('heading', { name: 'Interstellar' }).waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(1200);
  await kiran.getByText('The water planet waves.').waitFor({ timeout: 15000 });
  await kiran.screenshot({ path: `${D}/12-desktop-ratings.png` });
  await kiran.getByRole('tab', { name: 'Discussion' }).click();
  await kiran.waitForTimeout(140);
  await kiran.screenshot({ path: `${D}/13-desktop-tab-turning.png` });
  await kiran.waitForTimeout(900);
  await kiran.screenshot({ path: `${D}/14-desktop-discussion.png` });

  // History lists the chosen films with who chose them.
  await kiran.goto(`${BASE}/g/${G}/history`);
  await kiran.getByText('Interstellar').first().waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(800);
  await kiran.screenshot({ path: `${D}/15-history.png`, fullPage: true });

  await browser.close();
  if (errors.length) {
    console.log('Console errors:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('flow smoke ok');
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
