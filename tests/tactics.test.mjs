import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../tactics.mjs';

const { SMOKE, STANCE, RESCUE, DRAW, NEST } = T;
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const DT = 1 / 60;
const run = (s, inp, n) => { for (let i = 0; i < n; i++) s = T.stanceStep(s, inp, DT); return s; };
const base = (x, z) => z > -180 ? .01 + Math.sin(z * .055) * .08 : z > -220 ? (-180 - z) * .16 : 6.4 + Math.abs(z + 220) * .07;
const GUNS = [-325, -195, -65, 65, 195, 325];
const gaps = []; for (let g = -480; g <= 480; g += 4) gaps.push(g);

// ---------- 1. quality ----------
test('quality tiers: visual budgets rise low..ultra, spawn interval falls, unknown -> balanced', () => {
  const tiers = ['low', 'balanced', 'sharp', 'ultra'].map(k => T.TACTICS_QUALITY[k]);
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].smokePuffs >= tiers[i - 1].smokePuffs);
    assert.ok(tiers[i].casemateSmoke >= tiers[i - 1].casemateSmoke);
    assert.ok(tiers[i].smokeSpawn <= tiers[i - 1].smokeSpawn);
  }
  assert.ok(tiers[3].smokePuffs > tiers[0].smokePuffs && tiers[3].smokeSpawn < tiers[0].smokeSpawn);
  assert.equal(T.tacticsQuality('nonsense'), T.TACTICS_QUALITY.balanced);
  assert.equal(T.tacticsQuality(undefined), T.TACTICS_QUALITY.balanced);
  assert.equal(T.tacticsQuality('ultra'), T.TACTICS_QUALITY.ultra);
});

test('quality tiers carry only visual budgets, never gameplay constants', () => {
  const gameplay = [...Object.keys(SMOKE), ...Object.keys(STANCE), ...Object.keys(RESCUE), ...Object.keys(DRAW)]
    .filter(k => !['smokePuffs', 'smokeSpawn', 'casemateSmoke', 'nestGlow'].includes(k));
  for (const [name, tier] of Object.entries(T.TACTICS_QUALITY)) {
    assert.deepEqual(Object.keys(tier).sort(), ['casemateSmoke', 'nestGlow', 'smokePuffs', 'smokeSpawn'], name);
    for (const k of gameplay) assert.ok(!(k in tier), `${name} has ${k}`);
  }
});

// ---------- 2. smoke blinding ----------
test('smokeCloud grows then fades; zero after life and for negative/NaN ages', () => {
  let pr = 0, pd = 0;
  for (let a = 0; a <= SMOKE.bloom; a += .05) {
    const c = T.smokeCloud(a); assert.ok(c.r >= pr - 1e-12 && c.density >= pd - 1e-12, 'bloom ' + a); pr = c.r; pd = c.density;
  }
  assert.ok(near(T.smokeCloud(SMOKE.bloom).r, SMOKE.radius) && near(T.smokeCloud(SMOKE.bloom).density, 1));
  assert.ok(T.smokeCloud(0).r > 0 && T.smokeCloud(0).density === 0);
  assert.equal(T.smokeCloud(SMOKE.life - SMOKE.fade - .1).density, 1);
  let prev = 1;
  for (let a = SMOKE.life - SMOKE.fade; a < SMOKE.life; a += .1) { const d = T.smokeCloud(a).density; assert.ok(d <= prev + 1e-12); prev = d; }
  assert.ok(T.smokeCloud(SMOKE.life - .01).density < .01);
  for (const a of [SMOKE.life, SMOKE.life + 5, -1, NaN, undefined]) assert.deepEqual(T.smokeCloud(a), { r: 0, density: 0 });
});

test('segSphereChord: exact chords for through-centre, tangent, miss and partial segments', () => {
  assert.ok(near(T.segSphereChord(-10, 0, 0, 10, 0, 0, 0, 0, 0, 2), 4));
  assert.ok(near(T.segSphereChord(10, 0, 0, -10, 0, 0, 0, 0, 0, 2), 4), 'direction independent');
  assert.equal(T.segSphereChord(-10, 2, 0, 10, 2, 0, 0, 0, 0, 2), 0, 'tangent');
  assert.equal(T.segSphereChord(-10, 5, 0, 10, 5, 0, 0, 0, 0, 2), 0, 'miss');
  assert.ok(near(T.segSphereChord(-10, 0, 0, 0, 0, 0, 0, 0, 0, 2), 2), 'ends at centre');
  assert.ok(near(T.segSphereChord(0, 0, 0, 0, 0, 1, 0, 0, 0, 2), 1), 'starts at centre, ends inside');
  assert.ok(near(T.segSphereChord(-1, 0, 0, 1, 0, 0, 0, 0, 0, 2), 2), 'fully inside');
  assert.equal(T.segSphereChord(-10, 0, 0, -5, 0, 0, 0, 0, 0, 2), 0, 'segment stops short');
  assert.ok(near(T.segSphereChord(-10, 1, 0, 10, 1, 0, 0, 0, 0, 2), 2 * Math.sqrt(3)), 'off-centre chord');
  assert.equal(T.segSphereChord(0, 0, 0, 0, 0, 0, 0, 0, 0, 2), 0, 'zero length');
  assert.equal(T.segSphereChord(-10, 0, 0, 10, 0, 0, 0, 0, 0, 0), 0, 'zero radius');
});

