// Pure gameplay rules for the Draw Ascent mission arc and the player's tactical tools.
// No DOM, THREE or game globals: index.html imports these, and tests/tactics.test.mjs runs them directly.
// Rules (smoke blinding, dive timing, rescue timing, draw layout) are identical on every quality tier;
// only TACTICS_QUALITY's visual budgets change.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = u => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };

// ---------- Quality tiers: visual budgets only ----------
export const TACTICS_QUALITY = {
  low: { smokePuffs: 8, smokeSpawn: .55, nestGlow: false, casemateSmoke: 4 },
  balanced: { smokePuffs: 12, smokeSpawn: .4, nestGlow: true, casemateSmoke: 8 },
  sharp: { smokePuffs: 18, smokeSpawn: .3, nestGlow: true, casemateSmoke: 12 },
  ultra: { smokePuffs: 24, smokeSpawn: .22, nestGlow: true, casemateSmoke: 16 }
};
export function tacticsQuality(mode) { return TACTICS_QUALITY[mode] || TACTICS_QUALITY.balanced; }

// ---------- Smoke grenades ----------
// A canister blooms into a ground-hugging dome. An MG42 line of sight through enough of it is blinded.
export const SMOKE = { start: 2, max: 3, cooldown: 1.2, fuse: .85, life: 24, bloom: 2.6, fade: 5, radius: 6.5, lift: .55, blind: .55, throwMin: 9, throwMax: 24, maxActive: 3 };

/** Cloud size and density at an age (s) after it starts to pour. */
export function smokeCloud(age) {
  if (!(age >= 0) || age >= SMOKE.life) return { r: 0, density: 0 };
  const grow = smooth(age / SMOKE.bloom), fade = age > SMOKE.life - SMOKE.fade ? (SMOKE.life - age) / SMOKE.fade : 1;
  return { r: SMOKE.radius * (.35 + .65 * grow), density: clamp(grow * fade, 0, 1) };
}
/** Length of segment a→b inside sphere (c, r). */
export function segSphereChord(ax, ay, az, bx, by, bz, cx, cy, cz, r) {
  const vx = bx - ax, vy = by - ay, vz = bz - az, L2 = vx * vx + vy * vy + vz * vz;
  if (!(r > 0) || L2 <= 0) return 0;
  const fx = ax - cx, fy = ay - cy, fz = az - cz, b = fx * vx + fy * vy + fz * vz, c = fx * fx + fy * fy + fz * fz - r * r, disc = b * b - L2 * c;
  if (disc <= 0) return 0;
  const s = Math.sqrt(disc), t1 = clamp((-b - s) / L2, 0, 1), t2 = clamp((-b + s) / L2, 0, 1);
  return Math.max(0, t2 - t1) * Math.sqrt(L2);
}
/** 0..1 obscuration of a line of sight by clouds [{x,y,z,r,density}] (y = ground under the cloud). */
export function smokeObscure(ax, ay, az, bx, by, bz, clouds) {
  let clear = 1;
  for (const c of clouds || []) {
    if (!c || !(c.r > 0) || !(c.density > 0)) continue;
    const chord = segSphereChord(ax, ay, az, bx, by, bz, c.x, c.y + c.r * SMOKE.lift, c.z, c.r);
    if (chord > 0) clear *= 1 - clamp(c.density * chord / (1.1 * c.r), 0, 1);
  }
  return 1 - clear;
}
export function smokeBlinds(o) { return o >= SMOKE.blind; }
/** Multiplier on a gun's chance to hit (or drop a man) through smoke. */
export function smokeHitScale(o) { return 1 - .96 * clamp(o, 0, 1); }
export function smokeInventory(n = SMOKE.start) { return { count: clamp(n, 0, SMOKE.max), readyAt: 0, thrown: 0 }; }
export function smokeTryThrow(inv, now) {
  if (inv.count <= 0) return { ok: false, reason: 'empty', inv };
  if (now < inv.readyAt) return { ok: false, reason: 'cooldown', inv };
  return { ok: true, reason: null, inv: { count: inv.count - 1, readyAt: now + SMOKE.cooldown, thrown: inv.thrown + 1 } };
}
export function smokeResupply(inv, n = 1) { const count = clamp(inv.count + n, 0, SMOKE.max); return { inv: { ...inv, count }, gained: count - inv.count }; }
/** Whether a stance mode or state object represents a prone/crawling soldier. */
export function stanceIsProne(s) {
  return s === 'prone' || s === 'crawl' || Boolean(s && (s.mode === 'prone' || s.mode === 'crawl'));
}
/** Landing point from (px,pz). Forward is (-sin yaw, -cos yaw); looking up throws farther; prone scales range by 0.65x. */
export function smokeLanding(px, pz, yaw, pitch, stance = null) {
  const mul = stanceIsProne(stance) ? STANCE.proneThrowMul : 1;
  const k = clamp((pitch + .35) / .9, 0, 1), d = (SMOKE.throwMin + (SMOKE.throwMax - SMOKE.throwMin) * k) * mul;
  return { x: px - Math.sin(yaw) * d, z: pz - Math.cos(yaw) * d, d };
}
/** Effective fragmentation grenade throw reach (m), scaled when throwing from prone. */
export function grenadeRange(stance = null, base = 12) {
  return base * (stanceIsProne(stance) ? STANCE.proneThrowMul : 1);
}

