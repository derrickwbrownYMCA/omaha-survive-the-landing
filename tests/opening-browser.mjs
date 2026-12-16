// Playwright acceptance check. The only skips are the simulated time seeks and
// staging a clear landing to exercise the real continuation link.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { checkout } from './checkout.mjs';

const { CHROMIUM, GAME_URL, OUTPUT, REVIEW_COPY } = process.env;
assert.ok(!(GAME_URL && REVIEW_COPY), 'Choose either GAME_URL or REVIEW_COPY');
if (OUTPUT) await mkdir(OUTPUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const url = GAME_URL || 'http://checkout.test/';
const origin = new URL(url).origin;
async function open(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1100, height: 675 },
    hasTouch: mobile,
    isMobile: mobile,
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.setDefaultTimeout(90000);
  if (REVIEW_COPY) {
    // A preview can forbid fetching an embedded model URL even if it renders the page.
    await page.addInitScript(() => {
      const fetch = window.fetch;
      window.fetch = (input, ...args) => {
        if (String(input.url ?? input).startsWith('data:model/')) {
          return Promise.reject(new Error('Preview blocked model URL'));
        }
        return fetch(input, ...args);
      };
    });
    await page.route(/^https?:/, (route) => {
      if (route.request().url() === url)
        return route.fulfill({ path: REVIEW_COPY, contentType: 'text/html' });
      errors.push('Outside request ' + route.request().url().slice(0, 128));
      return route.abort();
    });
  } else {
    if (!GAME_URL) await checkout(page);
    // The real intro and Level 0 must work even if external hosts are blocked.
    await page.route(/^https?:/, (route) => {
      const requestURL = new URL(route.request().url());
      if (requestURL.origin === origin) return route.fallback();
      errors.push('Outside request ' + requestURL.href.slice(0, 128));
      return route.abort();
    });
  }
  await page.addInitScript(() => {
    localStorage.setItem('omahaQuality', 'low');
    localStorage.setItem('omahaMute', 'true');
  });
  return page;
}
async function capture(page, label) {
  if (OUTPUT) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(OUTPUT, label + '.png') });
  }
}
async function scene(page, name) {
  await page.locator('#green[data-view="' + name + '"][data-squad=rigged]').waitFor();
}
const read = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')));
const button = (page, label) =>
  page.locator('#actions').getByRole('button', { name: label, exact: true });
