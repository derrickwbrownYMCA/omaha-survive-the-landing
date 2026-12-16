// Draw Ascent & tactical tools: a full mission-arc gameplay run with real key input.
// GAME_URL (ending in /), SUBJECT (checkout served at GAME_URL), OUTPUT; optional OFFLINE_THREE (unpacked three@0.165.0),
// CHROMIUM and QUALITY (default low). Inputs are real keyboard events; between inputs the game's own step() advances the
// simulation at 30 Hz, as wall-route.mjs does. Steering sets the view (a mouse-look equivalent). Every staged position
// or event is recorded under `staging` in trace.json. Screenshots are the game's actual rendered frames.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { GAME_URL, OUTPUT, SUBJECT, OFFLINE_THREE, CHROMIUM, QUALITY = 'low' } = process.env;
assert(GAME_URL && OUTPUT && SUBJECT, 'GAME_URL, OUTPUT and SUBJECT are required');
await mkdir(OUTPUT, { recursive: true });
const url = new URL(GAME_URL);
const browser = await chromium.launch({ executablePath: CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(120000);
const trace = { source: String(url), quality: QUALITY, frames: [], staging: [], events: [], errors: [], assets: {},
  method: 'real key events; native step() at 30 Hz between inputs; yaw steering recorded; no health, AI or hit overrides unless listed in staging' };
page.on('pageerror', e => trace.errors.push(e.message));
if (OFFLINE_THREE) await page.route('https://cdn.jsdelivr.net/npm/three@0.165.0/**', r => r.fulfill({ path: join(OFFLINE_THREE, new URL(r.request().url()).pathname.split('three@0.165.0/')[1]), contentType: 'application/javascript' }));
const required = ['index.html', 'tactics.mjs'], pending = [];
page.on('response', r => {
  const u = new URL(r.url()); if (u.origin !== url.origin) return;
  const p = u.pathname.slice(url.pathname.length) || 'index.html'; if (!required.includes(p)) return;
  pending.push(Promise.all([r.body(), readFile(join(SUBJECT, p))]).then(([b, ref]) => {
    trace.assets[p] = { same: b.equals(ref), sha256: createHash('sha256').update(b).digest('hex') };
  }));
});
await page.addInitScript(q => { localStorage.setItem('omahaMute', 'true'); localStorage.setItem('omahaQuality', q); }, QUALITY);
const save = () => writeFile(join(OUTPUT, 'trace.json'), JSON.stringify(trace, null, 2));
const state = () => {
  const o = __omaha, a = o.assault, R = o.arc, st = R.stance;
  return { t: +o.time.toFixed(2), phase: o.phase, x: +o.player.x.toFixed(2), z: +o.player.z.toFixed(2), y: +o.cam.y.toFixed(2), hp: Math.round(o.player.health),
    stage: a.stage, step: R.st.step, nests: R.st.nests.slice(), u: +R.pu.toFixed(3), smoke: R.inv.count, clouds: R.view.filter(v => v.density > .05).length,
    stance: st.mode, peek: +st.peekK.toFixed(2), eye: +st.eye.toFixed(2),
    rescue: R.rs && { name: R.rs.name, state: R.rs.state, bleed: +R.rs.bleed.toFixed(1), progress: +R.rs.progress.toFixed(2) },
    objective: document.querySelector('#objectiveText').textContent, mission: document.querySelector('#mission').textContent, calls: o.renderInfo.calls };
};
async function shot(name, extra = {}) {
  const s = await page.evaluate(state);
  await page.screenshot({ path: join(OUTPUT, name + '.png') });
  trace.frames.push({ name, ...s, ...extra }); await save(); console.log(name, JSON.stringify(s)); return s;
}
const step = (n, dt = 1 / 30) => page.evaluate(([n, dt]) => __omaha.step(n, dt), [n, dt]);
const S = () => page.evaluate(state);
const stage = (type, fn, arg) => page.evaluate(fn, arg).then(r => { trace.staging.push({ type, ...(r || {}) }); return r; });
// Aim from where the player stands now (the camera lags one tick behind a staged move).
const face = (x, z, dy = 0) => page.evaluate(([x, z, dy]) => { const o = __omaha, c = o.cam; c.x = o.player.x; c.z = o.player.z; o.aimAt(x, c.y + dy, z); }, [x, z, dy]);
const hold = async (key, on) => page.keyboard[on ? 'down' : 'up'](key);
// Wait until the player survives to the end of the arc; a death restarts from the beach with "CONTINUE AS ANOTHER SOLDIER".
async function alive() { const s = await S(); if (s.phase === 'dead') throw Error('player fell at ' + JSON.stringify(s)); return s; }

try {
  await page.goto(String(url), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__omaha?.modelInfo?.loaded || window.__omaha?.modelInfo?.error);
  await Promise.all(pending);
  for (const p of required) assert(trace.assets[p]?.same, p + ' served bytes match the checkout');
  assert(await page.evaluate(() => !!__omaha.arc && __omaha.arc.built), 'arc systems built');
  await page.locator('#start').click(); await page.waitForFunction(() => __omaha.phase === 'cinematic');
  await page.keyboard.press('Space'); await page.waitForFunction(() => __omaha.phase === 'boat');
  await page.evaluate(() => { const o = __omaha; o.step(Math.ceil((18.1 - o.time) * 30), 1 / 30); });
  assert.equal((await S()).phase, 'beach');


  // ---- 1. Smoke screen on the beach: a real X key throw blinds the gun ahead. ----
  const gun = await stage('healthy player on dry sand 60 m from the seawall, opposite the nearest bluff gun', () => {
    const o = __omaha, g = o.guns.reduce((a, b) => Math.abs(a.x - 10) < Math.abs(b.x - 10) ? a : b);
    o.player.x = g.x + 6; o.player.z = -125; o.player.health = 100;
    // An impact on the ramp can temporarily block input. Let that animation finish.
    if (o.player.down > 0) o.step(Math.ceil(o.player.down * 30) + 1, 1 / 30);
    return { x: g.x, z: g.z }; });
  await face(gun.x, gun.z, -14); await step(2);
  const smoke0 = (await S()).smoke;
  await page.keyboard.press('KeyX'); await step(Math.ceil(30 * 4.2));
  const blind = await page.evaluate(() => { const o = __omaha, g = o.guns.reduce((a, b) => Math.abs(a.x - o.player.x) < Math.abs(b.x - o.player.x) ? a : b);
    return { obscured: +o.arc.obscure(g, o.player.x, 1.5, o.player.z).toFixed(2), blinded: o.arc.blinded(g, o.player.x, o.player.z), status: document.querySelector('#arcStatus').textContent }; });
  trace.events.push({ smokeBlind: blind });
  await face(gun.x, gun.z, -4); await step(1);
  const sm = await shot('01-smoke-screen', blind);
  // The same screen on every quality tier: visual budget changes, blinding does not.
  trace.tiers = [];
  for (const q of ['low', 'balanced', 'sharp', 'ultra']) {
    await page.evaluate(q => { const s = document.querySelector('#quality'); s.value = q; s.dispatchEvent(new Event('change')); }, q); await step(2);
    const r = await page.evaluate(() => { const o = __omaha, g = o.guns.reduce((a, b) => Math.abs(a.x - o.player.x) < Math.abs(b.x - o.player.x) ? a : b);
      return { puffs: o.arc.slots.reduce((n, s) => n + s.puffs.filter(p => p.m.visible).length, 0), blinded: o.arc.blinded(g, o.player.x, o.player.z), calls: o.renderInfo.calls }; });
    trace.tiers.push({ quality: q, ...r }); await page.screenshot({ path: join(OUTPUT, `01-smoke-${q}.png`) });
  }
  await page.evaluate(q => { const s = document.querySelector('#quality'); s.value = q; s.dispatchEvent(new Event('change')); }, QUALITY); await step(2);
  for (let i = 1; i < 4; i++) assert(trace.tiers[i].puffs >= trace.tiers[i - 1].puffs, 'smoke detail scales with quality');
  assert(trace.tiers.every(r => r.blinded), 'blinding is identical on every tier');
  assert.equal(sm.smoke, smoke0 - 1, 'X threw one smoke'); assert(sm.clouds >= 1, 'a cloud bloomed'); assert(blind.blinded, 'the gun ahead is blinded by the screen');

  // ---- 2. Sprint-to-dive into cover, then crouch-peek. ----
  const hedge = await stage('open sand 10 m seaward of a hedgehog', () => { const o = __omaha;
    for (let z = -40; z > -150; z -= 5) for (let x = -200; x < 200; x += 5) { const p = o.nearestObstacle(x, z, 2.5); if (p && p.type === 'steel' && !o.nearestObstacle(p.x, p.z + 10, 7)) { o.player.x = p.x + .6; o.player.z = p.z + 10; o.player.health = 100; return { x: p.x, z: p.z, r: p.r }; } } return null; });
  assert(hedge, 'found a hedgehog');
  await face(hedge.x + .6, hedge.z - 30, 0);
  await hold('ShiftLeft', true); await hold('KeyW', true); await step(9);
  await hold('KeyC', true); await step(1);
  const dv = await S(); assert.equal(dv.stance, 'dive', 'crouch while sprinting dives');
  await hold('KeyW', false); await hold('ShiftLeft', false);
  await step(9);
  await shot('02-sprint-dive', { during: dv });
  await step(14); const landed = await S(); assert(['prone', 'crouch'].includes(landed.stance), 'dive ends low');
  const travel = Math.hypot(landed.x - dv.x, landed.z - dv.z); let dive = await page.evaluate(() => ({ dirX: __omaha.arc.stance.dirX, dirZ: __omaha.arc.stance.dirZ, down: __omaha.player.down }));
  trace.events.push({ diveTravel: +travel.toFixed(2), from: [dv.x, dv.z], to: [landed.x, landed.z], ...dive }); console.log('dive', JSON.stringify(trace.events.at(-1)));
  assert(travel > .8, 'dive carries the player forward (leg wounds shorten it)');
  await stage('settle into cover just seaward of the hedgehog', h => { const o = __omaha; o.player.x = h.x + 1; o.player.z = h.z + 1.4; return {}; }, hedge);
  await hold('KeyC', false); await step(15); assert.equal((await S()).stance,'prone');
  await page.keyboard.press('KeyC'); await step(15); const crouched = await S(); assert.equal(crouched.stance, 'crouch');
  await page.keyboard.press('KeyQ'); await step(20);
  const pk = await shot('03-peek-from-cover'); assert(pk.peek > .8, 'aiming from cover peeks'); assert(pk.eye > crouched.eye, 'peek raises the eye');
  await page.keyboard.press('KeyQ'); await step(20); const back = await S(); assert(back.peek < .1, 'lowering the rifle drops back into cover');
  await page.keyboard.press('KeyC'); await step(10);

  // ---- 3. Squadmate rescue under fire. ----
  const res = await stage('rescue moment started on the beach (normally ~9 s after reaching the sand), squadmate 11 m ahead', () => { const o = __omaha, R = o.arc;
    const ok = s => s.alive && !s.boat && !s.down && !s.wounded && !s.script && s.model, s = o.soldiers.find(s => ok(s) && !(s.rz && s.rz.st)) || o.soldiers.find(ok); if (!s) return { name: null };
    if (s.rz) { s.rz.st = ''; s.rz.gest = null; }
    s.x = o.player.x + 2; s.z = o.player.z - 11; s.px = s.x; s.pz = s.z; R.rLastAt = -1e9; R.rUsed = []; R.rCount = 0; R.startRescue('beach'); return { name: R.rs && R.rs.name, x: s.x, z: s.z }; });
  assert(res.name, 'a squadmate went down');
  await step(30); const down = await S(); assert.equal(down.rescue.state, 'down');
  await face(res.x, res.z, -1.1);
  await shot('04-rescue-medic-call');
  await hold('KeyW', true);
  for (let i = 0; i < 80; i++) { const p = await page.evaluate(() => ({ x: __omaha.arc.rsS.x, z: __omaha.arc.rsS.z })); await face(p.x, p.z, -1.1); await step(3); const s = await alive(); if (Math.hypot(s.x - p.x, s.z - p.z) < 2.2) break; }
  await hold('KeyW', false); await step(2);
  // Press E (again, if fire knocks the player off him: that cancels the patch, as in play).
  let patch = null, tries = 0;
  for (; tries < 6; tries++) {
    await page.keyboard.press('KeyE'); await step(24);
    const s = await alive(); if (s.rescue.state === 'saved') break;
    if (s.rescue.state === 'patching') { if (!patch) patch = await shot('05-rescue-patching'); await step(Math.ceil(30 * 2.6)); if ((await S()).rescue.state === 'saved') break; }
  }
  trace.events.push({ rescueAttempts: tries + 1 });
  assert(patch && patch.rescue.state === 'patching', 'E starts patching');
  const saved = await S();
  assert.equal(saved.rescue.state, 'saved', 'holding still saves him'); trace.events.push({ rescue: saved.rescue, smokeAfter: saved.smoke });
  await shot('06-rescue-saved');

  // ---- 4. The seawall: the Bangalore goes and the draw opens. ----
  await stage('player placed at the seawall to start the Bangalore sequence', () => { const o = __omaha; o.player.x = 41; o.player.z = -181; o.player.health = 100; return {}; });
  await face(41, -200, 0); await hold('KeyW', true); await page.keyboard.press('KeyC');
  for (let i = 0; i < 40 && (await S()).stage < 1; i++) await step(10);
  for (let i = 0; i < 80 && (await S()).stage < 2; i++) { await step(10); await alive(); }
  await hold('KeyW', false);
  const opened = await S(); assert.equal(opened.stage, 2, 'wire blown'); assert.equal(opened.step, 'gap'); assert(/draw/i.test(opened.objective), 'objective now names the draw');
  const L = await page.evaluate(() => { const L = __omaha.arc.L; return { pts: L.pts, nests: L.nests, cm: L.casemate, overlook: L.overlook, top: L.top, s: L.s }; });
  trace.events.push({ layout: L });
  await page.keyboard.press('KeyC');

  // ---- 5. Up the draw: real W along the route; smoke and rifle on the nests. ----
  // Crouch-walk the draw, sandbag to sandbag, the way the briefing tells the player to.
  const follow = async (until, max = 400) => {
    await page.keyboard.press('KeyC'); await hold('KeyW', true);
    for (let i = 0; i < max; i++) {
      const s = await alive(); if (await until(s)) break;
      const t = await page.evaluate(() => { const o = __omaha, L = o.arc.L, T = o.tactics, n = T.polyNearest(L.pts, L.cum, o.player.x, o.player.z), p = T.drawAt(L, Math.min(1, n.u + 8 / L.len)); return { x: p.x, z: p.z }; });
      await face(t.x, t.z, 0); await step(5);
    }
    await hold('KeyW', false); await page.keyboard.press('KeyC');
  };
  await stage('medic: health restored before the draw', () => { __omaha.player.health = 100; return {}; });
  await follow(s => s.stage >= 3 && s.u > .06);
  const climbing = await S(); assert.equal(climbing.stage, 3); assert.equal(climbing.step, 'draw');
  await shot('07-draw-entry');
  await follow(s => s.u > .2, 120);
  const n0 = L.nests[0];
  await face(n0.x, n0.z, -1); await page.keyboard.press('KeyX'); await step(Math.ceil(30 * 3.4));
  const nb = await page.evaluate(() => { const o = __omaha, n = o.arc.nests[0]; return { blinded: o.arc.blinded(n, o.player.x, o.player.z), status: document.querySelector('#arcStatus').textContent }; });
  trace.events.push({ nest0Smoke: nb });
  await shot('08-draw-smoke-on-nest', nb); assert(nb.blinded, 'smoke blinds the nest');
  await follow(s => s.nests[0], 120);
  assert((await S()).nests[0], 'nest 1 cleared');
  await follow(s => s.u > .5, 140);
  await shot('09-draw-ascent');
  for (let i = 0; i < 30 && !(await S()).nests[1]; i++) { await page.evaluate(() => { const n = __omaha.arc.nests[1]; __omaha.aimAt(n.x - Math.sin(n.face) * .7, n.gy + 1.05, n.z - Math.cos(n.face) * .7); }); await page.keyboard.press('KeyF'); await step(12); }
  await follow(s => s.nests[1], 160);
  assert((await S()).nests[1], 'nest 2 cleared');
  await follow(s => s.step === 'casemate' || s.u > .97, 160);

  // ---- 6. The overlook: turn round on the crest and look back down at the beach. ----
  const ov = await S(); assert(ov.y > 15, 'the player is high on the bluff: camera y ' + ov.y);
  await page.evaluate(() => { const o = __omaha; o.aimAt(o.player.x + 6, o.cam.y - 20, o.player.z + 110); }); await step(2);
  const look = await shot('10-cliffside-overlook'); assert(look.y > 15);
  await page.evaluate(() => { const o = __omaha; o.aimAt(o.player.x - 45, o.cam.y - 22, o.player.z + 230); }); await step(2);
  await shot('11-overlook-landing-craft');

  // ---- 7. Climax: flank the casemate and grenade it. ----
  await stage('medic: health restored before the climax', () => { __omaha.player.health = 100; return {}; });
  const cm = L.cm, flank = { x: cm.x + L.s * 10.5, z: cm.z - 2.5 };
  await hold('KeyW', true);
  for (let i = 0; i < 140; i++) { const s = await alive(); if (Math.hypot(s.x - flank.x, s.z - flank.z) < 1) break; await face(flank.x, flank.z, 0); await step(3); }
  await hold('KeyW', false);
  await face(cm.x - L.s * 1.5, cm.z + 2, 1.2); await step(2);
  const can = await page.evaluate(() => __omaha.arc.canGrenade()); trace.events.push({ flankReady: can });
  await shot('12-casemate-flank'); assert(can, 'reached the casemate flank');
  await page.keyboard.press('KeyG'); await step(16); await shot('13-grenade-thrown');
  await step(40); const done = await S(); assert.equal(done.step, 'done', 'the casemate is silent');
  await face(cm.x - L.s * 1.5, cm.z + 2, 1.2); await step(2); await shot('14-casemate-silenced');
  for (let i = 0; i < 20 && (await S()).phase === 'beach'; i++) await step(15);
  const end = await S(); assert.equal(end.phase, 'won', 'the run is won'); await shot('15-victory');
  // Start the next run from the victory screen and open a different draw.
  await page.locator('#start').click();
  await step(2);
  assert.equal((await S()).u, 0, 'the previous climb is cleared');
  const replay = await stage('replay at a different crossing', () => {
    const o = __omaha, a = o.assault;
    const x = o.arc.nests[0].x > 0 ? -60 : 60;
    o.player.x = x; o.player.z = -185;
    o.step(1, 1 / 30);
    a.bang = .999; a.wallAt = o.time - 20;
    o.step(3, 1 / 30);
    return { x, actors: o.arc.nests.map(n => ({
      live: !n.dead && n.crew?.alive && n.crew.g.visible,
      distance: n.crew ? Math.hypot(n.x - n.crew.g.position.x, n.z - n.crew.g.position.z) : null,
    })) };
  });
  assert.equal(replay.actors.length, 2);
  assert(replay.actors.every(actor => actor.live && actor.distance < 1), 'both actors are active at their new locations');
  trace.drawCalls = trace.frames.map(f => [f.name, f.calls]);
  assert.deepEqual(trace.errors, [], 'no page errors');
  trace.result = 'passed';
} catch (e) {
  trace.result = 'failed'; trace.error = String(e.stack || e); trace.failure = await page.evaluate(state).catch(() => null);
  await page.screenshot({ path: join(OUTPUT, 'failure.png') }).catch(() => {}); throw e;
} finally { await save(); await browser.close(); }
