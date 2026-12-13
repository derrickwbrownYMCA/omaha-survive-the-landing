// Exercises the actual terrain, interaction controls, checkpoints and cuts.
// Run with CHROMIUM=/path/to/chromium node tests/bluff-browser.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const { CHROMIUM, OUTPUT, REVIEW_COPY } = process.env;
if (OUTPUT) await mkdir(OUTPUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const url = 'http://checkout.test/';
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1100, height: 720 },
      reducedMotion: touch ? 'reduce' : 'no-preference',
      hasTouch: touch, isMobile: touch,
    });
    page.setDefaultTimeout(90000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 220)); });
    if (REVIEW_COPY) {
      await page.route(/^https?:/, route => route.request().url() === url
        ? route.fulfill({ path: REVIEW_COPY, contentType: 'text/html' })
        : route.abort());
    } else await checkout(page);
    await page.addInitScript(() => {
      const key = 'omaha.fieldbook.v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        chapter: 0, node: 'start', helped: false,
        beachRun: { outcome: 'cleared', returnedKnock: true },
      }));
      window.cuts = 0;
      new MutationObserver(records => {
        for (const m of records) for (const added of m.addedNodes) {
          if (added.classList?.contains('bluff-cut')) window.cuts++;
        }
      }).observe(document, { childList: true, subtree: true });
    });
    const press = locator => locator[touch ? 'tap' : 'click']();
    const scene = node => page.locator('#green[data-squad="rigged"][data-position][data-view="' + node + '"]').waitFor();
    const action = label => press(page.locator('#actions button').filter({ hasText: label }));
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')));
    const check = page.locator('#green .bluff-check');
    await page.goto(url + (REVIEW_COPY ? '#campaign' : 'campaign/'));
    await scene('start');
    await action('Carry his blanket');
    await scene('tower');
    console.log('Reached the tower', touch ? 'touch' : 'keyboard');
    assert.equal(await page.evaluate(() => window.cuts), touch ? 0 : 1);
    await page.locator('.bluff-cut').waitFor({ state: 'detached' });
    // Starting at the tower, walk up the track to Reed.
    await page.keyboard.down('w');
    await page.waitForFunction(() => Number(document.querySelector('#green').dataset.position.split(',')[1]) < -0.2);
    await page.keyboard.up('w');
    console.log('Approached Reed at', await page.getAttribute('#green', 'data-position'));
    await check.waitFor();
    assert.match(await page.innerText('.field-note'), /Cal Reed/);
    if (touch) await check.tap();
    else await page.keyboard.press('c');
    await page.waitForFunction(() => document.querySelector('.field-note').textContent.includes('other end'));
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).rallyPosition?.z < -0.2);
    const saved = await read();
    assert.equal(saved.helped, true);
    if (OUTPUT) await page.screenshot({ path: join(OUTPUT, touch ? 'touch-check.png' : 'desktop-check.png') });
    await page.reload();
    await scene('tower');
    console.log('Restored the checkpoint');
    assert.equal(await page.evaluate(() => window.cuts), 0);
    const actual = (await page.getAttribute('#green', 'data-position')).split(',').map(Number);
    assert.ok(Math.abs(actual[1] - saved.rallyPosition.z) < 0.02);
    await action('Look back downhill');
    await scene('look');
    await action('Rejoin the circle');
    await scene('tower');
    await action('Tap twice on the tank');
    await scene('knock');
    await page.waitForFunction(() => document.querySelector('.field-note').textContent.includes('Webb'));
    await action('Walk Webb to the circle');
    await scene('tower');
    await action('Follow the sign into the village');
    await page.locator('#green[data-mode="village"][data-squad="rigged"]').waitFor();
    assert.ok((await read()).foundWebb);
    assert.equal(await page.locator('#green canvas').count(), 1);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS bluff, approach, check-in, resume, overlook, signal and village', touch ? 'touch / reduced motion' : 'keyboard / motion');
  }
} finally {
  await browser.close();
}
