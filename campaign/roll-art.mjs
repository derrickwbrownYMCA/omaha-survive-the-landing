// Original, seeded scenery for Chapter 3: Roll Call (the schoolhouse & misty orchard).
// Continues the muted Normandy limestone, timber, and morning-mist palette of Chapters 1 & 2.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function groundY(x, z) {
  // Keep the schoolhouse interior and immediate porch level at y = 0.
  const yardMask = T.MathUtils.clamp(
    Math.max(Math.abs(x) - 6.6, Math.abs(z + 1.2) - 6.2) / 3.2,
    0,
    1,
  );
  // Shallow drainage hollow in the misty orchard where Lane waits.
  const hdx = (x + 16.2) / 3.4,
    hdz = (z + 7.2) / 3.2;
  const hollow = -0.78 * Math.exp(-(hdx * hdx + hdz * hdz));
  // Gentle orchard rise and outer Normandy slopes.
  const rim =
    0.55 *
      Math.exp(-(((x + 19.5) / 6.5) ** 2 + ((z + 14.5) / 6.5) ** 2)) +
    0.45 *
      Math.exp(-(((x - 12.5) / 6.0) ** 2 + ((z + 9.0) / 7.0) ** 2));
  const undulation =
    0.13 * Math.sin(x * 0.16 + 0.5) * Math.cos(z * 0.14 - 0.2);
  return (hollow + rim + undulation) * yardMask;
}

