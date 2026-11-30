// Original, seeded scenery for Chapter 2: The Long Road.
// Shares the muted limestone, timber, and summer-haze palette of Alder Hollow.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function streamCenterZ(x) {
  return -1.8 + Math.sin(x * 0.11) * 1.9;
}

export function groundY(x, z) {
  const sz = streamCenterZ(x);
  const dStream = Math.abs(z - sz);
  // Flooded valley channel runs across the center, fading into higher ground far west.
  const channelFade = T.MathUtils.clamp((x + 15.5) / 5.5, 0, 1);
  const trough = -1.75 * Math.exp(-(dStream * dStream) / 11.5) * channelFade;
  // Western inland switchback and pine-covered rise.
  const ridgeDx = (x + 16.5) / 9.5,
    ridgeDz = (z + 8.5) / 11.5;
  const ridge = 3.55 * Math.exp(-(ridgeDx * ridgeDx + ridgeDz * ridgeDz));
  const switchDx = (x + 12.5) / 8.5,
    switchDz = (z - 3.5) / 8.0;
  const switchback =
    1.35 * Math.exp(-(switchDx * switchDx + switchDz * switchDz));
  // Eastern lookout knoll above the old gate.
  const lookDx = (x - 13.0) / 6.2,
    lookDz = (z + 16.0) / 6.2;
  const lookout = 3.05 * Math.exp(-(lookDx * lookDx + lookDz * lookDz));
  // Gentle far-bank orchard terrace and rolling valley flanks.
  const orchardDx = (x + 7.5) / 9.0,
    orchardDz = (z + 19.0) / 7.5;
  const orchardRise =
    0.85 * Math.exp(-(orchardDx * orchardDx + orchardDz * orchardDz));
  const eastBank =
    0.45 * Math.exp(-(((x - 11.5) / 5.5) ** 2 + ((z - 4.0) / 6.5) ** 2));
  const undulation =
    0.16 * Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.11 - 0.3);
  return trough + ridge + switchback + lookout + orchardRise + eastBank + undulation;
}

