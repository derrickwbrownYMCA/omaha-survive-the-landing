// Browser regression for the inland field-book campaign. Local fixture mode serves checkout bytes;
// GAME_URL, when set, is tested directly with no local-file substitutions.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { checkout } from './checkout.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const live = Boolean(process.env.GAME_URL);
const campaignURL = new URL(process.env.GAME_URL || 'http://checkout.test/campaign/');
const output = resolve(process.env.OUTPUT || '/tmp/omaha-campaign');
const subject = resolve(process.env.SUBJECT || root);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });

try {
  async function fixture(page) {
    if (live) {
      if (process.env.PUBLIC_TRANSPORT) {
        assert.equal(campaignURL.origin, 'https://derrickwbrownymca.github.io', 'public transport is restricted to GitHub Pages');
        await page.route('**/*', async route => {
          const requestURL = new URL(route.request().url());
          if (requestURL.protocol === 'data:' || requestURL.protocol === 'blob:') return route.continue();
          if (![campaignURL.origin, 'https://cdn.jsdelivr.net'].includes(requestURL.origin) || route.request().method() !== 'GET') return route.abort();
          try {
            const response = await fetch(requestURL, { redirect: 'error', signal: AbortSignal.timeout(30000) });
            const cors = response.headers.get('access-control-allow-origin');
            await route.fulfill({ status: response.status, headers: cors ? { 'access-control-allow-origin': cors } : {}, contentType: response.headers.get('content-type') || 'application/octet-stream', body: Buffer.from(await response.arrayBuffer()) });
          } catch { await route.abort(); }
        });
      }
      return;
    }
    await checkout(page, subject);
  }
  // Network quiet can happen before a dynamic import, or never happen on a
  // busy runner. Wait for the selected chapter's actual playable state.
  async function viewReady(t, mode) {
    const ready = t.sketch
      ? t.page.locator('#plateNo').filter({ hasText: '3D unavailable' })
      : t.page.locator(`#green[data-mode="${mode}"][data-squad="rigged"][data-position] canvas`);
    await ready.waitFor({ state: 'visible', timeout: 60000 });
  }
  async function resumeChapter(t, mode) {
    await t.page.reload({ waitUntil: 'commit', timeout: 30000 });
    await viewReady(t, mode);
  }
  async function context(name, mobile = false, extra = {}) {
    const ctx = await browser.newContext({ ...((process.env.RECORD_VILLAGE || process.env.RECORD_ROAD || process.env.RECORD_ROLL) && !mobile && !extra.noVideo ? {recordVideo:{dir:output,size:{width:960,height:600}}}:{}), viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
    const page = await ctx.newPage();
    if (extra.disableWebGL) {
      await page.addInitScript(() => {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
          return orig.call(this, type, ...args);
        };
      });
    }
    await fixture(page);
    if (extra.onRequest) page.on('request', extra.onRequest);
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => { throw error; });
    await page.goto(campaignURL.href, { waitUntil: 'commit', timeout: 30000 });
    const t = { ctx, page, mobile, name, sketch: Boolean(extra.disableWebGL) };
    await viewReady(t, 'rally');
    return t;
  }
  async function action(t, label) {
    const button = t.page.getByRole('button', { name: label, ...(typeof label === 'string' ? { exact: true } : {}) }).last();
    await button.waitFor({ state: 'visible' });
    if (t.mobile) await button.tap(); else await button.focus().then(() => t.page.keyboard.press('Enter'));
  }
  async function place(t, expected) { await assert.doesNotReject(t.page.getByRole('heading', { name: expected }).waitFor()); }
  async function snap(t, filename) { await t.page.screenshot({ path: join(output, filename), fullPage: true, timeout: 60000 }); }
  // Desktop: seed omaha.beachRun.v1 for Beach-to-Bluff continuity, then walk Prologue through playable 3D Chapter 4.
  let t = await context('desktop');
  await t.page.evaluate(() => {
    localStorage.setItem(
      'omaha.beachRun.v1',
      JSON.stringify({
        weapon: 'garand',
        outcome: 'cleared',
        survivalSeconds: 134,
        soldiersHelped: 2,
        tookHeavyFire: true,
        completedAt: '2026-06-06T07:12:00Z',
      }),
    );
  });
  await resumeChapter(t, 'rally');
  await place(t, 'The white pennant');
  await snap(t, 'desktop-prologue.png');
  assert.equal(await t.page.locator('#actions button').count(), 2, 'prologue offers help and skip choices');
  await action(t, 'Carry his blanket to the pennant'); await place(t, 'Under the water tower');
  await action(t, 'Follow the sign into the village'); await place(t, 'Alder Hollow');
  const villageActions = await t.page.locator('#actions button').allTextContents();
  assert.deepEqual(villageActions.slice(0, 3), ['Visit the farmhouse', 'Visit the church', 'Investigate the old pump'], 'village choices are in expected order');
  const field=t.page.locator('#green[data-squad="rigged"]');await field.waitFor({timeout:60000});
  // Verify compact mute button toggles omahaMute in localStorage.
  const muteBtn = t.page.locator('#soundToggle');
  await muteBtn.waitFor({ state: 'visible' });
  await muteBtn.click();
  assert.equal(await t.page.evaluate(() => localStorage.getItem('omahaMute')), 'true', 'mute toggle persists omahaMute');
  assert.equal(await muteBtn.getAttribute('data-muted'), 'true');
  await muteBtn.click();
  assert.equal(await t.page.evaluate(() => localStorage.getItem('omahaMute')), 'false', 'unmute persists omahaMute');

  await t.page.screenshot({path:join(output,'desktop-village-entry.png'),timeout:60000});
  // Verify Shift-to-jog on desktop sets data-gait="jog" while advancing toward the old pump.
  await t.page.keyboard.down('ShiftLeft');
  await t.page.keyboard.down('KeyW');
  try{
    await t.page.waitForFunction(() => document.querySelector('#green')?.getAttribute('data-gait') === 'jog', { timeout: 15000 });
    await t.page.getByRole('button',{name:'Interact · Investigate the old pump'}).waitFor({timeout:60000});
  }catch(e){console.error('Walk ended at',await field.getAttribute('data-position'));throw e}finally{await t.page.keyboard.up('KeyW');await t.page.keyboard.up('ShiftLeft');}
  await t.page.waitForFunction(()=>JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).villagePosition?.z<6);
  // Verify off-screen edge-clamped compass indicator appears when turning camera toward the west stone wall.
  const canvasBox = await field.locator('canvas').boundingBox();
  assert.ok(canvasBox);
  await t.page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(canvasBox.x + canvasBox.width / 2 - 200, canvasBox.y + canvasBox.height / 2, { steps: 10 });
  await t.page.mouse.up();
  await t.page.waitForFunction(() => document.querySelectorAll('#green .field-marker.offscreen[data-offscreen="true"]').length > 0, { timeout: 15000 });
  // Collect the Ch1 SCR-300 Field Radio dispatch visible near the stone wall.
  const radioPin = t.page.locator('#green button.dispatch-marker[data-dispatch="ch1-radio"]');
  await radioPin.waitFor({ state: 'visible', timeout: 15000 });
  await t.page.screenshot({ path: join(output, 'desktop-dispatch-radio.png'), timeout: 60000 });
  await radioPin.click();
  await t.page.waitForFunction(() => (JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).dispatches || []).includes('ch1-radio'));
  // Open Field Book Index drawer and verify discovered dispatch appears.
  await t.page.locator('#indexToggle').click();
  const drawer = t.page.locator('#fieldbookDrawer');
  await drawer.waitFor({ state: 'visible' });
  const beforeDrawer = await field.getAttribute('data-position');
  await t.page.keyboard.down('KeyW');
  await t.page.keyboard.press('KeyP');
  await t.page.keyboard.press('Tab');
  await t.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await t.page.keyboard.up('KeyW');
  assert.equal(await field.getAttribute('data-position'), beforeDrawer, 'index blocks walking');
  assert.equal(await field.getAttribute('data-photo-captured'), null, 'index blocks camera shortcut');
  assert.equal(await t.page.evaluate(() => document.activeElement.id), 'meetSquad');
  await t.page.keyboard.press('Enter');
  await t.page.locator('#squadBook').waitFor();
  await t.page.keyboard.press('Escape');
  assert.ok(await drawer.isVisible());
  await t.page.keyboard.press('Tab');
  assert.equal(await t.page.evaluate(() => document.activeElement.id), 'closeDrawer');
  assert.match(await t.page.locator('#fbDispatchHeading').innerText(), /1 \/ 3/);
  await t.page.screenshot({ path: join(output, 'desktop-fieldbook-index.png'), timeout: 60000 });
  await t.page.locator('#closeDrawer').click();
  await drawer.waitFor({ state: 'hidden' });

  const walked=await field.getAttribute('data-position');await resumeChapter(t, 'village');assert.equal(await field.getAttribute('data-position'),walked,'free-walk position resumes');
  await t.page.keyboard.press('KeyE');await place(t,'Alder Hollow · Village green');
  await action(t, 'Visit the church'); await place(t, 'Alder Hollow · Hill lane');
  // A later failed landing must not overwrite the completed crossing in this checkpoint.
  await t.page.evaluate(() => localStorage.setItem('omaha.beachRun.v1',
    JSON.stringify({ survived: false, helped: 0, timeSec: 12 })));
  await resumeChapter(t, 'village'); await place(t, 'Alder Hollow · Hill lane');
  const churchText = await t.page.locator('#body').innerText();
  assert.match(churchText, /Bell waits beside the church gate/);
  assert.match(churchText, /M1 Garand/, 'Chapter 1 companion dialogue reflects beach weapon');
  assert.match(churchText, /pulled 2 men off the sand/, 'Chapter 1 companion dialogue reflects soldiers helped on the beach');
  await snap(t, 'desktop-village-checkpoint.png');
  await action(t, 'Head for the village green'); await place(t, 'Alder Hollow · The old crossing road');
  // Hold the new module while a second tap arrives on the outgoing 3D marker.
  const marker = await field.locator('button[title="Continue the journey"]').elementHandle();
  let releaseRoad;
  const gate = new Promise(resolve => { releaseRoad = resolve; });
  const delayRoad = async route => { await gate; await route.fallback(); };
  await t.page.route('**/road.mjs', delayRoad);
  try {
    await marker.evaluate(button => button.click());
    await place(t, 'The flooded lane');
    await marker.evaluate(button => button.click());
    assert.equal(await t.page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).chapter), 2);
    assert.equal(await marker.evaluate(button => button.isConnected), false);
  } finally {
    releaseRoad();
    await t.page.unroute('**/road.mjs', delayRoad);
  }
  const roadField = t.page.locator('#green[data-squad="rigged"][data-companion="Bell"]');
  await roadField.waitFor({ timeout: 60000 });
  await t.page.screenshot({ path: join(output, 'desktop-road-entry.png'), timeout: 60000 });
  // Walk forward toward the washed-out bridge, verify roadPosition saves & resumes on reload.
  await t.page.keyboard.down('KeyW');
  try {
    await t.page.waitForFunction(() => {
      const pos = document.querySelector('#green')?.getAttribute('data-position');
      return pos && Number(pos.split(',')[1]) < 6.5;
    }, { timeout: 60000 });
  } finally {
    await t.page.keyboard.up('KeyW');
  }
  await t.page.waitForFunction(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).roadPosition?.z < 6.5);
  const roadWalked = await roadField.getAttribute('data-position');
  await resumeChapter(t, 'road');
  await roadField.waitFor({ timeout: 60000 });
  assert.equal(await roadField.getAttribute('data-position'), roadWalked, 'Chapter 2 free-walk position resumes');
  await action(t, /Take the longer road together/); await place(t, 'The inland switchback');
  assert.equal(await roadField.getAttribute('data-route'), 'together');
  await action(t, 'Climb to the pine-covered rise'); await place(t, 'The pine-covered rise');
  await t.page.screenshot({ path: join(output, 'desktop-road-ridge.png'), timeout: 60000 });
  await action(t, 'Follow the cart track down the far side'); await place(t, 'The far-bank orchard');
  await snap(t, 'desktop-together-route.png');
  await action(t, /Walk with .* through the gate/); await place(t, 'Beyond the crossing');
  // Walk north along the lane to the schoolhouse signpost and hand off via KeyE.
  await t.page.keyboard.down('KeyW');
  try {
    await t.page.getByRole('button', { name: 'Interact · Set out together' }).waitFor({ timeout: 60000 });
  } finally {
    await t.page.keyboard.up('KeyW');
  }
  await t.page.keyboard.press('KeyE'); await place(t, 'The schoolhouse');
  // Chapter 3 (Roll Call) 3D scene: verify branch state, walk checkpoint reload, orchard rescue, and slate checks.
  const rollField = t.page.locator('#green[data-mode="roll"][data-squad="rigged"][data-companion="Bell"][data-route="together"]');
  await rollField.waitFor({ timeout: 60000 });
  assert.equal(await rollField.getAttribute('data-lane'), 'missing');
  await t.page.screenshot({ path: join(output, 'desktop-roll-entry.png'), timeout: 60000 });
  await t.page.keyboard.down('KeyW');
  try {
    await t.page.waitForFunction(() => {
      const pos = document.querySelector('#green')?.getAttribute('data-position');
      return pos && Number(pos.split(',')[1]) < 5.2;
    }, { timeout: 60000 });
  } finally {
    await t.page.keyboard.up('KeyW');
  }
  await t.page.waitForFunction(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).rollPosition?.z < 5.2);
  const rollWalked = await rollField.getAttribute('data-position');
  await resumeChapter(t, 'roll');
  await rollField.waitFor({ timeout: 60000 });
  assert.equal(await rollField.getAttribute('data-position'), rollWalked, 'Chapter 3 free-walk position resumes');
  await action(t, 'Follow the orchard path and call Lane’s name'); await place(t, 'The orchard path');
  await t.page.screenshot({ path: join(output, 'desktop-roll-orchard.png'), timeout: 60000 });
  await action(t, 'Walk Lane back to the schoolhouse'); await place(t, 'The schoolhouse');
  assert.equal(await rollField.getAttribute('data-lane'), 'found');
  for (const [name, phrase] of [['Ellis', 'Call Ellis and check the name'], ['Bell', 'Call Bell and check the name'], ['Lane', 'Hear Lane answer and check the name']]) {
    assert.match(await t.page.locator('#body').innerText(), new RegExp(`${name} (?:has not answered yet|has returned)`));
    await action(t, phrase);
    assert.match(await t.page.locator('#body').innerText(), new RegExp(`${name} is checked present`));
    assert.ok((await rollField.getAttribute('data-checked')).split(',').includes(name), `3D slate tracks ${name} checked`);
    await snap(t, `desktop-rollcall-${name.toLowerCase()}.png`);
  }
  await action(t, 'Close the completed roll call'); await place(t, 'The schoolhouse');
  await t.page.screenshot({ path: join(output, 'desktop-roll-complete.png'), timeout: 60000 });
  await action(t, 'Continue'); await place(t, 'The dawn crossroads');
  // Chapter 4 (Dawn Departure) 3D scene: verify rigged squad, walk checkpoint reload, squad dialogue, and Field Camera snapshot.
  const dawnField = t.page.locator('#green[data-mode="dawn"][data-squad="rigged"][data-companion="Bell"][data-route="together"]');
  await dawnField.waitFor({ timeout: 60000 });
  assert.equal(await dawnField.getAttribute('data-beach-weapon'), 'garand');
  await t.page.screenshot({ path: join(output, 'desktop-dawn-entry.png'), timeout: 60000 });
  await t.page.keyboard.down('KeyW');
  try {
    await t.page.waitForFunction(() => {
      const pos = document.querySelector('#green')?.getAttribute('data-position');
      return pos && Number(pos.split(',')[1]) < 2.8;
    }, { timeout: 60000 });
  } finally {
    await t.page.keyboard.up('KeyW');
  }
  await t.page.waitForFunction(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).dawnPosition?.z < 2.8);
  const dawnWalked = await dawnField.getAttribute('data-position');
  await resumeChapter(t, 'dawn');
  await dawnField.waitFor({ timeout: 60000 });
  assert.equal(await dawnField.getAttribute('data-position'), dawnWalked, 'Chapter 4 free-walk position resumes');

  // Speak with Ellis in Chapter 4 and verify branch-specific dialogue persists.
  await action(t, 'Speak with Ellis by the stone wall');
  await place(t, 'The stone wall · Ellis');
  assert.match(await t.page.locator('#body').innerText(), /M1 Garand/);
  assert.equal(await dawnField.getAttribute('data-spoke'), 'Ellis');

  // Capture a live 3D Field Camera snapshot using the Field Camera button and verify it is non-blank.
  const cameraBtn = dawnField.locator('.field-camera-btn');
  await cameraBtn.waitFor({ state: 'visible' });
  await cameraBtn.click();
  await t.page.waitForFunction(() => document.querySelector('#green')?.getAttribute('data-photo-captured') === 'true', { timeout: 15000 });
  const savedPhoto = await t.page.evaluate(() => JSON.parse(localStorage.getItem('omaha.fieldPhoto.v1') || 'null'));
  assert.ok(savedPhoto && savedPhoto.dataUrl?.startsWith('data:image/jpeg;base64,') && savedPhoto.dataUrl.length > 4000, 'Field Camera saves non-blank sepia JPEG snapshot');
  await t.page.screenshot({ path: join(output, 'desktop-dawn-camera.png'), timeout: 60000 });

  // Complete Dispatch ("Move Out · Complete Dispatch") and verify Frontline Dispatch postcard embeds the Field Camera photo.
  await action(t, 'Move Out · Complete Dispatch');
  await place(t, 'All present.');
  await t.page.locator('#green').waitFor({ state: 'hidden' });
  assert.match(await t.page.locator('#body').innerText(), /M1 Garand/);
  const postcardCanvas = t.page.locator('#dispatchPostcard');
  await postcardCanvas.waitFor({ state: 'visible' });
  await t.page.waitForFunction(() => document.querySelector('#dispatchPostcard')?.dataset.artMode === 'photo', { timeout: 15000 });
  const postcardDims = await postcardCanvas.evaluate((c) => ({
    w: c.width,
    h: c.height,
    nonEmpty: c.toDataURL('image/png').length > 5000,
    artMode: c.dataset.artMode,
  }));
  assert.equal(postcardDims.w, 1200);
  assert.equal(postcardDims.h, 760);
  assert.equal(postcardDims.nonEmpty, true, 'Frontline Dispatch postcard renders non-empty PNG');
  assert.equal(postcardDims.artMode, 'photo', 'Frontline Dispatch postcard embeds live Field Camera photo');
  const [download] = await Promise.all([
    t.page.waitForEvent('download'),
    t.page.locator('#downloadPostcard').click(),
  ]);
  assert.match(download.suggestedFilename(), /^omaha-frontline-dispatch-.*\.png$/);
  await postcardCanvas.screenshot({ path: join(output, 'desktop-frontline-postcard.png') });
  assert.equal(
    await t.page.evaluate(() => (JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).completedBranches || []).length),
    1,
    'completed branch is persisted in omaha.fieldbook.v1',
  );
  await snap(t, 'desktop-all-present.png');
  await t.ctx.close();

  // Mobile: skip help, split route with explicit signal, then reload/resume from landing menu.
  let glbRequests = 0;
  // The bluff now uses the same squad as the village, so count before the first navigation.
  t = await context('mobile', true, {
    onRequest(req) { if (req.url().endsWith('/gi.glb')) glbRequests++; },
  });
  await action(t, 'Walk straight to the rally'); await place(t, 'Under the water tower');
  await action(t, 'Follow the sign into the village'); await place(t, 'Alder Hollow');
  const mobileField=t.page.locator('#green[data-squad="rigged"]');await mobileField.waitFor({timeout:60000});
  const pad=await mobileField.locator('.stick').boundingBox();assert.ok(pad);
  const cdp=await t.ctx.newCDPSession(t.page),tx=pad.x+pad.width/2,ty=pad.y+pad.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tx,y:ty}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:tx,y:ty-20}]});
  try{await t.page.getByRole('button',{name:'Interact · Investigate the old pump'}).waitFor({timeout:60000})}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
  await t.page.getByRole('button',{name:'Interact · Investigate the old pump'}).waitFor({state:'visible',timeout:15000});
  await t.page.screenshot({path:join(output,'touch-village-walk.png'),timeout:60000});await action(t,'Interact · Investigate the old pump');await place(t,'Alder Hollow · Village green');await action(t,'Visit the farmhouse'); await place(t, 'Alder Hollow · North fields');
  await action(t, 'Check the church on the way'); await place(t, 'Alder Hollow · Hill lane');
  await action(t, 'Leave the village'); await place(t, 'Alder Hollow · The old crossing road');
  await action(t, 'Continue the journey'); await place(t, 'The flooded lane');
  const mobileRoad = t.page.locator('#green[data-squad="rigged"][data-companion="Ellis"]');
  await mobileRoad.waitFor({ timeout: 60000 });
  await action(t, 'Split up and rendezvous beyond the crossing'); await place(t, 'The narrow bank path');
  assert.equal(await mobileRoad.getAttribute('data-route'), 'split');
  const roadPad = await mobileRoad.locator('.stick').boundingBox(); assert.ok(roadPad);
  const rtx = roadPad.x + roadPad.width / 2, rty = roadPad.y + roadPad.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rtx, y: rty }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: rtx, y: rty - 30 }] });
  try {
    await t.page.waitForFunction(() => {
      const pos = document.querySelector('#green')?.getAttribute('data-position');
      return pos && Number(pos.split(',')[1]) < 2.5;
    }, { timeout: 60000 });
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await t.page.screenshot({ path: join(output, 'touch-road-split.png'), timeout: 60000 });
  await action(t, 'Continue along the bank to the old gate'); await place(t, 'The old gate');
  await t.page.screenshot({ path: join(output, 'mobile-split-rendezvous.png'), timeout: 60000 });
  await action(t, 'Raise a clear signal toward the far bank'); await place(t, 'Beside the old gate');
  assert.match(await t.page.locator('#body').innerText(), /lifts a hand in reply/);
  assert.equal(await mobileRoad.getAttribute('data-waving'), 'true', 'companion performs real rig arm-wave signal');
  await t.page.screenshot({ path: join(output, 'touch-road-signal.png'), timeout: 60000 });
  await action(t, /Wait by the gate for .* to reach you/); await place(t, 'Beyond the crossing');
  await action(t, 'Set out together'); await place(t, 'The schoolhouse');
  const mobileRoll = t.page.locator('#green[data-mode="roll"][data-squad="rigged"][data-companion="Ellis"][data-route="split"]');
  await mobileRoll.waitFor({ timeout: 60000 });
  assert.equal(glbRequests, 1, 'gi.glb is shared from the prologue through Chapter 3');
  const rollStick = mobileRoll.locator('.stick');
  await rollStick.waitFor({ state: 'visible', timeout: 15000 });
  const rollPad = await rollStick.boundingBox(); assert.ok(rollPad);
  const mrx = rollPad.x + rollPad.width / 2, mry = rollPad.y + rollPad.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mrx, y: mry }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mrx, y: mry - 30 }] });
  try {
    await t.page.waitForFunction(() => {
      const pos = document.querySelector('#green')?.getAttribute('data-position');
      return pos && Number(pos.split(',')[1]) < 5.4;
    }, { timeout: 60000 });
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await t.page.waitForFunction(() => JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).rollPosition?.z < 5.4);
  const mobileRollWalked = await mobileRoll.getAttribute('data-position');
  await t.page.screenshot({ path: join(output, 'touch-roll-walk.png'), timeout: 60000 });
  await resumeChapter(t, 'roll'); await place(t, 'The schoolhouse');
  await mobileRoll.waitFor({ timeout: 60000 });
  assert.equal(await mobileRoll.getAttribute('data-position'), mobileRollWalked, 'Chapter 3 touch free-walk position resumes');
  await snap(t, 'mobile-reloaded-rollcall.png');
  await t.page.goto(new URL('../index.html', campaignURL).href, { waitUntil: 'commit', timeout: 30000 });
  const resume = t.page.getByRole('link', { name: 'OPEN INLAND CHECKPOINT' });
  await resume.waitFor({ state: 'visible' });
  assert.equal(await resume.getAttribute('href'), 'campaign/');
  await resume.scrollIntoViewIfNeeded();
  const point=await resume.boundingBox();assert.ok(point);
  assert.equal(await resume.evaluate(a=>{const r=a.getBoundingClientRect();const h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===a?'link':`${h?.id} ${h?.tagName} at ${r.x},${r.y}`}), 'link','resume link is reachable by touch');
  await t.page.touchscreen.tap(point.x+point.width/2,point.y+point.height/2);
  await t.page.waitForURL(url => url.pathname.endsWith('/campaign/'), { waitUntil: 'commit' });
  await place(t, 'The schoolhouse');
  await viewReady(t, 'roll');
  await snap(t, 'mobile-landing-resume.png');
  await t.ctx.close();

  // Fallback: verify SVG field-book fallback works cleanly on Chapters 3 & 4 when WebGL is unavailable.
  t = await context('fallback', false, { disableWebGL: true, noVideo: true });
  await t.page.evaluate(() => {
    localStorage.setItem('omaha.fieldbook.v1', JSON.stringify({ chapter: 3, node: 'start', helped: true, companion: 'Bell', route: 'together' }));
  });
  await resumeChapter(t, 'roll');
  await place(t, 'The schoolhouse');
  await t.page.locator('#green').waitFor({ state: 'hidden' });
  assert.match(await t.page.locator('#plateNo').innerText(), /3D unavailable/);
  assert.ok(await t.page.locator('#art').isVisible(), 'SVG field sketch is visible in fallback');
  // Fallback mode also allows collecting the chapter dispatch cleanly.
  const fallbackDispatch = t.page.locator('#dispatchStrip button.dispatch-btn');
  await fallbackDispatch.waitFor({ state: 'visible' });
  await fallbackDispatch.click();
  await t.page.waitForFunction(() => (JSON.parse(localStorage.getItem('omaha.fieldbook.v1')).dispatches || []).includes('ch3-roster'));
  await action(t, 'Follow the orchard path and call Lane’s name');
  await place(t, 'The orchard path');
  // Verify Chapter 4 2D SVG fallback and procedural postcard fallback without WebGL.
  await t.page.evaluate(() => {
    localStorage.setItem('omaha.fieldbook.v1', JSON.stringify({ chapter: 4, node: 'start', helped: true, companion: 'Ellis', route: 'split', rollEntry: 'orchard' }));
  });
  await resumeChapter(t, 'dawn');
  await place(t, 'The dawn crossroads');
  await t.page.locator('#green').waitFor({ state: 'hidden' });
  assert.match(await t.page.locator('#plateNo').innerText(), /3D unavailable/);
  assert.ok(await t.page.locator('#art').isVisible(), 'Chapter 4 SVG field sketch is visible in fallback');
  await action(t, 'Speak with Lane at the signpost');
  await place(t, 'The crossroads signpost · Lane');
  await action(t, 'Move Out · Complete Dispatch');
  await place(t, 'All present.');
  const fallbackPostcard = t.page.locator('#dispatchPostcard');
  await fallbackPostcard.waitFor({ state: 'visible' });
  assert.equal(await fallbackPostcard.getAttribute('data-art-mode'), 'procedural', 'WebGL-disabled fallback uses procedural postcard illustration');
  await snap(t, 'fallback-dawn-complete.png');
  await t.ctx.close();

  console.log(JSON.stringify({ source: campaignURL.href, mode: live ? 'live (no fixture substitutions)' : `checkout fixture: ${subject}`, screenshots: ['desktop-prologue.png', 'desktop-village-entry.png', 'desktop-dispatch-radio.png', 'desktop-fieldbook-index.png', 'touch-village-walk.png', 'desktop-village-checkpoint.png', 'desktop-road-entry.png', 'desktop-road-ridge.png', 'desktop-together-route.png', 'desktop-roll-entry.png', 'desktop-roll-orchard.png', 'desktop-rollcall-ellis.png', 'desktop-rollcall-bell.png', 'desktop-rollcall-lane.png', 'desktop-roll-complete.png', 'desktop-dawn-entry.png', 'desktop-dawn-camera.png', 'touch-road-split.png', 'mobile-split-rendezvous.png', 'touch-road-signal.png', 'touch-roll-walk.png', 'mobile-reloaded-rollcall.png', 'mobile-landing-resume.png', 'desktop-frontline-postcard.png', 'desktop-all-present.png', 'fallback-dawn-complete.png'].map(name => join(output, name)) }, null, 2));
} finally { await browser.close(); }
