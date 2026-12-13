// Measured from the supporting foot in gi.glb, in metres per second of clip
// time. The left boot reaches forward at phase 0 in Walk and .95 in Jog.
const walkSpeed = 1.1,
  jogSpeed = 5.9;
const clamp = (x) => Math.max(0, Math.min(1, x));
const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export function createStride(stand, walk, jog, scale) {
  const walkSeconds = walk.getClip().duration,
    jogSeconds = jog.getClip().duration;
  const shortStep = walkSeconds * walkSpeed,
    longStep = jogSeconds * jogSpeed;
  let moving = 0,
    running = 0,
    phase = 0;
  // Sample both clips at the same foot contact. Independent clocks drift
  // apart during a long walk and can swap the supporting leg on Shift.
  walk.timeScale = jog.timeScale = 0;
  walk.setEffectiveWeight(0);
  jog.setEffectiveWeight(0);
  return (dt, speed, jogging) => {
    const metres = Math.max(0, speed) / scale;
    const target = jogging ? 1 : clamp((metres - 1.7) / 3.3);
    moving = approach(moving, clamp(metres / 0.7), 16, dt);
    running = approach(running, target, 10, dt);
    const length = shortStep + running * (longStep - shortStep);
    phase = (phase + (metres * dt) / length) % 1;
    walk.time = phase * walkSeconds;
    jog.time = ((phase + 0.95) % 1) * jogSeconds;
    stand.setEffectiveWeight(1 - moving);
    walk.setEffectiveWeight(moving * (1 - running));
    jog.setEffectiveWeight(moving * running);
  };
}
