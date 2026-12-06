// Phase 2 smoke run: add films (search, preview, add, duplicate) as Kiran, then open the film
// book, the People tab and the cover chooser as Ravi, on desktop and mobile.
// Run against `npm run dev` after `npx supabase db reset`. Usage: node scripts/smoke-phase2.cjs [dir]
const { chromium } = require('playwright');
const D = process.argv[2] || 'test-results/smoke';
require('fs').mkdirSync(D, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:3000';
const G = '22222222-0000-4000-8000-000000000001';
const EXE = process.env.CHROMIUM_PATH;

async function addFlow() {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await p.goto(BASE + '/device');
  await p.locator('#device-code').fill('SEEDKRAN');
  await p.getByRole('button', { name: 'Continue', exact: true }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
  await p.goto(`${BASE}/g/${G}/wishlist`);
  await p.getByRole('button', { name: 'Recommend a film', exact: true }).first().click();
  await p.getByRole('combobox', { name: 'Search for a film' }).fill('nol');
  await p.getByRole('listbox', { name: 'Films' }).getByRole('option').first().waitFor({ timeout: 15000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${D}/a1-search.png` });
  await p.keyboard.press('Enter');
  await p.getByText('Where to watch').waitFor({ timeout: 15000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${D}/a2-preview.png` });
  await p.getByRole('radio', { name: 'I want to see it', exact: true }).click();
  await p.getByPlaceholder('Everyone keeps telling me to.').fill('Cooper crying at the videos. Bring tissues.');
  await p.getByRole('button', { name: 'Recommend it', exact: true }).click();
  await p.getByText('Recommended!').waitFor({ timeout: 15000 });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${D}/a3-added.png` });
  // add two more
  for (const q of ['inception']) {
    await p.getByRole('button', { name: 'Recommend a film', exact: true }).first().click();
    await p.getByRole('combobox', { name: 'Search for a film' }).fill(q);
    await p.getByRole('listbox', { name: 'Films' }).getByRole('option').first().waitFor({ timeout: 15000 });
    await p.keyboard.press('Enter');
    await p.getByRole('radio', { name: 'I want to see it', exact: true }).click();
    await p.waitForTimeout(600);
    await p.getByRole('button', { name: 'Recommend it', exact: true }).click();
    await p.getByText('Recommended!').waitFor({ timeout: 15000 });
    await p.waitForTimeout(500);
  }
  // duplicate
  await p.getByRole('button', { name: 'Recommend a film', exact: true }).first().click();
  await p.getByRole('combobox', { name: 'Search for a film' }).fill('interstellar');
  await p.getByRole('listbox', { name: 'Films' }).getByRole('option').first().waitFor({ timeout: 15000 });
  await p.keyboard.press('Enter');
  await p.getByText(/Already recommended by/).waitFor({ timeout: 15000 });
  await p.screenshot({ path: `${D}/a4-dup.png` });
  await p.getByRole('button', { name: 'Close', exact: true }).first().click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${D}/a5-wishlist.png`, fullPage: true });
  await browser.close();
  return errors;
}

async function bookFlow() {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 880 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/youtube|ERR_BLOCKED|doubleclick|googlevideo|compute-pressure/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await p.goto(BASE + '/device');
  await p.locator('#device-code').fill('SEEDRAV2');
  await p.getByRole('button', { name: 'Continue', exact: true }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
  await p.goto(`${BASE}/g/${G}/wishlist`);
  await p.getByText('Interstellar').filter({ visible: true }).first().waitFor({ timeout: 20000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${D}/b0-wishlist-ravi.png` });
  await p.getByRole('link', { name: /Interstellar/ }).first().click();
  await p.waitForURL(/\/t\//);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${D}/b1-opening.png` });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${D}/b2-book.png` });
  await p.getByRole('tab', { name: 'People' }).click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${D}/b3-people.png` });
  // Ravi is admin, so can change cover
  await p.getByRole('button', { name: 'Change cover', exact: true }).click();
  await p.getByRole('radio', { name: 'Still from the film' }).first().click();
  await p.getByRole('radio', { name: 'Blackletter type' }).click();
  await p.getByRole('radio', { name: 'Top', exact: true }).click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${D}/b4-chooser.png` });
  await p.getByRole('button', { name: 'Save cover', exact: true }).click();
  await p.getByText('Cover by you').waitFor({ timeout: 10000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${D}/b5-after.png` });
  // Mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
  const mp = await m.newPage();
  mp.on('pageerror', (e) => errors.push('m: ' + e.message));
  await mp.goto(p.url());
  await mp.getByRole('heading', { name: 'Interstellar' }).waitFor({ timeout: 20000 });
  await mp.waitForTimeout(1500);
  await mp.screenshot({ path: `${D}/m1-left.png` });
  await mp.getByRole('button', { name: /What the group thinks/ }).click();
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: `${D}/m2-right.png` });
  await mp.goto(`${BASE}/g/${G}/wishlist`);
  await mp.getByRole('region', { name: 'Recommendations shelf' }).getByRole('button', { name: /^Interstellar/ }).waitFor({ timeout: 20000 });
  await mp.waitForTimeout(1200);
  await mp.screenshot({ path: `${D}/m3-wishlist.png` });
  await mp.goto(`${BASE}/g/${G}`);
  await mp.getByText('Lately').waitFor({ timeout: 20000 });
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: `${D}/m4-home.png`, fullPage: true });
  await browser.close();
  return errors;
}

(async () => {
  const errors = [...(await addFlow()), ...(await bookFlow())].filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  console.log('ERRORS', JSON.stringify(errors, null, 1));
  if (errors.length) process.exit(1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
