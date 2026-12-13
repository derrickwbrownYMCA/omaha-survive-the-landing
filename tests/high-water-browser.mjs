// Standalone Playwright checks. Run from the repo root after npm ci in tests/.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { checkout } from './checkout.mjs';
import { KEY, restore } from '../prototype/mission.mjs';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const url = 'http://checkout.test/prototype/';
async function open(touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1024, height: 640 },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: touch ? 'no-preference' : 'reduce',
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await checkout(page);
  if (touch) {
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Storage disabled', 'SecurityError');
        },
      });
    });
  }
  await page.goto(url);
  const click = (selector) => page.locator(selector)[touch ? 'tap' : 'click']();
  const go = async (id) => {
    await click('#site-' + id);
    await page.locator('#panel.orders[open]').waitFor();
  };
  const order = (id) => click('[data-order="' + id + '"]');
  const choose = async (site, id) => {
    await go(site);
    await order(id);
  };
  return { page, click, go, order, choose };
}

try {
  {
    const { page, click, go, order, choose } = await open(false);
    const state = async () => restore(await page.evaluate((key) => localStorage.getItem(key), KEY));
    await page.locator('#view canvas[data-engine]').waitFor();
    await page.evaluate(() => localStorage.setItem('omaha.existing', 'untouched'));
    await click('#begin');
    await page.keyboard.press('e');
    await order('salvage');
    await choose('wall', 'list');
    assert.equal(await page.textContent('#headcount'), '7');
    await page.keyboard.press('q');
    assert.equal(await page.locator('[data-person]').count(), 8);
    assert.match(await page.textContent('[data-person=ives]'), /Evacuated/);
    await click('[data-person=soto]');
    assert.match(await page.textContent('.profile'), /Guarded/);
    await page.keyboard.press('Escape');
    await go('ward');
    assert.ok(await page.isDisabled('[data-order=wheels]'));
    await click('.close');
    await choose('tree', 'reassure');
    await choose('desk', 'copy');
    await choose('ward', 'wheels');
    await choose('loft', 'unload');
    await choose('ward', 'wheels');
    const halfway = await state();
    assert.equal(halfway.minutes, 0);
    assert.equal(halfway.safe, 3);
    await page.reload();
    await page.locator('#view canvas[data-engine]').waitFor();
    assert.match(await page.textContent('#begin'), /Resume/);
    await click('#begin');
    assert.deepEqual(await state(), halfway);
    assert.equal(await page.locator('#markers button').count(), 1);
    await choose('loft', 'unload');
    assert.match(await page.textContent('#heading'), /Six names, six men/);
    assert.equal(await page.locator('.ledger tbody tr').count(), 6);
    assert.match(await page.textContent('.ledger'), /Arthur Pell/);
    await click('[data-op=squad]');
    await click('.close');
    await click('[data-op=home]');
    await click('#begin');
    await click('[data-op=retry]');
    assert.deepEqual((await state()).history, []);
    assert.equal(await page.evaluate(() => localStorage.getItem('omaha.existing')), 'untouched');
    await page.close();
    console.log('Passed 3D, keyboard, book, cart, last-minute resume, report and replay');
  }
  {
    const { page, click, go, order, choose } = await open(true);
    await page.getByText(/Session only.*Field map/).waitFor();
    await click('#begin');
    await choose('cart', 'stay');
    await go('wall');
    assert.match(await page.textContent('[data-order=list]'), /only move four/);
    await order('lane');
    await choose('ward', 'partners');
    await choose('loft', 'unload');
    await go('ward');
    assert.ok(await page.isDisabled('[data-order=porters]'));
    await click('.close');
    await choose('tree', 'count');
    await choose('loft', 'leave');
    await click('[data-op=back]');
    assert.ok(!(await page.isVisible('#panel')));
    await choose('loft', 'leave');
    await click('[data-op=end]');
    assert.match(await page.textContent('#heading'), /Two lamps/);
    assert.equal(await page.locator('.ledger tbody tr').filter({ hasText: 'Washhouse' }).count(), 4);
    console.log('Passed touch movement, field map, storage denial, morale recovery and early closure');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