test('smokeObscure: a bloomed cloud on the line blinds the gun; sideways, young or invalid clouds do not', () => {
  const gun = [0, 10, -230], eye = [0, 1.6, -190];
  const mk = (x, age) => { const c = T.smokeCloud(age); return { x, y: 0, z: -200, r: c.r, density: c.density }; };
  const o = T.smokeObscure(...gun, ...eye, [mk(0, 6)]);
  assert.ok(T.smokeBlinds(o) && o > .9, 'obscure ' + o);
  assert.ok(T.smokeHitScale(o) < .2);
  assert.equal(T.smokeObscure(...gun, ...eye, [mk(20, 6)]), 0);
  const young = T.smokeObscure(...gun, ...eye, [mk(0, .2)]);
  assert.ok(!T.smokeBlinds(young) && T.smokeHitScale(young) > .9);
  const half = { x: 0, y: 0, z: -200, r: SMOKE.radius, density: .2 };
  const one = T.smokeObscure(...gun, ...eye, [half]), two = T.smokeObscure(...gun, ...eye, [half, half]);
  assert.ok(one > 0 && two > one && two < 1);
  assert.equal(T.smokeObscure(...gun, ...eye, []), 0);
  assert.equal(T.smokeObscure(...gun, ...eye, undefined), 0);
  assert.equal(T.smokeObscure(...gun, ...eye, [null, { x: 0, y: 0, z: -200, r: 0, density: 1 }, { x: 0, y: 0, z: -200, r: 6, density: 0 }, { x: 0, y: 0, z: -200, r: NaN, density: 1 }]), 0);
  assert.equal(T.smokeHitScale(0), 1);
  assert.ok(near(T.smokeHitScale(1), .04) && near(T.smokeHitScale(5), .04) && near(T.smokeHitScale(-1), 1));
  assert.ok(T.smokeBlinds(SMOKE.blind) && !T.smokeBlinds(SMOKE.blind - .01));
});

// ---------- 3. smoke inventory ----------
test('smoke inventory: start count, throw, cooldown, empty, resupply cap', () => {
  const inv = T.smokeInventory();
  assert.equal(inv.count, SMOKE.start);
  assert.equal(T.smokeInventory(99).count, SMOKE.max);
  assert.equal(T.smokeInventory(-3).count, 0);
  const a = T.smokeTryThrow(inv, 10);
  assert.ok(a.ok && a.reason === null && a.inv.count === SMOKE.start - 1 && a.inv.thrown === 1);
  assert.ok(near(a.inv.readyAt, 10 + SMOKE.cooldown));
  assert.equal(inv.count, SMOKE.start, 'input not mutated');
  const b = T.smokeTryThrow(a.inv, 10.5);
  assert.deepEqual([b.ok, b.reason, b.inv], [false, 'cooldown', a.inv]);
  const c = T.smokeTryThrow(a.inv, 10 + SMOKE.cooldown);
  assert.ok(c.ok && c.inv.count === SMOKE.start - 2 && c.inv.thrown === 2);
  const d = T.smokeTryThrow(c.inv, 100);
  assert.deepEqual([d.ok, d.reason], [false, 'empty']);
  const e = T.smokeTryThrow({ count: 0, readyAt: 1e9, thrown: 0 }, 0);
  assert.equal(e.reason, 'empty', 'empty beats cooldown');
  const r1 = T.smokeResupply(c.inv, 1); assert.deepEqual([r1.inv.count, r1.gained], [1, 1]);
  const r2 = T.smokeResupply(T.smokeInventory(SMOKE.max - 1), 5); assert.deepEqual([r2.inv.count, r2.gained], [SMOKE.max, 1]);
  const r3 = T.smokeResupply(T.smokeInventory(SMOKE.max), 1); assert.deepEqual([r3.inv.count, r3.gained], [SMOKE.max, 0]);
  assert.equal(T.smokeResupply(inv).inv.thrown, 0, 'resupply keeps other fields');
});

test('smokeLanding: yaw 0 throws toward -z, pitch lengthens the throw, distance clamped', () => {
  const l = T.smokeLanding(5, 7, 0, 0);
  assert.ok(near(l.x, 5) && l.z < 7 && near(l.z, 7 - l.d));
  const lo = T.smokeLanding(0, 0, 0, -1.2), mid = T.smokeLanding(0, 0, 0, 0), hi = T.smokeLanding(0, 0, 0, 1.2);
  assert.ok(near(lo.d, SMOKE.throwMin) && near(hi.d, SMOKE.throwMax));
  assert.ok(hi.d > mid.d && mid.d > lo.d && hi.z < mid.z);
  for (let p = -1.5; p <= 1.5; p += .1) { const d = T.smokeLanding(0, 0, .7, p).d; assert.ok(d >= SMOKE.throwMin - 1e-9 && d <= SMOKE.throwMax + 1e-9); }
  const side = T.smokeLanding(0, 0, Math.PI / 2, 0);
  assert.ok(side.x < 0 && near(side.z, 0, 1e-9), 'yaw +90 throws toward -x');
  assert.ok(near(Math.hypot(side.x, side.z), side.d));
});

// ---------- 4. stance ----------
test('crouch is held: stand -> crouch, eye eases toward crouch height, release returns to stand', () => {
  let s = T.stanceInit();
  assert.deepEqual([s.mode, s.eye], ['stand', STANCE.stand]);
  s = T.stanceStep(s, { crouch: true }, DT);
  assert.equal(s.mode, 'crouch');
  assert.ok(s.eye < STANCE.stand && s.eye > STANCE.crouch);
  const e1 = s.eye; s = T.stanceStep(s, { crouch: true }, DT); assert.ok(s.eye < e1);
  s = run(s, { crouch: true }, 120); assert.ok(near(s.eye, STANCE.crouch, 1e-3));
  s = run(s, { crouch: false }, 120); assert.equal(s.mode, 'stand'); assert.ok(near(s.eye, STANCE.stand, 1e-3));
  assert.equal(T.stanceStep(T.stanceInit(), { crouch: false, blocked: true }, DT).mode, 'crouch', 'knocked down stays low');
});

test('sprint + crouch press while moving dives; started once, direction normalized', () => {
  const inp = { crouch: true, sprint: true, moving: true, stamina: 100, fwdX: 3, fwdZ: -4 };
  const s = T.stanceStep(T.stanceInit(), inp, DT);
  assert.deepEqual([s.mode, s.started, s.t, s.cd], ['dive', true, 0, STANCE.dive.cooldown]);
  assert.ok(near(s.dirX, .6) && near(s.dirZ, -.8) && near(Math.hypot(s.dirX, s.dirZ), 1));
  const s2 = T.stanceStep(s, inp, DT);
  assert.equal(s2.started, false);
  assert.equal(s2.mode, 'dive');
  const dDefault = T.stanceStep(T.stanceInit(), { crouch: true, sprint: true, moving: true, stamina: 100 }, DT);
  assert.ok(near(dDefault.dirX, 0) && near(dDefault.dirZ, -1), 'no forward vector defaults to -z');
  const w = T.stanceStep({ ...T.stanceInit(), wasSprint: true }, { crouch: true, sprint: false, moving: true, stamina: 100 }, DT);
  assert.equal(w.mode, 'dive', 'sprint released on the same tick as the press still dives');
});

