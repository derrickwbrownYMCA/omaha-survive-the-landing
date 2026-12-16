// Beach freeze regression check: a scripted run (surf -> open beach -> smoke -> dive -> shots -> rescue -> wire
// blow -> Draw Ascent) that asserts the *structural* causes of the hitches stay fixed, rather than wall-clock
// timings that vary by machine: no shader-program churn, a constant point-light count, a tiny shadow-caster set,
// no geometry/texture growth from bursts, and every audio chain released. Frame-time percentiles, draw calls and
// renderer.info counts are written to OUTPUT/perf.json (informational) for the quality tiers in TIERS.
// GAME_URL (ending in /), OUTPUT; optional OFFLINE_THREE, CHROMIUM, TIERS (default "low,balanced").
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { GAME_URL, OUTPUT, OFFLINE_THREE, CHROMIUM, TIERS = 'low,balanced' } = process.env;
assert(GAME_URL && OUTPUT, 'GAME_URL and OUTPUT are required');
await mkdir(OUTPUT, { recursive: true });
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(1); };
const report = [];
for (const quality of TIERS.split(',')) {
  const browser = await chromium.launch({ executablePath: CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (OFFLINE_THREE) await page.route('https://cdn.jsdelivr.net/npm/three@0.165.0/**', r => r.fulfill({ path: join(OFFLINE_THREE, new URL(r.request().url()).pathname.split('three@0.165.0/')[1]), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await page.addInitScript(q => { localStorage.setItem('omahaMute', 'true'); localStorage.setItem('omahaQuality', q); localStorage.setItem('omahaAuto', 'false'); }, quality);
  await page.goto(GAME_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__omaha?.modelInfo?.loaded);
  const r = await page.evaluate(() => {
    let seed = 19440606; const realRandom = Math.random; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const o = __omaha, scene = o.soldiers[0].g.parent;
    let R = null, gl = null; const prev = scene.onBeforeRender;
    scene.onBeforeRender = function (r, ...a) { R = r; gl = r.getContext(); return prev.call(this, r, ...a); };
    document.getElementById('instantDrop').click();
    o.step(155, 1 / 30);
    const lights = () => { let n = 0; scene.traverseVisible(x => { if (x.isPointLight) n++; }); return n; };
    const casters = () => { let n = 0; scene.traverse(x => { if (x.isMesh && x.castShadow) n++; }); return n; };
    const start = { programs: R.info.programs.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures, lights: lights() };
    const ms = [], calls = [], lightCounts = new Set([start.lights]); let progDrops = 0, progGrowth = 0, prog = start.programs, maxGeo = start.geometries, maxTex = start.textures, geoDrops = 0, texDrops = 0, lastGeo = start.geometries, lastTex = start.textures;
    const watch = () => { const g = R.info.memory.geometries, t = R.info.memory.textures; if (g < lastGeo) geoDrops += lastGeo - g; if (t < lastTex) texDrops += lastTex - t; lastGeo = g; lastTex = t; };
    for (let f = 0; f < 240; f++) {
      o.keys.KeyW = true; o.keys.ShiftLeft = (f % 80) < 60;
      if (f === 35) { o.player.x = 0; o.player.z = 22; }
      if (f === 45) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
      if (f === 80) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
      if (f === 86) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }));
      if (f === 102) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }));
      if (f === 105) { o.setAim(true); o.fire(); }
      if (f === 115) o.setAim(false);
      if (f === 125) o.view('third');
      if (f === 145) o.fire();
      if (f === 160) o.view('first');
      if (f === 170 && !o.arc.rs) o.arc.startRescue('beach');
      if (f === 185) { o.player.x = 40; o.player.z = -184.5; }
      if (f === 200 && o.assault.stage === 1) o.assault.bang = 0.999;
      if (o.assault.stage >= 2 && o.arc.L) { const n = o.tactics.polyNearest(o.arc.L.pts, o.arc.L.cum, o.player.x, o.player.z); const t = o.tactics.drawAt(o.arc.L, Math.min(1, n.u + 8 / o.arc.L.len)); o.aimAt(t.x, o.cam.y, t.z); }
      if (f === 215) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
      if (o.player.health < 65) o.player.health = 100;
      const t0 = performance.now(); o.step(1, 1 / 30); gl.finish(); ms.push(performance.now() - t0);
      calls.push(o.renderInfo.calls);
      const p = R.info.programs.length; if (p < prog) progDrops += prog - p; if (p > prog) progGrowth += p - prog; prog = p;
      watch(); lightCounts.add(lights()); maxGeo = Math.max(maxGeo, R.info.memory.geometries); maxTex = Math.max(maxTex, R.info.memory.textures);
    }
    // Steady state: a further 4 s of open-beach combat (shells, tracers, smoke) must not add or dispose anything.
    o.player.x = 0; o.player.z = -30; 
    const steady0 = { geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs.length };
    for (let f = 0; f < 120; f++) { if (o.player.health < 65) o.player.health = 100; o.step(1, 1 / 30); watch(); lightCounts.add(lights()); const p = R.info.programs.length; if (p < prog) progDrops += prog - p; if (p > prog) progGrowth += p - prog; prog = p; }
    gl.finish();
    const steady = { geoDrops, texDrops, geometries: R.info.memory.geometries - steady0.geometries, textures: R.info.memory.textures - steady0.textures };
    Math.random = realRandom;
    return { steady, ms, calls, start, end: { programs: R.info.programs.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures }, progDrops, progGrowth, maxGeo, maxTex, lightCounts: [...lightCounts], casters: casters(), breached: o.assault.stage >= 2 };
  });
  await page.evaluate(() => document.getElementById('pause').click()).catch(() => {});
  const entry = { quality, frames: r.ms.length, p50: pct(r.ms, .5), p95: pct(r.ms, .95), p99: pct(r.ms, .99), max: +Math.max(...r.ms).toFixed(1), over100: r.ms.filter(x => x > 100).length,
    avgCalls: Math.round(r.calls.reduce((a, b) => a + b, 0) / r.calls.length), start: r.start, end: r.end, steadyStateDelta: r.steady, maxGeometries: r.maxGeo, maxTextures: r.maxTex,
    programsDropped: r.progDrops, programsAdded: r.progGrowth, pointLightCounts: r.lightCounts, shadowCasters: r.casters, errors };
  console.log(JSON.stringify(entry));
  report.push(entry);
  assert.equal(errors.length, 0, `page errors: ${errors.join(' | ')}`);
  assert.ok(r.breached, 'the scripted run reached the Draw Ascent');
  assert.equal(r.progDrops, 0, 'no shader program is ever disposed mid-run (that is a recompile when it returns)');
  assert.equal(r.progGrowth, 0, 'no shader program is compiled after the beach is loaded');
  assert.deepEqual(r.lightCounts.length, 1, `point-light count must never change (saw ${r.lightCounts})`);
  assert.ok(r.casters <= 40, `shadow casters ${r.casters} (was ~1070 before the fix)`);
  // Pooled shells/tracers upload lazily on first use (<= pool size) but are never disposed and re-created.
  assert.equal(r.steady.geoDrops, 0, 'no geometry is disposed mid-run (bursts reuse pooled meshes)');
  assert.equal(r.steady.texDrops, 0, 'no texture is disposed mid-run');
  assert.ok(r.steady.geometries <= 70 && r.steady.textures <= 12, `steady-state growth ${r.steady.geometries} geometries / ${r.steady.textures} textures exceeds pool sizes`);
  await browser.close().catch(() => {});
}
await writeFile(join(OUTPUT, 'perf.json'), JSON.stringify(report, null, 2));
process.exit(0);
