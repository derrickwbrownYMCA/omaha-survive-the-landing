// The field book stays usable while the Level 0 squad model loads or fails.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
page.setDefaultTimeout(60000);
const url = 'http://checkout.test/campaign/';
let release,
  releaseThird,
  requests = 0;
const gate = new Promise((resolve) => {
  release = resolve;
});
const thirdGate = new Promise((resolve) => {
  releaseThird = resolve;
});
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

try {
  await checkout(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('omaha.fieldbook.v1')) return;
    localStorage.setItem(
      'omaha.fieldbook.v1',
      JSON.stringify({
        chapter: 0,
        node: 'tower',
        helped: true,
        foundWebb: false,
        beachRun: { outcome: 'cleared', returnedKnock: true, soldiersHelped: 1, missing: ['pike'] },
        rallyPosition: { x: 4.25, z: 12.5, yaw: 0.2, pitch: 0 },
      }),
    );
  });
  await page.route('**/gi.glb', async (route) => {
    if (++requests === 1) {
      await gate;
      await route.fulfill({ status: 502, contentType: 'text/plain', body: 'temporary model failure' });
    } else if (requests === 3) {
      await thirdGate;
      await route.fallback();
    } else {
      await route.fallback();
    }
  });
  await Promise.all([page.waitForRequest('**/gi.glb'), page.goto(url, { waitUntil: 'commit' })]);

  const green = page.locator('#green');
  const art = page.locator('#art');
  const action = (label) => page.getByRole('button', { name: label, exact: true }).last();
  await page.locator('#squadStatus').waitFor({ state: 'visible' });
  assert(await green.isHidden());
  assert.equal(await green.locator('canvas').count(), 0);
  assert(await art.isVisible());
  await action('Tap twice on the tank').waitFor({ state: 'visible' });

  // Resolve the failure, then retry from the unchanged checkpoint.
  release();
  await page.locator('#retrySquad').waitFor({ state: 'visible' });
  assert(await art.isVisible());
  assert(await green.isHidden());
  assert.equal(await green.locator('canvas').count(), 0);
  assert.match(await page.locator('#body').innerText(), /spreads his blanket/);

  await page.locator('#retrySquad').click();
  await page
    .locator('#green[data-mode="rally"][data-squad="rigged"][data-position]')
    .waitFor({ timeout: 60000 });
  await page.locator('#retrySquad').waitFor({ state: 'hidden' });
  await action('Tap twice on the tank').waitFor({ state: 'visible' });
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')));
  assert.deepEqual(saved.rallyPosition, { x: 4.25, z: 12.5, yaw: 0.2, pitch: 0 });
  assert.equal(await green.getAttribute('data-position'), '4.25,12.50');
  assert.equal(saved.helped, true);
  assert.equal(saved.beachRun.returnedKnock, true);
  assert.deepEqual(saved.beachRun.missing, ['pike']);
  assert.deepEqual((await green.getAttribute('data-cast')).split(' ').sort(),
    ['ames', 'fenn', 'ives', 'lyle', 'reed', 'rusk', 'soto', 'webb']);
  assert.equal(requests, 2);

  // A fresh load with a successful delayed request must discard the outgoing scene
  // if the player advances to the overlook before the model arrives.
  await Promise.all([page.waitForRequest('**/gi.glb'), page.reload({ waitUntil: 'commit' })]);
  await page.locator('#squadStatus').waitFor({ state: 'visible' });
  await action('Look back downhill').click();
  await page.getByRole('heading', { name: 'The downhill view' }).waitFor();
  releaseThird();
  await page
    .locator('#green[data-mode="rally"][data-squad="rigged"][data-view="look"]')
    .waitFor({ timeout: 60000 });
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')));
  assert.equal(saved.rallyPosition, undefined);
  await action('Rejoin the circle').click();
  await page.getByRole('heading', { name: 'Under the water tower' }).waitFor();
  await action('Tap twice on the tank').waitFor({ state: 'visible' });
  assert.equal(requests, 3);
  await action('Follow the sign into the village').click();
  await page.locator('#green[data-mode="village"][data-squad="rigged"]').waitFor({ timeout: 60000 });
  assert.deepEqual((await green.getAttribute('data-cast')).split(' ').sort(),
    ['bell', 'ellis', 'fenn', 'rusk']);
  assert.deepEqual(errors, []);
  console.log('PASS delayed squad failure, field-book continuity and retry');
} finally {
  release?.();
  releaseThird?.();
  await browser.close();
}
