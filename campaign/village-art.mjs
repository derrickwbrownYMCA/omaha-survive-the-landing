import { morningAir } from './morning.mjs';
// Original, seeded scenery for the green. UVs are measured in metres so the
// same limestone courses run continuously across cottages and boundary walls.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { laneMaterial, masonry } from './normandy-materials.mjs';
import { plantBocage } from './bocage.mjs';
import { smooth } from './bluff-ground.mjs';

function villageLane(scene) {
  const field = new T.PlaneGeometry(68, 76, 136, 152);
  field.translate(0, 8, 0);
  field.rotateX(-Math.PI / 2);
  const { position, uv } = field.attributes;
  const wear = [], light = [];
  // Keep half-metre samples near the player, stretching the last cells
  // out under the distant tree line.
  const stretch = (v, edge) => v + Math.sign(v) * Math.max(0, Math.abs(v) - edge) * 2;
  for (let i = 0; i < position.count; i++) {
    const x = stretch(position.getX(i), 18), z = stretch(position.getZ(i), 23);
    position.setXYZ(i, x, 0, z);
    const offset = x - .92 * Math.sin(.29 * z + 1.12);
    const edge = .26 * Math.cos(2.3 * x + z * .91) + .42 * Math.sin(z * 1.61);
    const distance = Math.abs(offset);
    const width = 1.86 + 3.9 * (1 - smooth(5, 15, Math.abs(z + 2)));
    const track = 1 - smooth(width - 1, width + 1, distance + edge);
    const worn = 1 - smooth(.07, .42, Math.abs(distance - .82));
    const square = 1 - smooth(5.9, 8, Math.hypot(x * .83, z + 5));
    wear.push(Math.max(track, square), worn * (.63 + .25 * Math.sin(z)) + .14 * square, 0);
    const value = (.79 + .18 * track) * (1 + .08 * Math.sin(1.2 * x - .78 * z));
    light.push(value, value, value);
    uv.setXY(i, x * .28, z * .28);
  }
  field.computeBoundingSphere();
  field.setAttribute('color', new T.Float32BufferAttribute(light, 3));
  field.setAttribute('wear', new T.Float32BufferAttribute(wear, 3));
  const ground = new T.Mesh(field, laneMaterial(T));
  ground.position.y = -.008;
  ground.receiveShadow = true;
  ground.name = 'Cart road and pump square';
  scene.add(ground);
}

