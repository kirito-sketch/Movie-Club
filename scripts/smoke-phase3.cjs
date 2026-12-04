// Phase 3 smoke run: the weekly loop end to end with the four demo members.
// Watching -> everyone rates (the game-style stars) -> the reveal -> History -> a new week:
// picks (sealed), the shortlist, the vote, the winner.
// Run against `npm run dev` after `npx supabase db reset`. Usage: node scripts/smoke-phase3.cjs [dir]
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const D = process.argv[2] || 'test-results/smoke3';
require('fs').mkdirSync(D, { recursive: true });
const BASE = 'http://localhost:3000';
const G = '22222222-0000-4000-8000-000000000001';
const DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (q) => execSync(`psql ${DB} -Atc "${q}"`).toString().trim();
const IGNORE = /youtube|ERR_BLOCKED|doubleclick|googlevideo|compute-pressure|tunnel/i;

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  async function person(code, viewport = { width: 1360, height: 900 }) {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${code}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(`${code}: ${m.text().slice(0, 300)}`));
    await p.goto(BASE + '/device');
    await p.locator('#device-code').fill(code);
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
    await p.goto(`${BASE}/g/${G}`);
    return p;
  }
  async function rate(p, stars, review, shot) {
    await p.getByRole('button', { name: 'Rate it', exact: true }).click();
    const dialog = p.getByRole('dialog');
    await dialog.getByRole('radio', { name: `${stars} ${stars === 1 ? 'star' : 'stars'}`, exact: true }).click();
    await p.waitForTimeout(shot ? 2200 : 1600);
    if (shot) await p.screenshot({ path: `${D}/${shot}.png` });
    if (review) await dialog.getByPlaceholder('What stayed with you?').fill(review);
    await dialog.getByRole('button', { name: 'Seal my rating', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  }

  // Watching: Maya has watched it already, Sam and Ravi have not.
  const maya = await person('SEEDMAYA');
  await maya.getByRole('button', { name: 'Rate it', exact: true }).waitFor({ timeout: 20000 });
  await maya.waitForTimeout(800);
  await maya.screenshot({ path: `${D}/01-home-watching.png`, fullPage: true });
  await rate(maya, 4, 'The truck flip still gets me.', '02-rate-game');
  await maya.getByText('You gave it 4').waitFor();
  await maya.screenshot({ path: `${D}/03-home-rated.png` });

  const sam = await person('SEEDSAM2', { width: 390, height: 844 });
  await sam.getByRole('button', { name: 'Mark watched', exact: true }).click();
  await sam.getByRole('button', { name: 'Undo Mark watched', exact: true }).waitFor();
  await sam.screenshot({ path: `${D}/04-mobile-watched.png`, fullPage: true });
  await rate(sam, 2, 'Too long, too loud.', '05-mobile-rate-low');

  if (sql(`select status from weeks where id = '55555555-0000-4000-8000-000000000003'`) !== 'watching') throw new Error('revealed too early');

  const ravi = await person('SEEDRAV2');
  await ravi.getByRole('button', { name: 'Mark watched', exact: true }).click();
  await rate(ravi, 5, 'Best comic book film. I will not be taking questions.');
  if (sql(`select status from weeks where id = '55555555-0000-4000-8000-000000000003'`) !== 'revealed') throw new Error('no early reveal');
  await ravi.getByRole('link', { name: 'See the reveal', exact: true }).click();
  await ravi.waitForURL(/\/reveal\//);
  await ravi.waitForTimeout(2600);
  await ravi.screenshot({ path: `${D}/06-reveal-mid.png` });
  await ravi.getByRole('link', { name: 'Start discussing', exact: true }).waitFor({ timeout: 15000 });
  await ravi.waitForTimeout(800);
  await ravi.screenshot({ path: `${D}/07-reveal-end.png`, fullPage: true });

  await sam.goto(`${BASE}/g/${G}/reveal/55555555-0000-4000-8000-000000000003`);
  await sam.getByText('make your case!').waitFor({ timeout: 20000 });
  await sam.waitForTimeout(600);
  await sam.screenshot({ path: `${D}/08-mobile-callout.png`, fullPage: true });

  await ravi.goto(`${BASE}/g/${G}/history`);
  await ravi.getByText('Week 3').first().waitFor({ timeout: 20000 });
  await ravi.waitForTimeout(1200);
  await ravi.screenshot({ path: `${D}/09-history.png`, fullPage: true });
  await ravi.goto(`${BASE}/g/${G}/history/2`);
  await ravi.getByText('How everyone voted').waitFor({ timeout: 20000 });
  await ravi.waitForTimeout(1000);
  await ravi.screenshot({ path: `${D}/10-week-detail.png`, fullPage: true });
  await ravi.goto(`${BASE}/g/${G}/t/33333333-0000-4000-8000-000000000155`);
  await ravi.getByText('Group average · week 3').waitFor({ timeout: 20000 });
  await ravi.waitForTimeout(1000);
  await ravi.screenshot({ path: `${D}/11-book-verdict.png` });

  // A new week opens: everyone picks, sealed.
  sql(`select private.ensure_week('${G}', now() + interval '7 days')`);
  const kiran = await person('SEEDKRAN');
  await kiran.getByRole('button', { name: 'Pick a film', exact: true }).click();
  const sheet = kiran.getByRole('dialog');
  await sheet.getByRole('radio').first().waitFor({ timeout: 15000 });
  await sheet.getByRole('radio').first().click();
  await sheet.getByPlaceholder('Why this one, this week?').fill('Third time lucky?');
  await kiran.waitForTimeout(400);
  await kiran.screenshot({ path: `${D}/12-pick-sheet.png` });
  await sheet.getByRole('button', { name: 'Pick it', exact: true }).click();
  await sheet.waitFor({ state: 'detached' });
  await kiran.getByText('only you can see this').waitFor();
  await kiran.screenshot({ path: `${D}/13-home-picked.png`, fullPage: true });

  await maya.goto(`${BASE}/g/${G}/wishlist`);
  await maya.getByRole('button', { name: 'Pick this week' }).first().waitFor({ timeout: 20000 });
  await maya.waitForTimeout(800);
  await maya.screenshot({ path: `${D}/14-wishlist-badges.png`, fullPage: true });
  if (Number(sql(`select count(*) from picks where week_id = (select id from weeks where group_id = '${G}' and number = 4)`)) !== 1) throw new Error('pick missing');

  for (const [p, n] of [[maya, 1], [sam, 2], [ravi, 0]]) {
    await p.goto(`${BASE}/g/${G}`);
    await p.getByRole('button', { name: 'Pick a film', exact: true }).click();
    const s = p.getByRole('dialog');
    await s.getByRole('radio').nth(n).waitFor({ timeout: 15000 });
    // Skip any film already chosen by someone else: sealed picks may collide, which merges them.
    await s.getByRole('radio').nth(n).click();
    await s.getByRole('button', { name: 'Pick it', exact: true }).click();
    await s.waitFor({ state: 'detached' });
  }
  if (sql(`select status from weeks where group_id = '${G}' and number = 4`) !== 'voting') throw new Error('picks did not close early');

  await kiran.reload();
  await kiran.getByRole('button', { name: 'Rank them', exact: true }).waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(1000);
  await kiran.screenshot({ path: `${D}/15-shortlist.png`, fullPage: true });
  await kiran.getByRole('button', { name: 'Rank them', exact: true }).click();
  await kiran.waitForTimeout(500);
  await kiran.screenshot({ path: `${D}/16-vote-sheet.png` });
  await kiran.getByRole('dialog').getByRole('button', { name: 'Cast my vote', exact: true }).click();
  await kiran.getByRole('dialog').waitFor({ state: 'detached' });
  for (const p of [maya, sam, ravi]) {
    await p.reload();
    await p.getByRole('button', { name: 'Rank them', exact: true }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Cast my vote', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
  }
  if (sql(`select status from weeks where group_id = '${G}' and number = 4`) !== 'watching') throw new Error('vote did not close early');
  await kiran.reload();
  await kiran.getByText('Winner!').waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(1200);
  await kiran.screenshot({ path: `${D}/17-new-winner.png`, fullPage: true });

  await browser.close();
  console.log('ERRORS', JSON.stringify(errors, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
