import * as T from 'three';
import { dressSquad, figure, loadSquadPrototype } from '../campaign/village-squad.mjs';
import { roster } from './squad.mjs';
import { scenery } from './scenery.mjs';
import { atmosphere } from './atmosphere.mjs';

function handcart() {
  const cart = new T.Group();
  const put = (geo, color, x, y, z) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.91 }));
    m.position.set(x, y, z);
    cart.add(m);
    return m;
  };
  put(new T.BoxGeometry(1.35, 0.16, 2.18), 0x715134, 0, 0.54, 0);
  for (const side of [-1, 1]) {
    put(new T.BoxGeometry(0.086, 0.37, 2.18), 0x996c42, side * 0.63, 0.8, 0);
    put(new T.BoxGeometry(0.065, 0.07, 1.45), 0x775332, side * 0.46, 0.58, -1.74);
    put(new T.CylinderGeometry(0.42, 0.42, 0.13, 16), 0x413732, side * 0.75, 0.43, 0).rotation.z =
      Math.PI / 2;
    put(new T.CylinderGeometry(0.31, 0.31, 0.15, 16), 0x9a794d, side * 0.75, 0.43, 0).rotation.z =
      Math.PI / 2;
    put(new T.CylinderGeometry(0.1, 0.1, 0.2, 8), 0x393b38, side * 0.75, 0.43, 0).rotation.z =
      Math.PI / 2;
  }
  return cart;
}