async function checkPassengers(page) {
  const passengers = await page.evaluate(() => {
    const men = __omaha.soldiers.filter((s) => s.boat);
    return [men.length, men.filter((s) => s.hi?.isSkinnedMesh && s.hi.visible && s.mixer).length];
  });
  assert.deepEqual(passengers, [22, 22], 'The boat must show the animated cast in close-up');
}
try {
  const p = await open();
  await p.goto(url);
  await p.locator('#start:enabled').waitFor();
  assert.equal(await p.evaluate(() => __omaha.modelInfo.loaded), true);
  await capture(p, 'title');
  await p.locator('#meetSquad').click();
  const members = p.locator('#squadBook [data-id]');
  assert.equal(await members.count(), 10);
  const positions = new Set();
  for (const member of await members.all()) {
    await member.click();
    assert.equal(await p.innerText('#squadBook h3'), await member.textContent());
    const position = await member.locator('span').evaluate(el => el.style.backgroundPosition);
    assert.equal(await p.locator('.roll-photo').evaluate(el => el.style.backgroundPosition), position);
    positions.add(position);
  }
  assert.equal(positions.size, 10);
  assert.match(await p.innerText('#squadBook footer'), /Supply crates/i);
  await p.locator('#squadBook [data-id="reed"]').click();
  assert.match(await p.innerText('#squadBook h3'), /Cal Reed/);
  assert.match(await p.innerText('#squadBook footer'), /Will Lyle/i);
  await capture(p, 'squad');
  await p.keyboard.press('Escape');
  assert.equal(await p.isVisible('#squadBook'), false);
  await p.locator('#setup summary').first().click();
  assert.ok(await p.isVisible('#menuSettings'));
  await p.locator('#setup summary').first().click();
  await p.locator('#start').click();
  await p.evaluate(() => __omaha.cine.seek(5.35));
  await checkPassengers(p);
  assert.deepEqual(await p.evaluate(() => __omaha.soldiers.filter(s => s.boat && s.squadId)
    .map(s => s.squadId).sort()), ['ames', 'fenn', 'ives', 'lyle', 'pike', 'reed', 'soto']);
  await p.locator('#railAnswer').waitFor();
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cineSub')).opacity === '1');
  await capture(p, 'rail');
  await p.keyboard.press('e');
  assert.match(await p.textContent('#railLine'), /Heard you/);
  const relieved = await p.evaluate(() => {
    __omaha.cine.seek(__omaha.cine.t + 0.85);
    return __omaha.soldiers.filter(s => s.ensembleRole).map(s => s.rz.u.rzFace.value.z);
  });
  assert.ok(relieved.length === 2 && relieved.every(n => n > 0.7), 'Both men react to the answer');
  await capture(p, 'heard');
  assert.ok(!(await p.isVisible('#railAnswer')));
  await p.evaluate(() => __omaha.cine.seek(23));
  assert.ok(await p.evaluate(() => __omaha.soldiers.filter(s => s.ensembleRole)
    .every(s => !s.rz.u.rzFace.value.lengthSq())));
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cineCap')).opacity === '1');
  await capture(p, 'flotilla');
  await p.evaluate(() => __omaha.cine.seek(28));
  await checkPassengers(p);
  assert.ok(!(await p.isVisible('#railAnswer')));
  await p.evaluate(() => __omaha.cine.seek(32.1));
  assert.equal(await p.evaluate(() => __omaha.phase), 'boat');
  await p.evaluate(() => __omaha.step(461, 1 / 30));
  assert.equal(await p.evaluate(() => __omaha.phase), 'beach');
  await p.evaluate(() => __omaha.triggerWin());
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem('omaha.beachRun.v1')).returnedKnock),
    true,
  );
  await p.locator('#continueInland').click();
  await scene(p, 'start');
  const crossing = (await read(p)).beachRun;
  const names = (await p.getAttribute('#green', 'data-cast')).split(' ');
  for (const id of ['ames', 'fenn', 'ives', 'lyle', 'pike', 'reed', 'soto']) {
    assert.equal(names.includes(id), !crossing.missing?.includes(id), id + ' at the pennant');
  }
  await p.locator('#indexToggle').click();
  await p.locator('#meetSquad').click();
  assert.equal(await p.locator('#squadBook .missing').count(), crossing.missing?.length ?? 0);
  await p.locator('#squadBook .roll-close').click();
  await p.locator('#closeDrawer').click();
  await capture(p, 'bluff');
  await p.keyboard.down('w');
  await p.waitForFunction(
    () => Number(document.querySelector('#green').dataset.position.split(',')[1]) < 11.5,
  );
  await p.keyboard.up('w');
  await p.waitForFunction(
    () => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).rallyPosition?.z < 11.5,
  );
  const resume = (await read(p)).rallyPosition;
  await p.reload();
  await scene(p, 'start');
  const position = await p.getAttribute('#green', 'data-position');
  assert.ok(Math.abs(Number(position.split(',')[1]) - resume.z) < 0.05);
  await button(p, 'Carry his blanket to the pennant').click();
  await scene(p, 'tower');
  assert.ok(!(await read(p)).rallyPosition);
  assert.equal(await p.locator('#actions button').count(), 3);
  await p.locator('#green .field-marker').filter({ hasText: 'Tap twice' }).click();
  await scene(p, 'knock');
  await p.waitForFunction(() => document.querySelector('.field-note').textContent.includes('Webb'));
  await capture(p, 'reply');
  await button(p, 'Walk Webb to the circle').click();
  await p.reload();
  await scene(p, 'tower');
  const reunited = await read(p);
  assert.ok(reunited.foundWebb && reunited.helped);
  assert.equal(await p.locator('#actions button').count(), 2);
  await button(p, 'Look back downhill').click();
  await scene(p, 'look');
  await capture(p, 'shore');
  await button(p, 'Rejoin the circle').click();
  await button(p, 'Follow the sign into the village').click();
  await p.locator('#green[data-mode=village]').waitFor();
  assert.equal((await read(p)).chapter, 1);
  assert.equal((await read(p)).foundWebb, true);
  await p.close();
  console.log(
    'PASS intro response, beach entry, staged victory, 3D prologue, movement, resume, reply, overlook and Chapter 1 handoff',
  );
  const m = await open(true);
  await m.goto(url);
  await m.locator('#start:enabled').waitFor();
  await capture(m, 'mobile-title');
  await m.locator('#meetSquad').tap();
  await m.locator('#squadBook [data-id="lyle"]').tap();
  await capture(m, 'mobile-squad');
  await m.locator('#squadBook .roll-close').tap();
  await m.locator('#start').tap();
  await m.evaluate(() => __omaha.cine.seek(27.5));
  await checkPassengers(m);
  await m.locator('#railAnswer').tap();
  await m.locator('#cineSkip').tap();
  await m.evaluate(() => __omaha.triggerWin());
  await m.locator('#continueInland').tap();
  await scene(m, 'start');
  await m.locator('#green .field-marker').filter({ hasText: 'White pennant' }).tap();
  await scene(m, 'tower');
  await capture(m, 'mobile-tower');
  assert.ok(
    await m.locator('#green').evaluate((host) => {
      const bounds = host.getBoundingClientRect();
      return [...host.querySelectorAll('.field-marker:not([hidden])')].every((pin) => {
        const box = pin.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right;
      });
    }),
    'All tower choices fit inside the phone screen',
  );
  await m.locator('#green .field-marker').filter({ hasText: 'Tap twice' }).tap();
  await scene(m, 'knock');
  await m.locator('#green .field-marker').filter({ hasText: 'Bring Webb' }).tap();
  await scene(m, 'tower');
  await m.locator('#green .field-marker').filter({ hasText: 'Overlook' }).tap();
  await scene(m, 'look');
  await capture(m, 'mobile-shore');
  await m.locator('#green .field-marker').filter({ hasText: 'Rejoin squad' }).tap();
  await scene(m, 'tower');
  assert.equal((await read(m)).helped, false);
  assert.equal((await read(m)).foundWebb, true);
  console.log('PASS touch, late response, direct tower route, Webb and return via map');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
