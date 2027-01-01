// Original heads for the existing rig. Dimensions are in millimetres in its
// neutral pose. All portraits share an index buffer and the head joint.
const profiles = [
  // jaw, cheek width, nose projection, brow slope, beard shadow, hair
  [1.02, 1, 1, 1, 0.38, 0x453329],
  [1.06, 1.025, 1.11, 0.62, 0.57, 0x3b2e25], // Reed
  [0.92, 0.96, 0.88, 1.12, 0.15, 0x72503a], // Lyle
  [0.97, 1.04, 0.93, 0.86, 0.28, 0x312a26],
  [1.04, 0.965, 1.08, 1.4, 0.65, 0x4c3d34],
  [0.94, 1.01, 1.02, 0.42, 0.17, 0x644032],
  [1.025, 0.94, 1.14, 1.2, 0.44, 0x584333], // Pike
  [0.9, 1.065, 0.9, 0.54, 0.09, 0x382f28], // Fenn
  [1.04, 1.06, 0.97, 0.78, 0.3, 0x3e2d23], // Ellis
  [0.93, 0.985, 1.12, 1.26, 0.21, 0x553722], // Bell
  [1.09, 0.98, 1.03, 0.4, 0.32, 0x2f2420], // Lane
  [0.98, 1.01, 0.93, 1.1, 0.19, 0x7b5737], // Webb
  [1.02, 0.96, 1.01, 0.8, 0.37, 0x4c3726], // other bearer
  [0.95, 1.055, 1, 0.94, 0.44, 0x43342c], // replacement
];

// A transverse section runs from one temple across the face to the other.
// Height, half-width, centre, front, back, nose projection and half-width.
const sections = [
  [1552, 23, 55, 75, 29],
  [1558, 34, 48, 96, 9],
  [1568, 48, 30, 104, -28],
  [1583, 60, 10, 105, -49],
  [1594, 63, 5, 102, -62],
  [1602, 65, 3, 107, -68],
  [1607, 66, 2, 108, -72],
  [1615, 68, 1, 108, -77],
  [1626, 70, 0, 106, -84, 4, 15],
  [1631, 72, 0, 105, -88, 19, 18],
  [1637, 74, 0, 104, -94, 30, 17],
  [1643, 76, 0, 103, -98, 32, 14],
  [1652, 77, 0, 103, -103, 24, 12],
  [1661, 78, 0, 102, -106, 18, 12],
  [1670, 78, 0, 102, -108, 12, 12],
  [1679, 78, 0, 104, -110, 7, 13],
  [1687, 79, 0, 109, -112, 4, 15],
  [1697, 81, 0, 109, -113],
  [1712, 82, 0, 107, -112],
  [1745, 82, 0, 99, -106],
  [1780, 68, 0, 83, -89],
  [1808, 34, 0, 40, -43],
  [1814, 1, 0, 1, -1],
];

