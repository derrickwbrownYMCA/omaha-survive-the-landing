import * as T from 'three';
import { buildGreen } from './village-art.mjs';
import { figure, dressSquad } from './village-squad.mjs';
const sites = {
  farm: [-6.6, -2.9, 'Farmhouse'],
  church: [6.5, -7.9, 'Church gate'],
  pump: [0.32, 1.68, 'Old pump'],
  'village-exit': [0.3, -12, 'Village edge'],
  '@next': [0.4, -15.4, 'Old crossing'],
};
const site = (node) => sites[node.split('-after-')[0]] || [-1, 8, 'Green'];
export function explore(host, { choose, checkpoint, onLost }) {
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
  scene.fog = new T.FogExp2(0xd3ceba, 0.019);
  const camera = new T.PerspectiveCamera(57, 1, 0.06, 150),
    valid = buildGreen(scene);
  scene.add(new T.HemisphereLight(0xfff4da, 0x918468, 1.68));
  const sun = new T.DirectionalLight(0xffe2ba, 2.25);
  sun.position.set(-18, 27, 14);
  sun.target.position.set(0, 0, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -21,
    right: 21,
    top: 23,
    bottom: -23,
    near: 1,
    far: 70,
  });
  sun.shadow.normalBias = 0.023;
  scene.add(sun, sun.target);
  host.innerHTML = `<div class="land-caption"><small>Chapter I &nbsp; / &nbsp; The Missing Three</small><b>Alder Hollow</b><span class="mission"></span></div><div class="markers"></div><p class="field-note" aria-live="polite" hidden></p><div class="field-keys">WASD or arrows · Drag to look · E to interact</div><div class="stick" aria-label="Movement joystick"><i></i></div><button class="encounter" hidden></button>`;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.ariaLabel = 'Explore Alder Hollow in 3D';
  host.prepend(canvas);
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      onLost();
    },
    opts,
  );
  const [hero, ellis, bell] = [
    figure(scene, -1, 8, 0x938976),
    figure(scene, -6.6, -3.3, 0x878574),
    figure(scene, 6.6, -8.75, 0x777961),
  ];
  hero.group.rotation.y = Math.PI;
  let follower = null,
    trail = [],
    yaw = 0,
    pitch = 0.13,
    last = 0,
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
  function update(s, page, saved) {
    state = s;
    actions = page.actions;
    const [x, z] = site(s.node);
    const restore = saved && valid(saved.x, saved.z);
    p.set(restore ? saved.x : x, 0, restore ? saved.z : z);
    yaw =
      restore && Number.isFinite(saved.yaw)
        ? saved.yaw
        : s.node.startsWith('farm')
          ? -1.12
          : s.node.startsWith('church')
            ? 1.14
            : 0;
    hero.group.rotation.y = yaw + Math.PI;
    if (restore && Number.isFinite(saved.pitch))
      pitch = T.MathUtils.clamp(saved.pitch, -0.06, 0.65);
    trail = [];
    dirty = false;
    nearest = null;
    engage.hidden = true;
    follower =
      s.companion === 'Ellis' ? ellis : s.companion === 'Bell' ? bell : null;
    for (const a of [ellis, bell]) {
      a.group.visible = !follower || a === follower;
      if (a === follower) {
        a.group.position.set(p.x + 0.85, 0, p.z + 0.7);
        a.group.rotation.y = hero.group.rotation.y;
      } else a.group.rotation.y = a === ellis ? 0.68 : -0.64;
    }
    const note = host.querySelector('.field-note');
    note.hidden = s.node === 'start';
    note.textContent =
      {
        pump: 'A strip of blue cloth. Lane’s tracks lead to the old crossing.',
        farm: 'Ellis joins you. Bell has gone on to the schoolhouse.',
        church: 'Bell joins you. Ellis has gone on to the schoolhouse.',
        'village-exit': `The prints match. You and ${s.companion} have found Lane’s trail.`,
      }[s.node] || 'The other friend has already gone to the schoolhouse.';
    host.querySelector('.mission').textContent =
      (follower ? `With ${s.companion} · ` : '') + page.objective;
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
        -0.06,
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
      dx = ((x * c + z * s) * dt * 3.35) / n,
      dz = ((z * c - x * s) * dt * 3.35) / n;
    if (valid(p.x + dx, p.z)) p.x += dx;
    if (valid(p.x, p.z + dz)) p.z += dz;
    const moved = Math.hypot(p.x - oldX, p.z - oldZ);
    if (moved > 0.0001) {
      hero.group.rotation.y = Math.atan2(p.x - oldX, p.z - oldZ);
      dirty = true;
      host.querySelector('.field-note').hidden = true;
      if (
        follower &&
        (!trail.length ||
          Math.hypot(p.x - trail.at(-1).x, p.z - trail.at(-1).z) > 0.24)
      )
        trail.push({ x: p.x, z: p.z });
    } else if (!look) commit();
    hero.animate(dt, dt ? moved / dt : 0);
    for (const a of [ellis, bell]) {
      let speed = 0;
      if (a === follower && trail.length > 5) {
        const v = a.group.position,
          target = trail[0],
          d = Math.hypot(target.x - v.x, target.z - v.z);
        if (d < 0.2) trail.shift();
        else {
          speed = Math.min(4, d / Math.max(dt, 0.001));
          v.x += ((target.x - v.x) / d) * speed * dt;
          v.z += ((target.z - v.z) / d) * speed * dt;
          a.group.rotation.y = Math.atan2(target.x - v.x, target.z - v.z);
        }
      }
      if (a.group.visible) a.animate(dt, speed);
    }
    const distance = camera.aspect < 0.9 ? 4.5 : 3.45,
      focusY = 1.62;
    let arm = distance;
    for (let i = 0.4; i <= distance; i += 0.25) {
      const xx = p.x + s * i,
        zz = p.z + c * i;
      if (Math.abs(xx) < 10 && zz <= 11 && zz >= -16 && !valid(xx, zz)) {
        arm = Math.max(0.7, i - 0.28);
        break;
      }
    }
    camera.position.set(
      p.x + s * arm,
      focusY + arm * (pitch + 0.12),
      p.z + c * arm,
    );
    camera.lookAt(p.x - s * 2.8, focusY + 0.23 - pitch * 1.9, p.z - c * 2.8);
    camera.updateMatrixWorld();
    nearest = null;
    let best = 2;
    actions.forEach((a, i) => {
      const [wx, wz] = site(a.to),
        d = Math.hypot(wx - p.x, wz - p.z);
      if (d < best) {
        nearest = a;
        best = d;
      }
      tmp.set(wx, 2.18, wz).project(camera);
      const pin = pins[i];
      pin.hidden =
        tmp.z < 0 ||
        tmp.z > 1 ||
        Math.abs(tmp.x) > 0.9 ||
        Math.abs(tmp.y) > 0.84 ||
        d < 2;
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
    },
  };
}