test('dive timeline: lands exactly once, then prone, then crouch (held) or stand', () => {
  for (const held of [true, false]) {
    let s = T.stanceStep(T.stanceInit(), { crouch: true, sprint: true, moving: true, stamina: 100, fwdZ: -1 }, DT);
    const inp = { crouch: held, sprint: false, moving: true, stamina: 100 };
    let landed = 0, dive = 0, prone = 0, landT = null;
    for (let i = 0; i < 400 && (s.mode === 'dive' || s.mode === 'prone'); i++) {
      const prev = s; s = T.stanceStep(s, inp, DT);
      if (s.landed) { landed++; landT = prev.t + DT; assert.ok(near(landT, STANCE.dive.land, DT)); }
      if (s.mode === 'dive') dive++; if (s.mode === 'prone') prone++;
    }
    assert.equal(landed, 1);
    assert.ok(Math.abs(dive * DT - STANCE.dive.dur) < 2 * DT && Math.abs(prone * DT - STANCE.dive.prone) < 2 * DT, `dive ${dive} prone ${prone}`);
    assert.equal(s.mode, held ? 'crouch' : 'stand');
    assert.equal(s.landed, false);
  }
  const p = run(T.stanceStep(T.stanceInit(), { crouch: true, sprint: true, moving: true, stamina: 100 }, DT), { crouch: true }, 38);
  assert.equal(p.mode, 'prone');
  assert.equal(T.stanceSpeedMul(p), .15);
});

test('dive is edge triggered and gated by stamina, movement, cooldown and being knocked down', () => {
  const ok = { crouch: true, sprint: true, moving: true, stamina: 100 };
  // holding crouch (no new press) while sprinting never dives
  let s = T.stanceStep(T.stanceInit(), { crouch: true, sprint: false, moving: true, stamina: 100 }, DT);
  s = run(s, { ...ok }, 30); assert.notEqual(s.mode, 'dive');
  // crouch held from before; release then press again does dive
  s = T.stanceStep(s, { ...ok, crouch: false }, DT); s = T.stanceStep(s, ok, DT); assert.equal(s.mode, 'dive');
  assert.equal(T.stanceStep(T.stanceInit(), { ...ok, stamina: STANCE.dive.minStamina - .1 }, DT).mode, 'crouch');
  assert.equal(T.stanceStep(T.stanceInit(), { ...ok, stamina: STANCE.dive.minStamina }, DT).mode, 'dive');
  assert.notEqual(T.stanceStep(T.stanceInit(), { ...ok, moving: false }, DT).mode, 'dive');
  assert.notEqual(T.stanceStep(T.stanceInit(), { ...ok, sprint: false }, DT).mode, 'dive');
  assert.notEqual(T.stanceStep(T.stanceInit(), { ...ok, blocked: true }, DT).mode, 'dive');
  const cd = { ...T.stanceInit(), cd: .5 };
  assert.notEqual(T.stanceStep(cd, ok, DT).mode, 'dive');
  assert.equal(T.stanceStep({ ...T.stanceInit(), cd: DT / 2 }, ok, DT).mode, 'dive', 'cooldown ticked to zero this step');
  const after = run(T.stanceStep(T.stanceInit(), ok, DT), { crouch: false }, 20);
  assert.ok(after.cd > 0 && after.mode === 'dive');
  const lastCd = run(T.stanceInit(), {}, 1); assert.equal(lastCd.cd, 0);
});

test('diveSpeed falls to 0 at dur; diveEye drops to prone at land time', () => {
  const D = STANCE.dive;
  assert.ok(near(T.diveSpeed(0), D.speed));
  let prev = Infinity;
  for (let t = 0; t < D.dur; t += .02) { const v = T.diveSpeed(t); assert.ok(v <= prev + 1e-12 && v > 0); prev = v; }
  for (const t of [D.dur, D.dur + 1, -.1, NaN]) assert.equal(T.diveSpeed(t), 0);
  assert.ok(near(T.diveEye(0), STANCE.stand));
  assert.equal(T.diveEye(D.land), STANCE.prone);
  assert.equal(T.diveEye(D.dur), STANCE.prone);
  assert.ok(T.diveEye(D.land * .99) < STANCE.stand && T.diveEye(D.land * .99) < STANCE.crouch + .6);
  assert.ok(T.diveEye(D.land * .2) > T.diveEye(0) - .5);
});

test('peek: crouch + aim at low cover rises; tall cover leans to its side; releasing aim returns', () => {
  let s = run(T.stanceInit(), { crouch: true }, 60);
  const lowIn = { crouch: true, aiming: true, cover: 'low' };
  const s1 = T.stanceStep(s, lowIn, DT); assert.ok(s1.peekK > 0 && s1.peekK < .5);
  s = run(s, lowIn, 60);
  assert.ok(s.peekK > .99 && s.peekSide === 0 && s.lean === 0);
  assert.ok(near(s.eye, STANCE.crouch + STANCE.peek.rise, 1e-2) && s.eye > STANCE.crouch);
  assert.ok(T.stancePeeking(s));
  s = run(s, { crouch: true, aiming: false, cover: 'low' }, 60);
  assert.equal(s.peekK, 0); assert.ok(near(s.eye, STANCE.crouch, 1e-3)); assert.ok(!T.stancePeeking(s));
  for (const side of [-1, 1]) {
    let t = run(T.stanceInit(), { crouch: true }, 60);
    t = run(t, { crouch: true, aiming: true, cover: 'tall', coverSide: side }, 60);
    assert.equal(t.peekSide, side);
    assert.ok(side < 0 ? t.lean < 0 : t.lean > 0);
    assert.ok(near(Math.abs(t.lean), STANCE.peek.lean, 1e-2));
    assert.ok(near(t.eye, STANCE.crouch + STANCE.peek.rise * .3, 1e-2), 'tall cover lifts the head only a little');
    t = run(t, { crouch: true, aiming: false }, 60);
    assert.deepEqual([t.peekK, t.peekSide, t.lean], [0, 0, 0]);
  }
  // no peek while standing, no peek without cover, none while blocked-less standing
  assert.equal(run(T.stanceInit(), { aiming: true, cover: 'low' }, 60).peekK, 0);
  assert.equal(run(T.stanceInit(), { crouch: true, aiming: true, cover: null }, 60).peekK, 0);
  assert.equal(run(T.stanceInit(), { crouch: true, aiming: true, cover: 'low', blocked: true }, 60).peekK, 0);
});