// ---------- Stance: stand, crouch, sustained prone & crawl, crouch/prone-peek, sprint-to-dive ----------
export const STANCE = {
  stand: 1.75, crouch: 1.05, prone: .46, ease: 14,
  maxWaterDepth: .3, proneThrowMul: .65, proneSpreadMul: .5,
  crawl: { eye: .48, speedMul: .46, staminaDrain: 3.5, staminaFloor: 8, cycle: 1.15 },
  pronePitch: { min: -.46, max: 1.02 },
  dive: { dur: .62, land: .4, speed: 11.5, minStamina: 14, cost: 14, prone: .35, cooldown: .9 },
  peek: { rise: .5, proneRise: .36, lean: .62, proneLean: .46, ease: 16, exposure: .55 }
};
export function stanceInit() {
  return {
    mode: 'stand', t: 0, cd: 0, eye: STANCE.stand, peekK: 0, peekSide: 0, lean: 0,
    prevCrouch: false, prevProne: false, wasSprint: false, sustained: false, waterForced: false,
    crawlPhase: 0, dirX: 0, dirZ: -1, landed: false, started: false
  };
}
export function canProneInWater(waterDepth = 0, dunk = 0) {
  return !(dunk > 0) && !(waterDepth > STANCE.maxWaterDepth);
}
export function diveSpeed(t) { const D = STANCE.dive; return !(t >= 0) || t >= D.dur ? 0 : D.speed * Math.pow(1 - t / D.dur, 1.6); }
/** Eye height through a dive: a short lift as the legs drive, then down on the sand at `land`. */
export function diveEye(t) {
  const D = STANCE.dive; if (t >= D.land) return STANCE.prone;
  const u = clamp(t / D.land, 0, 1); return STANCE.stand + (STANCE.prone - STANCE.stand) * u * u + .12 * Math.sin(Math.PI * u) * (1 - u);
}
/**
 * One tick. inp: { crouch, prone, sprint, moving, stamina, aiming, cover: 'low'|'tall'|null, coverSide: -1|1,
 *                  fwdX, fwdZ, blocked, deepWater, waterDepth, dunk }
 * stand <-> crouch ; Z / hold-crouch(mobile) / Shift+Z dive -> sustained prone <-> crawl (when moving).
 * Sprint+crouch dives into transient prone (or sustained prone if inp.prone is active).
 * Peek: crouched or stationary prone + aiming beside cover rises over low cover or leans round tall cover.
 */
export function stanceStep(s, inp, dt) {
  const D = STANCE.dive, P = STANCE.peek, C = STANCE.crawl;
  const n = { ...s, landed: false, started: false, waterForced: false };
  n.cd = Math.max(0, s.cd - dt);
  const waterBlocked = !!inp.deepWater || !canProneInWater(inp.waterDepth || 0, inp.dunk || 0);
  const press = !!inp.crouch && !s.prevCrouch;
  const pronePress = !!inp.prone && !s.prevProne;
  const wantProne = !!inp.prone && !waterBlocked && !inp.blocked;
  if (waterBlocked && (inp.prone || s.sustained || s.mode === 'prone' || s.mode === 'crawl' || s.mode === 'dive')) {
    n.waterForced = true;
  }
  if (s.mode === 'dive') {
    if (waterBlocked || inp.blocked) {
      n.mode = 'crouch'; n.sustained = false; n.t = 0;
    } else {
      n.t = s.t + dt;
      if (s.t < D.land && n.t >= D.land) n.landed = true;
      if (wantProne) n.sustained = true;
      if (n.t >= D.dur) { n.mode = n.sustained && inp.moving ? 'crawl' : 'prone'; n.t = 0; }
    }
  } else if ((s.mode === 'prone' || s.mode === 'crawl') && !s.sustained && !wantProne) {
    if (waterBlocked || inp.blocked) { n.mode = 'crouch'; n.t = 0; }
    else {
      n.t = s.t + dt;
      if (n.t >= D.prone) { n.mode = inp.crouch ? 'crouch' : 'stand'; n.t = 0; }
    }
  } else if ((press || pronePress) && (inp.sprint || s.wasSprint) && inp.moving && inp.stamina >= D.minStamina && n.cd <= 0 && !inp.blocked && !waterBlocked && !s.sustained) {
    n.mode = 'dive'; n.t = 0; n.cd = D.cooldown; n.started = true; n.sustained = wantProne;
    const L = Math.hypot(inp.fwdX || 0, inp.fwdZ ?? -1) || 1; n.dirX = (inp.fwdX || 0) / L; n.dirZ = (inp.fwdZ ?? -1) / L;
  } else if (wantProne) {
    if (inp.sprint && s.sustained) {
      n.sustained = false; n.mode = 'stand'; n.t = 0;
    } else {
      n.sustained = true;
      n.mode = inp.moving ? 'crawl' : 'prone';
      n.t = 0;
    }
  } else {
    n.sustained = false;
    n.mode = inp.crouch || inp.blocked || n.waterForced ? 'crouch' : 'stand';
    n.t = 0;
  }
  if (n.mode === 'crawl') n.crawlPhase = ((s.crawlPhase || 0) + dt / C.cycle) % 1;
  else if (n.mode !== 'prone') n.crawlPhase = 0;

  const isProne = n.mode === 'prone';
  const canPeek = (n.mode === 'crouch' || isProne) && !!inp.aiming && !!inp.cover && !inp.blocked && !waterBlocked;
  if (canPeek) n.peekSide = inp.cover === 'tall' ? (inp.coverSide < 0 ? -1 : 1) : 0;
  n.peekK = s.peekK + ((canPeek ? 1 : 0) - s.peekK) * Math.min(1, P.ease * dt);
  if (n.peekK < .002) { n.peekK = 0; if (!canPeek) n.peekSide = 0; }

  const base = n.mode === 'dive' ? diveEye(n.t)
    : n.mode === 'crawl' ? C.eye
    : n.mode === 'prone' ? STANCE.prone
    : n.mode === 'crouch' ? STANCE.crouch : STANCE.stand;
  const rise = isProne ? (n.peekSide === 0 ? P.proneRise : P.proneRise * .35)
    : (n.peekSide === 0 ? P.rise : P.rise * .3);
  const leanAmt = isProne ? P.proneLean : P.lean;
  const want = base + rise * n.peekK;
  n.eye = n.mode === 'dive' ? want : s.eye + (want - s.eye) * Math.min(1, STANCE.ease * dt);
  n.lean = n.peekSide * leanAmt * n.peekK;
  n.prevCrouch = !!inp.crouch;
  n.prevProne = !!inp.prone;
  n.wasSprint = !!inp.sprint && n.mode !== 'dive' && !n.sustained;
  return n;
}
export function stanceLow(s) { return s.mode === 'dive' || s.mode === 'prone' || s.mode === 'crawl' || s.mode === 'crouch'; }
export function stancePeeking(s) { return s.peekK > .5; }
/** Multiplier on cover protection: peeking exposes head and shoulders. */
export function stanceExposure(s) { return 1 - STANCE.peek.exposure * clamp(s.peekK, 0, 1); }
/** Multiplier on walking speed (the dive itself moves by diveSpeed; crawl uses crouch base * crawl.speedMul ≈ 0.97 m/s). */
export function stanceSpeedMul(s) { return s.mode === 'crawl' ? STANCE.crawl.speedMul : s.mode === 'prone' ? .15 : s.mode === 'dive' ? 0 : 1; }
/** Multiplier on weapon spread & sway: stationary prone halves dispersion; prone-peek keeps most of that brace. */
export function stanceSpreadMul(s) { return !s ? 1 : s.mode === 'prone' ? STANCE.proneSpreadMul + .12 * clamp(s.peekK || 0, 0, 1) : 1; }
/** Camera pitch clamp (radians) for the current stance, preventing sand clipping while flat on the beach. */
export function stancePitchLimits(s) {
  if (s && (s.mode === 'prone' || s.mode === 'crawl')) {
    const pk = s.mode === 'prone' ? clamp(s.peekK || 0, 0, 1) : 0;
    return { min: STANCE.pronePitch.min - .1 * pk, max: STANCE.pronePitch.max + .04 * pk };
  }
  return { min: -1.35, max: 1.35 };
}

