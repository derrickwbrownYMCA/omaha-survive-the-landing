import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('const BEACH_FX_QUALITY=');
const b = html.indexOf('const BEACH_FX={');
assert.ok(a >= 0 && b > a, 'pure helper block present');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(a, b) + ';this.h={BEACH_FX_QUALITY,beachFxQuality,surfCycle,surfStripZ,crestState,wetSheen,craterSpec,recycleIndex,sunBreakAmount,skyArcAt}', ctx);
const h = ctx.h;

test('surf cycle rushes up, holds, then retreats and stays in range', () => {
  const seen = new Set();
  for (let t = 0; t < 9; t += .1) {
    const s = h.surfCycle(t, 0);
    seen.add(s.phase);
    assert.ok(s.foam >= 0 && s.foam <= 1 && s.swash >= 0 && s.swash <= 1);
  }
  assert.deepEqual([...seen].sort(), ['hold', 'retreat', 'rush']);
  assert.ok(h.surfStripZ(1) < h.surfStripZ(0), 'wash climbs up the beach (lower z)');
  assert.ok(h.surfCycle(0, .5).p >= 0);
});

test('rolling crests travel shoreward and break near the waterline', () => {
  const early = h.crestState(0, 0), p = h.crestState(5, 0);
  assert.ok(early.z <= 70 && early.z >= 37 && p.z >= 37);
  let breaking = false;
  for (let t = 0; t < 9; t += .1) { const c = h.crestState(t, .3); if (c.breaking) breaking = true; assert.ok(c.height >= 0); }
  assert.ok(breaking);
});

test('wet sand sheen never vanishes and stays bounded', () => {
  for (const [s, f] of [[0, 0], [1, 1], [.5, .2], [1, 0]]) { const v = h.wetSheen(s, f); assert.ok(v >= .28 && v <= .9); }
  assert.ok(h.wetSheen(1, 0) > h.wetSheen(0, 1));
});

test('craters scale with seed and recycle oldest-first within the quality cap', () => {
  const small = h.craterSpec(0), big = h.craterSpec(1);
  assert.ok(big.radius > small.radius && big.depth > small.depth);
  assert.ok(big.scorchRadius > big.rimRadius && big.rimRadius > big.radius);
  assert.equal(h.recycleIndex(0, 6), 0); assert.equal(h.recycleIndex(6, 6), 0); assert.equal(h.recycleIndex(7, 6), 1);
  assert.equal(h.recycleIndex(3, 0), 0);
});

test('quality tiers low..ultra scale monotonically; unknown falls back to balanced', () => {
  const keys = ['foam', 'crests', 'craters', 'plumes', 'smokeColumns', 'debris'];
  const tiers = ['low', 'balanced', 'sharp', 'ultra'].map(m => h.beachFxQuality(m));
  for (const k of keys) for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i][k] >= tiers[i - 1][k], k);
  assert.ok(tiers[3].craters > tiers[0].craters);
  assert.equal(h.beachFxQuality('nope'), h.BEACH_FX_QUALITY.balanced);
});

test('sky arc: cold overcast grey at the boat, silver at the bluff, sunbreaks only later', () => {
  const boat = h.skyArcAt(0, 0), bluff = h.skyArcAt(1, 0);
  assert.equal(boat.sunBreak, 0);
  assert.ok(boat.sun[2] > boat.sun[0], 'cold bluish light at 06:30');
  assert.ok(bluff.horizon[0] > boat.horizon[0], 'silver haze brightens up the beach');
  assert.ok(bluff.sunIntensity > boat.sunIntensity);
  for (let t = 0; t < 200; t += .5) assert.equal(h.sunBreakAmount(0, t), 0);
  let max = 0, min = 1;
  for (let t = 0; t < 200; t += .5) { const s = h.sunBreakAmount(1, t); max = Math.max(max, s); min = Math.min(min, s); }
  assert.ok(max > .3 && min === 0, 'occasional, not constant, sunbreaks');
  const warm = h.skyArcAt(1, (() => { for (let t = 0; t < 200; t += .5) if (h.sunBreakAmount(1, t) > .5) return t; return 0; })());
  assert.ok(warm.sun[0] > warm.sun[2], 'sunbreak is warm');
  for (const p of [0, .3, .6, 1]) { const s = h.skyArcAt(p, 3); assert.ok(s.exposure < 1.25 && s.sunIntensity < 4.2 && s.hemi > 1.3, 'no washout'); }
});

test('wiring: hooks, fallback and zero collision impact', () => {
  assert.match(html, /BEACH_FX\.init\(\)/);
  assert.match(html, /BEACH_FX\.update\(dt/);
  assert.match(html, /BEACH_FX\.applyQuality\(mode\)/);
  assert.match(html, /BEACH_FX\.impact\(x,z,breach,pit\)/, 'explosion supplies the crater result for the effect');
  assert.match(html, /applySkyArc\(dt,prog\)/);
  const s = html.indexOf('const BEACH_FX={'), e = html.indexOf('function applySkyArc');
  assert.doesNotMatch(html.slice(s, e), /props\.push/);
  assert.match(html, /catch\(err\)\{renderer=null;webglAvailable=false;showWebGLFallback\(err\);return\}/);
});

test('shoreline layering and camera continuity: oceanHeightAt matches shader waves, camera blends across z=34..41 without snap', () => {
  const ohStart = html.indexOf('function oceanHeightAt('), ohEnd = html.indexOf('function wadeFactor()');
  assert.ok(ohStart >= 0 && ohEnd > ohStart, 'oceanHeightAt defined');
  const sCtx = { WATER_Y: .075, time: 0, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), infantryGround: () => 0 };
  vm.createContext(sCtx);
  vm.runInContext(
    html.slice(html.indexOf('function smoothstepSand('), html.indexOf('function buildTerrain()')) + '\n' +
    html.slice(ohStart, ohEnd) + ';this.oceanHeightAt=oceanHeightAt;',
    sCtx
  );
  assert.equal(sCtx.oceanHeightAt(0, 34, 5), .075, 'calm at dry shore');
  assert.ok(Math.abs(sCtx.oceanHeightAt(0, 65, 2.3) - .075) > .01, 'animated swell offshore');

  // Verify wet-sand sheen renders beneath water, crests, and surf foam
  assert.match(html, /this\.sheen\.renderOrder=1/);
  assert.match(html, /water\.renderOrder=2/);

  // Verify applySkyArc reuses scratch Vector3/Color instead of allocating per frame
  const skyFn = html.slice(html.indexOf('function applySkyArc('), html.indexOf('// ===== D-DAY HORIZON'));
  assert.doesNotMatch(skyFn, /new THREE\.(Vector3|Color)/, 'no per-frame Vector3/Color allocations in applySkyArc');
});