test('stance helpers: exposure falls with peek; low / peeking / speed multiplier per mode', () => {
  let prev = 2;
  for (const k of [0, .25, .5, .75, 1]) { const e = T.stanceExposure({ peekK: k }); assert.ok(e < prev); prev = e; }
  assert.equal(T.stanceExposure({ peekK: 0 }), 1);
  assert.ok(near(T.stanceExposure({ peekK: 1 }), 1 - STANCE.peek.exposure));
  assert.ok(near(T.stanceExposure({ peekK: 9 }), 1 - STANCE.peek.exposure) && T.stanceExposure({ peekK: -1 }) === 1);
  const m = mode => ({ mode, peekK: 0 });
  assert.deepEqual(['stand', 'crouch', 'dive', 'prone'].map(k => T.stanceLow(m(k))), [false, true, true, true]);
  assert.deepEqual(['stand', 'crouch', 'dive', 'prone'].map(k => T.stanceSpeedMul(m(k))), [1, 1, 0, .15]);
  assert.ok(!T.stancePeeking({ peekK: .5 }) && T.stancePeeking({ peekK: .51 }));
});

// ---------- 5. rescue ----------
test('rescue: start needs range and an input; patching holds still for RESCUE.patch then saves once', () => {
  const r0 = T.rescueInit('Doc', 5);
  assert.deepEqual([r0.name, r0.state, r0.t0, r0.bleed, r0.progress], ['Doc', 'down', 5, RESCUE.bleed, 0]);
  assert.equal(T.rescueStep(r0, { dt: DT, dist: RESCUE.range + .1, start: true }).state, 'down');
  assert.equal(T.rescueStep(r0, { dt: DT, dist: 1, start: false }).state, 'down');
  assert.equal(T.rescueStep(r0, { dt: DT, dist: 1, start: true, blocked: true }).state, 'down');
  const st = T.rescueStep(r0, { dt: DT, dist: RESCUE.range, start: true });
  assert.deepEqual([st.state, st.event], ['patching', 'start']);
  let r = st, saved = 0, steps = 0;
  for (; steps < 400 && r.state === 'patching'; steps++) { r = T.rescueStep(r, { dt: DT, dist: 1 }); if (r.event === 'saved') saved++; }
  assert.equal(saved, 1);
  assert.equal(r.state, 'saved');
  assert.ok(Math.abs(steps * DT - RESCUE.patch) < 2 * DT, 'steps ' + steps);
  assert.equal(r.progress, 1);
  const again = T.rescueStep(r, { dt: DT, dist: 1, start: true });
  assert.deepEqual([again.state, again.event], ['saved', null]);
  assert.equal(r0.state, 'down', 'input not mutated');
});

test('rescue: moving, walking away or being blocked cancels patching but keeps progress', () => {
  const patching = (() => { let r = T.rescueStep(T.rescueInit('A'), { dt: DT, dist: 1, start: true }); for (let i = 0; i < 60; i++) r = T.rescueStep(r, { dt: DT, dist: 1 }); return r; })();
  assert.ok(patching.progress > .25 && patching.state === 'patching');
  for (const inp of [{ moving: true, dist: 1 }, { dist: RESCUE.cancel + .01 }, { blocked: true, dist: 1 }]) {
    const c = T.rescueStep(patching, { dt: DT, ...inp });
    assert.deepEqual([c.state, c.event, c.progress], ['down', 'cancel', patching.progress], JSON.stringify(inp));
  }
  assert.equal(T.rescueStep(patching, { dt: DT, dist: RESCUE.cancel }).state, 'patching', 'exactly at cancel distance holds');
  const resumed = T.rescueStep(T.rescueStep(patching, { dt: DT, dist: 9 }), { dt: DT, dist: 1, start: true });
  assert.equal(resumed.state, 'patching'); assert.equal(resumed.progress, patching.progress);
});

test('rescue: bleed drains full rate down, quarter rate patching; empty -> lost (terminal)', () => {
  const r0 = T.rescueInit('B');
  const d = T.rescueStep(r0, { dt: 2, dist: 99 }); assert.ok(near(d.bleed, RESCUE.bleed - 2));
  const p0 = T.rescueStep(r0, { dt: 0, dist: 1, start: true });
  const p = T.rescueStep(p0, { dt: 2, dist: 1 }); assert.ok(near(p.bleed, RESCUE.bleed - .5));
  const lost = T.rescueStep({ ...r0, bleed: .5 }, { dt: 1, dist: 99 });
  assert.deepEqual([lost.state, lost.event, lost.bleed], ['lost', 'lost', 0]);
  const patchLost = T.rescueStep({ ...p0, bleed: .1 }, { dt: 1, dist: 1 });
  assert.deepEqual([patchLost.state, patchLost.event], ['lost', 'lost']);
  const done = T.rescueStep(lost, { dt: 1, dist: 0, start: true });
  assert.deepEqual([done.state, done.event, done.bleed], ['lost', null, 0]);
  assert.equal(T.rescueStep({ ...p0, bleed: 100, progress: .999 }, { dt: 1, dist: 1 }).state, 'saved');
  // saved on the very tick bleed would hit 0 is still a save
  assert.equal(T.rescueStep({ ...p0, bleed: .01, progress: .999 }, { dt: 1, dist: 1 }).state, 'saved');
});

test('rescueUrgency rises 0..1 as bleed falls and is 0 once resolved', () => {
  let prev = -1;
  for (let b = RESCUE.bleed; b >= 0; b -= 1) { const u = T.rescueUrgency({ state: 'down', bleed: b }); assert.ok(u >= prev && u >= 0 && u <= 1); prev = u; }
  assert.equal(T.rescueUrgency({ state: 'down', bleed: RESCUE.bleed }), 0);
  assert.equal(T.rescueUrgency({ state: 'patching', bleed: 0 }), 1);
  assert.equal(T.rescueUrgency({ state: 'down', bleed: -5 }), 1);
  assert.equal(T.rescueUrgency({ state: 'down', bleed: 999 }), 0);
  assert.equal(T.rescueUrgency({ state: 'saved', bleed: 1 }), 0);
  assert.equal(T.rescueUrgency({ state: 'lost', bleed: 0 }), 0);
});