export function buildRollScene(scene) {
  let seed = 194408;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const batches = new Map(),
    bounds = [];

  function makeCanvas(w = 256, h = w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }

  function material(kind) {
    const g = makeCanvas(),
      s = 256;
    g.fillStyle = {
      stone: '#8b826d',
      plaster: '#bfb294',
      timber: '#654f3c',
      slate: '#4f5557',
      bark: '#564738',
    }[kind];
    g.fillRect(0, 0, s, s);
    if (kind === 'stone') {
      const rows = 8,
        h = s / rows;
      for (let j = 0; j < rows; j++) {
        let x = -40 * rand();
        while (x < s) {
          const w = 24 + rand() * 44,
            k = Math.floor(rand() * 32);
          g.fillStyle = `rgb(${144 + k},${137 + k},${119 + k})`;
          g.beginPath();
          g.moveTo(x + 2, j * h + 2);
          g.lineTo(x + w - 2, j * h + 1);
          g.lineTo(x + w - 1, j * h + h - 3);
          g.lineTo(x + 3, j * h + h - 1);
          g.closePath();
          g.fill();
          g.strokeStyle = '#efe4c444';
          g.stroke();
          x += w;
        }
      }
    } else if (kind === 'slate') {
      for (let j = 0; j < 10; j++) {
        const y = (j * s) / 10;
        for (let i = 0; i < 6; i++) {
          const x = ((i + (j % 2) * 0.5) * s) / 6;
          const k = Math.floor(rand() * 18);
          g.fillStyle = `rgb(${74 + k},${82 + k},${85 + k})`;
          g.fillRect(x + 1, y + 1, s / 6 - 2, s / 10 - 2);
        }
      }
    }
    for (let i = 0; i < 2800; i++) {
      const x = rand() * s,
        y = rand() * s;
      g.fillStyle = rand() > 0.5 ? '#fce8bd18' : '#26241d1c';
      g.fillRect(
        x,
        y,
        kind === 'timber' || kind === 'bark' ? 1 + rand() * 2 : 1 + rand() * 5,
        kind === 'timber' || kind === 'bark' ? rand() * 32 : 1 + rand() * 4,
      );
    }
    const map = new T.CanvasTexture(g.canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return new T.MeshStandardMaterial({ map, roughness: 1 });
  }

  const stone = material('stone'),
    plaster = material('plaster'),
    timber = material('timber'),
    slateRoof = material('slate'),
    bark = material('bark');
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
          (uv.getX(i) * [d, w, w][side]) / 2.2,
          (uv.getY(i) * [h, d, h][side]) / 2.2,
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
      x - w / 2 - 0.34,
      x + w / 2 + 0.34,
      z - d / 2 - 0.34,
      z + d / 2 + 0.34,
    ]);
  }

  function distToPolyline(px, pz, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1];
      const vx = bx - ax,
        vz = bz - az,
        l2 = vx * vx + vz * vz || 1;
      const t = T.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1);
      const d = Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
      if (d < best) best = d;
    }
    return best;
  }

  const yardLane = [
    [0, 16],
    [0, 9.5],
    [0, 3.0],
  ];
  const orchardTrack = [
    [0, 6.2],
    [-4.5, 4.6],
    [-8.2, 2.2],
    [-11.4, -0.5],
    [-14.2, -4.0],
    [-16.2, -7.2],
  ];
  const sideLink = [
    [-5.4, 1.1],
    [-8.2, 2.2],
  ];

  // Misty morning sky dome.
  const skyCtx = makeCanvas(64, 256);
  const grad = skyCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#8ba09e');
  grad.addColorStop(0.45, '#b6c4be');
  grad.addColorStop(0.75, '#ced5c8');
  grad.addColorStop(1, '#d7d5c5');
  skyCtx.fillStyle = grad;
  skyCtx.fillRect(0, 0, 64, 256);
  const skyTex = new T.CanvasTexture(skyCtx.canvas);
  skyTex.colorSpace = T.SRGBColorSpace;
  scene.add(
    new T.Mesh(
      new T.SphereGeometry(85, 24, 14),
      new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false }),
    ),
  );

  // Sculpted terrain mesh with vertex-colored grass, mud track, and drainage hollow.
  const terrainGeo = new T.PlaneGeometry(82, 72, 92, 82);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const cTmp = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const y = groundY(x, z);
    pos.setY(i, y);
    const dYard = distToPolyline(x, z, yardLane);
    const dOrchard = Math.min(
      distToPolyline(x, z, orchardTrack),
      distToPolyline(x, z, sideLink),
    );
    const inHollow = Math.hypot(x + 16.2, z + 7.2) < 3.1;
    const inHouse = Math.abs(x) < 5.5 && z > -6.3 && z < 3.1;
    if (inHouse) {
      cTmp.set(0x7e7664);
    } else if (dYard < 1.65) {
      cTmp.set(0x9a8f75).lerp(new T.Color(0x7d7660), dYard / 1.65);
    } else if (dOrchard < 1.25 || inHollow) {
      const muddy = inHollow ? 0.6 : dOrchard / 1.25;
      cTmp.set(0x76664e).lerp(new T.Color(0x5c6f59), muddy * 0.72);
    } else {
      const grassNoise =
        0.5 + 0.5 * Math.sin(x * 0.27 + z * 0.19) * Math.cos(x * 0.13 - z * 0.23);
      cTmp.set(0x5f7459).lerp(new T.Color(0x768769), grassNoise * 0.65);
    }
    cTmp.toArray(col, i * 3);
  }
  terrainGeo.setAttribute('color', new T.BufferAttribute(col, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new T.Mesh(
    terrainGeo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // --- THE SCHOOLHOUSE (x: -5.4..+5.4, z: -6.2..+3.0) ---
  // Stone flagstone floor.
  box(0, 0.025, -1.6, 11.2, 0.06, 9.6, stone);

  // North wall (behind the chalkboard slate).
  box(0, 2.05, -6.2, 11.2, 4.1, 0.48, plaster);
  box(0, 0.45, -6.22, 11.3, 0.9, 0.54, stone);
  block(0, -6.2, 11.2, 0.55);

  // East wall with two recessed misty windows.
  box(5.4, 2.05, -1.6, 0.48, 4.1, 9.6, plaster);
  box(5.42, 0.45, -1.6, 0.54, 0.9, 9.65, stone);
  block(5.4, -1.6, 0.55, 9.6);
  for (const wz of [-3.6, 0.2]) {
    box(5.16, 2.1, wz, 0.14, 1.65, 1.55, '#9cb6b2');
    box(5.1, 2.1, wz, 0.1, 1.72, 0.08, timber);
    box(5.1, 2.1, wz, 0.1, 0.08, 1.62, timber);
    box(5.1, 2.95, wz, 0.16, 0.12, 1.72, timber);
    box(5.1, 1.25, wz, 0.16, 0.14, 1.72, stone);
  }

  // West wall with an open side doorway (z = -0.2..+2.4) leading to the orchard gate.
  box(-5.4, 2.05, -3.2, 0.48, 4.1, 6.0, plaster);
  box(-5.42, 0.45, -3.2, 0.54, 0.9, 6.05, stone);
  block(-5.4, -3.2, 0.55, 6.0);
  // Header beam above the west doorway + south corner pier.
  box(-5.4, 3.45, 1.1, 0.5, 1.3, 2.8, plaster);
  box(-5.4, 2.82, 1.1, 0.56, 0.16, 2.8, timber);
  box(-5.4, 2.05, 2.75, 0.48, 4.1, 0.65, plaster);
  block(-5.4, 2.75, 0.55, 0.65);
  // Window on west wall north section.
  box(-5.16, 2.1, -3.5, 0.14, 1.65, 1.55, '#9cb6b2');
  box(-5.1, 2.1, -3.5, 0.1, 1.72, 0.08, timber);
  box(-5.1, 2.1, -3.5, 0.1, 0.08, 1.62, timber);
  box(-5.1, 2.95, -3.5, 0.16, 0.12, 1.72, timber);
  box(-5.1, 1.25, -3.5, 0.16, 0.14, 1.72, stone);

  // South front facade with wide arched entrance (x: -2.3..+2.3 open).
  for (const side of [-1, 1]) {
    box(side * 3.85, 2.05, 3.0, 3.1, 4.1, 0.48, plaster);
    box(side * 3.85, 0.45, 3.02, 3.15, 0.9, 0.54, stone);
    block(side * 3.85, 3.0, 3.1, 0.55);
    // Front facade window.
    box(side * 3.85, 2.15, 3.24, 1.45, 1.55, 0.12, '#9cb6b2');
    box(side * 3.85, 2.15, 3.28, 0.08, 1.6, 0.1, timber);
    box(side * 3.85, 2.15, 3.28, 1.5, 0.08, 0.1, timber);
    box(side * 3.85, 2.95, 3.28, 1.62, 0.12, 0.18, timber);
    box(side * 3.85, 1.34, 3.28, 1.62, 0.14, 0.18, stone);
    // Open timber double doors swung outward.
    box(side * 2.55, 1.55, 3.68, 0.12, 3.0, 1.25, timber, 0, side * 0.42, 0);
  }
  // Entrance lintel & upper gable masonry.
  box(0, 3.68, 3.0, 4.9, 0.85, 0.52, plaster);
  box(0, 3.25, 3.02, 5.1, 0.18, 0.58, timber);

  // Pitched timber-truss roof & belfry with brass bell.
  for (const side of [-1, 1]) {
    box(
      side * 3.15,
      5.22,
      -1.6,
      6.9,
      0.24,
      10.6,
      slateRoof,
      0,
      0,
      -side * 0.36,
    );
    // Corner timber quoins / eaves beams.
    box(side * 5.45, 4.08, -1.6, 0.24, 0.24, 10.2, timber);
  }
  // Exposed interior ceiling tie-beams.
  for (const tz of [-5.2, -2.8, -0.4, 2.0]) {
    box(0, 4.12, tz, 10.6, 0.2, 0.22, timber);
    beam([-4.6, 4.15, tz], [0, 6.2, tz], 0.1, timber);
    beam([4.6, 4.15, tz], [0, 6.2, tz], 0.1, timber);
  }
  // Gable end triangles (north and south).
  for (const gz of [-6.2, 3.0]) {
    const gable = new T.BufferGeometry();
    gable.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [-5.55, 4.05, gz, 5.55, 4.05, gz, 0, 6.35, gz],
        3,
      ),
    );
    gable.computeVertexNormals();
    put(gable, 0, 0, 0, plaster);
  }
  // Bell-cote / belfry on the south roof peak.
  for (const sx of [-0.46, 0.46]) {
    box(sx, 6.95, 2.75, 0.12, 1.35, 0.12, timber);
  }
  box(0, 7.62, 2.75, 1.35, 0.14, 0.95, slateRoof);
  put(new T.ConeGeometry(0.24, 0.38, 12), 0, 7.12, 2.75, '#bfa062');
  put(new T.SphereGeometry(0.08, 8, 8), 0, 6.9, 2.75, '#8c6f3e');

  // --- CAST-IRON STOVE (offset left at x = -2.0, z = -1.6 so the slate & squad stay unobstructed) ---
  box(-2.0, 0.08, -1.6, 1.55, 0.1, 1.55, '#59554d');
  put(new T.CylinderGeometry(0.42, 0.48, 1.24, 14), -2.0, 0.72, -1.6, '#343638');
  put(new T.CylinderGeometry(0.48, 0.45, 0.12, 14), -2.0, 1.36, -1.6, '#2a2c2e');
  // Stovepipe rising up to the roof slope.
  put(new T.CylinderGeometry(0.11, 0.11, 4.1, 10), -2.0, 3.42, -1.6, '#393b3d');
  block(-2.0, -1.6, 1.2, 1.2);
  // Firewood stack beside the stove.
  for (let i = 0; i < 4; i++) {
    put(
      new T.CylinderGeometry(0.075, 0.08, 0.56, 7),
      -1.05 + (i % 2) * 0.16,
      0.16 + Math.floor(i / 2) * 0.14,
      -1.75,
      bark,
      Math.PI / 2,
      0.15,
      0,
    );
  }
  // Glowing ember grate + warm stove point light.
  const emberMat = new T.MeshStandardMaterial({
    color: 0xff8a3c,
    emissive: 0xff5a18,
    emissiveIntensity: 1.5,
    roughness: 0.6,
  });
  const emberGrate = new T.Mesh(new T.BoxGeometry(0.32, 0.24, 0.08), emberMat);
  emberGrate.position.set(-2.0, 0.68, -1.16);
  scene.add(emberGrate);
  const stoveLight = new T.PointLight(0xff9d4c, 3.1, 14, 1.4);
  stoveLight.position.set(-1.6, 1.2, -1.05);
  scene.add(stoveLight);

  // --- DYNAMIC CHALKBOARD SLATE ON NORTH WALL (x = 0, y = 2.05, z = -5.88) ---
  box(0, 2.05, -5.92, 3.6, 1.88, 0.12, timber);
  const slateCanvas = makeCanvas(512, 256);
  const slateTex = new T.CanvasTexture(slateCanvas.canvas);
  slateTex.colorSpace = T.SRGBColorSpace;
  const slateBoard = new T.Mesh(
    new T.PlaneGeometry(3.36, 1.66),
    new T.MeshStandardMaterial({ map: slateTex, roughness: 0.92 }),
  );
  slateBoard.position.set(0, 2.05, -5.85);
  scene.add(slateBoard);

  function updateSlate(checked = {}, laneFound = false) {
    const g = slateCanvas;
    g.fillStyle = '#2d3732';
    g.fillRect(0, 0, 512, 256);
    // Subtle chalk dust smudges.
    g.fillStyle = '#e7e2cc10';
    g.fillRect(22, 18, 468, 220);
    g.strokeStyle = '#d7d1b966';
    g.lineWidth = 3;
    g.strokeRect(16, 14, 480, 228);

    g.fillStyle = '#efe8cf';
    g.font = '600 26px Georgia, serif';
    g.fillText('MORNING ROLL', 148, 56);
    g.strokeStyle = '#efe8cf66';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(64, 72);
    g.lineTo(448, 72);
    g.stroke();

    const rows = [
      ['ELLIS', Boolean(checked.Ellis), true],
      ['BELL', Boolean(checked.Bell), true],
      ['LANE', Boolean(checked.Lane), laneFound],
    ];
    rows.forEach(([name, isChecked, present], idx) => {
      const y = 118 + idx * 48;
      // Checkbox
      g.strokeStyle = '#d8d2ba';
      g.lineWidth = 3;
      g.strokeRect(86, y - 24, 28, 28);
      if (isChecked) {
        g.strokeStyle = '#f6e7a8';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(91, y - 10);
        g.lineTo(100, y - 1);
        g.lineTo(120, y - 26);
        g.stroke();
      }
      g.fillStyle = present ? '#f2ebd4' : '#aeb6ad';
      g.font = '600 28px Georgia, serif';
      g.fillText(name, 140, y);
      g.fillStyle = isChecked ? '#cfe2b6' : present ? '#d6ceb2' : '#9aa39a';
      g.font = 'italic 20px Georgia, serif';
      g.fillText(
        isChecked ? 'present' : present ? 'waiting' : 'missing',
        312,
        y - 2,
      );
    });
    slateTex.needsUpdate = true;
  }
  updateSlate({}, false);

  // School benches pushed against east/west walls.
  for (const bz of [-4.2, -1.6, 0.8]) {
    box(4.25, 0.45, bz, 1.35, 0.1, 0.44, timber);
    box(4.25, 0.22, bz - 0.15, 1.25, 0.42, 0.08, timber);
    box(4.25, 0.22, bz + 0.15, 1.25, 0.42, 0.08, timber);
  }
  block(4.3, -1.7, 1.5, 6.2);
  // West wall bench north of side doorway.
  box(-4.25, 0.45, -3.5, 1.35, 0.1, 0.44, timber);
  box(-4.25, 0.22, -3.5, 1.25, 0.42, 0.22, timber);
  block(-4.3, -3.5, 1.5, 1.2);

  // --- BRANCH-REACTIVE PROPS ---
  // Folded blanket roll by the front door (tidier when helped === true).
  const blanketGroup = new T.Group();
  const blanketMat = new T.MeshStandardMaterial({
    color: 0x7c7457,
    roughness: 0.96,
  });
  const blanketBody = new T.Mesh(
    new T.CylinderGeometry(0.16, 0.16, 0.68, 10),
    blanketMat,
  );
  blanketBody.rotation.z = Math.PI / 2;
  blanketBody.position.set(2.45, 0.18, 2.22);
  blanketBody.castShadow = true;
  blanketGroup.add(blanketBody);
  const strapMat = new T.MeshStandardMaterial({
    color: 0x4d3f31,
    roughness: 0.9,
  });
  for (const sx of [-0.18, 0.18]) {
    const strap = new T.Mesh(
      new T.TorusGeometry(0.165, 0.018, 6, 12),
      strapMat,
    );
    strap.rotation.y = Math.PI / 2;
    strap.position.set(2.45 + sx, 0.18, 2.22);
    blanketGroup.add(strap);
  }
  scene.add(blanketGroup);

  // Two muddy boots drying by the stove (route === 'together').
  const bootsGroup = new T.Group();
  const bootMat = new T.MeshStandardMaterial({
    color: 0x4d3e30,
    roughness: 0.95,
  });
  for (const [bx, bz, rot] of [
    [-2.95, -1.35, 0.25],
    [-2.72, -1.5, -0.15],
  ]) {
    const b = new T.Group();
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.06, 0.065, 0.24, 8),
      bootMat,
    );
    shaft.position.y = 0.15;
    const foot = new T.Mesh(new T.BoxGeometry(0.12, 0.1, 0.26), bootMat);
    foot.position.set(0, 0.06, 0.07);
    b.add(shaft, foot);
    b.position.set(bx, 0.05, bz);
    b.rotation.y = rot;
    bootsGroup.add(b);
  }
  bootsGroup.visible = false;
  scene.add(bootsGroup);

  // Rendezvous cloth mark tied to the entrance jamb (route === 'split').
  const markCloth = new T.Mesh(
    new T.BoxGeometry(0.12, 0.34, 0.18),
    new T.MeshStandardMaterial({ color: 0xe9dfc2, roughness: 0.92 }),
  );
  markCloth.position.set(-2.22, 1.62, 3.04);
  scene.add(markCloth);

  // --- COURTYARD STONE WALL & ORCHARD SPLIT-RAIL FENCE ---
  for (const [wx, w] of [
    [-5.2, 6.2],
    [5.8, 7.2],
  ]) {
    box(wx, 0.62, 9.6, w, 1.15, 0.55, stone);
    block(wx, 9.6, w, 0.65);
  }
  // Low stone wall cap posts at the yard entrance.
  for (const px of [-2.15, 2.15]) {
    box(px, 0.85, 9.6, 0.62, 1.55, 0.62, stone);
  }

  // Split-rail fence separating schoolhouse yard from the misty orchard along x = -8.2.
  // Wide open gate at z = +0.6..+3.8 (center z = +2.2).
  for (const [zStart, zEnd] of [
    [-14.5, 0.4],
    [4.0, 9.5],
  ]) {
    const len = zEnd - zStart,
      mid = (zStart + zEnd) / 2;
    box(-8.2, 0.55, mid, 0.12, 0.12, len, timber);
    box(-8.2, 1.02, mid, 0.12, 0.12, len, timber);
    for (let pz = zStart; pz <= zEnd + 0.01; pz += 2.6) {
      box(-8.2, 0.62, pz, 0.18, 1.35, 0.18, timber);
    }
    block(-8.2, mid, 0.4, len);
  }
  // Open orchard gateposts & swung gate leaf.
  box(-8.2, 0.78, 0.4, 0.24, 1.65, 0.24, timber);
  box(-8.2, 0.78, 4.0, 0.24, 1.65, 0.24, timber);
  box(-9.05, 0.65, 4.55, 1.7, 0.95, 0.1, timber, 0, -0.58, 0);

  // --- WIND-BENT ORCHARD APPLE TREES ---
  const orchardTrees = [
    [-11.8, 4.8, 1.05],
    [-15.6, 3.6, 1.1],
    [-19.2, 2.2, 0.95],
    [-11.6, -3.4, 1.0],
    [-15.4, -2.0, 1.15],
    [-19.5, -3.2, 1.05],
    [-11.2, -9.8, 1.12],
    [-14.2, -12.6, 1.08],
    [-19.6, -10.5, 1.0],
    [-19.8, -6.5, 0.95],
    [-10.2, -14.2, 1.1],
    // Courtyard & background trees framing the schoolhouse.
    [9.4, 4.4, 1.18],
    [10.2, -2.5, 1.25],
    [8.8, -9.6, 1.15],
    [2.4, -12.4, 1.2],
    [-4.6, -12.2, 1.15],
    [7.8, 12.2, 1.1],
    [-6.6, 12.6, 1.15],
  ];
  for (const [tx, tz, sc] of orchardTrees) {
    const ty = groundY(tx, tz);
    const leanX = (rand() - 0.35) * 0.45 * sc;
    const leanZ = (rand() - 0.5) * 0.3 * sc;
    beam([tx, ty - 0.1, tz], [tx + leanX, ty + 2.25 * sc, tz + leanZ], 0.18 * sc, bark);
    beam(
      [tx + leanX * 0.7, ty + 1.55 * sc, tz + leanZ * 0.7],
      [tx + leanX + 0.95 * sc, ty + 2.65 * sc, tz + leanZ - 0.4 * sc],
      0.1 * sc,
      bark,
    );
    beam(
      [tx + leanX * 0.7, ty + 1.65 * sc, tz + leanZ * 0.7],
      [tx + leanX - 0.85 * sc, ty + 2.55 * sc, tz + leanZ + 0.5 * sc],
      0.1 * sc,
      bark,
    );
    const cx = tx + leanX,
      cy = ty + 3.0 * sc,
      cz = tz + leanZ;
    lump(cx, cy, cz, 1.85 * sc, 1.25 * sc, 1.75 * sc, '#5a7256');
    lump(cx + 0.85 * sc, cy - 0.15 * sc, cz - 0.45 * sc, 1.25 * sc, 0.95 * sc, 1.2 * sc, '#687d5e');
    lump(cx - 0.8 * sc, cy - 0.1 * sc, cz + 0.5 * sc, 1.15 * sc, 0.9 * sc, 1.25 * sc, '#51694f');
    // Russet orchard apples on the western orchard trees.
    if (tx < -9) {
      for (let a = 0; a < 4; a++) {
        const ang = rand() * Math.PI * 2;
        put(
          new T.SphereGeometry(0.11, 6, 5),
          cx + Math.cos(ang) * 1.15 * sc,
          cy - 0.45 * sc + rand() * 0.55 * sc,
          cz + Math.sin(ang) * 1.15 * sc,
          '#b4674a',
        );
      }
    }
    block(tx, tz, 0.65, 0.65);
  }

  // Drainage hollow stones & damp reeds around Lane's resting spot.
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const rx = -16.2 + Math.cos(ang) * (2.2 + rand() * 0.9);
    const rz = -7.2 + Math.sin(ang) * (2.0 + rand() * 0.8);
    lump(rx, groundY(rx, rz) + 0.12, rz, 0.32, 0.18, 0.28, '#6e6a5c');
  }

  // Merge static scenery batches for low draw-call count.
  for (const [mat, geos] of batches) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new T.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Drifting translucent morning mist bands across the orchard.
  const mistCtx = makeCanvas(128, 128);
  const mg = mistCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  mg.addColorStop(0, 'rgba(232,238,231,0.34)');
  mg.addColorStop(0.55, 'rgba(218,228,222,0.16)');
  mg.addColorStop(1, 'rgba(218,228,222,0)');
  mistCtx.fillStyle = mg;
  mistCtx.fillRect(0, 0, 128, 128);
  const mistTex = new T.CanvasTexture(mistCtx.canvas);
  const mistMat = new T.MeshBasicMaterial({
    map: mistTex,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const mistPlanes = [];
  for (const [mx, my, mz, mw, mh] of [
    [-13.5, 1.35, -1.2, 8.5, 3.2],
    [-16.8, 1.05, -6.5, 9.5, 3.4],
    [-12.2, 1.45, -8.8, 8.2, 3.0],
    [-18.0, 1.5, -12.0, 9.0, 3.2],
    [-11.0, 1.2, 3.6, 7.0, 2.6],
  ]) {
    const m = new T.Mesh(new T.PlaneGeometry(mw, mh), mistMat);
    m.position.set(mx, groundY(mx, mz) + my, mz);
    m.rotation.y = 0.45 + rand() * 0.7;
    m.userData.baseX = mx;
    m.userData.phase = rand() * Math.PI * 2;
    scene.add(m);
    mistPlanes.push(m);
  }

  let atmClock = 0;
  function updateAtmosphere(dt) {
    atmClock += dt;
    // Gentle warm stove flicker.
    const flicker =
      Math.sin(atmClock * 7.3) * 0.14 + Math.sin(atmClock * 13.1) * 0.08;
    stoveLight.intensity = 2.85 + flicker;
    emberMat.emissiveIntensity = 1.45 + flicker * 0.7;
    // Soft orchard mist drift.
    for (const m of mistPlanes) {
      m.position.x =
        m.userData.baseX + Math.sin(atmClock * 0.25 + m.userData.phase) * 0.85;
    }
  }

  function updateProps({ route, helped }) {
    bootsGroup.visible = route === 'together';
    markCloth.visible = route !== 'together';
    blanketBody.rotation.y = helped ? 0 : 0.35;
    blanketMat.color.setHex(helped ? 0x827a5d : 0x67624c);
  }

  function valid(x, z) {
    if (x < -22.2 || x > 12.2 || z < -15.4 || z > 13.2) return false;
    for (const [x0, x1, z0, z1] of bounds) {
      if (x > x0 && x < x1 && z > z0 && z < z1) return false;
    }
    return true;
  }

  return { valid, groundY, updateSlate, updateProps, updateAtmosphere };
}
