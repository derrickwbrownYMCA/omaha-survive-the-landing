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
  // The prototype fixture can provide Three.js from a simulated CDN. The
  // landing must load its own copy even when that CDN is unavailable.
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  return page;
}

try {
  for (const failure of ['engine', 'webgl']) {
    const page = await openPage();
    if (failure === 'engine') {
      await page.route('**/vendor/three/build/three.module.min.js', route => route.abort());
    } else {
      await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return type.includes('webgl') ? null : getContext.call(this, type, ...args);
        };
      });
    }
    await page.goto(url);
    await page.locator(failure === 'engine' ? '#landingStatus button' : '#webglBanner').waitFor();
    for (const id of ['#start', '#instantDrop']) assert(await page.locator(id).isDisabled());
    if (failure === 'webgl') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => document.fonts.ready);
      for (const id of ['#start', '#instantDrop']) {
        const button = page.locator(id);
        assert.equal(await button.getAttribute('aria-describedby'), 'webglBanner');
        assert(await button.evaluate(el => el.getBoundingClientRect().right <= innerWidth),
          id + ' fits the portrait title screen without WebGL');
      }
    }
    await page.locator('#inlandLink').click();
    await page.locator('#actions button').first().waitFor();
    await page.close();
    console.log('PASS', failure, 'fallback');
  }

  // The landing used to enable both buttons before the model arrived, letting
  // the old, backwards placeholder figures appear throughout the cinematic.
  const slow = await openPage();
  let release, requests = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await slow.route('**/gi.glb', async route => {
    if (++requests > 1) return route.fallback();
    await gate;
    return route.fulfill({ contentType: 'text/html', body: '<html>missing asset</html>' });
  });
  await slow.goto(url);
  await slow.waitForFunction(() => window.__omaha?.modelInfo);
  assert.match(await slow.locator('#landingStatus').innerText(), /Loading the squad/);
  for (const id of ['#start', '#instantDrop']) assert(await slow.locator(id).isDisabled());
  await slow.evaluate(() => __omaha.instantDropIn());
  assert.equal(await slow.evaluate(() => __omaha.phase), 'intro');
  release();
  await slow.getByRole('button', { name: 'RETRY INTRO' }).click();
  await slow.waitForFunction(() => __omaha.modelInfo.loaded);
  assert.equal(requests, 2);
  assert(await slow.locator('#landingStatus').isHidden());
  await slow.locator('#start').click();
  assert.equal(await slow.evaluate(() =>
    __omaha.soldiers.filter(s => s.boat && s.hi?.visible && s.mixer).length), 22);
  assert.deepEqual(await slow.evaluate(() => __omaha.soldiers
    .filter(s => s.portrait && s.model.getObjectByName(s.squadId)?.visible)
    .map(s => s.squadId).sort()), ['ames', 'fenn', 'ives', 'lyle', 'pike', 'reed', 'soto']);
  await slow.close();

  const basic = await openPage();
  await basic.route('**/squad-faces.glb', route => route.abort());
  await basic.goto(url);
  await basic.locator('#start').click();
  assert.equal(await basic.evaluate(() => __omaha.soldiers.filter(s =>
    s.boat && s.hi?.visible && s.hi.geometry.drawRange.start === 0 && !s.portrait).length), 22);
  await basic.close();
  console.log('PASS missing close-ups retain all animated passengers');
  console.log('PASS delayed model, invalid response, retry and animated passengers on frame one');

  const missing = await openPage(true);
  await missing.route('**/gi.glb', route => route.abort());
  await missing.goto(url);
  await missing.getByRole('button', { name: 'RETRY INTRO' }).waitFor();
  assert(await missing.locator('#inlandLink').isVisible());
  await missing.locator('#instantDrop').tap();
  const backup = await missing.evaluate(async () => {
    const { Box3, Vector3 } = await import('three');
    const men = __omaha.soldiers.filter(s => s.boat);
    return men.map(({ g }) => {
      const body = g.children[0];
      const height = new Box3().setFromObject(g, true).getSize(new Vector3()).y;
      // The fallback's nose is on its local negative Z axis. It should face the bow.
      const heading = new Vector3(0, 0, -1).transformDirection(body.matrixWorld);
      return { height, forward: heading.z };
    });
  });
  assert.equal(backup.length, 22);
  assert(backup.every(b => b.height > 1.68 && b.height < 1.85 && b.forward < -0.99));
  await missing.locator('#pause').tap();
  await missing.locator('#start').tap();
  assert(await missing.locator('#overlay').isHidden());
  await missing.close();
  console.log('PASS missing model, quick start, fallback height and facing, pause and resume');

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
