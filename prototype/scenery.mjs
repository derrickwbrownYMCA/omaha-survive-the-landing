import * as T from 'three';

// Bake repeated shapes into a handful of instanced draws. A seeded layout keeps paths
// and sightlines identical whenever a scene is revisited.
export function scenery(land) {
  const base = new T.Group();
  let seed = land ? 717 : 706;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const groups = new Map();
  const dummy = new T.Object3D();
  const box = new T.BoxGeometry(),
    stone = new T.DodecahedronGeometry(0.5),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 9),
    tip = new T.ConeGeometry(0.55, 1, 5),
    cone = new T.ConeGeometry(0.68, 1, 4);
  function add(geo, c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    dummy.updateMatrix();
    if (!groups.has(geo)) groups.set(geo, []);
    groups.get(geo).push([dummy.matrix.clone(), new T.Color(c)]);
  }
  const block = (...a) => add(box, ...a);
  const timber = () => pick([0x715a44, 0x66513d, 0x503e31, 0x826343]);
  const greens = () => pick([0x475134, 0x6a733f, 0x515d32, 0x35472f, 0x7b8346]);
  function tree(x, z, h, r = 1.7) {
    add(pole, 0x594632, x, h * 0.32, z, 0.12 * r, h * 0.67, 0.12 * r, 0, (rng() - 0.5) * 0.13);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const size = r * (0.68 + rng() * 0.54);
      add(
        stone,
        greens(),
        x + Math.sin(a) * r * 0.42,
        h * (0.66 + rng() * 0.29),
        z + Math.cos(a) * r * 0.42,
        size,
        h * 0.47,
        size,
        a,
      );
    }
  }
  function fence(x, z, n, axis = 1) {
    for (let i = 0; i <= n; i++) {
      block(
        timber(),
        x + i * axis,
        0.49,
        z + i * (1 - axis),
        0.11,
        1 + rng() * 0.2,
        0.11,
        0,
        (rng() - 0.5) * 0.13,
      );
      if (i < n)
        for (const y of [0.38, 0.8])
          block(
            timber(),
            x + (i + 0.5) * axis,
            y,
            z + (i + 0.5) * (1 - axis),
            axis ? 1.03 : 0.065,
            0.115,
            axis ? 0.065 : 1.03,
          );
    }
  }
  function home(x, z, w, h, roof, shutter = 0x485c5d) {
    const d = w * 0.73;
    block(0xc1af91, x, h * 0.5, z, w, h, d);
    block(0x857b68, x, 0.2, z, w + 0.1, 0.42, d + 0.1);
    for (const s of [-1, 1]) {
      block(
        roof,
        x,
        h + 0.59,
        z + s * d * 0.25,
        w + 0.56,
        0.21,
        Math.hypot(d * 0.5, 1.32) + 0.32,
        0,
        0,
        s * Math.atan2(1.32, d * 0.5),
      );
      for (let i = 0; i < 6; i++)
        block(0xc1af91, x, h + 0.11 + i * 0.21, z, w - 0.01, 0.219, d * (1 - i / 6));
      const xx = x + s * w * 0.32;
      block(0x655646, xx, h * 0.56, z + d * 0.5, 0.97, 1.36, 0.075);
      block(0x283232, xx, h * 0.56, z + d * 0.5 + 0.06, 0.8, 1.15, 0.066);
      block(0xeee2c3, xx, h * 0.56, z + d * 0.5 + 0.1, 0.052, 1.2, 0.04);
      block(0xeee2c3, xx, h * 0.56, z + d * 0.5 + 0.1, 0.9, 0.045, 0.04);
      for (const a of [-1, 1])
        block(shutter, xx + a * 0.7, h * 0.56, z + d * 0.5 + 0.1, 0.41, 1.29, 0.095);
    }
    block(0x51463b, x, 1.03, z + d * 0.5, 1.33, 2.13, 0.16);
    block(shutter, x, 1.01, z + d * 0.5 + 0.11, 1.13, 2, 0.12);
    for (const y of [0.3, 1.69]) block(timber(), x, y, z + d * 0.5 + 0.19, 1.18, 0.12, 0.11);
    block(0x8b6354, x - w * 0.3, h + 0.68, z - 0.6, 0.6, 2.7, 0.56);
    block(0x583b30, x - w * 0.3, h + 2.07, z - 0.6, 0.75, 0.21, 0.73);
  }
  function crates(x, z, n) {
    for (let i = 0; i < n; i++) {
      const xx = x + (i % 2) * 0.94,
        y = 0.33 + Math.floor(i / 2) * 0.68;
      block(timber(), xx, y, z, 0.88, 0.64, 0.7);
      for (const s of [-1, 1]) block(0xb09668, xx + s * 0.33, y, z, 0.066, 0.68, 0.73);
      block(0x443f34, xx, y + 0.12, z + 0.36, 0.24, 0.06, 0.02);
    }
  }
  function cypress(x, z, h) {
    add(pole, timber(), x, h * 0.38, z, 0.2, h * 0.76, 0.2);
    for (let i = 0; i < 3; i++)
      add(
        stone,
        greens(),
        x + (rng() - 0.5) * 0.36,
        h * (0.45 + i * 0.16),
        z,
        h * 0.21,
        h * 0.6,
        h * 0.23,
        i,
      );
  }
  function post(x, z, h) {
    add(pole, 0x504839, x, h / 2, z, 0.18, h, 0.18, 0, 0.025);
    for (const y of [h - 0.35, h - 0.85]) {
      block(0x705237, x - 0.1, y, z, 2.25, 0.095, 0.18);
      for (const dx of [-1, -0.42, 0.42, 1])
        add(pole, 0x273132, x + dx - 0.1, y + 0.095, z, 0.08, 0.22, 0.08);
    }
  }
  function cable(x, z, toX, toZ, y) {
    const path = [],
      mat = new T.LineBasicMaterial({ color: 0x262926 });
    for (let i = 0; i <= 20; i++)
      path.push(
        new T.Vector3(
          x + ((toX - x) * i) / 20,
          y - 1.2 * Math.sin((Math.PI * i) / 20),
          z + ((toZ - z) * i) / 20,
        ),
      );
    base.add(new T.Line(new T.BufferGeometry().setFromPoints(path), mat));
  }
  // Worn ground and the small debris along the high-water mark.
  const ground = land ? 0x938b59 : 0xc6b38d;
  block(ground, 11, -0.31, 2, 39, 0.61, 62);
  for (let i = 0; i < 2050; i++) {
    const x = rng() * 29 - 8.45,
      z = rng() * 39 - 25;
    const r = 0.04 + rng() * 0.48;
    add(
      stone,
      land ? pick([0x8b8455, 0x716e47, 0xaba070]) : pick([0xb3a17f, 0xd5c3a3, 0x948366]),
      x,
      -0.006,
      z,
      r * (land ? 1 : 2.3),
      rng() * 0.042 + 0.018,
      r * 0.66,
      rng() * 0.4,
    );
  }
  for (let i = 0; i < 850; i++) {
    const x = -8.6 + rng() * 28,
      z = rng() * 40 - 26;
    if (
      (!land && x < 7.9 && z > -6.8) ||
      (land && Math.abs(x) < 7.6 && Math.abs(z) < 6.8 && rng() > 0.08)
    )
      continue;
    for (let j = 0; j < 5; j++)
      add(
        tip,
        land ? greens() : pick([0x877847, 0xaca06a, 0x746946]),
        x + rng() * 0.4,
        0.12,
        z + rng() * 0.38,
        0.045,
        0.16 + rng() * 0.45,
        0.052,
        j,
        (rng() - 0.5) * 0.98,
      );
  }
  if (land) {
    // Ruts between the washing shed and the uphill orchard.
    for (let i = 0; i < 130; i++) {
      const a = rng() * 2 - 1;
      add(
        stone,
        pick([0xb6a378, 0xab9465, 0xaa976f]),
        6 * a + rng() - 0.5,
        0.004,
        -2 - 3 * a + (rng() - 0.5) * 2,
        0.6 + rng(),
        0.023,
        0.4 + rng(),
        rng(),
      );
    }
    home(-11, 0, 6.8, 3.35, 0x5f6260);
    home(6, -10.15, 7.2, 4.35, 0x8c5242, 0x6d4133);
    home(-5.5, -11, 5.6, 3.2, 0x5b5851);
    // Timber cover, stone basin and the blue flood line.
    for (const z of [-2.9, 3.4])
      for (const x of [-8.4, -11.6]) block(timber(), x, 1.53, z, 0.15, 3.08, 0.15);
    block(0x686362, -10, 3.19, 0.3, 4, 0.24, 7.3, 0, -0.12);
    block(0x838476, -8.6, 0.38, 0.15, 0.86, 0.76, 5.8);
    block(0x235c78, -8.14, 0.74, 0.15, 0.08, 0.135, 5.86);
    block(0x556e6a, -8.55, 0.79, 0.15, 0.7, 0.03, 5.4);
    // A wash line, the book, a chair and stacks of clean linen.
    for (const x of [-7.7, -1.6]) block(timber(), x, 1.08, -7.2, 0.088, 2.2, 0.09);
    block(0x574635, -4.65, 2.04, -7.2, 6.1, 0.024, 0.02);
    for (let i = 0; i < 7; i++)
      block(
        i % 3 ? 0xeae3cf : 0xb5c7c1,
        -7.18 + i * 0.8,
        1.52,
        -7.2,
        0.68,
        0.96,
        0.046,
        0.08 * i,
        0,
        0.08,
      );
    block(0x644d32, -5, 0.77, -6.35, 2, 0.18, 0.85);
    for (const dx of [-0.83, 0.83]) block(timber(), -5 + dx, 0.4, -6.35, 0.16, 0.8, 0.6);
    block(0xede0bf, -5, 0.89, -6.35, 0.74, 0.06, 0.43, 0.22);
    crates(8.3, -6, 3);
    crates(-8, 5.8, 2);
    crates(2.6, -7.4, 1);
    fence(8.7, -5, 8, 0);
    fence(-5, 9, 12);
    for (let i = 0; i < 74; i++) {
      const x = rng() * 47 - 20,
        z = rng() * 41 - 26;
      if (Math.abs(x) > 12 || z < -14 || z > 11) tree(x, z, 3 + rng() * 5, 2 + rng() * 2);
    }
    tree(8.6, 5, 4.8, 2.5);
    tree(-7.8, -6, 4, 1.9);
    for (const x of [-1, 1, 9.5, 12, 13]) cypress(x, -9 - rng() * 5, 5 + rng() * 6);
    block(0x685837, 4.65, -0.09, 6.8, 3, 0.25, 1.3, 0.45);
    for (let i = 0; i < 42; i++)
      add(stone, 0xb59a4b, 8 + rng() * 3, 0.13, 4 + rng() * 3, 0.17, 0.17, 0.17, i);
  } else {
    // Seawall, shallow steps, drift line and old telegraph poles.
    for (let i = 0; i < 16; i++) {
      const x = -8 + i * 2.38;
      if (x > 3.6 && x < 7.5) continue;
      block(
        pick([0x696961, 0x777267, 0x8a8274]),
        x,
        0.66,
        -8,
        2.34,
        1.65 + rng() * 0.23,
        1.18,
        0,
        rng() * 0.04,
      );
      block(0x9b9078, x, 1.57, -8, 2.37, 0.22, 1.29);
    }
    for (let i = 0; i < 12; i++) block(0x928575, 5.1, i * 0.135, -6.4 - i * 0.35, 4.6, 0.2, 0.45);
    for (let i = 0; i < 62; i++) {
      const x = rng() * 41 - 10,
        z = -15 - rng() * 30;
      add(
        stone,
        pick([0x76634d, 0x756e55, 0x5f6045]),
        x,
        0,
        z,
        8 + rng() * 16,
        5 + rng() * 8,
        9 + rng() * 12,
        rng(),
      );
      if (i % 3 === 0) cypress(x, z, 6 + rng() * 8);
    }
    for (let i = 0; i < 54; i++) {
      const z = rng() * 37 - 23;
      add(
        stone,
        pick([0x86754f, 0xb9a477, 0xa5976d]),
        10 + rng() * 4,
        0.14,
        z,
        3 + rng() * 4,
        1.7 + rng() * 3,
        4,
        rng(),
      );
    }
    for (let i = 0; i < 140; i++) {
      const x = rng() * 24 - 8;
      if (x > 2.6 && x < 7.5) continue;
      add(
        stone,
        pick([0x726756, 0x988971, 0x544c42]),
        x,
        0.1,
        -6.9 + rng() * 0.7,
        rng() * 0.92,
        0.2 + rng() * 0.52,
        0.5 + rng() * 0.35,
        rng() * 4,
      );
    }
    for (let i = 0; i < 120; i++)
      add(
        stone,
        pick([0x927f65, 0x9e9171, 0x625c52]),
        -8.4 + rng() * 0.45,
        0.03,
        rng() * 32 - 18,
        0.8,
        0.23,
        rng() * 0.85,
        i,
      );
    for (const z of [6, -6, -18, -30]) post(8.1, z, 6.8);
    for (const z of [6, -6, -18]) for (const x of [7.15, 8.5, 9.05]) cable(x, z, x, z - 12, 6.65);
    fence(8.4, -4.8, 9, 0);
    crates(7, -6, 3);
    crates(-6.4, -4.7, 2);
    for (let i = 0; i < 11; i++) {
      const x = -17 - rng() * 77,
        z = -13 - rng() * 63;
      block(0x394447, x, 0.45, z, 3.9, 1.2, 10);
      block(0x505957, x, 1.32, z + 3, 3.3, 0.82, 2.7);
      add(pole, 0x3f4746, x, 2.2, z + 3, 0.14, 2.5, 0.12);
    }
    // Beached landing craft along the edge of the view.
    for (const z of [-4, 7]) {
      const x = -12.9;
      block(0x465356, x, 0.23, z, 8, 0.53, 3.4);
      for (const side of [-1, 1]) block(0x616d69, x, 0.84, z + side * 1.6, 8, 1.12, 0.16);
      block(0x4c5b5c, x - 3.45, 1.02, z, 1.8, 1.67, 3.4);
      block(0x727e78, x - 3.2, 2.1, z - 0.75, 1.25, 0.7, 1.35);
      for (let i = 0; i < 5; i++) block(0x374040, x + 3.8 - i * 1.2, 0.87, z + 1.69, 0.065, 1.14, 0.06);
      block(0x746d57, x + 4.75, 0.13, z, 2, 0.15, 3.1, 0, -0.23);
    }
    home(5, -16, 6, 6.2, 0x654539);
    for (let i = 0; i < 6; i++)
      block(timber(), -7.5 + rng() * 6, 0.052, 2 + rng() * 5, 0.13, 0.13, 1.3 + rng(), rng() * 4);
  }
  const mat = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.95 });
  for (const [geo, items] of groups) {
    const mesh = new T.InstancedMesh(geo, mat, items.length);
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    base.add(mesh);
  }
  return base;
}
