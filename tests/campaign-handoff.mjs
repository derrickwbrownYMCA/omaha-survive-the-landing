// Integration: seed the live simulation at the bunker, then complete it through the
// ordinary grenade input and frame updates. The landing win/navigation and field-book
// rendering remain production paths. A nearby wounded soldier tests the rescue count.
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';
import assert from 'node:assert/strict';

const { GAME_URL, PUBLIC_TRANSPORT } = process.env;
const url = new URL(GAME_URL || 'http://checkout.test/');
const live = url.hostname !== 'checkout.test';
const allowedOrigins = [url.origin, 'https://cdn.jsdelivr.net'];
assert(!live || (url.protocol === 'https:' && url.origin === 'https://derrickwbrownymca.github.io'), 'GAME_URL must be the public GitHub Pages site');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (live) {
    if (PUBLIC_TRANSPORT) {
      await page.route('**/*', async route => {
        const request = route.request(), requestUrl = new URL(request.url());
        if (['data:', 'blob:'].includes(requestUrl.protocol)) return route.continue();
        if (!allowedOrigins.includes(requestUrl.origin) || request.method() !== 'GET') return route.abort();
        try {
          const response = await fetch(requestUrl, { redirect: 'error', signal: AbortSignal.timeout(30000) });
          await route.fulfill({ status: response.status, contentType: response.headers.get('content-type') || 'application/octet-stream', body: Buffer.from(await response.arrayBuffer()) });
        } catch (error) { errors.push(error.message); await route.abort(); }
      });
    } else {
      await page.route('**/*', route => {
        const requestUrl = new URL(route.request().url());
        return ['data:', 'blob:'].includes(requestUrl.protocol) || allowedOrigins.includes(requestUrl.origin) ? route.continue() : route.abort();
      });
    }
  } else {
    await checkout(page);
  }
  await page.addInitScript(() => {
    localStorage.setItem('omahaMute', 'true');
    localStorage.setItem('omahaQuality', 'low');
  });
  await page.goto(String(url), { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__omaha);
  await page.locator('#start').click();
  await page.waitForFunction(() => window.__omaha.phase === 'cinematic');
  await page.keyboard.press('Space');
  // Let the native boat simulation finish, then seed at the seawall and let the
  // real movement/frame path identify the bunker before accelerating its encounter.
  await page.evaluate(() => __omaha.step(470, 1 / 30));
  await page.evaluate(() => {
    const { soldiers, player } = __omaha;
    const soldier = soldiers.find(s => s.alive && !s.boat && !s.down && !s.script);
    Object.assign(soldier, { wounded: true, aided: false, x: player.x, z: player.z });
  });
  await page.keyboard.press('KeyE');
  await page.evaluate(() => { __omaha.player.x = 0; __omaha.player.z = -185; __omaha.step(1, 1 / 30); });
  await page.waitForFunction(() => window.__omaha?.assault?.target);
  await page.evaluate(() => {
    const o = window.__omaha, t = o.assault.target;
    o.player.x = t.x;
    o.player.z = t.z - 3;
    o.assault.stage = 3;
    o.rifle.grenades = 1;
  });
  await page.keyboard.press('g');
  assert.equal(await page.evaluate(() => __omaha.rifle.grenades), 0, 'normal grenade input consumed grenade');
  await page.evaluate(() => __omaha.step(180, 1 / 30));
  assert.equal(await page.evaluate(() => __omaha.phase), 'won');
  const landing = await page.evaluate(() => JSON.parse(localStorage.getItem('omaha.beachRun.v1')));
  assert.equal(landing.survived, true);
  assert.equal(landing.helped, 1);
  await page.locator('#continueInland').click();
  await page.waitForFunction(() => location.pathname.endsWith('/campaign/') && document.querySelector('#place')?.textContent === 'The white pennant');
  const crossing = await page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).beachRun);
  assert.equal(crossing.outcome, 'cleared');
  assert.equal(crossing.survivalSeconds, landing.timeSec);
  assert.equal(crossing.soldiersHelped, landing.helped);
  assert.equal(crossing.completedAt, landing.timestamp);
  assert.equal(await page.locator('#chapter').innerText(), 'Prologue · Above the wall');
  await page.getByRole('button', { name: 'Carry his blanket to the pennant', exact: true }).click();
  await page.waitForFunction(() => /Three names go unanswered: Ellis, Bell, Lane/.test(document.querySelector('#body')?.textContent || ''));
  assert.match(await page.locator('#body').innerText(), /Three names go unanswered: Ellis, Bell, Lane/);
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log('PASS: victory, Continue Inland, crossing details and field-book rally.');
  console.log('Staged a wounded soldier and the final encounter. The game handled the assist, win and navigation.');
} finally {
  await browser.close();
}
