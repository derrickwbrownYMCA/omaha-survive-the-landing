import { bootShade } from './boot-shade.mjs';
import * as T from 'three';
import { dressSquad, figure } from './village-squad.mjs';
import { inlandIdentity, people } from '../squad-cast.mjs';

export function lerpAngle(a, b, t) {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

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
      const targetYaw = Math.atan2(target.x - v.x, target.z - v.z);
      actor.group.rotation.y = lerpAngle(
        actor.group.rotation.y,
        targetYaw,
        1 - Math.exp(-12 * Math.max(dt, 0.001)),
      );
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
    jogMultiplier = 1.55,
    interactRadius = 2.0,
    markerHeight = 2.18,
    markerInset = 0,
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
    collectDispatch,
    onPhoto,
    audio,
    onLost,
    setup,
  } = config;

  const abort = new AbortController(),
    opts = { signal: abort.signal };
  let active = true;

  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true,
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

  host.innerHTML = `<div class="land-caption"><small>${chapterLabel}</small><b>${title}</b><span class="mission"></span></div><button type="button" class="field-camera-btn" aria-label="Take Field Camera photo (P)">Field Camera [P]</button><div class="camera-flash" aria-hidden="true"></div><div class="markers"></div><p class="field-note" aria-live="polite" hidden></p><div class="field-keys">WASD or arrows · Shift to jog · Drag to look · E to interact · P for photo</div><div class="stick" aria-label="Movement joystick"><i></i></div><button class="encounter" hidden></button>`;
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
    surfaceAt,
    onCheckIn,
    dissolve = false,
    cameraBlocked,
    siteForAction,
    dispatches = [],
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
    nearestDispatch = null,
    pins = [],
    dispatchPins = [],
    actions = [],
    state;

  const p = hero.group.position,
    stick = host.querySelector('.stick'),
    thumb = stick.firstChild,
    engage = host.querySelector('.encounter'),
    cameraBtn = host.querySelector('.field-camera-btn'),
    flashEl = host.querySelector('.camera-flash'),
    markerBox = host.querySelector('.markers'),
    noteEl = host.querySelector('.field-note'),
    missionEl = host.querySelector('.mission'),
    keys = new Set(),
    tmp = new T.Vector3(),
    camSpace = new T.Vector3();
  let stickID = null,
    sx = 0,
    sy = 0,
    look = null,
    joyX = 0,
    joyY = 0;

  for (const actor of actors) actor.squadId = inlandIdentity(actor.squadId, config.crossing);
  // Returning pairs wait on the verge. Leave a space when a man never checked in.
  const companions = [];
  for (const [id, x, z, facing] of config.companions ?? []) {
    if (!inlandIdentity(id, config.crossing)) continue;
    const actor = figure(scene, x, z);
    actor.squadId = id;
    actor.group.position.y = groundY(x, z);
    actor.group.rotation.y = facing;
    companions.push(actor);
    actors.push(actor);
  }
  dressSquad(actors, config.squad);
  const shade = config.contactShade && bootShade(scene, actors, groundY);
  host.dataset.cast = actors.map(a => a.squadId).join(' ');
  host.dataset.squad = 'rigged';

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

  let speaker = null, originalNote = '';
  function setNote(text) {
    speaker = null;
    noteEl.textContent = text || '';
    noteEl.hidden = !text;
  }

  function setMission(text) {
    missionEl.textContent = text || '';
  }

  function makePinElement(label, ariaLabel, titleText, extraClass, onClick) {
    const el = document.createElement('button');
    el.className = extraClass ? `field-marker ${extraClass}` : 'field-marker';
    el.type = 'button';
    el.ariaLabel = ariaLabel;
    el.title = titleText;
    const arrow = document.createElement('span');
    arrow.className = 'compass-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'marker-label';
    text.textContent = label;
    el.append(arrow, text);
    el.onclick = onClick;
    markerBox.append(el);
    return el;
  }

  function triggerAction(a) {
    if (!active || !actions.includes(a)) return;
    audio?.playCue(a.cue || 'landmark');
    choose(a);
  }

  function triggerDispatch(d) {
    if (!active) return;
    audio?.playCue(d.cue || 'paper');
    if (collectDispatch) collectDispatch(d.id);
    if (d.excerpt) setNote(`${d.title} — ${d.excerpt}`);
  }

  function captureSnapshot() {
    if (!active) return null;
    // Synchronous render-before-capture guarantees we never snapshot a cleared WebGL buffer.
    renderer.render(scene, camera);
    const srcW = canvas.width || host.clientWidth || 640;
    const srcH = canvas.height || host.clientHeight || 480;
    const outW = 468;
    const outH = 496;
    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const ctx = off.getContext('2d');
    if (!ctx) return null;

    // Cover-crop the live 3D frame into the postcard plate aspect ratio.
    const srcAspect = srcW / Math.max(1, srcH);
    const dstAspect = outW / outH;
    let sx = 0,
      sy = 0,
      sw = srcW,
      sh = srcH;
    if (srcAspect > dstAspect) {
      sw = srcH * dstAspect;
      sx = (srcW - sw) * 0.5;
    } else {
      sh = srcW / dstAspect;
      sy = (srcH - sh) * 0.5;
    }
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, outW, outH);

    // Subtle 1944 vintage sepia / Kodachrome warmth + fine deterministic film grain.
    try {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const data = imgData.data;
      let seed = 19440606 ^ (Math.round(clock * 1000) & 0xffff);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = ((seed >>> 24) / 255 - 0.5) * 18;
        // Blend 58% sepia + 42% natural Kodachrome color so dawn gold & foliage stay rich.
        data[i] = Math.max(0, Math.min(255, r * 0.42 + sr * 0.58 + grain));
        data[i + 1] = Math.max(0, Math.min(255, g * 0.42 + sg * 0.58 + grain * 0.9));
        data[i + 2] = Math.max(0, Math.min(255, b * 0.4 + sb * 0.6 + grain * 0.8));
      }
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // Fallback sepia tint if getImageData is unavailable.
      ctx.fillStyle = 'rgba(112, 82, 46, 0.22)';
      ctx.fillRect(0, 0, outW, outH);
    }

    // Subtle dark-sepia vignette around the frame edges.
    const vig = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      outW * 0.24,
      outW / 2,
      outH / 2,
      outW * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(34,24,14,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, outW, outH);

    const dataUrl = off.toDataURL('image/jpeg', 0.86);
    const caption = `FIELD CAMERA · ${title.toUpperCase()}`;
    const photo = { dataUrl, caption, title, capturedAt: Date.now() };
    audio?.playCue('camera');
    if (flashEl) {
      flashEl.classList.remove('active');
      void flashEl.offsetWidth;
      flashEl.classList.add('active');
    }
    host.dataset.photoCaptured = 'true';
    setNote('Field Camera: snapshot saved for the Chapter 4 Frontline Dispatch postcard.');
    if (onPhoto) onPhoto(photo);
    return photo;
  }

  if (cameraBtn) {
    cameraBtn.onclick = () => captureSnapshot();
  }

  let oldFrame;
  function update(s, page, saved) {
    // Cross-dissolve only between actual chapter-zero camera cuts. Input,
    // checkpoints and accessible actions always move to the next page at once.
    oldFrame?.remove();
    oldFrame = null;
    if (dissolve && state && state.node !== s.node && canvas.width && canvas.height) {
      const still = document.createElement('canvas');
      const ctx = still.getContext('2d');
      if (ctx) {
        still.width = canvas.width;
        still.height = canvas.height;
        still.className = 'bluff-cut';
        still.setAttribute('aria-hidden', 'true');
        ctx.drawImage(canvas, 0, 0);
        canvas.after(still);
        oldFrame = still;
      }
    }
    state = s;
    actions = page.actions;
    dirty = false;
    nearest = null;
    nearestDispatch = null;
    engage.hidden = true;
    onUpdate(s, page, saved, { placeHero, setNote, setMission });
    markerBox.replaceChildren();
    pins = actions.map((a) =>
      makePinElement(
        siteForAction(a, s)[2],
        `Map: ${a.label}`,
        a.label,
        '',
        () => triggerAction(a),
      ),
    );
    const found = new Set(s.dispatches || []);
    dispatchPins = dispatches.map((d) => {
      const collected = found.has(d.id);
      if (d.beacon) d.beacon.visible = !collected;
      const el = makePinElement(
        d.label,
        `Inspect dispatch: ${d.title}`,
        d.title,
        'dispatch-marker',
        () => triggerDispatch(d),
      );
      el.dataset.dispatch = d.id;
      el.hidden = collected;
      return el;
    });
    draw(0);
    if (oldFrame) {
      const still = oldFrame;
      const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      fade.onfinish = () => {
        still.remove();
        if (oldFrame === still) oldFrame = null;
      };
    }
  }

  function resetInput() {
    keys.clear();
    joyX = joyY = 0;
    stickID = look = null;
    thumb.style.transform = '';
    stick.classList.remove('jogging');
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
        host.closest('[inert]') ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
        !host.getClientRects().length ||
        host.getBoundingClientRect().bottom < 80
      )
        return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        keys.add(e.code);
      }
      if (handled.includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
      }
      if (!e.repeat && e.code === 'KeyE') {
        if (nearest) {
          e.preventDefault();
          triggerAction(nearest);
        } else if (nearestDispatch) {
          e.preventDefault();
          triggerDispatch(nearestDispatch);
        }
      }
      if (!e.repeat && e.code === 'KeyP') {
        e.preventDefault();
        captureSnapshot();
      }
      if (!e.repeat && e.code === 'KeyC') onCheckIn?.();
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
      dist = Math.hypot(dx, dy),
      k = Math.max(r, dist);
    joyX = dx / k;
    joyY = dy / k;
    thumb.style.transform = `translate(${joyX * r}px,${joyY * r}px)`;
    stick.classList.toggle('jogging', dist > r * 0.85);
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
      stick.classList.remove('jogging');
      commit();
    },
    opts,
  );

  engage.onclick = () => {
    if (nearest) triggerAction(nearest);
    else if (nearestDispatch) triggerDispatch(nearestDispatch);
  };

  function placePin(pin, wx, wy, wz, hideWhenClose) {
    if (hideWhenClose) {
      pin.hidden = true;
      pin.classList.remove('offscreen');
      delete pin.dataset.offscreen;
      return;
    }
    tmp.set(wx, wy, wz).project(camera);
    const onScreen =
      tmp.z >= 0 &&
      tmp.z <= 1 &&
      Math.abs(tmp.x) <= 0.9 &&
      Math.abs(tmp.y) <= 0.84;
    pin.hidden = false;
    if (onScreen) {
      pin.classList.remove('offscreen');
      delete pin.dataset.offscreen;
      const left = `${50 + tmp.x * 50}%`;
      pin.style.left = markerInset
        ? `clamp(${markerInset}px, ${left}, 100% - ${markerInset}px)`
        : left;
      pin.style.top = `${50 - tmp.y * 50}%`;
      pin.style.removeProperty('--dir');
    } else {
      // Off-screen edge-clamped directional compass indicator.
      camSpace.set(wx, wy, wz).applyMatrix4(camera.matrixWorldInverse);
      let sx = camSpace.x,
        sy = camSpace.y;
      if (Math.hypot(sx, sy) < 0.001) {
        sx = 0;
        sy = -1;
      }
      const hw = Math.max(host.clientWidth / 2, 120),
        hh = Math.max(host.clientHeight / 2, 120);
      const mx = Math.max(0.52, Math.min(0.86, 1 - 74 / hw)),
        my = Math.max(0.62, Math.min(0.78, 1 - 42 / hh));
      const scale = 1 / Math.max(Math.abs(sx) / mx, Math.abs(sy) / my, 1e-6);
      const cx = sx * scale,
        cy = sy * scale;
      const deg = (Math.atan2(-cy, cx) * 180) / Math.PI;
      pin.classList.add('offscreen');
      pin.dataset.offscreen = 'true';
      pin.style.left = `${50 + cx * 50}%`;
      pin.style.top = `${50 - cy * 50}%`;
      pin.style.setProperty('--dir', `${deg.toFixed(1)}deg`);
    }
  }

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
      mag = Math.hypot(x, z),
      n = Math.max(1, mag);
    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const joyOuter = Math.hypot(joyX, joyY) > 0.85;
    const jogging = mag > 0.05 && (shiftHeld || joyOuter);
    const activeSpeed = moveSpeed * (jogging ? jogMultiplier : 1);
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      dx = ((x * c + z * s) * dt * activeSpeed) / n,
      dz = ((z * c - x * s) * dt * activeSpeed) / n;
    if (valid(p.x + dx, p.z)) p.x += dx;
    if (valid(p.x, p.z + dz)) p.z += dz;
    p.y = groundY(p.x, p.z);

    const moved = Math.hypot(p.x - oldX, p.z - oldZ);
    const speed = dt ? moved / dt : 0;
    if (moved > 0.0001) {
      const targetYaw = Math.atan2(p.x - oldX, p.z - oldZ);
      hero.group.rotation.y = lerpAngle(
        hero.group.rotation.y,
        targetYaw,
        1 - Math.exp(-12 * Math.max(dt, 0.001)),
      );
      dirty = true;
      noteEl.hidden = true;
    } else if (!look) {
      commit();
    }
    const effectiveJog = jogging && speed > moveSpeed * 1.15;
    hero.animate(dt, speed, { jogging: effectiveJog });
    let closest = null, near = 1.9;
    for (const a of companions) {
      const { x, z } = a.group.position;
      const distance = Math.hypot(p.x - x, p.z - z);
      const angle = Math.atan2(p.x - x, p.z - z) - a.group.rotation.y;
      const look = distance < 5 && Math.cos(angle) > 0 ? Math.sin(angle) * 0.62 : 0;
      a.animate(dt, 0, { look });
      if (distance < near) {
        closest = a.squadId;
        near = distance;
      }
    }
    if (closest !== speaker) {
      if (!speaker) originalNote = noteEl.textContent;
      const man = people[closest];
      setNote(man ? man.name + '  ·  ' + man.voice : originalNote);
      speaker = closest;
    }
    if (closest && noteEl.hidden) noteEl.hidden = false;
    audio?.tick(dt, { speed, jogging: effectiveJog, surface: surfaceAt?.(p.x, p.z) });
    host.dataset.gait =
      speed <= 0.15 ? 'idle' : effectiveJog ? 'jog' : 'walk';

    onTick?.(dt, { moved, speed, jogging: effectiveJog, p, yaw, pitch, clock });
    if (shade) shade();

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
    nearestDispatch = null;
    let best = interactRadius;
    actions.forEach((a, i) => {
      const [wx, wz] = siteForAction(a, state),
        wy = groundY(wx, wz),
        d = Math.hypot(wx - p.x, wz - p.z);
      if (d < best) {
        nearest = a;
        best = d;
      }
      placePin(pins[i], wx, wy + markerHeight, wz, d < interactRadius);
    });

    const foundSet = new Set(state.dispatches || []);
    let bestDispatch = interactRadius;
    dispatches.forEach((d, i) => {
      const pin = dispatchPins[i];
      if (!pin) return;
      if (foundSet.has(d.id)) {
        pin.hidden = true;
        if (d.beacon) d.beacon.visible = false;
        return;
      }
      if (d.beacon) {
        d.beacon.visible = true;
        d.beacon.position.y =
          (d.baseY ?? groundY(d.x, d.z)) + 0.72 + Math.sin(clock * 2.6) * 0.08;
      }
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (!nearest && dist < bestDispatch) {
        nearestDispatch = d;
        bestDispatch = dist;
      }
      placePin(
        pin,
        d.x,
        (d.baseY ?? groundY(d.x, d.z)) + (d.markerOffset ?? 1.25),
        d.z,
        dist < interactRadius,
      );
    });

    engage.hidden = !nearest && !nearestDispatch;
    if (nearest) engage.textContent = 'Interact · ' + nearest.label;
    else if (nearestDispatch)
      engage.textContent = 'Inspect · ' + nearestDispatch.title;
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
    delete host.dataset.cast;
    for (const g of geos) g.dispose();
    for (const m of materials) {
      m.map?.dispose();
      m.normalMap?.dispose();
      m.dispose();
    }
  }

  return {
    update,
    resetInput,
    captureSnapshot,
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
      delete host.dataset.gait;
      delete host.dataset.photoCaptured;
      for (const key of datasetKeys) delete host.dataset[key];
    },
  };
}
