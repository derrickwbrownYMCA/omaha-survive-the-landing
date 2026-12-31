// Both views use the same silhouette and the same strip of unbleached cloth.
// Bake the steelwork into one draw call. Only the cloth changes with the wind.
export function waterTower(T, mergeGeometries, distant = false) {
  const group = new T.Group(),
    parts = [];
  const axis = new T.Vector3(0, 1, 0);
  function add(geometry, color, x, y, z) {
    const g = geometry.toNonIndexed();
    geometry.dispose();
    if (distant) g.deleteAttribute('uv');
    else if (geometry.type === 'CylinderGeometry') {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 4);
    }
    g.translate(x, y, z);
    const paint = new T.Color(color),
      n = g.attributes.position.count,
      colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) paint.toArray(colors, 3 * i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const steel = 0x403f37,
    rim = 0x542e22,
    rust = 0x914531;
  function beam(a, b, width = 0.12, color = steel) {
    const first = new T.Vector3(...a),
      last = new T.Vector3(...b);
    const center = first.clone().lerp(last, 0.5),
      dir = last.sub(first);
    const box = new T.BoxGeometry(width, dir.length(), width);
    box.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis, dir.normalize()));
    add(box, color, center.x, center.y, center.z);
  }
  const tank = (a, b, height, y, color) => add(new T.CylinderGeometry(a, b, height, 24), color, 0, y, 0);
  tank(1.97, 1.97, 2.47, 6.83, rust);
  tank(0.12, 2.22, 1, 8.57, 0x554339);
  tank(1.93, 0.86, 0.68, 5.3, 0x673c2f);
  for (const y of [5.66, 6.42, 7.26, 8.04]) tank(2.01, 2.01, 0.087, y, rim);
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) {
      const base = [dx * 1.63, 0, dz * 1.63],
        top = [dx * 1.25, 5.7, dz * 1.25];
      beam(base, top, 0.21);
      beam(base, [top[0], top[1], -top[2]], 0.113);
      beam(base, [-top[0], top[1], top[2]], 0.113);
      if (!distant) {
        add(new T.BoxGeometry(0.64, 0.74, 0.64), 0x8e8777, base[0], 0.22, base[2]);
        beam([dx * 1.42, 3, dz * 1.42], [-dx * 1.42, 3, dz * 1.42], 0.08);
      }
    }
  if (!distant) {
    // Inspection platform with a break in the guard rail at the ladder.
    tank(2.32, 2.32, .091, 5.55, rim);
    const point = (i, y) => [2.27 * Math.sin(i * Math.PI / 16), y, 2.27 * Math.cos(i * Math.PI / 16)];
    for (let i = 1; i < 32; i++) {
      if (i % 2) beam(point(i, 5.57), point(i, 6.43), .052);
      if (i < 31) for (const y of [5.96, 6.43]) beam(point(i, y), point(i + 1, y), .043);
    }
    for (const i of [-1, 1]) beam([i * 0.28, 0.34, 2.37], [i * 0.28, 8.65, 2.37], 0.055);
    for (let i = 0; i < 24; i++)
      beam([-0.28, 0.53 + i * 0.34, 2.37], [0.28, 0.53 + i * 0.34, 2.37], 0.045);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      beam(
        [1.97 * Math.sin(a), 5.6, 1.97 * Math.cos(a)],
        [1.97 * Math.sin(a), 8.05, 1.97 * Math.cos(a)],
        0.024,
        rim,
      );
    }
  }
  beam([0, 0, 0], [0, 5.3, 0], 0.38, 0x5e5c4e);
  beam([0, 8.5, 0], [0, 11.25, 0], 0.089);
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  const frame = new T.Mesh(merged, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  frame.castShadow = frame.receiveShadow = !distant;
  group.add(frame);
  const fabric = new T.PlaneGeometry(1, 1, 21, 5),
    pos = fabric.attributes.position;
  const flag = new T.Mesh(
    fabric,
    new T.MeshStandardMaterial({
      color: 0xfffbed,
      emissive: 0xbbb6a8,
      side: T.DoubleSide,
      roughness: 1,
    }),
  );
  flag.position.y = 10.75;
  group.add(flag);
  function wave(t) {
    for (let i = 0; i < pos.count; i++) {
      const u = (i % 22) / 21,
        v = 0.5 - Math.floor(i / 22) / 5;
      const k = u * 10.8 - t * 4.5 + v * 0.88;
      pos.setXYZ(
        i,
        u * 2.95 - 0.08 * u * Math.sin(k * 1.45),
        v * (0.86 - u * 0.34) - u * 0.27 + u * 0.23 * Math.sin(k * 0.71),
        u * 0.36 * Math.sin(k) + u * 0.19 * Math.cos(k * 0.62),
      );
    }
    pos.needsUpdate = true;
    fabric.computeVertexNormals();
  }
  wave(0);
  return { group, wave };
}
