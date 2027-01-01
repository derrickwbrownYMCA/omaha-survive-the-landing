import * as T from 'three';
import { loadSquadModel } from '../squad-model.mjs';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tailorUniform, fitPortrait, mountPortrait } from '../field-uniform.mjs';
import { createStride } from './stride.mjs';
import { cast } from '../squad-cast.mjs';

let cachedPrototype = null;

export function loadSquadPrototype(retry = false) {
  if (!cachedPrototype) {
    cachedPrototype = (async () => {
      const { scene: root, animations, heads } = await loadSquadModel(retry);
      const bodies = [];
      root.traverse((o) => {
        if (o.isSkinnedMesh) bodies.push(o);
      });
      const src = bodies[0],
        bones = src.skeleton.bones,
        B = (name) => bones.findIndex((b) => b.name === name),
        parts = [];
      function part(g, b, c, m) {
        if (m) g.applyMatrix4(m);
        const p = g.attributes.position.count,
          idx = new Uint16Array(p * 4),
          weights = new Float32Array(p * 4),
          rgb = new Float32Array(p * 3),
          color = new T.Color(c);
        for (let i = 0; i < p; i++) {
          idx[i * 4] = b;
          weights[i * 4] = 1;
          color.toArray(rgb, i * 3);
        }
        g.deleteAttribute('uv');
        g.setAttribute('color', new T.BufferAttribute(rgb, 3));
        g.setAttribute('skinIndex', new T.BufferAttribute(idx, 4));
        g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
        return g;
      }
      const colors = {
        JACKET: 0x928676,
        TROUSER: 0x716851,
        BOOT: 0x4e4236,
        PACK: 0x767454,
        WEB: 0x686952,
      };
      tailorUniform(T, part, B, parts, colors);
      const mat = new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
      });
      mat.userData.shared = true;
      for (const m of bodies) {
        const geo = m.geometry,
          idx = geo.attributes.skinIndex,
          weight = geo.attributes.skinWeight,
          arr = new Float32Array(idx.count * 3),
          c = new T.Color();
        for (let i = 0; i < idx.count; i++) {
          let k = 0;
          for (let j = 1; j < 4; j++) if (weight.getComponent(i, j) > weight.getComponent(i, k)) k = j;
          const n = bones[idx.getComponent(i, k)].name;
          c.set(
            /head|neck|forearm|hand|f_|thumb/.test(n)
              ? 0xb38a70
              : /foot|toe/.test(n)
                ? colors.BOOT
                : /shin|thigh|hips/.test(n)
                  ? colors.TROUSER
                  : colors.JACKET,
          );
          c.toArray(arr, 3 * i);
        }
        geo.setAttribute('color', new T.BufferAttribute(arr, 3));
        geo.userData.shared = true;
        m.material = mat;
      }
      const kitGeo = mergeGeometries(parts);
      kitGeo.userData.shared = true;
      const kit = new T.SkinnedMesh(kitGeo, mat);
      kit.name = 'FieldUniform';
      kit.bind(src.skeleton, src.bindMatrix);
      src.parent.add(kit);
      for (const g of parts) g.dispose();
      const clip = (n) => {
        const a = animations.find((c) => c.name === n).clone();
        a.tracks = a.tracks.filter((t) => !/^root\./.test(t.name));
        return a;
      };
      return {
        root, heads,
        idle: clip('Idle_Loop'),
        walk: clip('Walk_Loop'),
        jog: clip('Jog_Fwd_Loop'),
      };
    })().catch((err) => {
      cachedPrototype = null;
      throw err;
    });
  }
  return cachedPrototype;
}

function createWaveCloth() {
  const cloth = new T.Mesh(
    new T.BoxGeometry(0.06, 0.34, 0.24),
    new T.MeshStandardMaterial({
      color: 0xf4ebd2,
      emissive: 0x3b3526,
      roughness: 0.9,
    }),
  );
  cloth.position.set(0.04, 0.14, 0.02);
  cloth.visible = false;
  cloth.castShadow = true;
  return cloth;
}

const _parentWorldQ = new T.Quaternion();
const _actorWorldQ = new T.Quaternion();
const _localDir = new T.Vector3();
const _upY = new T.Vector3(0, 1, 0);
const _targetDir = new T.Vector3();

const _aim = new T.Quaternion();
function aimBoneLocalY(bone, actorGroup, dirInActorSpace, weight) {
  if (!bone?.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_parentWorldQ);
  actorGroup.getWorldQuaternion(_actorWorldQ);
  // Convert desired direction from actor-local space to world space, then to parent-bone local space.
  _localDir
    .copy(dirInActorSpace)
    .normalize()
    .applyQuaternion(_actorWorldQ)
    .applyQuaternion(_parentWorldQ.invert())
    .normalize();
  _aim.setFromUnitVectors(_upY, _localDir);
  bone.quaternion.slerp(_aim, weight);
}

// Each scene gets independent actors and mixers backed by the same cached mesh.
export function figure(scene, x, z) {
  const group = new T.Group();
  scene.add(group);
  group.position.set(x, 0, z);
  return { group };
}