const falloff = (x, radius) => Math.max(0, 1 - (x / radius) ** 2) ** 2;
function sculpt(T, id) {
  const [jaw, cheek, bridge, slope, beard, hair] = profiles[id];
  const positions = [],
    colors = [],
    indices = [];
  const skin = new T.Color([0xc49273, 0xb88360, 0xce9c78, 0x995f43, 0xb8815b, 0xd5a27f, 0xa97758, 0xc69778][id] ?? 0xc49273),
    shade = new T.Color(0x625047);
  const vertex = (x, y, z, c, light = 1) => {
    positions.push(x / 1000, y / 1000, z / 1000);
    colors.push(c.r * light, c.g * light, c.b * light);
  };
  function quad(a, b, c, d) {
    indices.push(a, b, c, c, b, d);
  }
  const rows = sections.map(([y, w, center, front, back, nose = 0, radius = 1]) => {
    const jawWeight = 1 - T.MathUtils.smoothstep(y, 1580, 1645);
    return { y, w: w * (jawWeight * jaw + (1 - jawWeight) * cheek), center, front, back, nose, radius };
  });
  function depth(row, x) {
    const { y, w, center, front, nose, radius } = row;
    const u = Math.abs(x);
    const plane = center + (front - center) * Math.max(0, 1 - (x / w) ** 2) ** 0.39;
    const socket = -9 * falloff(u - 32, 23) * falloff(y - 1670, 18);
    const cheekbone = 5 * falloff(u - 43, 23) * falloff(y - 1648, 21);
    const hollow = -5 * falloff(u - 47, 22) * falloff(y - 1610, 29);
    const wing = 9 * falloff(u - 12, 8) * falloff(y - 1636, 9);
    return plane + socket + cheekbone + hollow + wing + bridge * nose * falloff(x, radius);
  }
  const columns = [0, 0.07, 0.135, 0.2, 0.26, 0.33, 0.41, 0.49, 0.58, 0.68, 0.8, 0.91, 0.974, 1];
  const across = [
    ...columns
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...columns,
  ];
  const around = across.length + 11;
  for (const [j, row] of rows.entries()) {
    const { w, y, center, back } = row;
    for (const f of across) {
      const x = f * w,
        u = Math.abs(x);
      const eye = falloff(u - 32, 26) * falloff(y - 1670, 23);
      const nostril = falloff(u - 10, 9) * falloff(y - 1631, 7);
      const stubble =
        (1 - T.MathUtils.smoothstep(y, 1608 + 0.47 * u, 1627 + 0.49 * u)) *
        (1 - 0.72 * falloff(u, 26) * falloff(y - 1606, 8));
      const c = skin.clone().lerp(shade, beard * stubble);
      const light =
        1 -
        0.48 * eye -
        0.51 * nostril -
        0.22 * falloff(y - 1594, 8) * falloff(u, 25) -
        0.25 * T.MathUtils.smoothstep(y, 1677, 1715) -
        0.1 * Math.abs(f);
      if (u > 67 && y > 1650 && depth(row, x) < 49) c.setHex(hair);
      vertex(x, y, depth(row, x), c, light);
    }
    // Short hair follows the curve behind each ear and tapers to the nape.
    for (let i = 1; i <= 11; i++) {
      const a = (Math.PI * i) / 12;
      const cropped = y > 1597 + 62 * Math.abs(Math.cos(a));
      vertex(
        Math.cos(a) * w,
        y,
        center + (back - center) * Math.sin(a),
        cropped ? new T.Color(hair) : skin,
        cropped ? 0.85 + 0.13 * Math.cos(5 * a) : 0.79,
      );
    }
    if (j)
      for (let i = 0; i < around; i++) {
        const a = (j - 1) * around + i,
          b = (j - 1) * around + ((i + 1) % around);
        quad(a, b, a + around, b + around);
      }
  }
  for (let i = 1; i < around - 1; i++) indices.push(0, i + 1, i);
  // Sample the actual triangle plane so lids, brows and lips sit against skin.
  function surface(x, y) {
    const j = rows.findIndex((row) => row.y >= y);
    const at = (row) => {
      const u = x / rows[row].w,
        k = across.findIndex((f) => f >= u);
      const z = (row * around + k) * 3 + 2;
      return (
        T.MathUtils.lerp(
          positions[z - 3],
          positions[z],
          (u - across[k - 1]) / (across[k] - across[k - 1]),
        ) * 1000
      );
    };
    return T.MathUtils.lerp(at(j - 1), at(j), (y - rows[j - 1].y) / (rows[j].y - rows[j - 1].y));
  }
  // Tapered strips follow each cheek plane. Rows are ordered bottom to top.
  function patch(cx, half, points, samples = 12) {
    let prev;
    for (let i = 0; i <= samples; i++) {
      const t = (2 * i) / samples - 1,
        x = cx + half * t,
        start = positions.length / 3;
      const stack = points(t, 1 - t * t);
      for (const [y, d, hex] of stack) vertex(x, y, surface(x, y) + d, new T.Color(hex));
      if (i)
        for (let k = 1; k < stack.length; k++) quad(prev + k - 1, start + k - 1, prev + k, start + k);
      prev = start;
    }
  }
  for (const s of [-1, 1]) {
    patch(s * 33, 23, (t, f) => {
      const y = 1681 + slope * (4 * f + 3.3 * s * t) + (id === 2 && s === 1 ? 2 : 0);
      return [
        [y - 3 * f, 2.4, 0x483327],
        [y + 4 * f, 2.6, hair],
      ];
    });
    patch(
      s * 32,
      15,
      (t, f) => {
        const y = 1669 + 1.2 * s * t,
          z = 0.8 + 3.4 * f;
        const iris = Math.abs(t) < 0.37,
          pupil = Math.abs(t) < 0.17;
        const eye = pupil ? 0x2c2520 : iris ? 0x55483a : 0xc8b69f;
        return [
          [y - 6 * f, 0.4, 0x91604c],
          [y - 3.1 * f, z, 0xb27e60],
          [y - 2.9 * f, z, eye],
          [y + 2.9 * f, z, eye],
          [y + 3.1 * f, z, 0x3d291e],
          [y + 4.8 * f, z, 0x4a3023],
          [y + 7 * f, 0.5, 0x986447],
        ];
      },
      16,
    );
    patch(
      s * 10,
      4.4,
      (t, f) => [
        [1631 - f, 1.3, 0x5a3528],
        [1631 + 2 * f, 1.5, 0x754330],
      ],
      6,
    );
    // The helix curls around the recessed centre of the ear.
    for (const [r, d, color] of [
      [1, 65, 0xb47858],
      [0.88, 84, 0xc68867],
      [0.66, 87, 0xd09271],
      [0.47, 82, 0xa06045],
      [0.05, 79, 0x874831],
    ]) {
      for (let i = 0; i < 12; i++) {
        const a = (s * i * Math.PI) / 6,
          v = Math.sin(a) * r;
        vertex(s * (d + 5 * v), 1642 + 27 * v, 3 - 14 * r * Math.cos(a) - 6 * v, new T.Color(color));
        if (r === 1) continue;
        const k = positions.length / 3 - 1,
          n = i === 11 ? k - 11 : k + 1;
        quad(k - 12, n - 12, k, n);
      }
    }
  }
  patch(0, 26, (t, f) => {
    const y = 1605 + 1.6 * f - 0.9 * falloff(t, 0.3) + (id === 1 ? 1 : -0.65) * t;
    return [
      [y - 6 * f, 0.3, 0x916654],
      [y - 3 * f, 2, 0xb27d65],
      [y - 1 * f, 2, 0x986452],
      [y - 0.7 * f, 2, 0x503329],
      [y + 1 * f, 2, 0x472e28],
      [y + 1.2 * f, 2, 0x93594c],
      [y + 4 * f, 0.4, 0x9b6652],
    ];
  });
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// Remove the mannequin's smooth head in both renderers. Its original skeleton,
// bind measurements and animation tracks are retained.
export function trimMannequin(geometry) {
  const p = geometry.attributes.position;
  // The base asset includes raised shoulder pads under the jacket. Trim their
  // top edge too so they cannot poke through the fitted sleeves during a turn.
  const covered = (i) => p.getY(i) > 1.494 && Math.abs(p.getX(i)) < 0.455;
  const keep = [],
    ix = geometry.index;
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i),
      b = ix.getX(i + 1),
      c = ix.getX(i + 2);
    if (!covered(a) && !covered(b) && !covered(c)) keep.push(a, b, c);
  }
  geometry.setIndex(keep);
}