export function buildGreen(scene, time) {
  let seed = 194406;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const batches = new Map(),
    bounds = [];
  function canvas(w = 256, h = w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }
  const { stone, slate, timber, plaster } = masonry(T);
  villageLane(scene);
  plantBocage(scene, time, () => 0, true);
  const solids = new Map();
  function color(c) {
    if (typeof c !== 'string') return c;
    if (!solids.has(c))
      solids.set(c, new T.MeshStandardMaterial({ color: c, roughness: 1 }));
    return solids.get(c);
  }
  function put(geo, x, y, z, c, rx = 0, ry = 0, rz = 0) {
    const m = color(c),
      o = new T.Object3D();
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.updateMatrix();
    geo.applyMatrix4(o.matrix);
    if (geo.index) geo = geo.toNonIndexed();
    geo.deleteAttribute('color');
    if (!geo.attributes.uv)
      geo.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          new Float32Array(geo.attributes.position.count * 2),
          2,
        ),
      );
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(geo);
  }
  function box(x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) {
    const geo = new T.BoxGeometry(w, h, d);
    if (typeof c !== 'string' && c.map) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < 24; i++) {
        const side = Math.floor(i / 8);
        uv.setXY(
          i,
          (uv.getX(i) * [d, w, w][side]) / 2.4,
          (uv.getY(i) * [h, d, h][side]) / 2.4,
        );
      }
    }
    put(geo, x, y, z, c, rx, ry, rz);
  }
  function beam(a, b, r, c) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      dir = end.clone().sub(start),
      g = new T.CylinderGeometry(r, r * 1.12, dir.length(), 7);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
    put(g, ...start.lerp(end, 0.5).toArray(), c);
  }
  function lump(x, y, z, w, h, d, c) {
    put(
      new T.IcosahedronGeometry(1, 0).scale(w, h, d),
      x,
      y,
      z,
      c,
      0,
      rand() * 6,
    );
  }
  function block(x, z, w, d) {
    bounds.push([
      x - w / 2 - 0.3,
      x + w / 2 + 0.3,
      z - d / 2 - 0.3,
      z + d / 2 + 0.3,
    ]);
  }
  const iron = '#444944',
    oak = '#5f5242';
  function window(x, y, z) {
    box(x, y, z, 1.06, 1.24, 0.16, stone);
    box(x, y, z + 0.1, 0.84, 1.04, 0.04, '#394648');
    box(x, y, z + 0.13, 0.045, 1.03, 0.05, '#b5afa0');
    box(x, y, z + 0.13, 0.86, 0.05, 0.05, '#b5afa0');
    for (const s of [-1, 1]) {
      box(x + s * 0.7, y, z, 0.4, 1.13, 0.14, '#65756c');
      for (let j = 0; j < 4; j++)
        box(
          x + s * 0.7,
          y - 0.42 + j * 0.25,
          z + 0.09,
          0.36,
          0.032,
          0.05,
          '#4f5e56',
        );
    }
    box(x, y - 0.63, z, 1.25, 0.12, 0.32, stone);
  }
  function house(x, z, w, d, h, church = false) {
    const front = z + d / 2;
    box(x, h / 2, z, w, h, d, church ? stone : plaster);
    block(x, z, w, d);
    box(x, 0.35, z, w + 0.07, 0.7, d + 0.09, stone);
    const rise = w * (church ? 0.63 : 0.36),
      angle = Math.atan2(rise, w / 2),
      length = Math.hypot(w / 2, rise);
    const tri = new T.Shape();
    tri.moveTo(-w / 2, 0);
    tri.lineTo(w / 2, 0);
    tri.lineTo(0, rise);
    tri.closePath();
    put(
      new T.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }),
      x,
      h,
      z - d / 2,
      plaster,
    );
    for (const s of [-1, 1])
      box(
        x + (s * w) / 4,
        h + rise / 2,
        z,
        length + 0.4,
        0.19,
        d + 0.6,
        slate,
        0,
        0,
        -s * angle,
      );
    box(x, 1.06, front + 0.08, 1.4, 2.26, 0.23, stone);
    box(x, 1, front + 0.23, 1.13, 2, 0.12, timber);
    box(x + 0.36, 1, front + 0.31, 0.08, 0.12, 0.07, iron);
    box(x, 0.09, front + 0.4, 1.8, 0.18, 0.7, stone);
    for (const s of [-1, 1]) window(x + s * w * 0.33, 1.65, front + 0.05);
    // Wind boards, guttering and the braced oak frame below the gable.
    box(x, h + .04, front + .055, w, .165, .18, timber);
    box(x, h + rise / 2, front + .08, .13, rise, .16, timber);
    for (const sign of [-1, 1]) {
      box(x + sign * w / 4, h + rise / 2, front + .15, length + .31, .15, .2, timber, 0, 0, -sign * angle);
      box(x + sign * (w / 2 - .15), h / 2, front + .036, .19, h, .2, stone);
      box(x + sign * (w / 2 + .15), h - .15, z, .14, .12, d + .66, iron);
    }
    if (!church) {
      window(x, h - 0.75, front + 0.05);
      box(x + w * 0.27, h + rise * 0.78, z - 0.5, 0.63, 1.7, 0.67, stone);
      box(
        x + w * 0.27,
        h + rise * 0.78 + 0.85,
        z - 0.5,
        0.8,
        0.15,
        0.8,
        '#735d50',
      );
    }
    if (church) {
      const tx = x - 1.4,
        tz = z - 1;
      box(tx, 4.75, tz, 2.7, 9.5, 2.7, stone);
      for (const s of [-1, 1]) {
        box(tx + s * 0.56, 8.45, tz + 1.37, 0.67, 1.35, 0.07, '#40423c');
        for (let j = 0; j < 5; j++)
          box(
            tx + s * 0.56,
            7.95 + j * 0.23,
            tz + 1.44,
            0.62,
            0.09,
            0.16,
            oak,
            -0.28,
          );
      }
      box(tx, 9.4, tz, 3.05, 0.36, 3.05, stone);
      put(
        new T.ConeGeometry(2.22, 4.4, 4),
        tx,
        11.7,
        tz,
        slate,
        0,
        Math.PI / 4,
      );
      beam([tx, 13.7, tz], [tx, 14.6, tz], 0.046, iron);
      beam([tx - 0.28, 14.29, tz], [tx + 0.28, 14.29, tz], 0.045, iron);
    }
  }
  house(-7, -7, 7.2, 5.8, 4.35);
  house(7.3, -13.4, 6.7, 7.8, 5, true);
  house(-15, -19, 5.9, 6, 4.9);
  house(-6, -27, 6.2, 5, 4);
  house(16, -26, 5.8, 6, 4.6);
  // A boarded pane and displaced shutters at the farm. The entrance, radio
  // and all story interactions retain their original clearances.
  for (const sign of [-1, 1])
    box(-9.38, 1.65 + sign * .2, -3.84, 1.42, .16, .07, timber, 0, 0, sign * .42);
  // Frame the churchyard with buttresses and recessed lancet openings.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = 7.3 + side * 3.32, z = -10.5 - 2.55 * i;
      box(x, 1.75, z, .63, 3.5, .51, stone);
      box(x, 3.56, z, .7, .2, .63, slate, 0, 0, -side * .29);
      box(x + side * .026, 2.66, z - 1.1, .064, 1.93, .77, '#334243');
      box(x + side * .069, 2.66, z - 1.1, .054, 1.96, .074, '#918775');
    }
  }
  // Hand-painted enamel plates and a rose window distinguish the two meetings.
  function placard(x, y, z, w, h, label, base) {
    const g = canvas(512, 100);
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 100);
    g.strokeStyle = '#c2bb9a';
    g.lineWidth = 3;
    g.strokeRect(8, 8, 496, 84);
    g.fillStyle = '#efe4c4';
    g.font = 'bold 54px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 256, 53, 460);
    for (let i = 0; i < 220; i++) {
      g.fillStyle = '#635b4740';
      g.fillRect(rand() * 512, rand() * 100, rand() * 7, rand() * 4);
    }
    const map = new T.CanvasTexture(g.canvas);
    map.colorSpace = T.SRGBColorSpace;
    put(
      new T.PlaneGeometry(w, h),
      x,
      y,
      z,
      new T.MeshStandardMaterial({ map, roughness: 1 }),
    );
  }
  placard(-7, 2.64, -4.07, 2.12, 0.41, 'LA FERME', '#405449');
  placard(7.3, 2.64, -9.47, 1.9, 0.36, 'ST. MARTIN', '#45555a');
  const rose = (r, z, c) =>
    put(new T.CylinderGeometry(r, r, 0.09, 32), 7.3, 5.85, z, c, Math.PI / 2);
  rose(0.84, -9.47, stone);
  rose(0.68, -9.39, '#55696e');
  for (let i = 0; i < 8; i++)
    box(
      7.3,
      5.85,
      -9.33,
      0.045,
      1.27,
      0.055,
      '#a6a28f',
      0,
      0,
      (i * Math.PI) / 8,
    );
  rose(0.18, -9.3, stone);
  // A handcart beside the entrance, with spoke wheels and two worn shafts.
  const cx = 6.9,
    cz = 2;
  for (const s of [-1, 1]) {
    const wx = cx + s * 0.83;
    put(
      new T.TorusGeometry(0.53, 0.046, 6, 24),
      wx,
      0.56,
      cz,
      iron,
      0,
      Math.PI / 2,
    );
    for (let j = 0; j < 6; j++)
      box(wx, 0.56, cz, 0.054, 1, 0.036, oak, (j * Math.PI) / 6);
    box(wx, 0.85, cz + 1.43, 0.09, 0.12, 2.3, timber, -0.13);
    for (let j = 0; j < 3; j++)
      box(cx + s * 0.71, 0.74 + j * 0.19, cz, 0.1, 0.15, 1.85, timber);
  }
  box(cx, 0.62, cz, 1.47, 0.14, 1.9, timber);
  crate(cx, cz, 0.66, 0.7);
  block(cx, cz, 1.9, 2.1);
  function wall(x, z, w, h, d) {
    box(x, h / 2, z, w, h, d, stone);
    box(x, h + 0.05, z, w + 0.12, 0.1, d + 0.11, '#a39983');
    block(x, z, w, d);
  }
  wall(-9.3, -3.1, 3, 1, 0.5);
  wall(9, -8.35, 4.2, 0.9, 0.54);
  wall(-9.7, 3.4, 0.7, 1.6, 6.2);
  wall(10.7, 3.4, 0.65, 1.15, 7.5);
  // Broken courses, fallen stones and nettles along the verge.
  for (let i = 0; i < 40; i++) {
    const x = -10.5 + rand() * 2,
      z = rand() * 9 - 1;
    lump(
      x,
      0.07,
      z,
      0.11 + rand() * 0.22,
      0.09 + rand() * 0.18,
      0.17 + rand() * 0.18,
      stone,
    );
  }
  function crate(x, z, w = 1, y = 0) {
    box(x, y + w * 0.43, z, w, w * 0.86, w * 0.8, timber);
    for (const sx of [-1, 1])
      box(
        x + sx * w * 0.4,
        y + w * 0.43,
        z + w * 0.415,
        0.08,
        w * 0.86,
        0.05,
        '#544b3c',
      );
    box(
      x,
      y + w * 0.44,
      z + w * 0.43,
      w * 0.91,
      0.09,
      0.06,
      '#97876b',
      0,
      0,
      0.63,
    );
  }
  // A sagging tarpaulin stitched from alternating weathered canvas strips.
  const tentX = -8.4,
    tentZ = 1.8;
  for (let i = 0; i < 9; i++) {
    const x = tentX + i * 0.45;
    for (const s of [-1, 1])
      box(
        x,
        2.45,
        tentZ + s * 0.79,
        0.46,
        0.055,
        1.77,
        i % 3 ? '#8b8a68' : '#777a5b',
        s * 0.43,
      );
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      beam(
        [tentX + 1.8 + sx * 1.94, 0, tentZ + sz * 1.58],
        [tentX + 1.8 + sx * 1.94, 2.17, tentZ + sz * 1.58],
        0.052,
        oak,
      );
  crate(-7.8, 1.1);
  crate(-6.68, 1.12, 0.9);
  crate(-7.6, 1.1, 0.7, 0.86);
  block(-7.2, 1.1, 2, 0.9);
  // Cast iron pump, blue scrap and stone trough.
  const px = 0.3,
    pz = 0.4;
  box(px, 0.12, pz, 1.15, 0.24, 1.13, stone);
  beam([px, 0.2, pz], [px, 1.32, pz], 0.13, '#42645a');
  beam([px, 1.13, pz], [px + 0.4, 1.13, pz], 0.067, '#42645a');
  beam([px + 0.4, 1.15, pz], [px + 0.43, 0.94, pz], 0.064, '#42645a');
  beam([px, 1.36, pz], [px - 0.65, 1.04, pz], 0.044, iron);
  box(px - 0.43, 1.06, pz, 0.12, 0.38, 0.05, '#6087a0', 0, 0, -0.2);
  block(px, pz, 1.15, 1.13);
  for (let i = 0; i < 5; i++) {
    const x = -1.9 + i * 0.25;
    box(x, 0.31, -15.2, 0.17, 0.65, 0.13, oak);
  }
  box(-1.4, 0.45, -15.2, 1.6, 0.08, 0.15, oak);
  // Poles and drooping telephone wire connect the foreground to the skyline.
  for (let i = 0; i < 5; i++) {
    const z = 7 - i * 9,
      x = 10.9;
    beam([x, 0, z], [x, 6.6, z], 0.11, oak);
    box(x, 6.25, z, 1.5, 0.12, 0.15, oak);
    for (const s of [-1, 1]) {
      const wx = x + s * 0.62;
      box(wx, 6.42, z, 0.12, 0.23, 0.12, '#c4c1a6');
      if (i < 4)
        for (let j = 0; j < 6; j++) {
          const p = (t) => [wx, 6.54 - 0.62 * Math.sin(t * Math.PI), z - 9 * t];
          beam(p(j / 6), p((j + 1) / 6), 0.019, iron);
        }
    }
  }
  for (let i = 0; i < 180; i++) {
    const x = rand() * 22 - 11,
      z = rand() * 33 - 18;
    lump(
      x,
      0.008,
      z,
      0.025 + rand() * 0.075,
      0.02,
      0.04 + rand() * 0.07,
      rand() > 0.5 ? '#9b907c' : '#a99b86',
    );
  }
  for (let i = 0; i < 24; i++)
    lump(-70 + i * 6, 0, -55 - rand() * 14, 13, 4 + rand() * 6, 12, '#849078');
  for (const [mat, list] of batches) {
    const g = mergeGeometries(list);
    const m = new T.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    for (const part of list) part.dispose();
  }
  morningAir(scene, time, true);
  return (x, z) =>
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    x >= -10 &&
    x <= 10 &&
    z >= -16 &&
    z <= 11 &&
    !bounds.some(([l, r, n, s]) => x > l && x < r && z > n && z < s);
}