// ---------- 3D Height-Aware Obstruction Cover ----------
export const COVER = {
  // Vital target silhouette [bottom, top] in metres above local ground for each stance.
  profile: {
    stand: [.46, 1.82],
    crouch: [.37, 1.12],
    crouchPeek: [.44, 1.56],
    pronePeek: [.16, .82],
    crawl: [.05, .48],
    prone: [.03, .38]
  },
  solidity: {
    steel: 1, bunker: 1, seawall: 1, sandbag: 1,
    crater: .96, log: .96, shingle: .95, timber: .94, stake: .88, crate: .86
  },
  seawall: { z: -187, h: 1.29, reach: 6.5 },
  shingle: { z: -182.2, h: .45, reach: 5.4 },
  crater: { h: .48, inside: .82 },
  bluffGun: { z: -229, y: 11.15 }
};

/** [bottom, top] silhouette heights (m above target ground) for a stance object, mode name, or crouch flag. */
export function stanceSilhouette(stance, crouched = false) {
  const P = COVER.profile;
  if (!stance) return crouched ? P.crouch : P.stand;
  if (typeof stance === 'string') return P[stance] || P.stand;
  const k = clamp(stance.peekK || 0, 0, 1);
  if (stance.mode === 'dive') {
    const u = clamp((STANCE.stand - diveEye(stance.t)) / (STANCE.stand - STANCE.prone || 1), 0, 1);
    return [P.stand[0] + (P.prone[0] - P.stand[0]) * u, P.stand[1] + (P.prone[1] - P.stand[1]) * u];
  }
  if (stance.mode === 'prone') {
    if (k > 0) {
      return stance.peekSide === 0
        ? [P.prone[0] + (P.pronePeek[0] - P.prone[0]) * k, P.prone[1] + (P.pronePeek[1] - P.prone[1]) * k]
        : [P.prone[0] + .03 * k, P.prone[1] + .16 * k];
    }
    return P.prone;
  }
  if (stance.mode === 'crawl') return P.crawl;
  if (stance.mode === 'crouch') {
    if (k > 0) {
      return stance.peekSide === 0
        ? [P.crouch[0] + (P.crouchPeek[0] - P.crouch[0]) * k, P.crouch[1] + (P.crouchPeek[1] - P.crouch[1]) * k]
        : [P.crouch[0], P.crouch[1] + .16 * k];
    }
    return P.crouch;
  }
  return P.stand;
}

/**
 * 0..1 protection granted by a single obstacle against a 3D plunging/grazing shot from shooter -> target.
 * Uses exact collinear grazing height grazingY = gy + (oy + h - gy) / tEdge at the target's ground position.
 */
