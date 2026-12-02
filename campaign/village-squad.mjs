import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tailorUniform } from '../field-uniform.mjs';

let cachedPrototype = null;

function loadSquadPrototype() {
  if (!cachedPrototype) {
    cachedPrototype = (async () => {
      const { scene: root, animations } = await new GLTFLoader().loadAsync(
        new URL('../assets/models/gi.glb', import.meta.url).href,
      );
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
      const helmet = new T.SphereGeometry(
        0.126,
        24,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.56,
      ).scale(1, 0.9, 1.12);
      parts.push(
        part(
          helmet,
          B('DEF-head'),
          0x52594a,
          new T.Matrix4().makeTranslation(0, 1.738, 0.013),
        ),
      );
      parts.push(
        part(
          new T.CylinderGeometry(0.124, 0.132, 0.022, 24).scale(1, 1, 1.12),
          B('DEF-head'),
          0x414b40,
          new T.Matrix4().makeTranslation(0, 1.707, 0.013),
        ),
      );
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
          for (let j = 1; j < 4; j++)
            if (weight.getComponent(i, j) > weight.getComponent(i, k)) k = j;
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
      kit.bind(src.skeleton, src.bindMatrix);
      src.parent.add(kit);
      for (const g of parts) g.dispose();
      const clip = (n) => {
        const a = animations.find((c) => c.name === n).clone();
        a.tracks = a.tracks.filter((t) => !/^root\./.test(t.name));
        return a;
      };
      return {
        root,
        idle: clip('Idle_Loop'),
        walk: clip('Walk_Loop'),
      };
    })().catch((err) => {
      cachedPrototype = null;
      throw err;
    });
  }
  return cachedPrototype;
}

const actorScales = [1, 0.98, 1.04, 0.96, 1.01];

// Refit the landing mannequin for a walking search party (hands free), reusing
// the cached GLB prototype across chapter transitions.
export async function dressSquad(actors, active) {
  const { root, idle, walk } = await loadSquadPrototype();
  if (active()) {
    for (const [i, a] of actors.entries()) {
      a.group.traverse((o) => {
        if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
        if (o.material && !o.material.userData?.shared) o.material.dispose();
      });
      const model = clone(root);
      a.group.clear();
      a.group.add(model);
      model.scale.setScalar(actorScales[i] ?? 1);
      model.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.frustumCulled = false;
        }
      });
      const mixer = new T.AnimationMixer(model),
        stand = mixer.clipAction(idle).play(),
        stride = mixer.clipAction(walk).play();
      mixer.update(0.22 * i);
      a.animate = (dt, speed) => {
        const t = Math.min(1, speed / 0.8);
        stand.setEffectiveWeight(1 - t);
        stride.setEffectiveWeight(t);
        stride.timeScale = Math.min(1.8, speed / 1.55);
        mixer.update(dt);
      };
    }
  }
  return root;
}

export function figure(scene, x, z, shade) {
  const group = new T.Group();
  scene.add(group);
  group.position.set(x, 0, z);
  function mesh(g, c, x, y, z) {
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: c }));
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
  }
  for (const s of [-1, 1]) {
    mesh(new T.CapsuleGeometry(0.087, 0.64, 4, 8), 0x726956, s * 0.1, 0.46, 0);
    mesh(new T.CapsuleGeometry(0.068, 0.43, 3, 8), shade, s * 0.23, 1.18, 0);
  }
  mesh(new T.CapsuleGeometry(0.21, 0.31, 4, 10), shade, 0, 1.16, 0);
  mesh(new T.SphereGeometry(0.138), 0xb58e71, 0, 1.61, 0);
  mesh(
    new T.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    0x505443,
    0,
    1.66,
    0,
  );
  mesh(new T.BoxGeometry(0.31, 0.37, 0.14), 0x68644a, 0, 1.26, -0.18);
  return { group, animate: () => {} };
}
