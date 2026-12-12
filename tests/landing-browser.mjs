// Exercise the actual startup UI, keyboard focus and touch targets without a live server.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const url = 'http://checkout.test/';
const errors = [];

async function openPage(touch = false) {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 }, isMobile: touch, hasTouch: touch,
  });
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  await checkout(page);
  return page;
}

try {
  for (const failure of ['cdn', 'webgl']) {
    const page = await openPage();
    if (failure === 'cdn') {
      await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    } else {
      await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return type.includes('webgl') ? null : getContext.call(this, type, ...args);
        };
      });
    }
    await page.goto(url);
    await page.locator(failure === 'cdn' ? '#landingStatus button' : '#webglBanner').waitFor();
    for (const id of ['#start', '#instantDrop']) assert(await page.locator(id).isDisabled());
    await page.locator('#inlandLink').click();
    await page.locator('#actions button').first().waitFor();
    await page.close();
    console.log('PASS', failure, 'fallback');
  }

  const page = await openPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
  });
  await page.goto(url + '?voice=1');
  await page.locator('#instantDrop:enabled').waitFor();
  const focus = () => page.evaluate(() => document.activeElement.id);
  await page.keyboard.press('Tab');
  assert.equal(await focus(), 'inlandLink');
  await page.keyboard.press('Tab');
  assert.equal(await focus(), 'instantDrop');
  await page.keyboard.press('Space');
  await page.locator('#overlay').waitFor({ state: 'hidden' });
  await page.keyboard.down('KeyW');
  await page.keyboard.press('Tab');
  await page.locator('#ctrlHelp[open]').waitFor();
  assert.equal(await page.evaluate(() => !!__omaha.keys.KeyW), false);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape');
  await page.locator('#ctrlHelp').waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.locator('#overlay').waitFor();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('#overlay')), true);
  assert.equal(await page.locator('#ctrlHelp').isVisible(), false);
  await page.locator('#start').click();
  await page.evaluate(() => __omaha.triggerWin());
  await page.locator('#continueInland').waitFor();
  await page.close();
  console.log('PASS blocked storage, title, controls and pause navigation');

  const mobile = await openPage(true);
  await mobile.addInitScript(() => {
    localStorage.setItem('omahaMute', 'true');
    localStorage.setItem('omahaQuality', 'low');
  });
  await mobile.goto(url);
  await mobile.locator('#instantDrop').tap();
  await mobile.evaluate(() => {
    __omaha.step(260, 1 / 30);
    __omaha.player.bleeding = .5;
    __omaha.step(1);
  });
  await mobile.locator('#mobBandage').waitFor();
  await mobile.locator('#ctrlBtn').tap();
  await mobile.locator('#touchView').tap();
  await mobile.locator('#ctrlHelp button.close:not(#touchView)').tap();
  await mobile.locator('#ctrlBtn').waitFor();
  for (const [width, height] of [[844, 390], [390, 844], [568, 320]]) {
    await mobile.setViewportSize({ width, height });
    const blocked = await mobile.evaluate(() => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const issues = [];
      for (const id of ['pause', 'aerial', 'ctrlBtn', 'mobBandage', 'mobSprint', 'mobCrouch', 'mobSmoke', 'mobHelp', 'mobFire', 'mobAim']) {
        const r = rect(id);
        if (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id !== id) issues.push(id);
      }
      if (rect('joystick').top < rect('objective').bottom) issues.push('joystick');
      const status = rect('bunkerStatus'), objective = rect('objective');
      if (status.top < objective.bottom && status.bottom > objective.top) issues.push('status');
      if (rect('ctrlTip').bottom > rect('prompt').top) issues.push('help prompt');
      return issues;
    });
    assert.deepEqual(blocked, [], 'obstructed controls at ' + width + 'x' + height);
  }
  await mobile.locator('#pause').tap();
  await mobile.locator('#overlay').waitFor();
  await mobile.close();
  assert.deepEqual(errors, []);
  console.log('PASS touch targets in portrait and landscape');
} finally {
  await browser.close();
}