export function obstacleShield(shooter, target, obs, softEdge = false) {
  if (!shooter || !target || !obs) return 0;
  const gx = shooter.x, gz = shooter.z, tx = target.x, tz = target.z;
  const vx = tx - gx, vz = tz - gz, D = Math.hypot(vx, vz);
  if (!(D > .2)) return 0;
  const ux = vx / D, uz = vz / D;
  const proj = (obs.x - gx) * ux + (obs.z - gz) * uz;
  const dCenter = D - proj;
  if (proj <= .1 || dCenter < -.35) return 0;

  let align = 1, backR = 0, useBaseH = false;
  if (obs.halfL > 0 && obs.halfD > 0) {
    const pClamped = clamp(proj, 0, D), cx = gx + ux * pClamped, cz = gz + uz * pClamped;
    const co = Math.cos(obs.rot || 0), si = Math.sin(obs.rot || 0);
    const dx = cx - obs.x, dz = cz - obs.z;
    const lx = Math.abs(dx * co - dz * si), lz = Math.abs(dx * si + dz * co);
    const pad = softEdge ? .22 : .12;
    if (lx > obs.halfL + pad || lz > obs.halfD + pad) return 0;
    if (softEdge) align = clamp(Math.min((obs.halfL + pad - lx) / .35, (obs.halfD + pad - lz) / .28), 0, 1);
    backR = Math.min(Math.max(0, dCenter), Math.abs(ux * si + uz * co) * obs.halfD + Math.abs(ux * co - uz * si) * obs.halfL * .25);
  } else {
    const r = obs.r || 1, lat = Math.abs((obs.x - gx) * uz - (obs.z - gz) * ux);
    const coreScale = obs.type === 'crate' ? .72 : obs.type === 'sandbag' ? .88 : obs.type === 'stake' ? .75 : .8;
    const coreR = r * coreScale, maxR = obs.type === 'steel' ? r * .98 : coreR * (softEdge ? 1.18 : 1);
    if (lat > maxR) return 0;
    if (obs.type === 'steel' && lat > coreR) useBaseH = true;
    if (softEdge) align = clamp(1 - Math.max(0, lat - coreR * .55) / (maxR - coreR * .55 + 1e-6), 0, 1);
    backR = Math.min(Math.max(0, dCenter), coreR * .65);
  }

  const ty = target.y ?? 0, gy = shooter.y ?? (ty + COVER.bluffGun.y), oy = obs.y ?? ty;
  const rawH = obs.h ?? (obs.type === 'crate' ? .65 : obs.type === 'sandbag' ? .88 : obs.type === 'log' || obs.type === 'timber' ? .36 : 2.1);
  const effH = useBaseH ? (obs.baseH ?? rawH * .32) : rawH;
  const dBack = Math.max(0, dCenter - backR);
  if (dBack > 24) return 0;
  const tEdge = clamp((D - dBack) / D, .02, 1);
  const grazingY = gy + (oy + effH - gy) / tEdge;
  const shieldTop = grazingY - ty;

  const [profBot, profTop] = stanceSilhouette(target.stance, target.crouched);
  const fraction = clamp((shieldTop - profBot) / (profTop - profBot), 0, 1);
  // Most of a flat soldier’s hit area is below shoulder height.
  const vFrac = profTop <= .5 ? 1 - (1 - fraction) ** 2 : fraction;
  if (vFrac < .03) return 0;

  let solid = COVER.solidity[obs.type] ?? .92;
  if (obs.type === 'crate' && profTop <= .55) solid = .95;
  return clamp(vFrac * (softEdge ? (.38 + .62 * align) : 1) * solid, 0, 1);
}

function linearLipShield(shooter, target, lipZ, lipH, reach, solid, groundAt) {
  const gz = shooter.z, tz = target.z;
  if (!(gz < lipZ - .3 && tz > lipZ - .25 && tz < lipZ + reach)) return 0;
  const dz = tz - gz; if (!(Math.abs(dz) > .2)) return 0;
  const u = clamp((lipZ - gz) / dz, .02, 1);
  const ty = target.y ?? (groundAt ? groundAt(target.x, tz) : 0);
  const gy = shooter.y ?? (ty + COVER.bluffGun.y);
  const wx = shooter.x + (target.x - shooter.x) * u;
  const oy = groundAt ? groundAt(wx, lipZ) : ty;
  const grazingY = gy + (oy + lipH - gy) / u;
  const [profBot, profTop] = stanceSilhouette(target.stance, target.crouched);
  const vFrac = clamp((grazingY - ty - profBot) / (profTop - profBot || 1), 0, 1);
  if (vFrac < .03) return 0;
  const distFade = 1 - .18 * clamp((tz - lipZ - reach * .55) / (reach * .45 + 1e-6), 0, 1);
  return clamp(vFrac * solid * distFade, 0, 1);
}

function craterDefiladeShield(shooter, target, craters) {
  if (!craters || !craters.length) return 0;
  const tx = target.x, tz = target.z, ty = target.y ?? 0;
  const gy = shooter.y ?? (ty + COVER.bluffGun.y);
  const D = Math.max(1, Math.hypot(tx - shooter.x, tz - shooter.z));
  const [profBot, profTop] = stanceSilhouette(target.stance, target.crouched);
  let best = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    if (!c || (c.g && !c.g.visible) || !(c.cr > 0)) continue;
    const d = Math.hypot(tx - c.cx, tz - c.cz), lim = c.cr * COVER.crater.inside;
    if (d >= lim) continue;
    const dBack = Math.max(.12, (lim - d) * .22);
    const tEdge = clamp((D - dBack) / D, .05, 1);
    const rimH = c.coverH ?? COVER.crater.h;
    const grazingY = gy + (ty + rimH - gy) / tEdge;
    const vFrac = clamp((grazingY - ty - profBot) / (profTop - profBot || 1), 0, 1);
    if (vFrac < .03) continue;
    const bowlK = .82 + .18 * clamp(1 - d / lim, 0, 1);
    best = Math.max(best, clamp(vFrac * COVER.solidity.crater * bowlK, 0, 1));
  }
  return best;
}

