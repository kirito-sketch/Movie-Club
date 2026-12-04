// Phase 4 smoke run: Discussion with the four demo members.
// The gate, takes and the slider, a thread with replies and @mentions, live updates, the call-out
// answer, "changed my mind", the timeline, and Making Of links with the spoiler gate.
// Run against `npm run dev` after `npx supabase db reset`. Usage: node scripts/smoke-phase4.cjs [dir]
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const D = process.argv[2] || 'test-results/smoke4';
require('fs').mkdirSync(D, { recursive: true });
const BASE = 'http://localhost:3000';
const G = '22222222-0000-4000-8000-000000000001';
const DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (q) => execSync(`psql ${DB} -Atc "${q}"`).toString().trim();
const IGNORE = /youtube|ytimg|ERR_BLOCKED|doubleclick|googlevideo|compute-pressure|tunnel|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|429/i;
const T = (s) => `33333333-0000-4000-8000-${s}`;
const FIGHT = T('000000000550');
const PARASITE = T('000000496243');
const KNIGHT = T('000000000155');

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const errors = [];
  async function person(code, viewport = { width: 1360, height: 900 }) {
    const ctx = await browser.newContext({ viewport });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${code}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(`${code}: ${m.text().slice(0, 300)}`));
    p.on('dialog', (d) => d.accept());
    await p.goto(BASE + '/device');
    await p.locator('#device-code').fill(code);
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
    return p;
  }
  const book = (p, title, tab) => p.goto(`${BASE}/g/${G}/t/${title}?tab=${tab}`);

  // Ravi: Parasite's discussion, the timeline and the takes, most split first.
  const ravi = await person('SEEDRAV2');
  await book(ravi, PARASITE, 'discussion');
  await ravi.getByText('Film timeline').waitFor({ timeout: 20000 });
  await ravi.waitForTimeout(1200);
  await ravi.screenshot({ path: `${D}/01-discussion.png`, fullPage: true });
  const first = await ravi.locator('article[aria-label^="Take by"]').first().innerText();
  if (!first.includes('second half')) throw new Error('most split take is not first');

  // The timeline opens a moment.
  await ravi.getByRole('button', { name: /^44:00 to 46:00/ }).click();
  await ravi.getByRole('dialog').getByText('peach montage').waitFor();
  await ravi.screenshot({ path: `${D}/02-moment.png` });
  await ravi.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Maya (phone) posts a take; Ravi's open page shows it live.
  const maya = await person('SEEDMAYA', { width: 390, height: 844 });
  await book(maya, PARASITE, 'discussion');
  await maya.getByRole('button', { name: 'New take', exact: true }).click();
  await maya.getByPlaceholder('A claim the group can agree or disagree with').fill('The rain scene is the whole film in five minutes.');
  await maya.getByRole('button', { name: 'Time', exact: true }).click();
  await maya.getByPlaceholder('1:12:30').fill('1:25:00');
  await maya.screenshot({ path: `${D}/03-mobile-new-take.png` });
  await maya.getByRole('button', { name: 'Post take', exact: true }).click();
  await maya.getByText('The rain scene is the whole film').waitFor();
  await ravi.getByText('The rain scene is the whole film').waitFor({ timeout: 15000 });

  // Ravi answers on the slider with a reason.
  const card = ravi.locator('article', { hasText: 'The rain scene' });
  await card.getByRole('radio', { name: 'Strongly agree', exact: true }).check({ force: true });
  await card.getByPlaceholder(/Why\?/).fill('The stairs going down, and down.');
  await card.getByRole('button', { name: 'Add reason' }).click();
  await ravi.waitForTimeout(800);
  if (sql(`select step || ':' || reason from take_responses where profile_id = '11111111-0000-4000-8000-000000000002' and take_id = (select id from takes where body like 'The rain scene%')`) !== '2:The stairs going down, and down.')
    throw new Error('slider answer not saved');
  await maya.getByText('1 agree, 0 disagree').waitFor({ timeout: 15000 });
  await maya.screenshot({ path: `${D}/04-mobile-live-answer.png`, fullPage: true });

  // Fight Club thread: replies two deep, reasons by side, a reply with an @mention.
  await book(ravi, FIGHT, 'discussion');
  await ravi.locator('article', { hasText: 'least interesting' }).getByRole('link', { name: /replies/ }).click();
  await ravi.waitForURL(/\/takes\//);
  await ravi.getByText('Where everyone stands').waitFor({ timeout: 20000 });
  await ravi.getByPlaceholder(/Add to the argument/).fill('@Ma');
  await ravi.getByRole('option', { name: '@Maya' }).click();
  await ravi.getByPlaceholder(/Add to the argument/).pressSequentially('you agreed with me on this one.');
  await ravi.getByRole('button', { name: 'Reply', exact: true }).first().click();
  await ravi.getByText('you agreed with me on this one.').waitFor();
  await ravi.waitForTimeout(600);
  await ravi.screenshot({ path: `${D}/05-thread.png`, fullPage: true });
  if (sql(`select mentions::text from replies where body like '%agreed with me%'`) !== '{11111111-0000-4000-8000-000000000003}') throw new Error('mention not stored');

  // Kiran: "This changed my mind" on Ravi's take, 4 to 3 stars.
  const kiran = await person('SEEDKRAN');
  await kiran.goto(ravi.url());
  await kiran.getByRole('button', { name: 'This changed my mind' }).click();
  const sheet = kiran.getByRole('dialog');
  await sheet.getByRole('radio', { name: '3 stars', exact: true }).click();
  await kiran.waitForTimeout(400);
  await kiran.screenshot({ path: `${D}/06-changed-mind.png` });
  await sheet.getByRole('button', { name: /Save and credit Ravi/ }).click();
  await sheet.waitFor({ state: 'detached' });
  await kiran.getByText('changed a mind!').first().waitFor();
  if (sql(`select count(*) from persuasion_credits where credited_profile_id = '11111111-0000-4000-8000-000000000002'`) !== '1') throw new Error('no persuasion point');

  // Sam gets a call-out on Parasite and makes his case on the Discussion tab.
  sql(`insert into callouts (group_id, week_id, profile_id, score, others_average) values ('${G}', '55555555-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000004', 3, 4.83) on conflict (week_id, profile_id) do update set answered_take_id = null, dismissed_at = null`);
  const sam = await person('SEEDSAM2');
  await book(sam, PARASITE, 'discussion');
  await sam.getByText('Make your case!').waitFor({ timeout: 20000 });
  await sam.screenshot({ path: `${D}/07-callout.png` });
  await sam.getByPlaceholder('Why you are right, in 200 characters').fill('Brilliant, but I saw every turn coming.');
  await sam.getByRole('button', { name: 'Post my case' }).click();
  await sam.locator('article', { hasText: 'saw every turn' }).getByText('made their case').waitFor();

  // The gate: Sam has not watched The Dark Knight; Maya has watched but not rated.
  await book(sam, KNIGHT, 'discussion');
  await sam.getByText('Mark watched to join in').waitFor({ timeout: 20000 });
  await book(maya, KNIGHT, 'discussion');
  await maya.getByText('Rate it to join in').waitFor({ timeout: 20000 });
  if (sql(`select count(*) from takes where week_id = '55555555-0000-4000-8000-000000000003'`) !== '1') throw new Error('seed take missing');
  await maya.screenshot({ path: `${D}/08-mobile-gate.png` });

  // Making Of: Kiran shares a spoiler link on The Dark Knight; Sam (not watched) sees only a count.
  await book(kiran, KNIGHT, 'making-of');
  await kiran.getByRole('button', { name: 'Share a link' }).click();
  const share = kiran.getByRole('dialog');
  await share.getByLabel(/Link about/).fill('https://youtu.be/kmJLuwP3MbY?si=abc');
  await share.getByText('BTS footage').click();
  await share.getByLabel(/Why it is worth it/).fill('The truck flip, for real.');
  await kiran.waitForTimeout(1200);
  await kiran.screenshot({ path: `${D}/09-share-link.png` });
  await share.getByRole('button', { name: 'Post' }).click();
  await share.waitFor({ state: 'detached' });
  await kiran.getByText('Shared by').first().waitFor();
  await book(sam, KNIGHT, 'making-of');
  await sam.getByText('1 link has spoilers').waitFor({ timeout: 20000 });
  await sam.screenshot({ path: `${D}/10-spoiler-gate.png` });

  // Ravi shares the same video again (other tracking): it merges as "also shared by".
  await book(ravi, KNIGHT, 'making-of');
  await ravi.getByText('1 link has spoilers').waitFor({ timeout: 20000 });
  await ravi.getByRole('button', { name: 'Mark watched' }).count();
  sql(`insert into watch_log (profile_id, title_id) values ('11111111-0000-4000-8000-000000000002', '${KNIGHT}') on conflict do nothing`);
  await ravi.reload();
  await ravi.getByRole('button', { name: 'Share a link' }).click();
  const share2 = ravi.getByRole('dialog');
  await share2.getByLabel(/Link about/).fill('https://www.youtube.com/watch?v=kmJLuwP3MbY&utm_source=whatsapp');
  await share2.getByText('Interview', { exact: true }).click();
  await share2.getByRole('button', { name: 'Post' }).click();
  await ravi.getByText(/already here/).waitFor();
  await ravi.getByText('Shared by Kiran, also shared by').waitFor();
  await ravi.waitForTimeout(600);
  await ravi.screenshot({ path: `${D}/11-making-of.png`, fullPage: true });

  // Parasite's Making Of: pinned first, likes.
  await book(maya, PARASITE, 'making-of');
  await maya.getByText('Pinned').waitFor({ timeout: 20000 });
  await maya.waitForTimeout(800);
  await maya.screenshot({ path: `${D}/12-mobile-making-of.png`, fullPage: true });

  await browser.close();
  console.log('ERRORS', JSON.stringify(errors, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