export function buildRoad(scene) {
  let seed = 194407;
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

  function material(kind) {
    const g = canvas(),
      s = 256;
    g.fillStyle = {
      stone: '#877d69',
      timber: '#6d5642',
      water: '#617a7a',
      bark: '#564739',
    }[kind];
    g.fillRect(0, 0, s, s);
    if (kind === 'stone') {
      const rows = 8,
        h = s / rows;
      for (let j = 0; j < rows; j++) {
        let x = -40 * rand();
        while (x < s) {
          const w = 24 + rand() * 48,
            k = Math.floor(rand() * 34);
          g.fillStyle = `rgb(${144 + k},${137 + k},${120 + k})`;
          g.beginPath();
          g.moveTo(x + 2, j * h + 2);
          g.lineTo(x + w - 2, j * h + 1);
          g.lineTo(x + w - 1, j * h + h - 3);
          g.lineTo(x + 3, j * h + h - 1);
          g.closePath();
          g.fill();
          g.strokeStyle = '#efe4c440';
          g.stroke();
          x += w;
        }
      }
    }
    if (kind === 'water') {
      for (let i = 0; i < 160; i++) {
        const x = rand() * s,
          y = rand() * s,
          w = 24 + rand() * 54;
        g.fillStyle = rand() > 0.55 ? '#b9c8bf30' : '#3a545638';
        g.fillRect(x, y, w, 2 + rand() * 3);
      }
    } else {
      for (let i = 0; i < 3200; i++) {
        const x = rand() * s,
          y = rand() * s;
        g.fillStyle = rand() > 0.5 ? '#fce8bd18' : '#2d2b201a';
        g.fillRect(
          x,
          y,
          kind === 'timber' || kind === 'bark' ? 1 + rand() * 2 : 1 + rand() * 5,
          kind === 'timber' || kind === 'bark' ? rand() * 30 : 1 + rand() * 4,
        );
      }
    }
    const map = new T.CanvasTexture(g.canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    if (kind === 'water') {
      map.repeat.set(9, 2.2);
      return new T.MeshStandardMaterial({
        map,
        roughness: 0.38,
        metalness: 0.08,
        transparent: true,
        opacity: 0.9,
      });
    }
    return new T.MeshStandardMaterial({ map, roughness: 1 });
  }

  const stone = material('stone'),
    timber = material('timber'),
    waterMat = material('water'),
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
      x - w / 2 - 0.32,
      x + w / 2 + 0.32,
      z - d / 2 - 0.32,
      z + d / 2 + 0.32,
    ]);
  }

  // Distance from a polyline for coloring roads & footpaths onto the terrain.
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

  const mainRoadPts = [
    [0, 18],
    [0, 10.5],
    [0, 3.2],
  ];
  const longRoadPts = [
    [0, 8.8],
    [-6.2, 6.8],
    [-10.5, 4.5],
    [-14.5, -1.5],
    [-15.5, -8.5],
    [-12.5, -14.8],
    [-8.0, -19.0],
    [-3.2, -21.2],
    [0, -22.5],
    [0, -35],
  ];
  const splitPathPts = [
    [0, 8.8],
    [6.4, 6.8],
    [10.5, 4.5],
    [13.4, 0.5],
    [13.4, -5.8],
    [10.2, -12.5],
    [5.5, -17.5],
    [1.2, -14.5],
    [5.5, -17.5],
    [12.5, -16.0],
  ];
  const gateJoinPts = [
    [5.5, -17.5],
    [2.4, -20.5],
    [0, -22.5],
  ];

  // Contoured valley terrain with vertex colors for grass, dirt track, mud, and pine ridge.
  const terrainGeo = new T.PlaneGeometry(96, 96, 68, 68);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cGrass = new T.Color('#778052'),
    cTrack = new T.Color('#a79373'),
    cPath = new T.Color('#b6a17c'),
    cMud = new T.Color('#6a5d47'),
    cPine = new T.Color('#5a6a4d'),
    cTmp = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i) - 8;
    pos.setZ(i, z);
    const y = groundY(x, z);
    pos.setY(i, y);
    cTmp.copy(cGrass);
    const dRoad = Math.min(
      distToPolyline(x, z, mainRoadPts),
      distToPolyline(x, z, longRoadPts),
    );
    const dSplit = Math.min(
      distToPolyline(x, z, splitPathPts),
      distToPolyline(x, z, gateJoinPts),
    );
    const dStream = Math.abs(z - streamCenterZ(x));
    if (y > 2.1 && x < -10) cTmp.lerp(cPine, T.MathUtils.clamp((y - 2.1) / 1.4, 0, 0.65));
    if (dStream < 4.4 && x > -15) {
      cTmp.lerp(cMud, T.MathUtils.clamp(1 - dStream / 4.4, 0, 0.85));
    }
    if (dRoad < 2.2) {
      cTmp.lerp(cTrack, T.MathUtils.clamp(1 - dRoad / 2.2, 0, 0.92));
    } else if (dSplit < 1.35) {
      cTmp.lerp(cPath, T.MathUtils.clamp(1 - dSplit / 1.35, 0, 0.82));
    }
    const noise = (Math.sin(x * 0.7 + z * 0.5) * 0.04);
    cTmp.offsetHSL(0, 0, noise);
    cTmp.toArray(cols, i * 3);
  }
  terrainGeo.setAttribute('color', new T.BufferAttribute(cols, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new T.Mesh(
    terrainGeo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Flowing muddy water in the flooded valley channel.
  const waterGeo = new T.PlaneGeometry(70, 9.6, 36, 4);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const x = wPos.getX(i) + 6;
    const zOff = wPos.getZ(i);
    wPos.setX(i, x);
    wPos.setZ(i, streamCenterZ(x) + zOff);
    wPos.setY(i, -0.78);
  }
  waterGeo.computeVertexNormals();
  const water = new T.Mesh(waterGeo, waterMat);
  water.receiveShadow = true;
  scene.add(water);

  // Washed-out stone bridge at the flooded lane (x ≈ 0, z ≈ -1.8).
  const bridgeZ = streamCenterZ(0);
  // South abutment (intact) & broken parapet stubs.
  box(0, -0.25, bridgeZ + 3.4, 4.4, 1.35, 2.4, stone);
  for (const s of [-1, 1]) {
    box(s * 2.0, 0.72, bridgeZ + 3.5, 0.42, 0.92, 2.3, stone);
    box(s * 1.9, 0.22, bridgeZ + 2.0, 0.55, 0.65, 0.9, stone, 0.25, 0, s * 0.14);
  }
  // North abutment (collapsed edge).
  box(0, -0.25, bridgeZ - 3.5, 4.4, 1.35, 2.3, stone);
  for (const s of [-1, 1]) {
    box(s * 2.0, 0.7, bridgeZ - 3.5, 0.42, 0.88, 2.2, stone);
  }
  // Fallen masonry & splintered planks in the rushing gap.
  box(-0.7, -0.68, bridgeZ + 0.7, 1.35, 0.55, 1.15, stone, 0.18, 0.35, -0.22);
  box(0.95, -0.72, bridgeZ - 0.6, 1.25, 0.48, 1.05, stone, -0.2, -0.4, 0.16);
  box(-0.3, -0.45, bridgeZ + 1.8, 0.35, 0.12, 2.1, timber, 0.38, 0.15, 0.08);
  box(0.55, -0.52, bridgeZ - 1.7, 0.34, 0.12, 1.9, timber, -0.34, -0.18, -0.1);
  // Timber warning posts near the south washout edge.
  for (const px of [-1.7, -0.55, 0.55, 1.7]) {
    const py = groundY(px, bridgeZ + 4.8);
    beam([px, py, bridgeZ + 4.8], [px, py + 0.95, bridgeZ + 4.8], 0.075, timber);
  }
  box(0, groundY(0, bridgeZ + 4.8) + 0.74, bridgeZ + 4.8, 3.6, 0.11, 0.09, timber, 0, 0, 0.03);
  block(0, bridgeZ + 4.2, 4.4, 1.8);
  block(0, bridgeZ - 3.5, 4.4, 2.3);

  // Narrow eastern bank footplank crossing over the shallow rocky narrows (x ≈ 13.4).
  const plankX = 13.4,
    plankZ = streamCenterZ(plankX);
  for (const ox of [-0.42, 0, 0.42]) {
    box(plankX + ox, -0.42, plankZ, 0.34, 0.12, 5.4, timber, 0, 0.03 * ox, 0);
  }
  for (const oz of [-2.4, 0, 2.4]) {
    beam([plankX - 0.7, -1.3, plankZ + oz], [plankX - 0.7, -0.35, plankZ + oz], 0.09, bark);
    beam([plankX + 0.7, -1.3, plankZ + oz], [plankX + 0.7, -0.35, plankZ + oz], 0.09, bark);
  }
  // Stepping stones beside the plank.
  for (const [rx, rz, rw] of [
    [12.1, plankZ - 1.2, 0.55],
    [14.7, plankZ + 0.8, 0.62],
    [12.3, plankZ + 1.6, 0.48],
  ]) {
    lump(rx, -0.68, rz, rw, 0.28, rw * 0.85, '#7e7767');
  }

  // Timber guideposts along the western switchback (long-road).
  for (const [gx, gz] of [
    [-7.8, 5.3],
    [-11.8, 2.6],
    [-13.8, -1.6],
    [-14.6, -5.2],
  ]) {
    const gy = groundY(gx, gz);
    beam([gx, gy, gz], [gx, gy + 1.05, gz], 0.075, timber);
    box(gx, gy + 0.92, gz, 0.14, 0.18, 0.14, '#dcd1b5');
  }

  // Old stone marker at the pine-covered rise (ridge: -15.5, -8.5).
  const mx = -16.8,
    mz = -9.1,
    my = groundY(mx, mz);
  box(mx, my + 0.24, mz, 1.15, 0.5, 0.92, stone);
  box(mx, my + 1.12, mz, 0.74, 1.38, 0.56, stone);
  put(
    new T.ConeGeometry(0.56, 0.46, 4).rotateY(Math.PI / 4),
    mx,
    my + 2.02,
    mz,
    '#666052',
  );
  box(mx + 0.39, my + 1.25, mz, 0.06, 0.08, 0.34, '#d3c59e');
  block(mx, mz, 1.1, 0.9);

  // Old far-bank gate at (0, -21.2) — the agreed rendezvous & exit of Chapter 2.
  const gateZ = -21.2;
  const gateY = groundY(0, gateZ);
  for (const sx of [-2.15, 2.15]) {
    box(sx, gateY + 0.92, gateZ, 0.68, 1.88, 0.68, stone);
    box(sx, gateY + 1.92, gateZ, 0.82, 0.18, 0.82, '#696253');
    block(sx, gateZ, 0.75, 0.75);
  }
  // Open wooden gate leaves swung slightly inward so you can walk right through!
  for (const sx of [-1, 1]) {
    const hingeX = sx * 1.78,
      ang = sx * 0.52;
    const leafX = hingeX - sx * Math.cos(ang) * 0.85,
      leafZ = gateZ - Math.sin(Math.abs(ang)) * 0.85;
    for (const ry of [0.45, 0.92, 1.38]) {
      box(leafX, gateY + ry, leafZ, 1.65, 0.11, 0.08, timber, 0, -ang, 0);
    }
    box(leafX, gateY + 0.92, leafZ, 1.72, 0.09, 0.08, timber, 0, -ang, sx * 0.45);
  }
  // Low dry-stone boundary wall extending west and east from the old gate.
  for (let i = 0; i < 6; i++) {
    const wx = -3.4 - i * 2.1,
      wy = groundY(wx, gateZ);
    box(wx, wy + 0.46, gateZ, 2.05, 0.98, 0.46, stone);
    block(wx, gateZ, 2.0, 0.5);
  }
  for (let i = 0; i < 3; i++) {
    const wx = 3.4 + i * 2.1,
      wy = groundY(wx, gateZ);
    box(wx, wy + 0.46, gateZ, 2.05, 0.98, 0.46, stone);
    block(wx, gateZ, 2.0, 0.5);
  }

  // Lookout rise rocky outcrop beside (12.5, -16.0).
  for (const [lx, lz, lw, lh] of [
    [14.8, -16.2, 1.15, 0.72],
    [14.2, -17.4, 0.85, 0.54],
    [13.4, -14.2, 0.72, 0.44],
  ]) {
    lump(lx, groundY(lx, lz) + lh * 0.35, lz, lw, lh, lw * 0.85, '#7c7666');
  }

  // Northward signpost beyond the gate pointing toward the schoolhouse (@next: 0, -29.5).
  const signX = 2.05,
    signZ = -28.8,
    signY = groundY(signX, signZ);
  beam([signX, signY, signZ], [signX, signY + 2.25, signZ], 0.08, timber);
  box(signX - 0.12, signY + 1.98, signZ - 0.25, 0.1, 0.24, 1.15, '#d5c7a3', 0, 0.12, 0);
  block(signX, signZ, 0.4, 0.4);

  // Neglected Normandy apple orchard on the far western bank (around -8, -19).
  const orchardTrees = [
    [-12.2, -17.5],
    [-10.4, -22.2],
    [-7.6, -15.6],
    [-5.8, -22.4],
    [-4.2, -17.8],
    [-11.5, -25.4],
    [-6.6, -26.2],
  ];
  const orchardLeaves = ['#526947', '#61774f', '#6d8255'];
  for (const [tx, tz] of orchardTrees) {
    const ty = groundY(tx, tz);
    beam([tx, ty, tz], [tx + (rand() - 0.5) * 0.25, ty + 1.9, tz], 0.17, bark);
    for (let j = 0; j < 4; j++) {
      const r = 0.85 + rand() * 0.55;
      lump(
        tx + (rand() - 0.5) * 1.4,
        ty + 2.15 + rand() * 0.75,
        tz + (rand() - 0.5) * 1.4,
        r * 1.15,
        r * 0.78,
        r * 1.15,
        orchardLeaves[j % 3],
      );
    }
    // Fallen & hanging russet apples.
    for (let a = 0; a < 4; a++) {
      lump(
        tx + (rand() - 0.5) * 1.8,
        ty + 1.85 + rand() * 0.8,
        tz + (rand() - 0.5) * 1.8,
        0.09,
        0.09,
        0.09,
        '#c77952',
      );
    }
    block(tx, tz, 0.55, 0.55);
  }

  // Wind-bent pine stand along the western ridge and framing the valley skyline.
  function pine(px, pz, scale = 1) {
    const py = groundY(px, pz);
    const lean = (rand() - 0.3) * 0.14;
    beam(
      [px, py, pz],
      [px + lean * 2.2, py + 4.4 * scale, pz],
      0.14 * scale,
      bark,
    );
    const pineShades = ['#32473b', '#3c5342', '#445d48'];
    for (let k = 0; k < 3; k++) {
      const h = (2.1 - k * 0.35) * scale,
        rad = (1.55 - k * 0.34) * scale;
      put(
        new T.ConeGeometry(rad, h, 7),
        px + lean * (1.2 + k * 0.6),
        py + (2.3 + k * 1.15) * scale,
        pz,
        pineShades[k],
        0,
        rand() * 6,
        -lean * 0.25,
      );
    }
  }

  const ridgePines = [
    [-19.5, -5.5, 1.15],
    [-18.8, -11.8, 1.25],
    [-13.2, -11.4, 0.95],
    [-19.8, -15.5, 1.1],
    [-15.2, -16.8, 1.05],
    [-19.2, -1.0, 1.0],
    [-17.4, 3.8, 1.05],
    [-13.8, 9.2, 0.95],
    [-8.5, -9.8, 0.85],
  ];
  for (const [px, pz, sc] of ridgePines) {
    pine(px, pz, sc);
    block(px, pz, 0.65, 0.65);
  }

  // Surrounding valley treeline (outside playable bounds).
  for (let i = 0; i < 68; i++) {
    const px = (rand() - 0.5) * 86,
      pz = rand() * 76 - 46;
    if (px > -21 && px < 20 && pz > -32 && pz < 15) continue;
    pine(px, pz, 0.85 + rand() * 0.65);
  }

  // Riverbank reeds & tussocks along the flooded edges.
  const reedColor = '#667548';
  for (let i = 0; i < 190; i++) {
    const rx = (rand() - 0.5) * 44;
    const side = rand() > 0.5 ? 1 : -1;
    const rz = streamCenterZ(rx) + side * (2.6 + rand() * 2.1);
    if (Math.abs(rx) < 2.8) continue;
    if (Math.abs(rx - plankX) < 1.5) continue;
    const ry = groundY(rx, rz);
    const h = 0.35 + rand() * 0.45;
    put(
      new T.ConeGeometry(0.04, h, 4),
      rx,
      ry + h * 0.42,
      rz,
      rand() > 0.4 ? reedColor : '#999260',
      0,
      rand() * 6,
      (rand() - 0.5) * 0.5,
    );
  }

  // Distant rolling valley hills on the horizon.
  for (let i = 0; i < 18; i++) {
    lump(
      -68 + i * 8,
      0.5,
      -54 - rand() * 14,
      15,
      5 + rand() * 7,
      13,
      '#7f8e76',
    );
  }

  for (const [mat, list] of batches) {
    const g = mergeGeometries(list);
    const m = new T.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    for (const part of list) part.dispose();
  }

  // Summer haze sky dome matching Alder Hollow's atmosphere.
  const sky = canvas(512, 256),
    grad = sky.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#7298ae');
  grad.addColorStop(0.38, '#9cb5c1');
  grad.addColorStop(0.54, '#e3d9c3');
  grad.addColorStop(1, '#d9cca9');
  sky.fillStyle = grad;
  sky.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 95; i++) {
    const x = rand() * 512,
      y = 64 + rand() * 48,
      w = 8 + rand() * 28;
    sky.save();
    sky.translate(x, y);
    sky.scale(w, 1 + rand() * 3);
    const grd = sky.createRadialGradient(0, 0, 0, 0, 0, 1);
    grd.addColorStop(0, '#fff5df6e');
    grd.addColorStop(1, '#f7f3e100');
    sky.fillStyle = grd;
    sky.fillRect(-1, -1, 2, 2);
    sky.restore();
  }
  const sm = new T.CanvasTexture(sky.canvas);
  sm.colorSpace = T.SRGBColorSpace;
  const dome = new T.Mesh(
    new T.SphereGeometry(126, 40, 18),
    new T.MeshBasicMaterial({ map: sm, side: T.BackSide, fog: false }),
  );
  scene.add(dome);

  function valid(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (x < -21 || x > 19 || z < -33 || z > 14.5) return false;
    // Block walking into the deep flooded river channel except on the west detour or east footplank.
    const dStream = Math.abs(z - streamCenterZ(x));
    const onPlank = Math.abs(x - plankX) < 1.05;
    const onWestDetour = x < -12.6;
    if (dStream < 2.65 && !onPlank && !onWestDetour) return false;
    return !bounds.some(([l, r, n, s]) => x > l && x < r && z > n && z < s);
  }

  function surfaceY(x, z) {
    const g = groundY(x, z);
    const dPlankZ = Math.abs(z - plankZ);
    if (Math.abs(x - plankX) < 1.15 && dPlankZ < 2.85) {
      const ramp = T.MathUtils.clamp((2.85 - dPlankZ) / 0.6, 0, 1);
      return Math.max(g, T.MathUtils.lerp(g, -0.36, ramp));
    }
    return g;
  }

  return {
    valid,
    groundY: surfaceY,
    updateWater(dt) {
      waterMat.map.offset.x = (waterMat.map.offset.x + dt * 0.24) % 1;
      waterMat.map.offset.y = (waterMat.map.offset.y + dt * 0.03) % 1;
    },
  };
}
