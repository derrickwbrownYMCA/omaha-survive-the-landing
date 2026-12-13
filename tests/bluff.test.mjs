import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { bluffY, surfaceAt, tankX, tankZ, track } from '../campaign/bluff-ground.mjs';
import { buildMeadow } from '../campaign/bluff-meadow.mjs';
import { bluffLine } from '../campaign/bluff-dialogue.mjs';
import rally from '../campaign/rally.mjs';

test('the lane climbs gently from the overlook and has a level roll and tower footing', () => {
  assert.ok(bluffY(-0.82, 12.12) < -1);
  assert.equal(surfaceAt(-0.82, 12.12), 'lane');
  assert.equal(surfaceAt(-3.32, 6.35), 'grass');
  for (let z = -11; z < 13.3; z += 0.1) {
    const rise = bluffY(track(z), z) - bluffY(track(z + 0.1), z + 0.1);
    assert.ok(Math.abs(rise) < 0.032, 'track near ' + z);
    assert.equal(surfaceAt(track(z), z), 'lane');
  }
  for (const sign of [-1, 1]) for (const side of [-1, 1]) {
    assert.equal(bluffY(tankX + sign * 1.95, tankZ + side * 1.95), 0);
    assert.equal(bluffY(0.46 + sign, -2.25 + side * 0.69), 0);
  }
  assert.ok(bluffY(0, 13.36) > -1.5);
  assert.ok(bluffY(0, 24) < -10);
  assert.ok(bluffY(0, 52) < -11.87);
});

test('the terrain mesh follows the same walkable surface as actors and pins', () => {
  const scene = new T.Scene();
  let seed = 1;
  buildMeadow(T, scene, { value: 0 }, () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  assert.equal(scene.children.length, 2, 'land and vegetation each take a single batch');
  const [land, grass] = scene.children;
  const p = land.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(p.getY(i) - bluffY(p.getX(i), p.getZ(i))) < 0.00001);
  }
  const ray = new T.Raycaster();
  for (const [x, z] of [[4.25, 12.5], [-3.32, 6.35], [-0.78, 1.7], [-2.55, 12.21], [-1.45, 7.85], [1.65, -2.58]]) {
    ray.set(new T.Vector3(x, 3, z), new T.Vector3(0, -1, 0));
    const hits = ray.intersectObject(land);
    assert.ok(hits.length && Math.abs(hits[0].point.y - bluffY(x, z)) < 0.018);
  }
  assert.equal(grass.geometry.attributes.position.count, grass.geometry.attributes.bend.count);
  assert.ok(grass.geometry.index.count / 3 < 24000);
});

test('the optional check-in reflects who made the crossing, who answered, and who came back', () => {
  const state = { node: 'tower', helped: true, beachRun: { returnedKnock: true } };
  assert.match(bluffLine('lyle', state, true), /tank/);
  assert.match(bluffLine('reed', state, true), /other end/);
  state.foundWebb = true;
  assert.match(bluffLine('lyle', state, true), /echo/);
  assert.match(bluffLine('fenn', state, true), /Webb/);
  state.beachRun.missing = ['reed'];
  assert.equal(bluffLine('reed', state), '');
  assert.match(bluffLine('lyle', state, true), /Cal Reed/);
  assert.doesNotMatch(bluffLine('porter', state, true), /Cal Reed/);
  assert.doesNotMatch(bluffLine('lyle', { beachRun: {} }, true), /echo|tank/);
  const [carry, walk] = rally({ node: 'start' }).actions;
  assert.equal(carry.cue, 'blanket');
  assert.equal(walk.cue, undefined);
});