test('rescueTrigger respects active, max count, phase list, used phases and the gap', () => {
  const ok = { phase: 'wall', used: [], now: 100, lastAt: 0, active: false, count: 0 };
  assert.equal(T.rescueTrigger(ok), true);
  assert.equal(T.rescueTrigger({ phase: 'beach', now: 0 }), true, 'defaults: no history');
  assert.equal(T.rescueTrigger({ ...ok, active: true }), false);
  assert.equal(T.rescueTrigger({ ...ok, count: RESCUE.max }), false);
  assert.equal(T.rescueTrigger({ ...ok, count: RESCUE.max - 1 }), true);
  assert.equal(T.rescueTrigger({ ...ok, phase: 'bunker' }), false);
  assert.equal(T.rescueTrigger({ ...ok, phase: undefined }), false);
  assert.equal(T.rescueTrigger({ ...ok, used: ['wall'] }), false);
  assert.equal(T.rescueTrigger({ ...ok, used: ['beach'] }), true);
  for (const p of RESCUE.phases) assert.equal(T.rescueTrigger({ ...ok, phase: p }), true, p);
  assert.equal(T.rescueTrigger({ ...ok, now: RESCUE.gap - .01, lastAt: 0 }), false);
  assert.equal(T.rescueTrigger({ ...ok, now: RESCUE.gap, lastAt: 0 }), true);
});

test('rescuePick prefers ~14 m ahead over behind and respects minD/maxD', () => {
  const px = 0, pz = -100;
  const behind = { x: 0, z: pz + 14 }, ahead = { x: 0, z: pz - 14 };
  assert.equal(T.rescuePick([behind, ahead], px, pz), 1);
  assert.equal(T.rescuePick([ahead, behind], px, pz), 0);
  assert.equal(T.rescuePick([behind], px, pz), 0, 'a man behind still qualifies when alone');
  const closeAhead = { x: 0, z: pz - 12 }, farAhead = { x: 0, z: pz - 20 };
  assert.equal(T.rescuePick([farAhead, closeAhead], px, pz), 1, 'closer to 14 m wins');
  assert.equal(T.rescuePick([{ x: 0, z: pz - (RESCUE.minD - .1) }, { x: 0, z: pz - (RESCUE.maxD + .1) }], px, pz), -1);
  assert.equal(T.rescuePick([{ x: 0, z: pz - RESCUE.minD }], px, pz), 0);
  assert.equal(T.rescuePick([{ x: 0, z: pz - RESCUE.maxD }], px, pz), 0);
  assert.equal(T.rescuePick([], px, pz), -1);
  assert.equal(T.rescuePick(null, px, pz), -1);
  assert.equal(T.rescuePick([{ x: NaN, z: 0 }], px, pz), -1);
  assert.equal(T.rescuePick([{ x: 14, z: pz }, { x: 0, z: pz - 30 }], px, pz), 0, 'sideways at 14 m');
});

// ---------- 6. draw ascent ----------
test('drawLayout is deterministic and structurally valid for every gap', () => {
  for (const g of gaps) {
    const L = T.drawLayout(g, GUNS, base), L2 = T.drawLayout(g, GUNS, base);
    assert.deepEqual(L, L2, 'gap ' + g);
    assert.equal(L.gapX, g);
    assert.deepEqual([L.pts[0].x, L.pts[0].z], [g, DRAW.entryZ]);
    assert.equal(L.pts.length, 8); assert.equal(L.cum.length, 8);
    for (let i = 1; i < L.pts.length; i++) {
      assert.ok(L.pts[i].z < L.pts[i - 1].z, `z decreasing gap ${g} i ${i}`);
      assert.ok(L.pts[i].y >= L.pts[i - 1].y - 1e-9, `y non-decreasing gap ${g} i ${i}`);
      assert.ok(L.cum[i] > L.cum[i - 1]);
    }
    assert.ok(near(L.pts[7].y, L.top, 1e-9), `ends at top gap ${g}`);
    assert.ok(L.top >= T.bluffCrest(L.xc) - 1e-9, `top >= crest gap ${g}`);
    assert.ok(L.len === L.cum[7] && L.topU > 0 && L.topU < 1);
  }
});

test('drawLayout keeps the route and casemate >= 10 m from every gun and slopes gentle', () => {
  for (const g of gaps) {
    const L = T.drawLayout(g, GUNS, base);
    for (const p of L.pts) if (p.z < -215) for (const gx of GUNS) assert.ok(Math.abs(p.x - gx) >= 10, `path x ${p.x} near gun ${gx} (gap ${g})`);
    for (const gx of GUNS) assert.ok(Math.abs(L.casemate.x - gx) >= 10, `casemate near gun ${gx} (gap ${g})`);
    for (let i = 1; i < L.pts.length; i++) {
      const h = Math.hypot(L.pts[i].x - L.pts[i - 1].x, L.pts[i].z - L.pts[i - 1].z), slope = (L.pts[i].y - L.pts[i - 1].y) / h;
      assert.ok(slope <= .6 + 1e-9, `slope ${slope.toFixed(3)} gap ${g} seg ${i}`);
    }
  }
});

test('drawLayout nests, cover and casemate placement', () => {
  for (const g of gaps) {
    const L = T.drawLayout(g, GUNS, base);
    assert.equal(L.nests.length, 2);
    assert.deepEqual(L.nests.map(n => n.u), DRAW.nestU);
    assert.ok(L.nests[0].u < L.nests[1].u);
    assert.ok(L.nests[0].z > L.nests[1].z, 'first nest lower on the route (gap ' + g + ')');
    assert.equal(L.cover.length, DRAW.coverU.length);
    assert.ok(T.polyNearest(L.pts, L.cum, L.nests[0].x, L.nests[0].z).d < DRAW.halfW);
    const f = T.drawField(L, L.casemate.x, L.casemate.z);
    assert.ok(f.w > .9, `casemate on plateau gap ${g} w ${f.w}`);
    assert.equal(L.casemate.y, L.top);
  }
  // with no guns the route heads away from the nearer side and never shifts
  const L0 = T.drawLayout(100, [], base); assert.deepEqual([L0.s, L0.shift], [-1, 0]);
  assert.deepEqual([T.drawLayout(-100, [], base).s, T.drawLayout(-100, [], base).shift], [1, 0]);
});

