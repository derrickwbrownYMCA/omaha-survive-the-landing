import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { buildMeadow } from '../campaign/bluff-meadow.mjs';
import { track } from '../campaign/bluff-ground.mjs';
import { masonry, prepareLandscape, texture } from '../campaign/normandy-materials.mjs';

test('texture files are local, shared across chapters, and recover individually', async t => {
  const requests = new Set();
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args));
  globalThis.Image = class {
    async decode() {
      const url = new URL(this.src);
      assert.equal(url.protocol, 'file:');
      requests.add(url.href);
      if (url.pathname.endsWith('/slate.webp')) throw new Error('offline');
    }
  };
  t.after(() => { delete globalThis.Image; });
  assert.equal(prepareLandscape(), prepareLandscape());
  await prepareLandscape();
  assert.equal(requests.size, 11);
  let bytes = 0;
  for (const url of requests) {
    const data = readFileSync(new URL(url));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
    bytes += data.length;
  }
  assert.ok(bytes < 1024 * 1024);
  const a = masonry(T), b = masonry(T);
  assert.equal(warnings.length, 1);
  assert.ok(a.slate.map.isDataTexture);
  assert.equal(a.stone.map.image, b.stone.map.image);
  assert.notEqual(a.stone.map, b.stone.map);
  assert.equal(a.stone.map.colorSpace, T.SRGBColorSpace);
  assert.equal(a.stone.normalMap.colorSpace, T.NoColorSpace);
  assert.equal(texture(T, 'bark').wrapS, T.RepeatWrapping);
});

test('two damp ruts follow the lane and leave the crest and coastal shelf intact', () => {
  const scene = new T.Scene();
  buildMeadow(T, scene, { value: 0 }, () => .5);
  const { geometry, material } = scene.children[0];
  const { position, wear } = geometry.attributes;
  let ruts = 0, crest = 0, shore = 0;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i), offset = Math.abs(position.getX(i) - track(z));
    if (z > 19) { assert.equal(wear.getZ(i), 1); shore++; }
    if (z < -10 || z > 12) continue;
    if (Math.abs(offset - .78) < .065) {
      assert.ok(wear.getY(i) > .4);
      ruts++;
    }
    if (offset < .14) {
      assert.equal(wear.getY(i), 0);
      assert.equal(wear.getX(i), 1);
      crest++;
    }
  }
  assert.ok(crest > 50 && ruts > 50 && shore > 50);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  let disposed = 0;
  for (const key of ['sward', 'mud'])
    shader.uniforms[key].value.addEventListener('dispose', () => disposed++);
  material.dispose();
  assert.equal(disposed, 2);
});
