// Metres in the existing field-book coordinate system. The bank, verge,
// cart track, cast and camera all sample the same surface after a reload.
export const tankX = 3.7, tankZ = -6.5;
export function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function track(z) {
  return -1.52 + 0.92 * Math.sin(0.42 * z - 0.2)
    - 1.82 * smooth(5, 11, -z) + 1.05 * smooth(7, 12, z);
}

export function yard(x, z) {
  // Keep the blanket, paper and tower foundations on a single level.
  const roll = Math.hypot((x - 0.24) / 2.75, (z + 2.36) / 1.85);
  const tower = Math.max(Math.abs(x - tankX), Math.abs(z - tankZ)) / 2.42;
  return 1 - smooth(1, 1.68, Math.min(roll, tower));
}

export function laneWeight(x, z) {
  const edge = 0.12 * Math.sin(z * 2.2) + 0.085 * Math.sin(3.6 * x + z);
  return 1 - smooth(1.09, 1.68, Math.abs(x - track(z)) + edge);
}

export function surfaceAt(x, z) {
  if (laneWeight(x, z) > 0.48 || Math.hypot(x - 0.4, z + 2.5) < 2.2) return 'lane';
  return 'grass';
}

export function bluffY(x, z) {
  const d = Math.abs(x - track(z));
  const verge = smooth(1, 3.9, d);
  const fold = Math.sin(x * 0.51 + z * 0.66) * Math.cos(x * 0.34 - z * 0.21);
  const bank = smooth(1.9, 7.8, d) * (0.46 + 0.22 * Math.sin(z * 0.54 + x * 0.25));
  const hollow = 0.032 * (1 - smooth(0.06, 0.28, Math.abs(d - 0.78)));
  const fall = -1.14 * smooth(0, 14, z) + 0.32 * smooth(6, 16, -z);
  const rolled = fall + bank + verge * (0.16 * fold + 0.06 * Math.cos(z * 1.25)) - hollow;
  const inland = smooth(11.5, 19, -z);
  const lip = rolled * (1 - yard(x, z)) * (1 - inland) + 0.12 * inland;
  if (z < 13.5) return lip;
  // A continuous tumble of chalk down to the shingle, then a low tidal shelf.
  const coast = 43 + 1.34 * Math.sin(x * 0.13) + 0.49 * Math.cos(x * 0.35);
  const sand = -11.87 - 0.063 * (z - coast) + 0.07 * fold;
  const descent = smooth(13.5, 21 + 1.2 * Math.cos(x * 0.27), z);
  return lip + (sand - lip) * descent + (0.88 * fold + 0.46) * descent * (1 - descent) * 3;
}