test('drawLiftAt: zero at and seaward of the wall, never negative, tracks the floor on the path', () => {
  for (const g of [-300, -64, 0, 60, 250]) {
    const L = T.drawLayout(g, GUNS, base);
    for (const z of [-193.5, -190, -150, 0, 50]) for (let x = -500; x <= 500; x += 25) assert.equal(T.drawLiftAt(L, x, z, base(x, z)), 0, `x ${x} z ${z}`);
    for (let z = -194; z > -285; z -= 3) for (let x = L.xc - 40; x <= L.xc + 40; x += 4) assert.ok(T.drawLiftAt(L, x, z, base(x, z)) >= 0);
    for (const i of [2, 3, 4]) {
      const p = L.pts[i], lift = T.drawLiftAt(L, p.x, p.z, base(p.x, p.z));
      assert.ok(near(lift, Math.max(0, p.y - base(p.x, p.z)), 1e-6), `gap ${g} pt ${i}`);
    }
    // never lowers: lifted ground is at least the original, and an already-high base is untouched
    const p = L.pts[3]; assert.equal(T.drawLiftAt(L, p.x, p.z, 1e3), 0);
  }
  assert.equal(T.drawLiftAt(null, 0, -230, 0), 0);
});

test('drawConfine leaves legal points alone and pulls strays back to the path or plateau', () => {
  for (const g of [-300, -64, 0, 60, 250]) {
    const L = T.drawLayout(g, GUNS, base);
    for (const p of L.pts) { const c = T.drawConfine(L, p.x, p.z); assert.deepEqual(c, { x: p.x, z: p.z, inside: true }); }
    for (const z of [-200, -230, DRAW.cutZ + .01]) for (const dx of [-40, -10, 0, 25, 60]) assert.deepEqual(T.drawConfine(L, L.xc + dx, z), { x: L.xc + dx, z, inside: true }, 'open slope above cutZ');
    for (const i of [4, 5, 6, 7]) for (const dx of [-30, 30]) {
      const p = L.pts[i], x = p.x + dx, z = p.z, c = T.drawConfine(L, x, z);
      if (c.inside) { assert.equal(T.polyNearest(L.pts, L.cum, x, z).d <= DRAW.walk || Math.hypot((x - L.plateau.x) / L.plateau.rx, (z - L.plateau.z) / L.plateau.rz) <= .9, true); continue; }
      const d = T.polyNearest(L.pts, L.cum, c.x, c.z).d, e = Math.hypot((c.x - L.plateau.x) / L.plateau.rx, (c.z - L.plateau.z) / L.plateau.rz);
      assert.ok(d <= DRAW.walk + 1e-6 || e <= .9 + 1e-6, `gap ${g} pt ${i} dx ${dx}: d ${d} e ${e}`);
      assert.ok(Math.hypot(c.x - x, c.z - z) < Math.abs(dx), 'moved toward the route');
    }
    // a point 30 m off the path mid-cut is definitely pulled
    const q = L.pts[4], far = T.drawConfine(L, q.x + 30 * L.s, q.z);
    assert.ok(far.inside === false || T.polyNearest(L.pts, L.cum, q.x + 30 * L.s, q.z).d <= DRAW.walk, 'gap ' + g);
  }
  assert.deepEqual(T.drawConfine(null, 5, -300), { x: 5, z: -300, inside: true });
});

test('drawMinZ: slope limit away from the draw, plateau back wall on and near the path top', () => {
  for (const g of [-300, -64, 0, 60, 250]) {
    const L = T.drawLayout(g, GUNS, base);
    assert.equal(T.drawMinZ(L, g + 150 * (g > 0 ? -1 : 1), -200), DRAW.slopeMinZ);
    assert.equal(T.drawMinZ(L, L.xc + 90, L.bz), DRAW.slopeMinZ);
    const top = L.pts[6];
    assert.ok(T.drawMinZ(L, top.x, top.z) < -250);
    assert.ok(T.drawMinZ(L, L.pts[7].x, L.pts[7].z) < -250);
    assert.ok(near(T.drawMinZ(L, L.plateau.x, L.plateau.z), L.plateau.z - L.plateau.rz * .9));
  }
  assert.equal(T.drawMinZ(null, 0, 0), DRAW.slopeMinZ);
});

test('polyNearest finds closest point, arc fraction and segment', () => {
  const pts = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: -10 }], cum = [0, 10, 20];
  const a = T.polyNearest(pts, cum, 5, 3); assert.deepEqual([a.d, a.i, a.t, a.u, a.x, a.z], [3, 0, .5, .25, 5, 0]);
  const b = T.polyNearest(pts, cum, 12, -5); assert.ok(near(b.d, 2) && b.i === 1 && near(b.u, .75));
  const c = T.polyNearest(pts, cum, -4, 0); assert.ok(near(c.d, 4) && c.u === 0);
  assert.ok(near(T.polyNearest(pts, cum, 10, -30).u, 1));
});

// ---------- 7. casemate & objectives ----------
test('casemateArc classifies front, flank and behind', () => {
  const cm = { x: 50, z: -260 };
  const front = T.casemateArc(cm, 50, -240); assert.ok(front.front && !front.flank && !front.behind && near(front.dist, 20) && near(front.angle, 0));
  assert.ok(!T.casemateArc(cm, 50, -260 + 95).front, 'beyond 90 m is not in the field of fire');
  const flank = T.casemateArc(cm, 59, -260); assert.ok(flank.flank && !flank.front && !flank.behind && near(flank.angle, Math.PI / 2));
  assert.ok(T.casemateArc(cm, 41, -260).flank, 'either side');
  assert.ok(!T.casemateArc(cm, 70, -260).flank, 'too far out to be the flank');
  const behind = T.casemateArc(cm, 50, -268); assert.ok(behind.behind && !behind.front && near(behind.dist, 8));
  assert.ok(T.casemateArc(cm, 50, -240).angle < T.casemateArc(cm, 55, -240).angle);
});

