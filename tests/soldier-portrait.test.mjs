import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { tailorUniform } from '../field-uniform.mjs';
import { trimMannequin, fitPortrait, mountPortrait } from '../soldier-portrait.mjs';

async function buildCast() {
  const bytes = readFileSync(new URL('../assets/models/gi.glb', import.meta.url));
  const asset = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  asset.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const original = o.geometry.index.count;
    trimMannequin(o.geometry);
    assert.ok(o.geometry.index.count < original, 'mannequin faces removed');
    const {
      index,
      attributes: { position },
    } = o.geometry;
    assert.ok(index.array.every((i) => i < position.count && position.getY(i) < 1.56));
  });
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const source = html.slice(html.indexOf('const GI='), html.indexOf('let soldierProto'));
  const build = new Function(
    'THREE',
    'mergeGeometries',
    'tailorUniform',
    'grip',
    source + ';return buildGI',
  );
  return build(THREE, mergeGeometries, tailorUniform, { calibrate() {} })(asset);
}

test('fitting faces shares geometry by profile and leaves joints and boots untouched', async () => {
  const { root } = await buildCast();
  const template = root.getObjectByName('GI').geometry;
  const original = template.attributes.position.array.slice();
  const fitted = [1, 2, 3, 4, 5, 6, 7, 1].map((id) => {
    const mesh = clone(root).getObjectByName('GI');
    fitPortrait(THREE, mesh, id);
    const g = mesh.geometry;
    assert.equal(g.index, template.index);
    for (const key of ['skinIndex', 'skinWeight'])
      assert.equal(g.attributes[key], template.attributes[key]);
    for (const key of ['position', 'normal', 'color'])
      assert.ok(g.attributes[key].array.every(Number.isFinite));
    const p = g.attributes.position;
    assert.ok(g.index.array.every((i) => i < p.count));
    for (let i = 0; i < p.count; i++) {
      if (original[3 * i + 1] >= 1.55) continue;
      assert.equal(p.getX(i), original[3 * i]);
      assert.equal(p.getY(i), original[3 * i + 1]);
      assert.equal(p.getZ(i), original[3 * i + 2]);
    }
    return g;
  });
  assert.equal(fitted[0], fitted.at(-1), 'same face reuses one set of buffers');
  assert.notDeepEqual(fitted[0].attributes.position.array, fitted[1].attributes.position.array);
  assert.deepEqual(template.attributes.position.array, original);
});

test('the two men look at each other on the moving deck and reset cleanly', async () => {
  const { root, clips } = await buildCast();
  const script = readFileSync(new URL('../ensemble.js', import.meta.url), 'utf8');
  const ensemble = new Function(script + ';return createLandingEnsemble')()(THREE);
  const boat = new THREE.Group();
  boat.rotation.set(0.05, 0, -0.04);
  boat.position.set(0, 0.2, 150);
  const pair = [0, 1].map(() => {
    const model = clone(root),
      group = new THREE.Group();
    model.scale.setScalar(0.95);
    group.add(model);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clips.Idle).play();
    mixer.clipAction(clips.Ready).play();
    mixer.update(0.4);
    return { model, g: group, hi: model.getObjectByName('GI'), rz: { u: null } };
  });
  ensemble.cast(pair);
  const saved = pair.map((s) => s.hi.skeleton.bones.map((b) => b.quaternion.clone()));
  for (const s of pair) {
    s.g.position.copy(boat.localToWorld(new THREE.Vector3(s.x, 1.55, s.z - 110)));
    s.g.rotation.set(boat.rotation.x, Math.PI, boat.rotation.z);
    ensemble.cinematic(s, 4.7, boat, { ik() {} });
  }
  const eyes = pair.map((s) => {
    const head = s.model.getObjectByName('DEF-head');
    head.updateWorldMatrix(true, false);
    const i = s.hi.skeleton.bones.indexOf(head);
    const m = head.matrixWorld.clone().multiply(s.hi.skeleton.boneInverses[i]).multiply(s.hi.bindMatrix);
    return {
      pos: new THREE.Vector3(0, 1.669, 0.09).applyMatrix4(m),
      facing: new THREE.Vector3(0, 0, 1).transformDirection(m),
    };
  });
  for (const [i, s] of pair.entries()) {
    const direction = eyes[1 - i].pos.clone().sub(eyes[i].pos);
    assert.ok(eyes[i].facing.angleTo(direction) < THREE.MathUtils.degToRad(13), s.ensembleRole);
    ensemble.reset(s);
    s.hi.skeleton.bones.forEach((b, j) => assert.ok(b.quaternion.equals(saved[i][j]), b.name));
  }
});


test('the close-up GLB covers just the eight, with independent face poses and a fallback', async () => {
  const { roster } = await import('../squad-cast.mjs');
  const file = readFileSync(new URL('../assets/models/squad-faces.glb', import.meta.url));
  // Skip only image decoding under Node. Exercise the real indices, UVs and morph buffers.
  const jsonEnd = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, jsonEnd));
  const ids = roster.map(person => person.id).sort();
  assert.deepEqual(gltf.nodes.map(node => node.name).sort(), ids);
  assert.equal(gltf.images.length, ids.length);
  for (const material of gltf.materials) delete material.pbrMetallicRoughness.baseColorTexture;
  file.fill(32, 20, jsonEnd);
  file.write(JSON.stringify(gltf), 20, 'utf8');
  const { scene: heads } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '',
  );
  for (const id of ids) {
    const { geometry, morphTargetDictionary } = heads.getObjectByName(id);
    assert.deepEqual(morphTargetDictionary, { blink: 0, furrow: 1, talk: 2, smile: 3, glance: 4 });
    const positions = geometry.attributes.position;
    assert.ok(geometry.index.array.every(n => n < positions.count));
    assert.ok(positions.array.every(Number.isFinite));
    assert.ok(geometry.morphAttributes.position.every(a => a.array.some(x => x !== 0)));
  }

  const { root } = await buildCast();
  const gi = clone(root).getObjectByName('GI');
  fitPortrait(THREE, gi, 1);
  const original = gi.geometry;
  assert.equal(mountPortrait(THREE, gi, null, 'reed'), null);
  assert.equal(mountPortrait(THREE, gi, heads, 'replacement'), null);
  const face = mountPortrait(THREE, gi, heads, 'reed');
  const head = gi.skeleton.getBoneByName('DEF-head').getObjectByName('reed');
  const kit = gi.geometry;
  assert.equal(kit.index, original.index);
  assert.equal(original.drawRange.start, 0);
  assert.ok(kit.drawRange.start > 0);
  assert.equal(kit.drawRange.start + kit.drawRange.count, kit.index.count);
  face.update(1, 0.5, new THREE.Vector4(1, 0.3, 0.2, -1));
  assert.deepEqual(head.morphTargetInfluences, [0.5, 1, 0.3, 0.2, -0.5]);
  assert.deepEqual(heads.getObjectByName('reed').morphTargetInfluences, [0, 0, 0, 0, 0]);
  face.update(12);
  assert.equal(head.visible, false);
  assert.equal(gi.geometry, original);
  face.update(10);
  assert.equal(head.visible, false);
  face.update(8);
  assert.equal(gi.geometry, kit);
  assert.equal(head.visible, true);
  gi.visible = false;
  face.update(1);
  assert.equal(head.visible, false);
  gi.visible = true;
  face.update(1);
  face.detach();
  assert.equal(head.parent, null);
  assert.equal(gi.geometry, original);
});