let portraitIndices;
export function addPortrait(T, part, B, parts) {
  const head = B('DEF-head'),
    translate = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);
  const face = sculpt(T, 0),
    paint = face.attributes.color;
  const bound = part(face, head, 0xffffff);
  bound.setAttribute('color', paint);
  // Both near-detail meshes start with this block. Only its shaded surface
  // varies between men. The joint weights, hull of the helmet and kit are shared.
  portraitIndices = bound.index.count;
  parts.unshift(bound);
  const neck = new T.CylinderGeometry(0.051, 0.069, 0.134, 16).scale(1, 1, 1.1);
  const link = part(neck, B('DEF-neck'), 0xb98a6a, translate(0, 1.543, -0.002));
  const { position, skinIndex, skinWeight } = link.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 1.56) {
      skinIndex.setY(i, head);
      skinWeight.setXY(i, 0.36, 0.64);
    }
  }
  parts.push(link);

  // Fitted shell with a raised front lip, lower sides and a rolled steel edge.
  const rings = [
    [0.057, 1.717],
    [0.114, 1.706],
    [0.128, 1.701],
    [0.129, 1.706],
    [0.118, 1.723],
    [0.113, 1.765],
    [0.103, 1.793],
    [0.083, 1.815],
    [0.054, 1.83],
    [0.024, 1.838],
    [0, 1.84],
  ];
  const xyz = [],
    indices = [],
    n = 24;
  for (const [j, [r, y]] of rings.entries()) {
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n,
        z = Math.cos(a),
        front = Math.max(0, z);
      const brim = Math.max(0, 1 - j / 6);
      xyz.push(
        Math.sin(a) * r,
        y + (0.016 * front ** 3 - 0.009) * brim,
        z * r * 1.117 + 0.004 + 0.01 * front ** 4 * brim,
      );
      if (!j) continue;
      const k = (j - 1) * n + i,
        l = (j - 1) * n + ((i + 1) % n);
      indices.push(k, l, k + n, l, l + n, k + n);
    }
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  shell.setIndex(indices);
  shell.computeVertexNormals();
  parts.push(part(shell, head, 0x505343));
  const web = [
    [0, 1.55, 0.067],
    [0.038, 1.558, 0.06],
    [0.064, 1.589, 0.047],
    [0.081, 1.642, 0.025],
    [0.094, 1.727, 0.018],
  ];
  for (const s of [-1, 1]) {
    for (let i = 1; i < web.length; i++) {
      const at = ([x, y, z]) => new T.Vector3(s * x, y, z);
      const a = at(web[i - 1]),
        b = at(web[i]),
        d = b.clone().sub(a);
      const strap = new T.BoxGeometry(0.006, d.length() + 0.002, 0.014);
      strap.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
      );
      parts.push(part(strap, head, 0x514d39, translate(...a.lerp(b, 0.5).toArray())));
    }
  }
}