/**
 * 0..1 bullet-blocking shield along the 3D ray from shooter -> target across props, craters, seawall, and shingle berm.
 */
export function rayCoverShield(shooter, target, env = {}) {
  if (!shooter || !target) return 0;
  return directionalCover(target, { ...env, shooter }, false).protection;
}

/** HUD and incoming hits share exactly the same protection; only HUD needs a prone hint. */
export function directionalCover(target, env = {}, hints = true) {
  const shooter = env.shooter || { ...COVER.bluffGun, x: target.x };
  const [, profTop] = stanceSilhouette(target.stance, target.crouched);
  const maxReach = 24;
  const tx = target.x, tz = target.z;
  let best = 0, kind = null, lowHint = false;
  const proneProbe = hints && profTop > .55 ? { ...target, stance: 'prone', crouched: true } : null;

  const list = env.props || [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || Math.abs(p.x - tx) > maxReach + 3 || Math.abs(p.z - tz) > maxReach + 3) continue;
    const s = obstacleShield(shooter, target, p);
    if (s > best) { best = s; kind = p.type || 'steel'; }
    if (proneProbe && !lowHint && s < .2 && obstacleShield(shooter, proneProbe, p) > .65) lowHint = true;
  }
  if (env.craters) {
    const cs = craterDefiladeShield(shooter, target, env.craters);
    if (cs > best) { best = cs; kind = 'crater'; }
    if (proneProbe && !lowHint && cs < .2 && craterDefiladeShield(shooter, proneProbe, env.craters) > .65) lowHint = true;
  }
  if (env.seawall !== false) {
    const wz = COVER.seawall.z, dz = tz - shooter.z;
    const wx = Math.abs(dz) > .2 ? shooter.x + (tx - shooter.x) * ((wz - shooter.z) / dz) : tx;
    const inGap = !!env.gapOpen && Math.abs(wx - (env.gapX || 0)) < (env.gapHalf ?? 3.7);
    if (!inGap) {
      const ws = linearLipShield(shooter, target, wz, COVER.seawall.h, COVER.seawall.reach, COVER.solidity.seawall, env.groundAt);
      if (ws > best) { best = ws; kind = 'seawall'; }
    }
  }
  if (env.shingle !== false) {
    const ss = linearLipShield(shooter, target, COVER.shingle.z, COVER.shingle.h, COVER.shingle.reach, COVER.solidity.shingle, env.groundAt);
    if (ss > best) { best = ss; kind = 'shingle'; }
    if (proneProbe && !lowHint && ss < .2 && linearLipShield(shooter, proneProbe, COVER.shingle.z, COVER.shingle.h, COVER.shingle.reach, COVER.solidity.shingle, env.groundAt) > .65) lowHint = true;
  }

  const st = target.stance;
  if (st && st.peekSide && st.peekK > 0) best *= stanceExposure(st);
  return { protection: best, kind, lowHint };
}

/**
 * Checks if a player shot from (ex, ey, ez) along unit (dx, dy, dz) strikes near-muzzle cover directly in front of the barrel.
 */
export function muzzleCoverHit(ex, ey, ez, dx, dy, dz, env = {}, maxDist = 2.6) {
  const hd = Math.hypot(dx, dz);
  if (!(hd > .15)) return null;
  const groundAt = env.groundAt || (() => 0);
  let best = null, bt = maxDist;

  const list = env.props || [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || Math.abs(p.x - ex) > maxDist + 3 || Math.abs(p.z - ez) > maxDist + 3) continue;
    const t = ((p.x - ex) * dx + (p.z - ez) * dz) / (hd * hd);
    if (t < .18 || t > bt) continue;
    const hx = ex + dx * t, hy = ey + dy * t, hz = ez + dz * t;
    let hitFootprint = false;
    if (p.halfL > 0 && p.halfD > 0) {
      const co = Math.cos(p.rot || 0), si = Math.sin(p.rot || 0);
      const rx = hx - p.x, rz = hz - p.z;
      hitFootprint = Math.abs(rx * co - rz * si) <= p.halfL && Math.abs(rx * si + rz * co) <= p.halfD;
    } else {
      const rad = (p.r || 1) * (p.type === 'crate' ? .68 : p.type === 'steel' ? .55 : .8);
      hitFootprint = Math.hypot(hx - p.x, hz - p.z) <= rad;
    }
    if (!hitFootprint) continue;
    const oy = p.y ?? groundAt(p.x, p.z);
    const oh = p.h ?? (p.type === 'crate' ? .65 : p.type === 'sandbag' ? .88 : p.type === 'log' || p.type === 'timber' ? .36 : 2.1);
    if (hy < oy + oh - .03 && hy >= oy - .15) {
      bt = t; best = { x: hx, y: hy, z: hz, t, type: p.type || 'cover' };
    }
  }
  if (env.craters && dy < .12) {
    const ty = groundAt(ex, ez);
    for (let i = 0; i < env.craters.length; i++) {
      const c = env.craters[i];
      if (!c || (c.g && !c.g.visible) || !(c.cr > 0)) continue;
      const d = Math.hypot(ex - c.cx, ez - c.cz), lim = c.cr * COVER.crater.inside;
      if (d >= lim) continue;
      const rimH = c.coverH ?? COVER.crater.h, t = Math.min(bt, Math.max(.45, lim - d + .35));
      const hy = ey + dy * t;
      if (t < bt && hy < ty + rimH - .04) {
        bt = t; best = { x: ex + dx * t, y: hy, z: ez + dz * t, t, type: 'crater' };
      }
    }
  }
  if (env.shingle !== false && dz < -.15 && ez > COVER.shingle.z && ez < COVER.shingle.z + 3) {
    const t = (COVER.shingle.z - ez) / dz;
    if (t >= .18 && t < bt) {
      const hx = ex + dx * t, hy = ey + dy * t;
      if (hy < groundAt(hx, COVER.shingle.z) + COVER.shingle.h - .04) {
        bt = t; best = { x: hx, y: hy, z: COVER.shingle.z, t, type: 'shingle' };
      }
    }
  }
  if (env.seawall !== false && dz < -.05) {
    const t = (COVER.seawall.z + .75 - ez) / dz;
    if (t >= .18 && t < bt) {
      const hx = ex + dx * t, hy = ey + dy * t, hz = ez + dz * t;
      const inGap = !!env.gapOpen && Math.abs(hx - (env.gapX || 0)) < (env.gapHalf ?? 3.7);
      const wy = groundAt(hx, COVER.seawall.z);
      if (!inGap && hy < wy + COVER.seawall.h - .03) {
        bt = t; best = { x: hx, y: hy, z: hz, t, type: 'seawall' };
      }
    }
  }
  return best;
}

