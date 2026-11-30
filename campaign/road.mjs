import * as T from 'three';
import { buildRoad } from './road-art.mjs';
import { figure, dressSquad } from './village-squad.mjs';

const sites = {
  start: [0, 11.2, 'Flooded lane'],
  'long-road': [-7.5, 4.5, 'Inland road'],
  ridge: [-15.5, -8.5, 'Pine rise'],
  orchard: [-8.0, -19.0, 'Far orchard'],
  'split-path': [7.5, 4.5, 'Bank path'],
  'meeting-place': [5.5, -17.5, 'Old gate'],
  signal: [1.2, -14.5, 'Open clearing'],
  lookout: [12.5, -16.0, 'Lookout rise'],
  reunited: [0, -22.5, 'Old gate'],
  '@next': [0, -29.5, 'Schoolhouse road'],
};

const defaultYaw = {
  start: 0,
  'long-road': 0.38,
  ridge: -0.65,
  orchard: -1.15,
  'split-path': 0.12,
  'meeting-place': 1.15,
  signal: 1.84,
  lookout: 1.77,
  reunited: 0,
};

const site = (node) => sites[node] || sites.start;

export function exploreRoad(host, { choose, checkpoint, onLost }) {
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  let active = true;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xd3ceba, 0.0145);
  const camera = new T.PerspectiveCamera(57, 1, 0.06, 170);
  const { valid, groundY, updateWater } = buildRoad(scene);

  scene.add(new T.HemisphereLight(0xfff4da, 0x8a7e63, 1.72));
  const sun = new T.DirectionalLight(0xffe2ba, 2.25);
  sun.position.set(-22, 32, 16);
  sun.target.position.set(0, 0, -10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -30,
    right: 30,
    top: 30,
    bottom: -30,
    near: 1,
    far: 90,
  });
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  host.innerHTML = `<div class="land-caption"><small>Chapter II &nbsp; / &nbsp; The Long Road</small><b>The Long Road</b><span class="mission"></span></div><div class="markers"></div><p class="field-note" aria-live="polite" hidden></p><div class="field-keys">WASD or arrows · Drag to look · E to interact</div><div class="stick" aria-label="Movement joystick"><i></i></div><button class="encounter" hidden></button>`;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.ariaLabel = 'Explore The Long Road in 3D';
  host.prepend(canvas);
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      onLost();
    },
    opts,
  );

  // Reuse the same three-figure lineup as Alder Hollow (0: player, 1: Ellis, 2: Bell).
  const [hero, ellis, bell] = [
    figure(scene, 0, 10.2, 0x938976),
    figure(scene, -1.0, 9.6, 0x878574),
    figure(scene, 1.0, 9.6, 0x777961),
  ];
  hero.group.rotation.y = Math.PI;

  // Signal cloth held up by the companion when answering across the flooded valley.
  const waveCloth = new T.Mesh(
    new T.BoxGeometry(0.1, 0.42, 0.32),
    new T.MeshStandardMaterial({
      color: 0xf4ebd2,
      emissive: 0x3b3526,
      roughness: 0.9,
    }),
  );
  waveCloth.visible = false;
  scene.add(waveCloth);

  let companionActor = ellis,
    companionMode = 'follow',
    trail = [],
    yaw = 0,
    pitch = 0.14,
    last = 0,
    clock = 0,
    slowFrames = 0,
    frame = 0,
    dirty = false,
    nearest = null,
    pins = [],
    actions = [],
    state;

  const actors = [hero, ellis, bell],
    p = hero.group.position,
    stick = host.querySelector('.stick'),
    thumb = stick.firstChild,
    engage = host.querySelector('.encounter'),
    markerBox = host.querySelector('.markers'),
    keys = new Set(),
    tmp = new T.Vector3();
  let stickID = null,
    sx = 0,
    sy = 0,
    look = null,
    joyX = 0,
    joyY = 0;
  let modelRoot;

  dressSquad(actors, () => active)
    .then((r) => {
      if (active) {
        modelRoot = r;
        host.dataset.squad = 'rigged';
      } else release(r);
    })
    .catch(() => {
      if (active) host.dataset.squad = 'field-figures';
    });

  function commit() {
    if (dirty) {
      checkpoint({ x: p.x, z: p.z, yaw, pitch });
      dirty = false;
    }
  }

  function placeOnGround(actor, x, z, rotY) {
    actor.group.position.set(x, groundY(x, z), z);
    if (rotY !== undefined) actor.group.rotation.y = rotY;
  }

  function update(s, page, saved) {
    state = s;
    actions = page.actions;
    const companionName = s.companion === 'Bell' ? 'Bell' : 'Ellis';
    companionActor = companionName === 'Bell' ? bell : ellis;
    ellis.group.visible = companionActor === ellis;
    bell.group.visible = companionActor === bell;
    host.dataset.companion = companionName;
    host.dataset.route = s.route || 'choosing';

    const [sx0, sz0] = site(s.node);
    const restore = saved && valid(saved.x, saved.z);
    const px = restore ? saved.x : sx0,
      pz = restore ? saved.z : sz0;
    placeOnGround(hero, px, pz);
    yaw =
      restore && Number.isFinite(saved.yaw)
        ? saved.yaw
        : (defaultYaw[s.node] ?? 0);
    hero.group.rotation.y = yaw + Math.PI;
    if (restore && Number.isFinite(saved.pitch))
      pitch = T.MathUtils.clamp(saved.pitch, -0.08, 0.65);

    trail = [];
    dirty = false;
    nearest = null;
    engage.hidden = true;
    waveCloth.visible = false;

    const splitAlone = ['split-path', 'meeting-place'].includes(s.node);
    const splitAnswering = ['signal', 'lookout'].includes(s.node);
    if (splitAlone) {
      companionMode = s.node === 'split-path' ? 'far-walk' : 'far-wait';
      const cx = s.node === 'split-path' ? -13.2 : -15.4,
        cz = s.node === 'split-path' ? -1.5 : -10.8;
      placeOnGround(companionActor, cx, cz, 1.35);
    } else if (splitAnswering) {
      companionMode = 'far-wave';
      const cx = -10.8,
        cz = -11.2;
      const face = Math.atan2(px - cx, pz - cz);
      placeOnGround(companionActor, cx, cz, face);
      waveCloth.visible = true;
    } else {
      companionMode = 'follow';
      const ox = valid(px + 1.05, pz + 0.85) ? px + 1.05 : px - 1.05;
      const oz = valid(ox, pz + 0.85) ? pz + 0.85 : pz;
      placeOnGround(companionActor, ox, oz, hero.group.rotation.y);
    }

    const note = host.querySelector('.field-note');
    const notes = {
      start: `The bridge is washed out. ${companionName} waits for your call: inland together or split to the far gate.`,
      'long-road': `${companionName} keeps pace beside you up the wide inland switchback.`,
      ridge: `Wind-bent pines crown the rise. ${companionName} checks the old stone marker before the descent.`,
      orchard: `Rain-heavy apple trees shelter the far bank. The old gate stands just ahead.`,
      'split-path': `You part ways at the washout. Across the water, ${companionName} works along the opposite slope.`,
      'meeting-place': `You reach the old gate first. Raise a signal in the clearing or climb the lookout rise.`,
      signal: `${companionName} steps from the far pines and waves back across the water.`,
      lookout: `From the rise above the gate, you spot ${companionName} emerging on the far slope and waving.`,
      reunited:
        s.route === 'split'
          ? `${companionName} reaches you at the old gate. Together again, follow the lane north.`
          : `You and ${companionName} pass through the old gate side by side. The schoolhouse road lies ahead.`,
    };
    note.textContent = notes[s.node] || '';
    note.hidden = !note.textContent;

    const statusPrefix =
      splitAlone || splitAnswering
        ? `Split route · Meet ${companionName} · `
        : `With ${companionName} · `;
    host.querySelector('.mission').textContent = statusPrefix + page.objective;

    markerBox.replaceChildren();
    pins = actions.map((a) => {
      const el = document.createElement('button');
      el.className = 'field-marker';
      el.type = 'button';
      el.textContent = site(a.to)[2];
      el.ariaLabel = `Map: ${a.label}`;
      el.title = a.label;
      el.onclick = () => choose(a);
      markerBox.append(el);
      return el;
    });
    draw(0);
  }

  function resetInput() {
    keys.clear();
    joyX = joyY = 0;
    stickID = look = null;
    thumb.style.transform = '';
    commit();
  }

  const handled = [
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
  ];
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
        !host.getClientRects().length ||
        host.getBoundingClientRect().bottom < 80
      )
        return;
      if (handled.includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
      }
      if (!e.repeat && e.code === 'KeyE' && nearest) {
        e.preventDefault();
        choose(nearest);
      }
    },
    opts,
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts);
  window.addEventListener('blur', resetInput, opts);
  window.addEventListener('pagehide', commit, opts);
  document.addEventListener('visibilitychange', resetInput, opts);

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (look) return;
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
    },
    opts,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (look?.id !== e.pointerId) return;
      yaw -= (e.clientX - look.x) * 0.008;
      pitch = T.MathUtils.clamp(
        pitch + (e.clientY - look.y) * 0.004,
        -0.08,
        0.65,
      );
      look.x = e.clientX;
      look.y = e.clientY;
      dirty = true;
    },
    opts,
  );
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      look = null;
      commit();
    },
    opts,
  );

  function steer(e) {
    const r = stick.clientWidth * 0.34,
      dx = e.clientX - sx,
      dy = e.clientY - sy,
      k = Math.max(r, Math.hypot(dx, dy));
    joyX = dx / k;
    joyY = dy / k;
    thumb.style.transform = `translate(${joyX * r}px,${joyY * r}px)`;
  }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      if (stickID !== null) return;
      stickID = e.pointerId;
      stick.setPointerCapture(stickID);
      const r = stick.getBoundingClientRect();
      sx = r.left + r.width / 2;
      sy = r.top + r.height / 2;
      steer(e);
    },
    opts,
  );
  stick.addEventListener(
    'pointermove',
    (e) => {
      if (stickID === e.pointerId) steer(e);
    },
    opts,
  );
  stick.addEventListener(
    'lostpointercapture',
    () => {
      stickID = null;
      joyX = joyY = 0;
      thumb.style.transform = '';
      commit();
    },
    opts,
  );

  engage.onclick = () => {
    if (nearest) choose(nearest);
  };

  function draw(dt) {
    if (!state) return;
    clock += dt;
    updateWater(dt);

    const oldX = p.x,
      oldZ = p.z;
    let x =
        joyX +
        Number(keys.has('KeyD') || keys.has('ArrowRight')) -
        Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      z =
        joyY +
        Number(keys.has('KeyS') || keys.has('ArrowDown')) -
        Number(keys.has('KeyW') || keys.has('ArrowUp')),
      n = Math.max(1, Math.hypot(x, z));
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      dx = ((x * c + z * s) * dt * 3.55) / n,
      dz = ((z * c - x * s) * dt * 3.55) / n;
    if (valid(p.x + dx, p.z)) p.x += dx;
    if (valid(p.x, p.z + dz)) p.z += dz;
    p.y = groundY(p.x, p.z);

    const moved = Math.hypot(p.x - oldX, p.z - oldZ);
    if (moved > 0.0001) {
      hero.group.rotation.y = Math.atan2(p.x - oldX, p.z - oldZ);
      dirty = true;
      host.querySelector('.field-note').hidden = true;
      if (
        companionMode === 'follow' &&
        (!trail.length ||
          Math.hypot(p.x - trail.at(-1).x, p.z - trail.at(-1).z) > 0.25)
      ) {
        trail.push({ x: p.x, z: p.z });
      }
    } else if (!look) {
      commit();
    }
    hero.animate(dt, dt ? moved / dt : 0);

    // Update companion based on route & story beat.
    let cSpeed = 0;
    const cv = companionActor.group.position;
    if (companionMode === 'follow' && trail.length > 5) {
      const target = trail[0],
        d = Math.hypot(target.x - cv.x, target.z - cv.z);
      if (d < 0.22) trail.shift();
      else {
        cSpeed = Math.min(4.1, d / Math.max(dt, 0.001));
        cv.x += ((target.x - cv.x) / d) * cSpeed * dt;
        cv.z += ((target.z - cv.z) / d) * cSpeed * dt;
        cv.y = groundY(cv.x, cv.z);
        companionActor.group.rotation.y = Math.atan2(
          target.x - cv.x,
          target.z - cv.z,
        );
      }
    } else if (companionMode === 'far-walk') {
      // Companion steadily works north along the far western slope across the river.
      const t = 0.5 - 0.5 * Math.cos(clock * 0.22);
      const nx = T.MathUtils.lerp(-13.2, -14.8, t),
        nz = T.MathUtils.lerp(-1.2, -9.2, t);
      const step = Math.hypot(nx - cv.x, nz - cv.z);
      if (step > 0.0001) {
        companionActor.group.rotation.y = Math.atan2(nx - cv.x, nz - cv.z);
        cSpeed = dt ? Math.min(2.2, step / dt) : 0;
      }
      cv.set(nx, groundY(nx, nz), nz);
    } else if (companionMode === 'far-wave') {
      // Companion faces the player from the far ridge and waves a pale signal cloth.
      companionActor.group.rotation.y = Math.atan2(p.x - cv.x, p.z - cv.z);
      const sway = Math.sin(clock * 4.4);
      waveCloth.position.set(
        cv.x + Math.cos(companionActor.group.rotation.y) * 0.42 + sway * 0.16,
        cv.y + 2.02 + Math.abs(sway) * 0.14,
        cv.z - Math.sin(companionActor.group.rotation.y) * 0.42,
      );
      waveCloth.rotation.set(0, companionActor.group.rotation.y, sway * 0.55);
    }
    companionActor.animate(dt, cSpeed);

    const distance = camera.aspect < 0.9 ? 4.6 : 3.6,
      focusY = 1.62;
    let arm = distance;
    for (let i = 0.4; i <= distance; i += 0.3) {
      const xx = p.x + s * i,
        zz = p.z + c * i;
      if (xx > -21 && xx < 19 && zz <= 14.5 && zz >= -33 && !valid(xx, zz)) {
        // Only pull camera in for solid obstacles, not water troughs.
        if (Math.abs(zz - (-1.8 + Math.sin(xx * 0.11) * 1.9)) >= 2.65) {
          arm = Math.max(0.85, i - 0.3);
          break;
        }
      }
    }
    const camX = p.x + s * arm,
      camZ = p.z + c * arm;
    const camY = Math.max(
      p.y + focusY + arm * (pitch + 0.14),
      groundY(camX, camZ) + 0.65,
    );
    camera.position.set(camX, camY, camZ);
    camera.lookAt(
      p.x - s * 3.0,
      p.y + focusY + 0.22 - pitch * 1.85,
      p.z - c * 3.0,
    );
    camera.updateMatrixWorld();

    nearest = null;
    let best = 2.65;
    actions.forEach((a, i) => {
      const [wx, wz] = site(a.to),
        wy = groundY(wx, wz),
        d = Math.hypot(wx - p.x, wz - p.z);
      if (d < best) {
        nearest = a;
        best = d;
      }
      tmp.set(wx, wy + 2.25, wz).project(camera);
      const pin = pins[i];
      pin.hidden =
        tmp.z < 0 ||
        tmp.z > 1 ||
        Math.abs(tmp.x) > 0.9 ||
        Math.abs(tmp.y) > 0.84 ||
        d < 2.65;
      pin.style.left = `${50 + tmp.x * 50}%`;
      pin.style.top = `${50 - tmp.y * 50}%`;
    });

    engage.hidden = !nearest;
    if (nearest) engage.textContent = 'Interact · ' + nearest.label;
    host.dataset.position = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    renderer.render(scene, camera);
  }

  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  function tick(now) {
    if (!active) return;
    const elapsed = (now - (last || now)) / 1000,
      dt = Math.min(0.2, elapsed);
    last = now;
    if (
      elapsed > 0.12 &&
      ++slowFrames >= 4 &&
      renderer.getPixelRatio() > 0.65
    ) {
      renderer.setPixelRatio(Math.max(0.65, renderer.getPixelRatio() * 0.8));
      slowFrames = 0;
    } else if (elapsed < 0.07) slowFrames = 0;
    if (!document.hidden) draw(dt);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  function release(root) {
    const materials = new Set(),
      geos = new Set();
    root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    for (const g of geos) g.dispose();
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
  }

  return {
    update,
    destroy() {
      active = false;
      cancelAnimationFrame(frame);
      abort.abort();
      observer.disconnect();
      release(scene);
      if (modelRoot) release(modelRoot);
      sun.shadow.dispose();
      renderer.dispose();
      host.replaceChildren();
      delete host.dataset.squad;
      delete host.dataset.position;
      delete host.dataset.companion;
      delete host.dataset.route;
    },
  };
}