export function world(view, pos, reduced, onLost) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  view.replaceChildren(canvas);
  let active = true;
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      active = false;
      onLost();
    },
    { once: true },
  );
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.08, 205);
  const sun = new T.DirectionalLight(0xffdfaa, 2.62);
  sun.position.set(-16, 19, -16);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.1, far: 72 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.055;
  sun.castShadow = true;
  scene.add(sun, new T.HemisphereLight(0xe7f3fe, 0xb19677, 1.73));
  scene.fog = new T.FogExp2(0xe4d0ad, 0.024);
  const weather = atmosphere(scene),
    beach = scenery(false);
  scene.add(beach);
  let field,
    land = false,
    cover = true,
    state,
    clock = 0;
  const cart = handcart();
  scene.add(cart);

  const actors = roster.map((p, i) => {
    const a = figure(scene, 0, 0, i ? 0x726c48 : 0x606342);
    a.group.traverse((m) => {
      m.castShadow = false;
    });
    a.id = p.id;
    a.shadow = new T.Mesh(
      new T.CircleGeometry(1, 18),
      new T.MeshBasicMaterial({
        color: 0x211f1a,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    a.shadow.rotation.x = -Math.PI / 2;
    a.shadow.scale.set(0.32, 0.68, 1);
    scene.add(a.shadow);
    return a;
  });
  loadSquadPrototype()
    .then((rig) => {
      if (!active) return;
      dressSquad(actors, rig);
      for (const a of actors)
        a.group.traverse((m) => {
          if (m.isMesh) {
            m.castShadow = cover;
            m.receiveShadow = true;
          }
        });
      renderer.shadowMap.needsUpdate = true;
    })
    .catch(() => {
      /* Procedural actors remain usable if the model cannot load. */
    });

  // Each place in the evacuation count has a blanket at the ward or at the loft.
  const beds = Array.from({ length: 6 }, (_, i) => {
    const bed = new T.Group();
    const blanket = new T.Mesh(
      new T.BoxGeometry(0.59, 0.22, 1.67),
      new T.MeshStandardMaterial({ color: i % 2 ? 0x5a6949 : 0x7d7957 }),
    );
    blanket.position.y = 0.23;
    const roll = new T.Mesh(
      new T.CylinderGeometry(0.17, 0.17, 0.53, 10),
      new T.MeshStandardMaterial({ color: 0xe2d5bb }),
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.24, -0.72);
    bed.add(blanket, roll);
    scene.add(bed);
    return bed;
  });

  const shorePos = [
    [1, 5.6],
    [-5.55, 0.25],
    [-4, 0.1],
    [3.1, 3.7],
    [-1, 2.9],
    [5.4, -3.3],
    [3.9, -3],
    [0.35, 4],
  ];
  const inlandPos = [
    [0, 5],
    [-5.5, 2],
    [-4.2, 0.8],
    [5.8, 3.5],
    [6.6, 4.4],
    [4.3, -4.6],
    [-4.3, -5],
    [0.8, 4.9],
  ];
  function target(a, i) {
    if (cover) return shorePos[i];
    if (!i) return [pos.x, pos.z];
    if (land && state.load?.team.includes(a.id)) {
      if (state.load.lead === 'wheels') return [pos.x - 0.97, pos.z + 0.48];
      const j = state.load.team.filter((k) => k !== 'rusk').indexOf(a.id);
      return [pos.x + (j ? 0.85 : -0.85), pos.z + 1.04];
    }
    if (!land && state.phase === 'wall' && (i === 2 || i === 1))
      return [pos.x + (i === 1 ? -1.45 : 1.4), pos.z + 1.25];
    if (!land) return shorePos[i];
    if (state.squad[a.id].status === 'resting') return [2 + i * 0.9, -5.8];
    if (a.id === 'soto' && !state.squad.soto.trust) return [5.2, 5.6];
    if (a.id === 'ames') return [pos.x + 0.95, pos.z + 0.88];
    if ((i === 3 || i === 4) && state.squad.lyle.morale > 0) return [-1.8 - (i - 3) * 1.36, 1.8];
    return inlandPos[i];
  }
  function bodies(dt, snap) {
    for (const [i, a] of actors.entries()) {
      const m = state.squad[a.id],
        v = a.group.position,
        [x, z] = target(a, i);
      a.group.visible = a.shadow.visible = m.status !== 'evacuated';
      if (!a.group.visible) continue;
      const dx = x - v.x,
        dz = z - v.z,
        len = Math.hypot(dx, dz);
      const speed = !snap && dt > 0 ? Math.min(len / dt, 4.65) : 0;
      if (snap) v.set(x, 0, z);
      else if (len > 0.005) {
        v.x += (dx * dt * speed) / len;
        v.z += (dz * dt * speed) / len;
      }
      const yaw =
        speed > 0.05
          ? Math.atan2(dx, dz)
          : cover
            ? Math.PI + ((i % 3) - 1) * 0.31
            : i
              ? Math.atan2(pos.x - v.x, pos.z - v.z)
              : a.group.rotation.y;
      const diff = yaw - a.group.rotation.y;
      a.group.rotation.y +=
        Math.atan2(Math.sin(diff), Math.cos(diff)) * (snap ? 1 : 1 - Math.exp(-10 * dt));
      a.group.rotation.x = !m.morale ? 0.13 : 0;
      a.animate?.(reduced && !speed ? 0 : dt, speed);
      a.shadow.position.set(v.x + 0.21, 0.033, v.z + 0.29);
      a.shadow.rotation.z = 0.5;
    }
    cart.visible = state.cart || state.phase === 'shore';
    if (!land && state.cart && !cover) {
      cart.rotation.set(0, 0, 0);
      cart.position.set(pos.x + 1.35, 0, pos.z + 3.1);
    } else if (!land) {
      cart.position.set(-6.4, 0.06, 0.65);
      cart.rotation.set(0.2, 0.4, 0.78);
    } else {
      const moving = state.load?.lead === 'wheels';
      cart.rotation.set(0, -0.3, 0);
      cart.position.set(moving ? pos.x - 1.44 : -6.7, 0, moving ? pos.z + 2.36 : 2.65);
    }
    beds.forEach((b, i) => {
      b.visible = land;
      b.rotation.y = 0;
      b.scale.set(1, 1, 1);
      if (i < state.safe) b.position.set(3.6 + 0.82 * i, 0, -6.5);
      else if (i < state.safe + (state.load?.count || 0)) {
        const j = i - state.safe;
        if (state.load.lead === 'wheels') {
          const offset = (j - (state.load.count - 1) / 2) * 0.39;
          b.scale.x = 0.64;
          b.position.set(
            cart.position.x + offset * Math.cos(cart.rotation.y),
            0.52,
            cart.position.z - offset * Math.sin(cart.rotation.y),
          );
          b.rotation.y = cart.rotation.y;
        } else b.position.set(pos.x - 0.43 + j * 0.8, 0.47, pos.z + 1.92);
      } else b.position.set(-7.35 + 0.78 * i, 0, -1.03);
    });
  }

  let w = 0,
    h = 0;
  let stillFor = 0;
  function frameCamera() {
    if (w !== innerWidth || h !== innerHeight) {
      w = innerWidth;
      h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
    }
    const a = camera.aspect;
    if (cover) {
      const k = a < 1 ? 1.5 : 1;
      camera.position.set(2.4, 2.3, 5.6 + 5.45 * k);
      const drift = reduced ? 0 : Math.sin(clock * 0.095) * 0.48;
      camera.lookAt(a < 1 ? -2.7 : -8 + drift, a < 1 ? -0.45 : 1.45, -6);
      camera.fov = a < 1 ? 56 : 46;
    } else {
      const k = Math.max(1, 1.11 / a);
      camera.position.set(0, 12 * k, 13 * k + 0.6);
      camera.lookAt(0, 0, 0.6);
      camera.fov = 49;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  const v = new T.Vector3(),
    caster = new T.Raycaster(),
    ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  return {
    screen(p, y) {
      v.set(p.x, y, p.z).project(camera);
      return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 };
    },
    point(x, y) {
      caster.setFromCamera(new T.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera);
      return caster.ray.intersectPlane(ground, v);
    },
    set(s, inland, title, snap) {
      stillFor = 0;
      state = s;
      const changed = cover !== title || land !== inland;
      if (cover !== title)
        for (const a of actors)
          a.group.traverse((m) => {
            if (m.isMesh) m.castShadow = title;
          });
      cover = title;
      land = inland;
      if (land && !field) {
        field = scenery(true);
        scene.add(field);
      }
      beach.visible = !land;
      if (field) field.visible = land;
      scene.fog.density = cover ? 0.023 : 0.013;
      frameCamera();
      bodies(0.001, snap || changed || title);
      renderer.shadowMap.needsUpdate = true;
      weather(clock, land);
      renderer.render(scene, camera);
    },
    draw(dt) {
      if (
        reduced &&
        stillFor > 1 &&
        w === innerWidth &&
        h === innerHeight &&
        !renderer.shadowMap.needsUpdate &&
        (cover || (pos.x === actors[0].group.position.x && pos.z === actors[0].group.position.z))
      )
        return;
      if (reduced) {
        const moved = actors.some((a, i) => {
          const [x, z] = target(a, i),
            p = a.group.position;
          return a.group.visible && Math.hypot(x - p.x, z - p.z) > 0.005;
        });
        stillFor = moved ? 0 : stillFor + dt;
      }
      if (!reduced) clock += dt;
      frameCamera();
      bodies(dt, false);
      weather(clock, land);
      renderer.render(scene, camera);
    },
  };
}