// Keep a single draw per near mesh. Never allocate a full geometry per actor
// or mutate the source buffers while fitting another face.
const variants = new WeakMap();
export function fitPortrait(T, mesh, index) {
  const id = index % profiles.length;
  if (!id) return;
  const source = mesh.geometry;
  let cache = variants.get(source);
  if (!cache) variants.set(source, (cache = new Map()));
  if (!cache.has(id)) {
    const face = sculpt(T, id);
    const geometry = new T.BufferGeometry();
    geometry.setIndex(source.index);
    for (const [key, attribute] of Object.entries(source.attributes)) {
      const patch = face.attributes[key];
      const out = patch ? attribute.clone() : attribute;
      if (patch) out.array.set(patch.array);
      geometry.setAttribute(key, out);
    }
    geometry.userData.shared = true;
    cache.set(id, geometry);
  }
  mesh.geometry = cache.get(id);
}

// The first block is always the fitted face (see addPortrait). A second view
// of the same buffers leaves the helmet, webbing, neck and uniform intact.
// No shared draw range is changed when a soldier crosses the detail boundary.
const withoutFace = new WeakMap();
export function mountPortrait(T, uniform, heads, id) {
  if (!id) return null;
  const source = heads?.getObjectByName(id);
  if (!source?.isMesh) return null;
  const { skeleton, geometry } = uniform;
  const joint = skeleton.bones.findIndex(b => b.name === 'DEF-head');
  if (joint < 0) return null;
  let kit = withoutFace.get(geometry);
  if (!kit) {
    kit = new T.BufferGeometry();
    kit.setIndex(geometry.index);
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      kit.setAttribute(name, attribute);
    }
    // The old rig uses one paint swatch for exposed skin. Match the neck
    // and hands to this portrait without recolouring the shared uniform.
    const color = geometry.attributes.color.clone();
    const tint = new T.Color(source.userData.skin);
    const base = new T.Color(0xb98a6a);
    const neck = skeleton.bones.findIndex(b => b.name === 'DEF-neck');
    for (let i = 0; i < color.count; i++) {
      if (Math.abs(color.getX(i) - base.r) + Math.abs(color.getY(i) - base.g)
          + Math.abs(color.getZ(i) - base.b) > 0.001) continue;
      const shade = geometry.attributes.skinIndex.getX(i) === neck ? 0.74 : 1;
      color.setXYZ(i, tint.r * shade, tint.g * shade, tint.b * shade);
    }
    kit.setAttribute('color', color);
    kit.setDrawRange(portraitIndices, kit.index.count - portraitIndices);
    kit.userData.shared = true;
    withoutFace.set(geometry, kit);
  }
  const head = source.clone();
  head.geometry.userData.shared = head.material.userData.shared = true;
  head.matrix.multiplyMatrices(skeleton.boneInverses[joint], uniform.bindMatrix);
  head.matrixAutoUpdate = false;
  skeleton.bones[joint].add(head);
  uniform.geometry = kit;
  const weights = head.morphTargetInfluences;
  return {
    update(distance, blink = 0, pose) {
      const near = uniform.visible && distance < (head.visible ? 11 : 9);
      if (head.visible !== near) {
        head.visible = near;
        uniform.geometry = near ? kit : geometry;
      }
      if (!near) return;
      weights[0] = blink;
      weights[1] = pose?.x ?? 0;
      weights[2] = pose?.y ?? 0;
      weights[3] = pose?.z ?? 0;
      weights[4] = (pose?.w ?? 0) * (1 - blink);
    },
    detach() {
      head.removeFromParent();
      uniform.geometry = geometry;
    },
  };
}
