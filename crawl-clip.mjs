// A low elbow-and-belly crawl, baked at load time. The soldier model ships no crawl, and its
// Swim_Fwd_Loop strokes read as swimming on dry sand. Only one still frame of that clip is used:
// a level, face-down torso. Arms and legs are then posed by two-bone IK every key:
// forearms drag flat on the sand, and the knee opposite the reaching elbow draws up the side.

export const CRAWL = {
  DURATION: 1.6,   // seconds per full left+right cycle at timeScale 1
  TRAVEL_SPEED: .425, // metres/second at 1x: .34 m supporting-hand sweep per .8 s half-cycle
  KEYS: 24,
  BELLY: .155,      // sand plane below the hips, metres (model space)
  REACH: [.12, .46], // hand ahead of the shoulder: pulled back .. fully reached
  HAND_W: .2,      // hand out from the shoulder, sideways
  HAND_LIFT: .07,  // how far a recovering hand clears the sand
  FOOT_BACK: [-.8, -.42], // foot along the body from the hip joint: trailing .. drawn up
  FOOT_W: [.1, .34],      // foot out to the side: trailing .. drawn up (frog leg)
  HIP_YAW: .09,    // hips swing toward the drawn-up knee
};

// Reach of each limb (0 trailing .. 1 forward) at cycle phase p. The arm that reaches is matched by
// the opposite knee drawing up, the way a man pulls himself flat across the ground.
// Each forearm spends half a cycle planted: its hand retreats at constant speed relative
// to the soldier as the body travels forward. The other hand recovers in a low arc.
function contactPhase(p) {
  const q = ((p % 1) + 1) % 1;
  if (q < .5) return { reach: 1 - q * 2, lift: 0, planted: true };
  const u = (q - .5) * 2, ease = u * u * (3 - 2 * u);
  return { reach: ease, lift: Math.sin(Math.PI * u), planted: false };
}
export function crawlLimbs(p) {
  const left = contactPhase(p), right = contactPhase(p + .5);
  const swing = Math.sin(2 * Math.PI * p), reach = Math.cos(2 * Math.PI * p);
  return {
    armL: left.reach, armR: right.reach,
    kneeR: left.reach, kneeL: right.reach,
    liftL: left.lift, liftR: right.lift,
    plantL: left.planted, plantR: right.planted,
    // Small counter-rotation of shoulders/hips and weight transfer over the planted forearm.
    hipYaw: -.055 * reach, shoulderYaw: .07 * reach,
    shoulderRoll: .05 * swing, shoulderPitch: -.024 * Math.cos(4 * Math.PI * p),
    bodySide: .026 * swing, bodyFwd: .013 * Math.sin(4 * Math.PI * p),
    bodyLift: -.007 * (1 - Math.cos(4 * Math.PI * p)),
    headPitch: .035 + .012 * Math.sin(4 * Math.PI * p),
    lookYaw: -.022 * reach,
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
export function handTarget(limbs, side) {
  const k = side === 'L' ? limbs.armL : limbs.armR, lift = side === 'L' ? limbs.liftL : limbs.liftR;
  return { fwd: lerp(CRAWL.REACH[0], CRAWL.REACH[1], k), out: CRAWL.HAND_W, up: .04 + CRAWL.HAND_LIFT * lift, planted: side === 'L' ? limbs.plantL : limbs.plantR };
}
export function footTarget(limbs, side) {
  const k = side === 'L' ? limbs.kneeL : limbs.kneeR;
  return { fwd: lerp(CRAWL.FOOT_BACK[0], CRAWL.FOOT_BACK[1], k), out: lerp(CRAWL.FOOT_W[0], CRAWL.FOOT_W[1], k), up: .06 + .03 * k };
}

// Bake the clip. `root` is a clone of the soldier scene; `swim` is the model's swim clip.
export function bakeCrawlClip(THREE, root, swim, place = { pitch: .22, lift: -.84, scale: .95 }) {
  const V = (...xyz) => new THREE.Vector3(...xyz), Q = () => new THREE.Quaternion();
  const bone = n => root.getObjectByName(n);
  const need = ['DEF-hips', 'DEF-neck', 'DEF-shoulderL', 'DEF-shoulderR'];
  for (const s of 'LR') need.push('DEF-upper_arm' + s, 'DEF-forearm' + s, 'DEF-hand' + s, 'DEF-thigh' + s, 'DEF-shin' + s, 'DEF-foot' + s);
  if (!swim || need.some(n => !bone(n))) return null;
  // Bake in the same placement the game gives a crawling man, so "the sand" is world y = 0.
  const holder = new THREE.Group(); holder.add(root); root.scale.setScalar(place.scale);
  holder.rotation.set(place.pitch, Math.PI, 0, 'YXZ'); holder.position.y = place.lift; holder.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(swim).play();
  const wp = (n, v = V()) => bone(n).getWorldPosition(v);
  const pose = t => { act.time = t; mixer.update(0); holder.updateMatrixWorld(true); };
  // The still frame: shoulders most level, so the torso lies square on the sand.
  let t0 = 0, best = Infinity;
  for (let i = 0; i < 32; i++) {
    const t = swim.duration * i / 32; pose(t);
    const tilt = Math.abs(wp('DEF-shoulderL').y - wp('DEF-shoulderR').y);
    if (tilt < best) { best = tilt; t0 = t; }
  }
  const aim = (b, from, to, w = 1) => {
    const q = Q().setFromUnitVectors(from.normalize(), to.normalize()), wq = b.getWorldQuaternion(Q()).premultiply(q);
    const pq = b.parent.getWorldQuaternion(Q()).invert().multiply(wq);
    b.quaternion.slerp(pq, w); b.updateMatrixWorld(true);
  };
  // World-space spine corrections: torso/neck rotation on top of the neutral prone pose.
  // All rotations are baked into the clip, not solved during rendering.
  const turn = (b, axis, rad) => {
    if (!b || !rad) return;
    const world = b.getWorldQuaternion(Q());
    const q = Q().setFromAxisAngle(axis, rad).multiply(world);
    const parent = b.parent.getWorldQuaternion(Q()).invert();
    b.quaternion.copy(parent.multiply(q));
    b.updateMatrixWorld(true);
  };
  const ik = (a, m, e, target, pole) => {
    const A = wp(a), B = wp(m), C = wp(e), la = A.distanceTo(B), lb = B.distanceTo(C);
    const d = V().subVectors(target, A), dist = Math.min(Math.max(d.length(), .05), (la + lb) * .995); d.normalize();
    const ca = Math.min(1, Math.max(-1, (la * la + dist * dist - lb * lb) / (2 * la * dist))), sa = Math.sqrt(1 - ca * ca);
    const bend = V().subVectors(pole, A); bend.addScaledVector(d, -bend.dot(d)).normalize();
    // The elbow/knee lies on a circle normal to the limb axis. Pick the
    // point on the outward half of that circle at the requested sand height.
    const knee = V().copy(A).addScaledVector(d, la * ca);
    const across = V().crossVectors(d, V(0, 1, 0));
    if (across.lengthSq() > 1e-6 && sa > 1e-6) {
      across.normalize();
      const up = V().crossVectors(across, d);
      if (across.dot(bend) < 0) across.negate();
      const y = Math.max(-1, Math.min(1, (pole.y - knee.y) / (la * sa * up.y)));
      bend.copy(up).multiplyScalar(y).addScaledVector(across, Math.sqrt(1 - y * y));
    }
    knee.addScaledVector(bend, la * sa);
    aim(bone(a), V().subVectors(B, A), knee.sub(A));
    const B2 = wp(m), C2 = wp(e), tip = V().copy(A).addScaledVector(d, dist);
    aim(bone(m), V().subVectors(C2, B2), tip.sub(B2));
  };
  const bones = []; root.traverse(o => { if (o.isBone && !/DEF-(f_|thumb)/.test(o.name)) bones.push(o); });
  // Three caches repeated samples. Restore the neutral skeleton explicitly so
  // procedural offsets cannot accumulate from one key to the next.
  pose(t0);
  const rest = bones.map(b => [b, b.position.clone(), b.quaternion.clone()]);
  const shoulders = { L: wp('DEF-upper_armL'), R: wp('DEF-upper_armR') };
  const frame = root.userData.propGripFrame;
  // The bind geometry mirrors its third axis. A quaternion cannot encode
  // reflection, so rebuild a right-handed basis from barrel and sight axes.
  const gripInverse = frame && Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    V().fromArray(frame, 0).normalize(), V().fromArray(frame, 4).normalize(),
    V().crossVectors(V().fromArray(frame, 0), V().fromArray(frame, 4)).normalize()
  )).invert();
  const times = [], quats = new Map(bones.map(b => [b, []])), hipPos = [];
  for (let k = 0; k <= CRAWL.KEYS; k++) {
    const p = k / CRAWL.KEYS;
    for (const [b, pos, quat] of rest) { b.position.copy(pos); b.quaternion.copy(quat); }
    holder.updateMatrixWorld(true);
    // Body frame: F toward the head, S to the soldier's left, U out of his back.
    const H = wp('DEF-hips'), N = wp('DEF-neck');
    const F = V().subVectors(N, H); F.y = 0; F.normalize();
    const U = V(0, 1, 0), S = V().crossVectors(U, F).normalize();
    if (V().subVectors(wp('DEF-shoulderL'), wp('DEF-shoulderR')).dot(S) < 0) S.negate();
    const ground = 0, L = crawlLimbs(p);
    const hips = bone('DEF-hips');
    // A measured, low body surge and side-to-side weight shift. Use parent space for
    // the hip offset so the motion also works when the model root is rotated/scaled.
    const shifted = V().copy(H).addScaledVector(F, L.bodyFwd).addScaledVector(S, L.bodySide);
    shifted.y = CRAWL.BELLY + L.bodyLift;
    hips.position.copy(hips.parent.worldToLocal(shifted));
    holder.updateMatrixWorld(true);
    turn(hips, U, L.hipYaw);
    turn(bone('DEF-spine002'), U, L.shoulderYaw * .5);
    turn(bone('DEF-spine003'), U, L.shoulderYaw * .5);
    turn(bone('DEF-spine003'), F, L.shoulderRoll);
    turn(bone('DEF-spine002'), S, -.19 + L.shoulderPitch);
    // Counter-steer the head so the soldier still looks ahead while the shoulders work.
    turn(bone('DEF-neck'), U, -L.shoulderYaw * .55 + L.lookYaw);
    turn(bone('DEF-neck'), S, -.12 - L.headPitch);
    holder.updateMatrixWorld(true);
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1, sh = wp('DEF-upper_arm' + s), h = handTarget(L, s);
      // Anchor to the neutral shoulder, independent of the rolling chest.
      const target = V().copy(shoulders[s]).addScaledVector(F, h.fwd).addScaledVector(S, sg * h.out);
      target.y = ground + h.up + (s === 'R' && gripInverse ? .055 : 0);
      const pole = V().copy(sh).addScaledVector(S, sg * .5).addScaledVector(F, -.3);
      pole.y = ground + .047 + h.up * .16; // elbows slide beside the ribs, not below the sand
      ik('DEF-upper_arm' + s, 'DEF-forearm' + s, 'DEF-hand' + s, target, pole);
      // The rifle is bound to the right palm along its local grip X axis.
      // Carry it on its side, with a small delayed rise as the arm recovers.
      if (s === 'R' && gripInverse) {
        const muzzle = F.clone().addScaledVector(S, .39).addScaledVector(U, .03 + .02 * Math.sin(2 * Math.PI * p - .5)).normalize();
        const normal = V().crossVectors(muzzle, S).normalize();
        const world = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(muzzle, V().crossVectors(normal, muzzle), normal)).multiply(gripInverse);
        const hand = bone('DEF-handR');
        hand.quaternion.copy(hand.parent.getWorldQuaternion(Q()).invert().multiply(world));
        hand.updateMatrixWorld(true);
        continue;
      }
      // Hand lies flat ahead of the forearm.
      const fa = wp('DEF-forearm' + s), hd = wp('DEF-hand' + s), dir = V().subVectors(hd, fa); dir.y = 0;
      const fn = wp('DEF-hand' + s).add(V().copy(dir).normalize().multiplyScalar(.1));
      const c = bone('DEF-f_middle01' + s) || bone('DEF-hand' + s).children[0];
      if (c) aim(bone('DEF-hand' + s), V().subVectors(c.getWorldPosition(V()), hd), fn.sub(hd));
    }
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1, hp = wp('DEF-thigh' + s), f = footTarget(L, s);
      const target = V().copy(hp).addScaledVector(F, f.fwd).addScaledVector(S, sg * f.out); target.y = ground + f.up;
      const pole = V().copy(hp).addScaledVector(S, sg * 1.2).addScaledVector(F, -.2); pole.y = ground + .067; // knee out to the side, along the sand
      ik('DEF-thigh' + s, 'DEF-shin' + s, 'DEF-foot' + s, target, pole);
      // Boots lie flat, toes trailing back and turned out, instead of the swimmer's pointed kick.
      const ft = wp('DEF-foot' + s), toe = bone('DEF-toe' + s);
      if (toe) {
        const want = V().copy(ft).addScaledVector(F, -.14).addScaledVector(S, sg * .05); want.y = ground + .01;
        aim(bone('DEF-foot' + s), V().subVectors(toe.getWorldPosition(V()), ft), want.sub(ft));
        const tp = toe.getWorldPosition(V()), tc = toe.children[0];
        if (tc) { const w2 = V().copy(tp).addScaledVector(F, -.08); w2.y = ground; aim(toe, V().subVectors(tc.getWorldPosition(V()), tp), w2.sub(tp)); }
      }
    }
    times.push(p * CRAWL.DURATION);
    for (const b of bones) quats.get(b).push(...b.quaternion.toArray());
    hipPos.push(...hips.position.toArray());
  }
  act.stop();
  const tracks = bones.map(b => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, quats.get(b)));
  tracks.push(new THREE.VectorKeyframeTrack('DEF-hips.position', times, hipPos));
  const clip = new THREE.AnimationClip('Crawl', CRAWL.DURATION, tracks);
  // Report where the extremities sit, so tests can check nothing kicks up off the sand.
  let maxFoot = -Infinity, maxHand = -Infinity; const a2 = mixer.clipAction(clip).play();
  for (let k = 0; k < 8; k++) { a2.time = CRAWL.DURATION * k / 8; mixer.update(0); holder.updateMatrixWorld(true);
    for (const s of 'LR') { for (const n of ['DEF-foot', 'DEF-toe', 'DEF-shin']) if (bone(n + s)) maxFoot = Math.max(maxFoot, wp(n + s).y); maxHand = Math.max(maxHand, wp('DEF-hand' + s).y); } }
  mixer.stopAllAction(); mixer.uncacheRoot(root); holder.remove(root);
  clip.userData = { source: 'baked-crawl', still: t0, maxFoot, maxHand };
  return clip;
}
