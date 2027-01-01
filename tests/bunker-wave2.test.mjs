import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('const BUNKER_FX_QUALITY=');
const b = html.indexOf('const BUNKER_FX={');
assert.ok(a >= 0 && b > a, 'wave 2 pure helper block present');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(a, b) + ';this.h={BUNKER_FX_QUALITY,bunkerFxQuality,BFX_LINES,bfxBeltSize,bfxSafeWindow,bfxStatus,bfxSegDist,bfxNearMiss,bfxNearMissHit,bfxSuppressDecay,bfxMuffle,bfxCutoff,bfxBreathInterval,bfxPickCall,bfxWaveDelay,bfxBangaloreStage,bfxDebrisSpec}', ctx);
const h = ctx.h;

test('quality tiers scale tracer and particle density monotonically; unknown -> balanced', () => {
  const tiers = ['low', 'balanced', 'sharp', 'ultra'];
  for (const k of ['tracerCap', 'dust', 'blastDebris', 'blastSmoke', 'squad', 'dustPerRound'])
    for (let i = 1; i < tiers.length; i++) assert.ok(h.BUNKER_FX_QUALITY[tiers[i]][k] >= h.BUNKER_FX_QUALITY[tiers[i - 1]][k], k + ' ' + tiers[i]);
  assert.ok(h.BUNKER_FX_QUALITY.low.tracerEvery > h.BUNKER_FX_QUALITY.ultra.tracerEvery);
  assert.equal(h.bunkerFxQuality('nonsense'), h.BUNKER_FX_QUALITY.balanced);
  assert.ok(h.BUNKER_FX_QUALITY.ultra.tracerCap <= 36 && h.BUNKER_FX_QUALITY.ultra.dust <= 120 && h.BUNKER_FX_QUALITY.ultra.blastDebris <= 80);
});

test('belts are short enough to force reload pauses; safe window tracks reload/silence', () => {
  for (let r = 0; r <= 1; r += .05) { const n = h.bfxBeltSize(r); assert.ok(n >= 30 && n <= 57); }
  assert.ok(h.bfxSafeWindow({ state: 'reload' }));
  assert.ok(h.bfxSafeWindow({ dead: true }));
  assert.ok(!h.bfxSafeWindow({ state: 'burst' }));
  assert.ok(!h.bfxSafeWindow(null));
  assert.equal(h.bfxStatus({ state: 'burst' }), 'burst');
  assert.equal(h.bfxStatus({ state: 'reload' }), 'reload');
  assert.equal(h.bfxStatus({ dead: true }), 'silent');
});

test('near-miss: closest approach of a bullet path drives a smooth 0..1 level', () => {
  const r = h.bfxSegDist(0, 1, 0, 0, 1, -100, .5, 1.7, -50);
  assert.ok(Math.abs(r.d - Math.hypot(.5, .7)) < 1e-9 && Math.abs(r.t - .5) < 1e-9);
  assert.equal(h.bfxNearMiss(.3), 1);
  assert.equal(h.bfxNearMiss(5), 0);
  let prev = 1; for (let d = .6; d <= 3.5; d += .1) { const v = h.bfxNearMiss(d); assert.ok(v <= prev + 1e-9); prev = v; }
  assert.equal(h.bfxNearMiss(NaN), 0);
});

test('suppression rises on exposed near misses, eases far faster behind cover', () => {
  let s = h.bfxNearMissHit({ vig: 0, breath: 0, snap: 0 }, 1);
  assert.ok(s.vig >= .85 && s.breath > .35 && s.snap === 1);
  assert.deepEqual(h.bfxNearMissHit({ vig: .2, breath: .2, snap: 0 }, 0), { vig: .2, breath: .2, snap: 0 });
  let open = { ...s }, cover = { ...s };
  for (let i = 0; i < 8; i++) { open = h.bfxSuppressDecay(open, .1, false); cover = h.bfxSuppressDecay(cover, .1, true); }
  assert.ok(cover.vig < open.vig && cover.breath < open.breath);
  for (let i = 0; i < 200; i++) cover = h.bfxSuppressDecay(cover, .1, true);
  assert.equal(cover.vig, 0); assert.equal(cover.breath, 0);
  const full = h.bfxNearMissHit({ vig: .95, breath: .95, snap: 0 }, 1); assert.ok(full.vig <= 1 && full.breath <= 1);
});