/**
 * Shell / mortar blast & shrapnel mitigation for stance and intervening cover.
 * Prone soldiers avoid redundant knockdown spin and suffer reduced shrapnel radius and damage.
 */
export function blastDamageScale({ dist, stance, crouched = false, shield = 0, baseRadius = 7 }) {
  const prone = stanceIsProne(stance);
  const effRadius = prone ? baseRadius * .72 : crouched ? baseRadius * .9 : baseRadius;
  const concussScale = prone ? .62 : crouched ? .85 : 1;
  const knockdown = dist < 6 && !prone;
  if (!(dist >= 0) || dist >= effRadius) return { scale: 0, knockdown, concussScale };
  const stanceMul = prone ? .45 : crouched ? .78 : 1;
  const coverMul = 1 - .65 * clamp(shield, 0, 1);
  return { scale: clamp(stanceMul * coverMul, .12, 1), knockdown, concussScale };
}

// ---------- Downed squadmate rescue ----------
export const RESCUE = { range: 3.4, cancel: 4.2, patch: 3.2, bleed: 34, warn: 10, max: 3, gap: 18, phases: ['beach', 'wall', 'draw'], minD: 6, maxD: 26 };
export function rescueInit(name, now = 0) { return { name, state: 'down', t0: now, bleed: RESCUE.bleed, progress: 0, event: null }; }
/** inp: { dt, dist, start (E / HELP this tick), moving (move input held), blocked (player down / diving) } */
export function rescueStep(r, inp) {
  if (r.state === 'saved' || r.state === 'lost') return { ...r, event: null };
  const blocked = inp.blocked || inp.stance?.mode === 'dive' || inp.stance?.mode === 'crawl';
  const n = { ...r, event: null };
  n.bleed = Math.max(0, r.bleed - inp.dt * (r.state === 'patching' ? .25 : 1));
  if (r.state === 'down') { if (inp.start && inp.dist <= RESCUE.range && !blocked) { n.state = 'patching'; n.event = 'start'; } }
  else if (inp.dist > RESCUE.cancel || inp.moving || blocked) { n.state = 'down'; n.event = 'cancel'; }
  else { n.progress = Math.min(1, r.progress + inp.dt / RESCUE.patch); if (n.progress >= 1) { n.state = 'saved'; n.event = 'saved'; } }
  if (n.state !== 'saved' && n.bleed <= 0) { n.state = 'lost'; n.event = 'lost'; }
  return n;
}
/** 0 calm .. 1 about to bleed out. */
export function rescueUrgency(r) { return r.state === 'down' || r.state === 'patching' ? clamp(1 - r.bleed / RESCUE.bleed, 0, 1) : 0; }
/** Whether a new rescue moment may start in this phase of the landing. */
export function rescueTrigger({ phase, used = [], now, lastAt = -1e9, active = false, count = 0 }) {
  if (active || count >= RESCUE.max || !RESCUE.phases.includes(phase) || used.includes(phase)) return false;
  return now - lastAt >= RESCUE.gap;
}
/** Pick a squadmate to go down: minD..maxD away, preferring men ahead (toward the bluff) about 14 m off. */
export function rescuePick(cands, px, pz) {
  let best = -1, score = Infinity;
  for (let i = 0; i < (cands || []).length; i++) {
    const c = cands[i], d = Math.hypot(c.x - px, c.z - pz);
    if (!(d >= RESCUE.minD && d <= RESCUE.maxD)) continue;
    const s = Math.abs(d - 14) + (c.z > pz + 4 ? 8 : 0);
    if (s < score) { score = s; best = i; }
  }
  return best;
}

// ---------- The draw: a winding route up the bluff to the cliffside casemate ----------
export const DRAW = { bank: 3.2, halfW: 7, falloff: 8, walk: 5.6, entryZ: -192, wallZ: -193.5, cutZ: -236, slopeMinZ: -238, guard: 15, topLift: .4, nestU: [.36, .66], coverU: [.12, .22, .3, .45, .55, .75, .84] };
/** Same crest line as index.html's coastalBluff(). */
export function bluffCrest(x) { return 18 + 4.8 * Math.sin(x * .014) + 3.8 * Math.sin(x * .036 + .7) + 1.2 * Math.sin(x * .093); }
export function bluffZ(x) { return -249 + 7 * Math.sin(x * .022); }