test('arcReduce walks gap -> draw -> crest -> casemate -> done; ignores events out of order', () => {
  let s = T.arcInit();
  assert.deepEqual([s.step, s.nests.length], ['closed', 2]);
  for (const ev of [{ type: 'pass' }, { type: 'nest', i: 0 }, { type: 'overlook' }, { type: 'progress', u: .5 }]) s = T.arcReduce(s, ev);
  assert.equal(s.step, 'closed'); assert.deepEqual([s.passed, s.overlook, s.u, s.nests], [false, false, 0, [false, false]]);
  const seq = [[{ type: 'open' }, 'gap'], [{ type: 'pass' }, 'draw'], [{ type: 'nest', i: 0 }, 'draw'], [{ type: 'nest', i: 1 }, 'crest'], [{ type: 'overlook' }, 'casemate'], [{ type: 'casemate' }, 'done']];
  const steps = []; for (const [ev, want] of seq) { s = T.arcReduce(s, ev); steps.push(s.step); assert.equal(s.step, want, JSON.stringify(ev)); }
  assert.deepEqual(steps, ['gap', 'draw', 'draw', 'crest', 'casemate', 'done']);
  assert.ok(T.ARC_STEPS.includes('closed') && steps.every(k => T.ARC_STEPS.includes(k)));
  const before = s; T.arcReduce(before, { type: 'nest', i: 0 }); assert.deepEqual(before.nests, [true, true], 'reducer is pure');
  const r = T.arcReduce(s, { type: 'reset' }); assert.deepEqual(r, T.arcInit()); assert.equal(r.step, 'closed');
  assert.equal(T.arcReduce(T.arcInit(3), { type: 'reset' }).nests.length, 3);
});

test('arcReduce: nests may fall in any order, bad indices ignored, progress only rises, casemate event implies passage', () => {
  let s = T.arcReduce(T.arcReduce(T.arcInit(), { type: 'open' }), { type: 'pass' });
  s = T.arcReduce(s, { type: 'nest', i: 1 }); assert.deepEqual([s.step, s.nests], ['draw', [false, true]]);
  s = T.arcReduce(s, { type: 'nest', i: 7 }); s = T.arcReduce(s, { type: 'nest', i: -1 }); assert.deepEqual(s.nests, [false, true]);
  s = T.arcReduce(s, { type: 'nest', i: 0 }); assert.equal(s.step, 'crest');
  s = T.arcReduce(s, { type: 'progress', u: .6 }); s = T.arcReduce(s, { type: 'progress', u: .2 }); assert.equal(s.u, .6);
  assert.equal(T.arcReduce(s, { type: 'progress', u: 9 }).u, 1);
  assert.equal(T.arcReduce(T.arcReduce(T.arcInit(), { type: 'open' }), { type: 'casemate' }).step, 'done');
  assert.equal(T.arcReduce(T.arcInit(), { type: 'casemate' }).step, 'closed', 'casemate before open ignored');
  assert.equal(T.arcReduce(s, { type: 'mystery' }).step, s.step);
});

test('arcAssaultStage: null closed, 2 once open, 3 once through the gap', () => {
  let s = T.arcInit();
  assert.equal(T.arcAssaultStage(s), null);
  s = T.arcReduce(s, { type: 'open' }); assert.equal(T.arcAssaultStage(s), 2);
  s = T.arcReduce(s, { type: 'pass' }); assert.equal(T.arcAssaultStage(s), 3);
  assert.equal(T.arcAssaultStage(T.arcReduce(T.arcReduce(T.arcInit(), { type: 'open' }), { type: 'casemate' })), 3);
});

test('arcObjective gives text for every active step and names the next uncleared nest', () => {
  let s = T.arcInit();
  assert.deepEqual(T.arcObjective(s), { key: 'closed', mission: '', text: '' });
  const seen = [];
  for (const ev of [{ type: 'open' }, { type: 'pass' }, { type: 'nest', i: 0 }, { type: 'nest', i: 1 }, { type: 'overlook' }, { type: 'casemate' }]) {
    s = T.arcReduce(s, ev);
    const o = T.arcObjective(s);
    assert.ok(o.mission.length > 0 && o.text.length > 0 && o.key.length > 0, s.step);
    seen.push(o.key);
    if (s.step === 'draw') assert.equal(o.key, 'nest' + s.nests.findIndex(c => !c));
  }
  assert.deepEqual(seen, ['gap', 'nest0', 'nest1', 'crest', 'casemate', 'done']);
  let t = T.arcReduce(T.arcReduce(T.arcInit(), { type: 'open' }), { type: 'pass' });
  assert.match(T.arcObjective(t).text, /1 of 2/);
  t = T.arcReduce(t, { type: 'nest', i: 1 }); assert.equal(T.arcObjective(t).key, 'nest0', 'still the uncleared one');
  t = T.arcReduce(t, { type: 'nest', i: 0 }); t = T.arcReduce(t, { type: 'reset' });
  assert.equal(T.arcObjective(t).key, 'closed');
});

test('nests: three rounds kill, hp floors at 0, overrun only inside range and never a dead nest', () => {
  assert.equal(NEST.hp, 3);
  let n = { x: 10, z: -250, hp: NEST.hp, dead: false };
  n = T.nestHit(n); assert.deepEqual([n.hp, n.dead], [2, false]);
  n = T.nestHit(n); assert.deepEqual([n.hp, n.dead], [1, false]);
  n = T.nestHit(n); assert.deepEqual([n.hp, n.dead], [0, true]);
  n = T.nestHit(n); assert.deepEqual([n.hp, n.dead], [0, true]);
  assert.deepEqual(T.nestHit({ hp: 3, dead: false }, 3), { hp: 0, dead: true }, 'a grenade-sized hit');
  assert.equal(T.nestHit({ hp: 1, dead: true }, 0).dead, true, 'dead stays dead');
  const live = { x: 10, z: -250, hp: 3, dead: false };
  assert.equal(T.nestOverrun(live, 10, -250), true);
  assert.equal(T.nestOverrun(live, 10 + NEST.overrun, -250), true);
  assert.equal(T.nestOverrun(live, 10 + NEST.overrun + .1, -250), false);
  assert.equal(T.nestOverrun(live, 10, -250 + NEST.overrun + .1), false);
  assert.equal(T.nestOverrun({ ...live, dead: true }, 10, -250), false);
  assert.equal(T.nestOverrun(n, 10, -250), false);
});

