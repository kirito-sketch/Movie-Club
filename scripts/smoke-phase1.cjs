// Phase 1 smoke run against `npm run dev` and a freshly reset local Supabase (npx supabase db reset).
// Usage: node scripts/smoke-phase1.cjs [screenshot-dir]. Needs psql on PATH.
const { chromium } = require('playwright');
const D = process.argv[2] || 'test-results/smoke';
require('fs').mkdirSync(D, { recursive: true });
const BASE = 'http://localhost:3000';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const errors = [];
  const mk = async (name, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${name} console: ${m.text()}`));
    return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${D}/${n}.png`, fullPage: true });

  // 1. Owner creates a group
  const owner = await mk('owner');
  await owner.goto(BASE);
  await owner.getByRole('link', { name: 'Create group', exact: true }).waitFor();
  await shot(owner, '01-welcome');
  await owner.getByRole('link', { name: 'Create group', exact: true }).click();
  await owner.getByLabel('Your name').fill('Asha');
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();
  await owner.getByLabel('Group name').waitFor({ timeout: 20000 });
  await owner.getByLabel('Group name').fill('Test Night');
  await owner.getByLabel('Tagline (optional)').fill('Testing the flow');
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  await shot(owner, '02-size');
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  await shot(owner, '03-schedule');
  await owner.getByRole('button', { name: 'Create group', exact: true }).click();
  await owner.getByLabel('Who is it for?').waitFor({ timeout: 20000 });
  await owner.getByLabel('Who is it for?').fill('Ben');
  await owner.getByRole('button', { name: 'Make a code', exact: true }).click();
  const codeEl = owner.locator('span.font-mono').first();
  await codeEl.waitFor();
  const code = (await codeEl.textContent()).trim();
  await shot(owner, '04-code');
  const groupId = await owner.evaluate(async () => {
    const r = JSON.parse(localStorage.getItem('movie-club-auth'));
    return r ? 'ok' : 'none';
  });
  console.log('code', code, 'session', groupId);

  // find invite token via page links
  const hrefs = await owner.locator('a[href*="/g/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  const text = await owner.locator('body').innerText();
  const m = text.match(/\/j\/([A-Za-z0-9_-]+)/);


  // 2. Friend joins
  const friend = await mk('friend');
  const gid = hrefs[0].split('/g/')[1];
  const token = require('child_process').execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -Atc "select invite_token from groups where id='${gid}'"`).toString().trim();
  await friend.goto(`${BASE}/j/${token}`);
  await friend.locator('#code').waitFor({ timeout: 20000 });
  await shot(friend, '05-invite');
  await friend.locator('#code').fill('ZZZZZZ');
  await friend.getByRole('button', { name: 'Continue', exact: true }).click();
  await friend.locator('#code-msg').waitFor();
  console.log('wrong code msg:', await friend.locator('#code-msg').innerText());
  await friend.locator('#code').fill(code);
  await friend.getByRole('button', { name: 'Continue', exact: true }).click();
  await friend.getByLabel('Your name').waitFor({ timeout: 20000 });
  await friend.waitForTimeout(1200);
  await shot(friend, '06-opened');
  await friend.getByLabel('Your name').fill('Ben');
  await friend.getByRole('button', { name: 'Join', exact: true }).click();
  await friend.waitForURL(/\/g\//, { timeout: 20000 });
  await friend.waitForTimeout(1500);
  await shot(friend, '07-friend-home');
  console.log('friend url', friend.url());

  // 3. Owner members page
  const gurl = friend.url().replace(/\?.*$/, '');
  await owner.goto(gurl + '/members');
  await owner.getByText('Ben').first().waitFor({ timeout: 20000 });
  await owner.waitForTimeout(1000);
  await shot(owner, '08-members');

  // 4. Device code for friend second device
  await friend.goto(BASE + '/profile');
  await friend.getByRole('button', { name: 'Show a device code', exact: true }).click();
  const dcode = (await friend.locator('span.font-mono').first().textContent()).trim();
  await shot(friend, '09-device-code');
  const second = await mk('second');
  await second.goto(BASE + '/device');
  await second.locator('#device-code').fill(dcode);
  await second.getByRole('button', { name: 'Continue', exact: true }).click();
  await second.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
  await second.waitForTimeout(1500);
  await shot(second, '10-second-device');
  console.log('second url', second.url(), (await second.locator('h1').first().innerText()));

  // 5. Seeded member on desktop
  const kiran = await mk('kiran', { viewport: { width: 1280, height: 820 } });
  await kiran.goto(BASE + '/device');
  await kiran.locator('#device-code').fill('SEEDKRAN');
  await kiran.getByRole('button', { name: 'Continue', exact: true }).click();
  await kiran.waitForURL((u) => !u.pathname.startsWith('/device'), { timeout: 20000 });
  await kiran.goto(BASE + '/g/22222222-0000-4000-8000-000000000001/members');
  await kiran.getByText('Maya').first().waitFor({ timeout: 20000 });
  await kiran.waitForTimeout(1000);
  await shot(kiran, '11-seed-members-desktop');
  // isolation: Kiran opens Office group
  await kiran.goto(BASE + '/g/22222222-0000-4000-8000-000000000002');
  await kiran.waitForTimeout(3000);
  await shot(kiran, '12-no-access');
  console.log('no access text:', (await kiran.locator('main').first().innerText()).slice(0, 120));

  console.log('ERRORS', JSON.stringify(errors, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