/** Nearest point on a polyline with cumulative lengths: distance, arc fraction u, segment i, t and point. */
export function polyNearest(pts, cum, x, z) {
  let best = { d: Infinity, u: 0, i: 0, t: 0, x: pts[0].x, z: pts[0].z };
  const total = cum[cum.length - 1] || 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1;
    const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / L2, 0, 1), px = a.x + vx * t, pz = a.z + vz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, u: (cum[i] + t * (cum[i + 1] - cum[i])) / total, i, t, x: px, z: pz };
  }
  return best;
}

/**
 * Build the draw from where the wire was blown. Deterministic for a given gap and guns.
 * base(x, z): terrain height before the cut. gunXs: bluff bunker x positions the route must avoid.
 */
export function drawLayout(gapX, gunXs = [], base = () => 0) {
  const clear = (s, sh) => [gapX + s * 8 + sh * .8, gapX + sh - s * 6, gapX + sh + s * 3, gapX + sh + s * 10].every(x => gunXs.every(g => Math.abs(x - g) >= DRAW.guard));
  let s = gapX > 0 ? -1 : 1, shift = 0;
  search: for (const sh of [0, 6, -6, 12, -12, 18, -18, 24, -24, 30, -30]) for (const ss of [s, -s]) if (clear(ss, sh)) { s = ss; shift = sh; break search; }
  const xc = gapX + shift, bz = bluffZ(xc);
  const top = Math.max(bluffCrest(xc - 6), bluffCrest(xc), bluffCrest(xc + 6)) + DRAW.topLift;
  const raw = [[gapX, DRAW.entryZ], [gapX + s * 6, -203], [gapX - s * 5 + shift * .4, -214], [gapX + s * 8 + shift * .8, -226],
    [xc - s * 6, -236], [xc + s * 3, -244], [xc - s * 2, bz - 4], [xc - s * 3, bz - 11]];
  const pts = raw.map(([x, z]) => ({ x, z, y: 0 })), cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const len = cum[cum.length - 1], topU = cum[6] / len, y0 = base(pts[0].x, pts[0].z);
  // Floor hugs the old slope to the bunker line, climbs into the cut, levels out at the crest.
  for (let i = 0; i < pts.length; i++) pts[i].y = Math.max(base(pts[i].x, pts[i].z), y0 + (top - y0) * Math.pow(clamp(cum[i] / len / topU, 0, 1), 1.55));
  const at = u => {
    const L = clamp(u, 0, 1) * len; let i = 0; while (i < cum.length - 2 && cum[i + 1] < L) i++;
    const t = (L - cum[i]) / ((cum[i + 1] - cum[i]) || 1), a = pts[i], b = pts[i + 1];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dz: b.z - a.z };
  };
  const side = (p, off) => { const L = Math.hypot(p.dx, p.dz) || 1; return { x: p.x - p.dz / L * off, z: p.z + p.dx / L * off }; };
  const nests = DRAW.nestU.map((u, i) => { const p = at(u), q = side(p, (i % 2 ? -1 : 1) * 4.4); return { x: q.x, z: q.z, y: p.y, u, face: Math.atan2(p.dx, p.dz) + Math.PI }; });
  const cover = DRAW.coverU.map((u, i) => { const p = at(u), q = side(p, (i % 2 ? 1 : -1) * 2.7); return { x: q.x, z: q.z, y: p.y, u, rot: Math.atan2(p.dx, p.dz) + Math.PI / 2 }; });
  const casemate = { x: xc + s * 11, z: bz - 13, y: top, w: 9, d: 7, h: 3.4 };
  const plateau = { x: xc + s * 4, z: bz - 13, rx: 22, rz: 11, y: top };
  const overlook = { x: xc - s * 4, z: bz - 5, y: top };
  return { gapX, s, xc, shift, bz, top, pts, cum, len, topU, nests, cover, casemate, plateau, overlook, rally: { x: xc - s * 9, z: bz - 17 } };
}

