import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { masonry } from './normandy-materials.mjs';

// Buildings beyond the last walkable bend. The battered west cottage looks
// down the lane. A missing section of roof exposes rafters over the yard.
export function buildHamlet(scene, ground) {
  const { stone, plaster, slate, timber } = masonry(T);
  const details = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82 });
  const batches = new Map();
  const rotation = new T.Euler();
  function put(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (typeof mat === 'number') {
      const colors = new Float32Array(geo.attributes.position.count * 3);
      const tint = new T.Color(mat);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      mat = details;
    }
    geo.applyQuaternion(new T.Quaternion().setFromEuler(rotation.set(rx, ry, rz, 'YXZ')));
    geo.translate(x, y, z);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function box(mat, x, y, z, w, h, d, ...rot) {
    const g = new T.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    // World scale keeps the mortar and boards the same size on every wall.
    for (let j = 0; j < 24; j++) {
      const side = Math.floor(j / 8);
      const scale = mat === plaster ? 4.3 : mat === slate ? 2.8 : 2.3;
      uv.setXY(j, (uv.getX(j) * [d,w,w][side] + x + z) / scale,
        (uv.getY(j) * [h,d,h][side] + y) / scale);
    }
    put(g, mat, x, y, z, ...rot);
  }
  function cottage(x, z, width, h, paint, damaged = false) {
    const base = ground(x, z), d = 5.1, rise = 1.93;
    const local = (m, dx, dy, dz, ...dims) => box(m, x + dx, base + dy, z + dz, ...dims);
    local(damaged ? stone : plaster, 0, h / 2 - .27, 0, width, h + .54, d);
    local(stone, 0, .04, 0, width + .09, 1.17, d + .09);
    const gable = new T.Shape();
    gable.moveTo(-d / 2, 0);
    gable.lineTo(d / 2, 0);
    gable.lineTo(0, rise);
    gable.closePath();
    put(new T.ExtrudeGeometry(gable, { depth: width, bevelEnabled: false }),
      stone, x - width / 2, base + h, z, 0, Math.PI / 2);
    const pitch = Math.atan2(rise, d / 2);
    const len = Math.hypot(rise, d / 2);
    const fascia = 0x423a2d, sill = 0xb3a894;
    function tile(side, dx, width, from, to, mat) {
      const u = (from + to) * .5;
      local(mat, dx, h + rise - u * Math.sin(pitch), side * u * Math.cos(pitch),
        width, .125, to - from, side * pitch);
    }
    tile(-1, 0, width + .64, -.04, len + .31, slate);
    if (damaged) {
      // Show the unlit floor of the loft between the exposed joists.
      local(0x241f1b, 1.38, h + .02, 1.17, 2.81, .04, 2.46);
      local(0x272320, 1.43, h + rise * .5 - .22, 1.17, 2.92, .07, len, pitch);
      for (let i = 0; i < 5; i++) {
        const u = .73 + i * .35, span = .29 + .19 * Math.sin(4.1 * i);
        for (const edge of [-1, 1]) {
          local(0x806049, 1.42 + edge * (1.43 - span / 2), h + rise - u * Math.sin(pitch) + .04,
            u * Math.cos(pitch), span + .16, .069, .079, pitch, 0, edge * .12);
        }
      }
      // Slate is stripped back in uneven courses over one room.
      const step = (width + .64) / 16;
      for (let j = 0; j < 16; j++) {
        const dx = (j - 7.5) * step;
        if (j >= 8 && j <= 13) {
          tile(1, dx, .099, 0, len + .24, fascia);
          tile(1, dx, step, -.04, .42 + .43 * Math.cos(j * 1.7), slate);
          tile(1, dx, step, len - .22 - .36 * Math.sin(j * 2), len + .31, slate);
        } else tile(1, dx, step, -.04, len + .31, slate);
      }
      local(fascia, 1.5, h + .35, .26, 2.9, .12, .18);
    } else tile(1, 0, width + .64, -.04, len + .31, slate);
    local(0x655947, 0, h + rise + .066, 0, width + .74, .15, .25);
    local(fascia, 0, h - .23, 2.79, width + .73, .16, .12);
    for (let i = 0; i < width / .43; i++)
      local(fascia, i * .43 - width / 2, h - .22, 2.64, .09, .12, .39, pitch);
    const chimneyX = -width * .31;
    local(stone, chimneyX, h + 1.6, -.43, .7, 2.54, .65);
    local(0x844e36, chimneyX, h + 2.83, -.43, .84, .2, .76);
    for (const sign of [-1, 1]) {
      put(new T.CylinderGeometry(.128, .17, .4, 10), 0x985438,
        x + chimneyX + sign * .18, base + h + 3.1, z - .43);
    }
    const front = d / 2;
    // A stone quoin at each corner and a narrow rainwater pipe to the yard.
    for (let j = 0; j < h / .34 - 1; j++) {
      const w = j % 2 ? .29 : .49;
      for (const side of [-1, 1]) local(j % 3 ? 0x998c77 : 0xb1a187,
        side * (width * .5 - w * .5), .17 + .34 * j, front, w, .315, .084);
    }
    if (damaged) {
      // Slipped slates and loose masonry have collected against the wall.
      for (let i = 0; i < 36; i++) {
        const u = Math.sin(i * 8.5), v = Math.sin(i * 2.7);
        local(i % 3 ? 0x47484a : 0x978576, 1.97 + u * 1.29, .11 + .08 * u * v, front + .59 + v * .38,
          .18 + .13 * v, .07, .24, u * .68, i * 1.73, v * .22);
      }
    }
    function window(dx, cy, broken) {
      local(sill, dx, cy, front + .05, 1.14, 1.51, .13);
      local(0x252826, dx, cy, front + .12, .96, 1.32, .045);
      for (const sign of [-1, 1]) {
        for (let i = -1; i <= 1; i++) {
          if (broken && i + sign < 0) continue;
          local(i === 1 ? 0x526366 : 0x334143, dx + sign * .218, cy + i * .415, front + .148, .4, .376, .019);
        }
        const tilt = broken && sign > 0 ? -.31 : 0;
        local(paint, dx + sign * .795, cy, front + .1, .43, 1.35, .085, 0, 0, tilt);
        for (const dir of [-1, 1]) local(0x383832, dx + sign * .795 - tilt * dir * .45,
          cy + dir * .45, front + .152, .4, .05, .034, 0, 0, tilt);
      }
      local(sill, dx, cy - .75, front + .1, 1.31, .14, .34);
      if (broken) local(timber, dx, cy - .12, front + .208, 1.59, .17, .046, 0, 0, .42);
    }
    for (const sign of [-1, 1]) window(width * .29 * sign, 1.63, damaged && sign > 0);
    if (h > 4.1) for (const dx of [-.27, 0, .27]) window(width * dx, 3.69, false);
    local(stone, 0, 1.16, front + .04, 1.46, 2.45, .18);
    local(timber, 0, 1.055, front + .155, 1.13, 2.14, .11);
    local(sill, 0, 2.3, front + .13, 1.55, .21, .28);
    local(0x302d21, .38, 1.01, front + .25, .119, .083, .094);
    local(stone, 0, .05, front + .26, 1.62, .19, .74);
    for (const sx of [-1, 1]) {
      local(fascia, sx * width * .481, h * .43, front + .08, .07, h - .25, .08);
      local(fascia, sx * width * .5, h + .62, 0, .1, .13, d - 1.36);
      local(0x363d3b, sx * (width * .5 + .02), h + .64, 0, .042, .89, .62);
    }
  }
  cottage(-8.45, -15.6, 7.1, 3.23, 0x4d675f, true);
  cottage(3.66, -20, 7.6, 4.78, 0x627268);
  cottage(13.6, -11.3, 5.7, 3.7, 0x526364);
  cottage(-9.3, -31, 6.9, 4.67, 0x607376);
  // A low broken wall follows the verge and leaves the view to the sea open.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 22; j++) {
      const z = -12.5 + j * 1.19, x = s * 8.39, y = ground(x, z);
      const h = .64 + .09 * Math.sin(j * .63) - (j === 10 || j === 11 ? .37 : 0);
      box(stone, x, y + h * .5 - .14, z, .53, h + .28, 1.2);
      for (const dz of [-.4, 0, .4]) box(stone, x, y + h + .056, z + dz, .61, .15, .39, 0, 0, .12 * Math.sin(j + dz));
    }
  }
  // A local line follows the road to the village. The insulators lead
  // into the same poles already standing beside the church.
  for (let j = 0; j < 4; j++) {
    const x = -.54 - .18 * j, z = -14.4 - j * 9;
    box(timber, x, 3.51, z, .154, 7.28, .17);
    box(timber, x, 6.86, z, 1.43, .11, .13);
    for (const sign of [-1,1]) {
      const wireX = x + sign * .54;
      box(0xbbb49b, wireX, 6.98, z, .095, .2, .104);
      if (j === 3) continue;
      for (let k = 0; k < 12; k++) {
        const t = (k + .5) / 12;
        box(0x332e28, wireX - .18 * t, 7.026 - .52 * Math.sin(t * Math.PI), z - 9 * t,
          .021, .021, .77, -.18 * Math.cos(t * Math.PI), .02);
      }
    }
  }
  // Split rails lead the eye into the gap between the cottages.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = -2.4 + sign * 2.14, z = -13.6 - i * 1.98;
      box(timber, x, .73, z, .15, 1.41, .15, sign * .068);
      if (i < 4) for (const y of [.51, 1]) box(timber, x, y, z - 1, .11, .12, 2.05);
    }
  }
  for (const [m, pieces] of batches) {
    const b = new T.Mesh(mergeGeometries(pieces), m);
    b.castShadow = b.receiveShadow = true;
    b.name = 'Lane cottages and dry stone walls';
    scene.add(b);
    pieces.forEach(g => g.dispose());
  }
}