test('audio: muffle lowers the low-pass cutoff; breathing speeds up with breath', () => {
  assert.equal(h.bfxCutoff(0), 20000);
  assert.ok(h.bfxCutoff(1) < 2500 && h.bfxCutoff(1) >= 1500);
  assert.ok(h.bfxCutoff(.5) < h.bfxCutoff(.2));
  assert.equal(h.bfxMuffle({ vig: 0, breath: 0 }), 0);
  assert.ok(h.bfxMuffle({ vig: 1, breath: 1 }) <= 1 && h.bfxMuffle({ vig: .8, breath: .5 }) > 0);
  assert.ok(h.bfxBreathInterval(1) < h.bfxBreathInterval(0));
});

test('squad callouts: priority, cooldown and wording', () => {
  assert.equal(h.BFX_LINES.move, 'Move up!'); assert.equal(h.BFX_LINES.low, 'Keep low!');
  assert.equal(h.BFX_LINES.reload, 'Bunker reloading!'); assert.equal(h.BFX_LINES.wire, 'Bangalore on the wire!');
  assert.equal(h.BFX_LINES.fire, 'Fire in the hole!');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 9, burst: true }), null, 'cooldown holds routine lines');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 9, fire: true }), 'fire', 'fire-in-the-hole ignores cooldown');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 0, burst: true, reload: true, go: true, wire: true }), 'wire');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 0, burst: true, reload: true }), 'reload');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 0, burst: true, go: true }), 'move');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 0, burst: true }), 'low');
  assert.equal(h.bfxPickCall({ now: 10, lastAt: 0 }), null);
});

test('reload push: men leave in a staggered wave', () => {
  const d = [0, 1, 2, 3, 4].map(i => h.bfxWaveDelay(i, 5));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] > d[i - 1] - .3);
  assert.ok(d[4] - d[0] > 1 && d[4] < 2.2);
  assert.ok(h.bfxWaveDelay(0, 1) >= 0);
});

test('Bangalore sequence: approach -> place -> arm -> call -> blast, monotonic', () => {
  assert.equal(h.bfxBangaloreStage(0).stage, 'approach');
  assert.equal(h.bfxBangaloreStage(.2).stage, 'place'); assert.ok(h.bfxBangaloreStage(.2).carried);
  assert.equal(h.bfxBangaloreStage(.5).stage, 'arm'); assert.ok(h.bfxBangaloreStage(.5).placed && h.bfxBangaloreStage(.5).fuse && !h.bfxBangaloreStage(.5).called);
  assert.equal(h.bfxBangaloreStage(.9).stage, 'fire'); assert.ok(h.bfxBangaloreStage(.9).called);
  assert.equal(h.bfxBangaloreStage(1).stage, 'blast');
  assert.equal(h.bfxBangaloreStage(-5).stage, 'approach'); assert.equal(h.bfxBangaloreStage(9).stage, 'blast');
  const order = ['approach', 'place', 'arm', 'fire', 'blast']; let last = 0;
  for (let b = 0; b <= 1; b += .01) { const i = order.indexOf(h.bfxBangaloreStage(b).stage); assert.ok(i >= last); last = i; }
});

test('blast debris launches up and outward with wire pieces mixed in', () => {
  let wire = 0; for (let i = 0; i < 40; i++) { const s = h.bfxDebrisSpec(i, 40); assert.ok(s.vy > 5); if (s.wire) wire++; }
  assert.ok(wire > 5 && wire < 25);
});

test('index.html wires wave 2 in after buildV35 populates guns, removes canvas CSS blur thrash, and keeps WebGL fallback', () => {
  const buildAt = html.indexOf('buildV35();'), initAt = html.indexOf('BUNKER_FX.init()');
  assert.ok(buildAt >= 0 && initAt > buildAt, 'BUNKER_FX.init() runs after buildV35() populates guns');
  assert.match(html, /BUNKER_FX\.blast\(A\.gapX,SEAWALL\.wireZ\)/);
  assert.doesNotMatch(html, /blur\(\$\{blur\.toFixed/, 'no full-canvas CSS filter blur thrashing');
  assert.match(html, /showWebGLFallback\(err\);return\}/);
  assert.ok(html.indexOf('showWebGLFallback(err);return}') < html.indexOf('BUNKER_FX.init()'));
});

