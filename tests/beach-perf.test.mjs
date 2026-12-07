// Regression guards for the "game freezes on the beach" fixes. Static where the behaviour lives inside the
// single module script, behavioural where a pure helper can be lifted out and run against the real three.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import * as THREE from 'three';

const html = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');
const slice = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, `${from} ... ${to}`); return html.slice(a, b); };

test('box() and cyl() no longer cast shadows unless a caller opts in', () => {
  const a = html.indexOf('function box('), b = html.indexOf('function ', html.indexOf('function cyl(') + 12);
  const src = html.slice(a, b);
  assert.match(src, /function box\([^)]*shadow=false\)/);
  assert.match(src, /function cyl\([^)]*shadow=false\)/);
  assert.doesNotMatch(src, /castShadow=true/);
  // Behavioural: run the real helpers in a stub scene.
  const ctx = { THREE, scene: new THREE.Scene() };
  vm.createContext(ctx);
  vm.runInContext(src + ';this.b=box;this.c=cyl', ctx);
  const m = new THREE.MeshBasicMaterial();
  assert.equal(ctx.b(1, 1, 1, m, 0, 0, 0).castShadow, false);
  assert.equal(ctx.b(1, 1, 1, m, 0, 0, 0, ctx.scene, true).castShadow, true);
  assert.equal(ctx.c(1, 1, 1, m, 0, 0, 0).castShadow, false);
  assert.equal(ctx.c(1, 1, 1, m, 0, 0, 0, ctx.scene, true).castShadow, true);
});

test('the scenery keeps a small, deliberate set of shadow casters', () => {
  // Hundreds of sandbags, hedgehogs, posts and wire used to cast into the sun shadow map. Only the big
  // silhouettes (bunker bodies, casemate walls) should opt in.
  const optIns = html.match(/,true\)/g) || [];
  assert.ok(html.includes('castShadow=false'), 'obstacle()/fallback meshes explicitly opt out');
  assert.doesNotMatch(slice('function obstacle(', '\nfunction '), /castShadow=true/);
  const casters = (html.match(/castShadow\s*=\s*true/g) || []).length;
  assert.ok(casters <= 3, `unexpected castShadow=true count ${casters}`);
  assert.ok(optIns.length >= 1);
});

test('explosions and tracers are pooled: no per-burst allocation, disposal or light add/remove', () => {
  const pool = slice('explosionPool.length', '\n');
  assert.ok(pool.length > 0);
  const build = slice('Pooled explosion visuals', 'function ');
  assert.match(build, /i<8/, 'eight reusable explosion slots');
  assert.match(build, /i<3\?new THREE\.PointLight\(0xffa448,0,32\):null/, 'three lights exist up-front at zero intensity');
  const proj = slice('function projectile(dt)', '\nfunction ');
  assert.doesNotMatch(proj, /new THREE\.Line\(/, 'tracers reuse pooled lines');
  assert.doesNotMatch(proj, /new THREE\.BufferGeometry/);
  assert.doesNotMatch(proj, /tracers\.splice/);
  assert.match(proj, /ex\.pooled/);
  assert.match(proj, /t\.active=false;t\.line\.visible=false/);
});

test('the scene point-light count is constant (a changing count re-links every lit shader)', () => {
  assert.match(html, /this\.flashLight=new THREE\.PointLight\(0xffb85c,0,7\)[\s\S]{0,90}camera\.add\(this\.flashLight\)/, 'muzzle light lives on the camera, not the hideable viewmodel root');
  assert.doesNotMatch(html, /this\.root\.add\(this\.flashLight\)/);
  assert.match(html, /function prewarmShaders\(\)/);
  assert.match(html, /loadSoldierModel\(\);prewarmShaders\(\)/);
});

test('web audio chains are released when their source ends, and the low-pass is not re-scheduled every frame', () => {
  const start = slice('async function audioStart()', 'function soundUpdateVolume');
  assert.match(start, /addEventListener\('ended'/);
  assert.match(start, /cur\.disconnect\(\)/);
  assert.match(start, /next===audio\.master\|\|next===audio\.lp\|\|next===audio\.limiter/, 'never detaches the shared bus');
  assert.match(html, /Math\.abs\(lpTarget-\(audio\.lpTarget\?\?-1e4\)\)>15/);
});

test('recomputeNormalsPatch matches a full computeVertexNormals after a local edit', () => {
  const fn = slice('function recomputeNormalsPatch(', '\n}\n') + '\n}';
  const ctx = { THREE };
  vm.createContext(ctx);
  vm.runInContext(fn + ';this.f=recomputeNormalsPatch', ctx);
  const cols = 60, rows = 40;
  const g = new THREE.PlaneGeometry(300, 200, cols, rows); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position;
  let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < P.count; i++) P.setY(i, rnd() * 2);
  g.computeVertexNormals();
  for (const [vi0, vi1, vj0, vj1] of [[20, 30, 10, 18], [0, 4, 0, 3], [56, 60, 37, 40], [29, 29, 20, 20]]) {
    for (let j = vj0; j <= vj1; j++) for (let i = vi0; i <= vi1; i++) { const k = i + (cols + 1) * j; P.setY(k, P.getY(k) + 1 + rnd() * 3); }
    ctx.f(g, cols, rows, vi0, vi1, vj0, vj1);
    const patched = g.attributes.normal.array.slice();
    g.computeVertexNormals();
    const full = g.attributes.normal.array;
    let worst = 0; for (let i = 0; i < full.length; i++) worst = Math.max(worst, Math.abs(full[i] - patched[i]));
    assert.ok(worst < 1e-5, `patch ${vi0},${vi1},${vj0},${vj1} differs by ${worst}`);
  }
  const open = slice(' open(){if(this.L||!this.built||!terrain)return;', ' restore(){');
  assert.doesNotMatch(open.split('if(this.bluff)')[0], /computeVertexNormals/, 'ARC.open() no longer recomputes the whole 50k-vertex terrain');
  assert.match(slice(' restore(){', ' reset(){'), /recomputeNormalsPatch/);
});
