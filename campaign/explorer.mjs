import * as T from 'three';
import { dressSquad } from './village-squad.mjs';

export function stepFollower(
  actor,
  trail,
  dt,
  groundY = () => 0,
  maxSpeed = 4.0,
  stopDist = 0.2,
) {
  let speed = 0;
  if (trail.length > 5) {
    const v = actor.group.position,
      target = trail[0],
      d = Math.hypot(target.x - v.x, target.z - v.z);
    if (d < stopDist) trail.shift();
    else {
      speed = Math.min(maxSpeed, d / Math.max(dt, 0.001));
      v.x += ((target.x - v.x) / d) * speed * dt;
      v.z += ((target.z - v.z) / d) * speed * dt;
      v.y = groundY(v.x, v.z);
      actor.group.rotation.y = Math.atan2(target.x - v.x, target.z - v.z);
    }
  }
  return speed;
}

export function createExplorer(host, config) {
  const {
    chapterLabel,
    title,
    ariaLabel,
    fogColor = 0xd3ceba,
    fogDensity = 0.019,
    cameraFar = 150,
    hemiLight = [0xfff4da, 0x918468, 1.68],
    sunLight = {},
    moveSpeed = 3.35,
    interactRadius = 2.0,
    markerHeight = 2.18,
    pitchMin = -0.06,
    pitchMax = 0.65,
    defaultPitch = 0.13,
    cameraDistance = { mobile: 4.5, desktop: 3.45 },
    cameraPitchOffset = 0.12,
    cameraLookAhead = 2.8,
    cameraLookBias = 0.23,
    cameraPitchLook = 1.9,
    cameraMinArm = 0.7,
    cameraStep = 0.25,
    choose,
    checkpoint,
    onLost,
    setup,
  } = config;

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
  scene.fog = new T.FogExp2(fogColor, fogDensity);
  const camera = new T.PerspectiveCamera(57, 1, 0.06, cameraFar);

  scene.add(new T.HemisphereLight(...hemiLight));
  const sun = new T.DirectionalLight(
    sunLight.color ?? 0xffe2ba,
    sunLight.intensity ?? 2.25,
  );
  sun.position.set(...(sunLight.pos ?? [-18, 27, 14]));
  sun.target.position.set(...(sunLight.target ?? [0, 0, -5]));
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const shadowRange = sunLight.range ?? 21;
  Object.assign(sun.shadow.camera, {
    left: -shadowRange,
    right: shadowRange,
    top: sunLight.top ?? shadowRange,
    bottom: -(sunLight.top ?? shadowRange),
    near: 1,
    far: sunLight.far ?? 70,
  });
  sun.shadow.normalBias = sunLight.bias ?? 0.023;
  scene.add(sun, sun.target);

  host.innerHTML = `<div class="land-caption"><small>${chapterLabel}</small><b>${title}</b><span class="mission"></span></div><div class="markers"></div><p class="field-note" aria-live="polite" hidden></p><div class="field-keys">WASD or arrows · Drag to look · E to interact</div><div class="stick" aria-label="Movement joystick"><i></i></div><button class="encounter" hidden></button>`;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.ariaLabel = ariaLabel;
  host.prepend(canvas);
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      onLost();
    },
    opts,
  );

  const world = setup({ scene, host, camera });
  const {
    hero,
    actors,
    valid,
    groundY = () => 0,
    cameraBlocked,
    siteForAction,
    onUpdate,
    onTick,
    onDestroy,
    datasetKeys = [],
  } = world;

  let yaw = 0,
    pitch = defaultPitch,
    last = 0,
    clock = 0,
    slowFrames = 0,
    frame = 0,
    dirty = false,
    nearest = null,
    pins = [],
    actions = [],
    state;

  const p = hero.group.position,
    stick = host.querySelector('.stick'),
    thumb = stick.firstChild,
    engage = host.querySelector('.encounter'),
    markerBox = host.querySelector('.markers'),
    noteEl = host.querySelector('.field-note'),
    missionEl = host.querySelector('.mission'),
    keys = new Set(),
    tmp = new T.Vector3();
  let stickID = null,
    sx = 0,
    sy = 0,
    look = null,
    joyX = 0,
    joyY = 0;

  dressSquad(actors, () => active)
    .then(() => {
      if (active) host.dataset.squad = 'rigged';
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

  function placeHero(x, z, nextYaw, nextPitch) {
    p.set(x, groundY(x, z), z);
    yaw = nextYaw;
    hero.group.rotation.y = yaw + Math.PI;
    if (Number.isFinite(nextPitch)) {
      pitch = T.MathUtils.clamp(nextPitch, pitchMin, pitchMax);
    }
  }

  function setNote(text) {
    noteEl.textContent = text || '';
    noteEl.hidden = !text;
  }

  function setMission(text) {
    missionEl.textContent = text || '';
  }

  function update(s, page, saved) {
    state = s;
    actions = page.actions;
    dirty = false;
    nearest = null;
    engage.hidden = true;
    onUpdate(s, page, saved, { placeHero, setNote, setMission });
    markerBox.replaceChildren();
    pins = actions.map((a) => {
      const el = document.createElement('button');
      el.className = 'field-marker';
      el.type = 'button';
      el.textContent = siteForAction(a, s)[2];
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
        pitchMin,
        pitchMax,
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
      dx = ((x * c + z * s) * dt * moveSpeed) / n,
      dz = ((z * c - x * s) * dt * moveSpeed) / n;
    if (valid(p.x + dx, p.z)) p.x += dx;
    if (valid(p.x, p.z + dz)) p.z += dz;
    p.y = groundY(p.x, p.z);

    const moved = Math.hypot(p.x - oldX, p.z - oldZ);
    if (moved > 0.0001) {
      hero.group.rotation.y = Math.atan2(p.x - oldX, p.z - oldZ);
      dirty = true;
      noteEl.hidden = true;
    } else if (!look) {
      commit();
    }
    hero.animate(dt, dt ? moved / dt : 0);

    onTick?.(dt, { moved, p, yaw, pitch, clock });

    const distance =
        camera.aspect < 0.9 ? cameraDistance.mobile : cameraDistance.desktop,
      focusY = 1.62;
    let arm = distance;
    for (let i = 0.4; i <= distance; i += cameraStep) {
      const xx = p.x + s * i,
        zz = p.z + c * i;
      const blocked = cameraBlocked ? cameraBlocked(xx, zz) : !valid(xx, zz);
      if (blocked) {
        arm = Math.max(cameraMinArm, i - cameraStep);
        break;
      }
    }
    const camX = p.x + s * arm,
      camZ = p.z + c * arm;
    const camY = Math.max(
      p.y + focusY + arm * (pitch + cameraPitchOffset),
      groundY(camX, camZ) + 0.65,
    );
    camera.position.set(camX, camY, camZ);
    camera.lookAt(
      p.x - s * cameraLookAhead,
      p.y + focusY + cameraLookBias - pitch * cameraPitchLook,
      p.z - c * cameraLookAhead,
    );
    camera.updateMatrixWorld();

    nearest = null;
    let best = interactRadius;
    actions.forEach((a, i) => {
      const [wx, wz] = siteForAction(a, state),
        wy = groundY(wx, wz),
        d = Math.hypot(wx - p.x, wz - p.z);
      if (d < best) {
        nearest = a;
        best = d;
      }
      tmp.set(wx, wy + markerHeight, wz).project(camera);
      const pin = pins[i];
      pin.hidden =
        tmp.z < 0 ||
        tmp.z > 1 ||
        Math.abs(tmp.x) > 0.9 ||
        Math.abs(tmp.y) > 0.84 ||
        d < interactRadius;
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
      if (o.geometry && !o.geometry.userData?.shared) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of list) {
          if (m && !m.userData?.shared) materials.add(m);
        }
      }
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
      onDestroy?.();
      release(scene);
      sun.shadow.dispose();
      renderer.dispose();
      host.replaceChildren();
      delete host.dataset.squad;
      delete host.dataset.position;
      for (const key of datasetKeys) delete host.dataset[key];
    },
  };
}