export function dressSquad(actors, { root, heads, idle, walk, jog }) {
  for (const [i, a] of actors.entries()) {
    const model = clone(root);
    const id = a.squadId ?? a.id;
    const identity = cast[id];
    if (!identity) throw new Error('Unknown actor in the field book: ' + id);
    const uniform = model.getObjectByName('FieldUniform');
    fitPortrait(T, uniform, identity.face);
    mountPortrait(T, uniform, heads, id);
    a.group.userData.squadId = id;
    a.group.userData.portrait = identity.face;
    a.group.add(model);
    model.scale.setScalar(identity.scale);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    const upperArmR =
      model.getObjectByName('DEF-upper_armR') || model.getObjectByName('DEF-upper_arm.R');
    const forearmR = model.getObjectByName('DEF-forearmR') || model.getObjectByName('DEF-forearm.R');
    const handR = model.getObjectByName('DEF-handR') || model.getObjectByName('DEF-hand.R');
    const upperArmL = model.getObjectByName('DEF-upper_armL');
    const forearmL = model.getObjectByName('DEF-forearmL');
    const neck = model.getObjectByName('DEF-neck');
    const chest = model.getObjectByName('DEF-spine003');
    const waist = model.getObjectByName('DEF-spine001');
    if (a.bundle) {
      chest.add(a.bundle);
      a.bundle.position.set(0.13, 0.2, -0.097);
      a.bundle.rotation.set(-0.31, -0.15, 1.29, 'YXZ');
    }
    const cloth = createWaveCloth();
    if (handR) handR.add(cloth);
    else if (forearmR) forearmR.add(cloth);
    else model.add(cloth);
    a.waving = false;
    a.setWaving = (flag) => {
      a.waving = Boolean(flag);
      cloth.visible = a.waving;
    };

    const mixer = new T.AnimationMixer(model),
      stand = mixer.clipAction(idle).play(),
      stride = mixer.clipAction(walk).play(),
      run = mixer.clipAction(jog).play();
    const step = createStride(stand, stride, run, model.scale.y);
    mixer.update(0.22 * i);
    // Restore the mixer's pose even if a constant animation track skips
    // writing a joint. Breath and gaze must never accumulate between frames.
    const layers = [waist, chest, neck, upperArmR, forearmR, upperArmL, forearmL]
      .filter(Boolean)
      .map((bone) => ({ bone, base: bone.quaternion.clone() }));
    let t = i * 1.73,
      wave = 0,
      load = 0,
      glance = 0;
    a.animate = (dt, speed, opts = {}) => {
      for (const { bone, base } of layers) bone.quaternion.copy(base);
      step(dt, speed, opts.jogging);
      mixer.update(dt);
      for (const { bone, base } of layers) base.copy(bone.quaternion);
      t += dt;
      const rest = 1 - T.MathUtils.smoothstep(speed, 0.1, 1.4);
      const breathing = Math.sin(t * (1.65 + (i % 3) * 0.12));
      const shift = Math.sin(t * 0.82);
      load = T.MathUtils.damp(load, a.bundle?.visible ? 1 : 0, 9, dt);
      wave = T.MathUtils.damp(wave, a.waving ? 1 : 0, 10, dt);
      glance = T.MathUtils.damp(glance, opts.look ?? 0, 5, dt);
      waist.rotateZ(0.032 * shift * rest - 0.095 * load);
      chest.rotateX(0.028 + 0.018 * breathing + 0.115 * load);
      neck.rotateY(glance + rest * (0.13 * Math.sin(t * 0.7) + 0.055 * shift));
      neck.rotateX(0.035 * breathing - 0.07 * load - 0.04 * wave + 0.21 * (opts.nod ?? 0));
      if (opts.stoop) {
        const bend = opts.stoop;
        waist.rotateX(0.53 * bend);
        chest.rotateX(0.36 * bend);
        neck.rotateX(0.18 * bend);
        aimBoneLocalY(upperArmL, a.group, _targetDir.set(0.22, -0.91, 0.38), bend);
        aimBoneLocalY(forearmL, a.group, _targetDir.set(0.11, -0.88, 0.44), bend);
      }

      if (load > 0.001) {
        // One arm supports the roll. His sore hand stays tucked near his ribs.
        aimBoneLocalY(upperArmL, a.group, _targetDir.set(0.51, -0.68, 0.52), load);
        aimBoneLocalY(forearmL, a.group, _targetDir.set(0.12, 0.95, 0.1), load);
        aimBoneLocalY(upperArmR, a.group, _targetDir.set(-0.09, -0.93, 0.35), load);
        aimBoneLocalY(forearmR, a.group, _targetDir.set(0.73, 0.37, 0.53), load);
      }
      if (wave > 0.001 && upperArmR && forearmR) {
        const sway = Math.sin(t * 5.0);
        aimBoneLocalY(upperArmR, a.group, _targetDir.set(-0.42 + sway * 0.14, 0.88, 0.22), wave);
        aimBoneLocalY(forearmR, a.group, _targetDir.set(-0.22 + sway * 0.56, 0.88, 0.18), wave);
        cloth.rotation.z = sway * 0.35;
      }
    };
  }
}