test('a live nest the player has climbed past at close range is flanked; far or dead nests are not', () => {
  const n = { x: 0, z: 0, u: .36, hp: 3, dead: false };
  assert.equal(T.nestFlanked(n, .3, 2, 2), false, 'still below it on the route');
  assert.equal(T.nestFlanked(n, .36 + T.NEST.flankU + .01, 3, -6), true);
  assert.equal(T.nestFlanked(n, .9, 40, 0), false, 'too far away');
  assert.equal(T.nestFlanked({ ...n, dead: true }, .9, 1, 1), false);
});

test('sustained prone, crawl, brace, peek, crouch and sprint exits', () => {
  const flat = run(T.stanceInit(), {prone:true}, 240);
  assert.equal(flat.mode, 'prone'); assert.ok(near(flat.eye,.46));
  assert.equal(T.stanceSpreadMul(flat), .5);
  const crawl = run(flat, {prone:true,moving:true,aiming:true,cover:'low'}, 90);
  assert.equal(crawl.mode,'crawl'); assert.equal(crawl.peekK,0);
  assert.ok(T.stanceSpeedMul(crawl)*2.1 < 1.05 && T.stanceSpeedMul(crawl)*2.1 > .85);
  assert.ok(T.stancePitchLimits(crawl).min > -.6);
  const peek = run(crawl,{prone:true,aiming:true,cover:'low'},120);
  assert.ok(near(peek.eye,.82)); assert.ok(near(T.stanceSilhouette(peek)[1],.82));
  assert.equal(run(flat,{crouch:true},1).mode,'crouch');
  assert.equal(run(flat,{sprint:true},1).mode,'stand');
});

test('holding down through dive stays flat; deep wash interrupts and prevents crawl',()=>{
  const dive = run(T.stanceInit(),{sprint:true,crouch:true,moving:true,stamina:100},1);
  const flat = run(dive,{prone:true,waterDepth:.30},180);
  assert.equal(flat.mode,'prone');
  for(const s of [flat,dive,T.stanceInit()]) for(const wet of [{waterDepth:.31},{dunk:.01}]) {
    const wetStep=run(s,{prone:true,moving:true,...wet},1);
    assert.ok(wetStep.waterForced); assert.equal(wetStep.mode,'crouch');
  }
});

test('prone rescue finishes stationary, crawl cancels, throws lose range',()=>{
  const input={dist:1,dt:1,start:true,stance:{mode:'prone'}};
  const r=T.rescueStep(T.rescueInit('Able'),input);
  assert.equal(T.rescueStep(r,{...input,dt:4}).state,'saved');
  assert.equal(T.rescueStep(r,{...input,stance:{mode:'crawl'}}).event,'cancel');
  assert.ok(near(T.grenadeRange('prone'),12*.65));
  assert.ok(near(T.smokeLanding(0,0,0,0,'crawl').d,T.smokeLanding(0,0,0,0).d*.65));
});

const gun={x:0,y:11.15,z:-120}, log={x:0,z:-.5,h:.4,type:'log',halfL:2,halfD:.2};
test('grazing cover matches HUD across silhouettes, elevation and material',()=>{
  const score=(stance,p=log,g=gun)=>{
    const target={x:0,z:0,stance}, env={props:[p],shooter:g};
    const shield=T.obstacleShield(g,target,p);
    assert.equal(T.directionalCover(target,env).protection,shield);
    assert.equal(T.rayCoverShield(g,target,env),shield); return shield;
  };
  assert.equal(score('stand'),0); assert.ok(score('crouch')<.15);
  assert.ok(score('crawl')>.85 && score('prone')>.9 && score('pronePeek')<.5);
  assert.equal(score('prone',{...log,x:3}),0);
  assert.equal(score('prone',{...log,y:-1}),0);
  assert.equal(score('prone',{...log,z:-6}),0);
  const bags={...log,h:.88,type:'sandbag'};
  assert.ok(score('stand',bags)>.2 && score('stand',bags)<.5);
  assert.ok(score('crouch',bags)>.6); assert.equal(score('prone',bags),1);
  for(const mode of ['stand','crouch','crawl','prone']) assert.equal(score(mode,{...log,h:2,type:'steel'}),1);
});

test('wall gap, shingle, live crater rim, muzzle clearance and blast',()=>{
  const shield=(z,env)=>T.rayCoverShield({...gun,z:-230},{x:0,z,stance:'prone'},env);
  assert.equal(shield(-186.5),1); assert.equal(shield(-186.5,{gapOpen:true}),0);
  assert.ok(shield(-182)>.85);
  const crater={cx:0,cz:0,cr:2,g:{visible:true}};
  assert.ok(shield(0,{craters:[crater]})>.85); crater.g.visible=false;
  assert.equal(shield(0,{craters:[crater]}),0);
  const shot=y=>T.muzzleCoverHit(0,y,0,0,0,-1,{props:[log]});
  assert.equal(shot(.32).type,'log'); assert.equal(shot(.8),null);
  const blast=T.blastDamageScale({dist:3,stance:'crawl',shield:.9});
  assert.ok(blast.scale<.25 && !blast.knockdown);
});

test('angled rays clip the ends of rotated cover, not its bounding circle',()=>{
  const target={x:0,z:0,stance:'prone'};
  const beam={...log,rot:Math.PI/4,x:1,z:-2};
  assert.ok(T.obstacleShield(gun,target,beam)>.8);
  assert.equal(T.obstacleShield(gun,target,{...beam,x:2}),0);
  assert.equal(T.obstacleShield(gun,target,{...beam,z:2}),0);
  const crate={...log,type:'crate',h:.85};
  assert.equal(T.obstacleShield(gun,target,crate),1);
  assert.ok(T.obstacleShield(gun,{...target,stance:'stand'},crate)<.4);
});