/** Point, floor height and direction of travel at arc fraction u of the draw. */
export function drawAt(L, u) {
  const len = L.len, cum = L.cum, pts = L.pts, D = clamp(u, 0, 1) * len; let i = 0; while (i < cum.length - 2 && cum[i + 1] < D) i++;
  const t = (D - cum[i]) / ((cum[i + 1] - cum[i]) || 1), a = pts[i], b = pts[i + 1];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dz: b.z - a.z };
}
function plateauE(L, x, z) { const P = L.plateau; return Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz); }
/** Floor height and blend weight of the draw at a point. w = 0 leaves the original terrain alone. */
export function drawField(L, x, z) {
  const near = polyNearest(L.pts, L.cum, x, z), a = L.pts[near.i], b = L.pts[near.i + 1], P = L.plateau, e = plateauE(L, x, z);
  let floor = a.y + (b.y - a.y) * near.t, w = 1 - smooth((near.d - DRAW.halfW) / DRAW.falloff);
  // Banks rise either side of the path once it is into the bluff, so the cut reads as a ravine.
  floor += DRAW.bank * smooth((near.u - .18) / .2) * Math.sin(Math.PI * clamp((near.d - DRAW.halfW) / DRAW.falloff, 0, 1));
  const pw = 1 - smooth((e - 1) * Math.min(P.rx, P.rz) / DRAW.falloff);
  if (pw >= w) { floor = w > 0 ? floor + (P.y - floor) * (pw - w * .5) / (pw + 1e-9) : P.y; w = pw; }
  w *= smooth((DRAW.wallZ - z) / 4.5); // nothing changes at the seawall and wire
  return { floor, w: clamp(w, 0, 1), u: near.u, d: near.d, e };
}
/** Height added to terrain at (x, z) whose original height is `base`. Never lowers the ground. */
export function drawLiftAt(L, x, z, base) {
  if (!L || z > DRAW.wallZ) return 0;
  const f = drawField(L, x, z); return f.w > 0 ? f.w * Math.max(0, f.floor - base) : 0;
}
/** Inside the cut (past the old bluff limit) the player stays on the path or the plateau. The open slope is unchanged. */
export function drawConfine(L, x, z) {
  if (!L || z > DRAW.cutZ) return { x, z, inside: true };
  const near = polyNearest(L.pts, L.cum, x, z), P = L.plateau, e = plateauE(L, x, z);
  if (near.d <= DRAW.walk || e <= .9) return { x, z, inside: true };
  const k = DRAW.walk / near.d, c1 = { x: near.x + (x - near.x) * k, z: near.z + (z - near.z) * k };
  const c2 = { x: P.x + (x - P.x) * .9 / e, z: P.z + (z - P.z) * .9 / e };
  const p = Math.hypot(c1.x - x, c1.z - z) <= Math.hypot(c2.x - x, c2.z - z) ? c1 : c2;
  return { x: p.x, z: p.z, inside: false };
}
/** How far inland the player may go here: the old bluff limit, or the back of the plateau inside the draw. */
export function drawMinZ(L, x, z) {
  if (!L) return DRAW.slopeMinZ;
  const near = polyNearest(L.pts, L.cum, x, z);
  return near.d <= DRAW.walk + 1.5 || plateauE(L, x, z) <= 1.05 ? L.plateau.z - L.plateau.rz * .9 : DRAW.slopeMinZ;
}
/** Where a point lies relative to the casemate's seaward embrasure (+z): in its field of fire, on its flank or behind it. */
export function casemateArc(cm, px, pz) {
  const dx = px - cm.x, dz = pz - cm.z, dist = Math.hypot(dx, dz), angle = Math.atan2(Math.abs(dx), dz);
  return { dist, angle, front: angle < 1.05 && dist < 90, flank: dist <= 12.5 && angle >= 1.2, behind: angle > 2.1 };
}

// ---------- Mission progression ----------
export const ARC_STEPS = ['closed', 'gap', 'draw', 'crest', 'casemate', 'done'];
export function arcInit(nNests = 2) { return { step: 'closed', opened: false, passed: false, nests: Array(nNests).fill(false), overlook: false, casemate: false, u: 0 }; }
export function arcReduce(st, ev) {
  if (ev.type === 'reset') return arcInit(st.nests.length);
  const n = { ...st, nests: st.nests.slice() };
  if (ev.type === 'open') n.opened = true;
  else if (ev.type === 'pass' && n.opened) n.passed = true;
  else if (ev.type === 'progress' && n.passed) n.u = Math.max(n.u, clamp(ev.u, 0, 1));
  else if (ev.type === 'nest' && n.opened && ev.i >= 0 && ev.i < n.nests.length) n.nests[ev.i] = true;
  else if (ev.type === 'overlook' && n.passed) n.overlook = true;
  else if (ev.type === 'casemate' && n.opened) { n.casemate = true; n.passed = true; }
  n.step = !n.opened ? 'closed' : n.casemate ? 'done' : !n.passed ? 'gap' : n.nests.some(c => !c) ? 'draw' : !n.overlook ? 'crest' : 'casemate';
  return n;
}
/** A.stage the rest of the game reads: 2 = wire blown, 3 = through the gap. */
export function arcAssaultStage(st) { return !st.opened ? null : st.passed ? 3 : 2; }
export function arcObjective(st) {
  const next = st.nests.findIndex(c => !c);
  switch (st.step) {
    case 'gap': return { key: 'gap', mission: 'TASK: THROUGH THE GAP', text: 'The wire is blown. Through the gap and up the draw. Sandbags give cover; smoke (X) blinds the guns.' };
    case 'draw': return { key: 'nest' + next, mission: 'TASK: CLIMB THE DRAW', text: `MG nest ${next + 1} of ${st.nests.length} covers the draw. Smoke it (X), rush it while it reloads, or put rounds on the gunner. Move sandbag to sandbag.` };
    case 'crest': return { key: 'crest', mission: 'TASK: TAKE THE CREST', text: 'The draw is clear. Climb to the crest and look back over the beach.' };
    case 'casemate': return { key: 'casemate', mission: 'TASK: FLANK THE CASEMATE', text: 'The casemate is shelling the beach. Stay out of its slit; work round to its flank and throw a grenade (G).' };
    case 'done': return { key: 'done', mission: 'TASK: RALLY ON THE CREST', text: 'The casemate is silent. Rally beneath the white pennant.' };
    default: return { key: 'closed', mission: '', text: '' };
  }
}
/** A nest falls to three rounds on the gunner, a grenade, or a man on top of it. */
export const NEST = { hp: 3, overrun: 3.6, range: 70, burst: [5, 10], pause: [.8, 1.9], reload: [3.5, 5], belt: 40, hit: .2, dmg: [9, 17], beaten: 1.2, flankU: .05, flankD: 12 };
export function nestHit(n, rounds = 1) { const hp = Math.max(0, n.hp - rounds); return { ...n, hp, dead: n.dead || hp <= 0 }; }
export function nestOverrun(n, px, pz) { return !n.dead && Math.hypot(px - n.x, pz - n.z) <= NEST.overrun; }
/** Past a live nest on the route and close to it: the gunner is taken from behind. */
export function nestFlanked(n, pu, px, pz) { return !n.dead && pu > n.u + NEST.flankU && Math.hypot(px - n.x, pz - n.z) <= NEST.flankD; }
