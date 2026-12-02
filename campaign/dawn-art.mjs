// Original, seeded 3D scenery for Chapter 4: Dawn Departure (Normandy crossroads courtyard).
// Warm golden-hour dawn mist lifting over limestone walls, hedgerows, a supply crate staging
// area, crossroads signpost, and a parked idling Willys Jeep.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function groundY(x, z) {
  // Keep the stone courtyard and immediate crossroads apron flat at y = 0.
  const yardMask = T.MathUtils.clamp(
    Math.max(Math.abs(x) - 8.2, Math.abs(z + 0.5) - 8.2) / 3.8,
    0,
    1,
  );
  const eastRise =
    0.75 * Math.exp(-(((x - 18) / 8.5) ** 2 + ((z + 10) / 8.5) ** 2));
  const westBank =
    0.6 * Math.exp(-(((x + 17) / 7.5) ** 2 + ((z + 6) / 8.0) ** 2));
  const undulation =
    0.16 * Math.sin(x * 0.14 + 0.4) * Math.cos(z * 0.13 - 0.3);
  return (eastRise + westBank + undulation) * yardMask;
}

export function buildDawnScene(scene) {
  let seed = 194409;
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
      stone: '#9a8c72',
      plaster: '#cfbda0',
      timber: '#6a5139',
      slate: '#555859',
      bark: '#564636',
      crate: '#826b48',
    }[kind];
    g.fillRect(0, 0, s, s);
    if (kind === 'stone') {
      const rows = 8,
        h = s / rows;
      for (let j = 0; j < rows; j++) {
        let x = -36 * rand();
        while (x < s) {
          const w = 26 + rand() * 44,
            k = Math.floor(rand() * 28);
          g.fillStyle = `rgb(${152 + k},${140 + k},${118 + k})`;
          g.beginPath();
          g.moveTo(x + 2, j * h + 2);
          g.lineTo(x + w - 2, j * h + 1);
          g.lineTo(x + w - 1, j * h + h - 3);
          g.lineTo(x + 3, j * h + h - 1);
          g.closePath();
          g.fill();
          g.strokeStyle = '#f5e4be44';
          g.stroke();
          x += w;
        }
      }
    } else if (kind === 'crate') {
      g.strokeStyle = '#4f3f29';
      g.lineWidth = 5;
      for (let y = 0; y < s; y += 42) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(s, y);
        g.stroke();
      }
      g.strokeRect(6, 6, s - 12, s - 12);
    } else if (kind === 'slate') {
      for (let j = 0; j < 10; j++) {
        const y = (j * s) / 10;
        for (let i = 0; i < 6; i++) {
          const x = ((i + (j % 2) * 0.5) * s) / 6;
          const k = Math.floor(rand() * 18);
          g.fillStyle = `rgb(${80 + k},${84 + k},${86 + k})`;
          g.fillRect(x + 1, y + 1, s / 6 - 2, s / 10 - 2);
        }
      }
    }
    for (let i = 0; i < 2400; i++) {
      const x = rand() * s,
        y = rand() * s;
      g.fillStyle = rand() > 0.5 ? '#ffe7b31a' : '#2620181c';
      g.fillRect(
        x,
        y,
        kind === 'timber' || kind === 'bark' ? 1 + rand() * 2 : 1 + rand() * 5,
        kind === 'timber' || kind === 'bark' ? rand() * 30 : 1 + rand() * 4,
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
    bark = material('bark'),
    crateMat = material('crate');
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
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(o.matrix);
    if (!g.attributes.uv)
      g.setAttribute(
        'uv',
        new T.BufferAttribute(
          new Float32Array(g.attributes.position.count * 2),
          2,
        ),
      );
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(g);
  }

  const box = (w, h, d, x, y, z, c, ry = 0, rx = 0, rz = 0) =>
    put(new T.BoxGeometry(w, h, d), x, y, z, c, rx, ry, rz);
  const block = (x, z, hx, hz) => bounds.push([x, z, hx + 0.55, hz + 0.55]);

  // 1. Golden-hour Normandy dawn sky dome with warm horizon & rising sun.
  const skyCtx = makeCanvas(512, 256);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0, '#5a7087');
  skyGrad.addColorStop(0.38, '#9da6a2');
  skyGrad.addColorStop(0.62, '#e2b57c');
  skyGrad.addColorStop(0.82, '#f4d399');
  skyGrad.addColorStop(1, '#d8b784');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 512, 256);
  // Soft sunlit dawn clouds.
  for (let i = 0; i < 18; i++) {
    skyCtx.fillStyle = `rgba(255,235,194,${0.08 + rand() * 0.14})`;
    skyCtx.beginPath();
    skyCtx.ellipse(
      rand() * 512,
      78 + rand() * 72,
      36 + rand() * 78,
      7 + rand() * 14,
      0,
      0,
      Math.PI * 2,
    );
    skyCtx.fill();
  }
  const skyTex = new T.CanvasTexture(skyCtx.canvas);
  skyTex.colorSpace = T.SRGBColorSpace;
  scene.add(
    new T.Mesh(
      new T.SphereGeometry(118, 24, 16),
      new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false }),
    ),
  );

  // Rising golden dawn sun disc in the east-northeast sky.
  const sunDisc = new T.Mesh(
    new T.CircleGeometry(6.2, 24),
    new T.MeshBasicMaterial({ color: 0xfff0c2, fog: false }),
  );
  sunDisc.position.set(54, 24, -46);
  sunDisc.lookAt(0, 2, 0);
  scene.add(sunDisc);

  // 2. Ground plane with painted courtyard cobbles, crossroads dirt lane, and meadow verges.
  const gCtx = makeCanvas(512, 512);
  gCtx.fillStyle = '#68764d';
  gCtx.fillRect(0, 0, 512, 512);
  // Subtle grassy texture.
  for (let i = 0; i < 4200; i++) {
    gCtx.fillStyle = rand() > 0.5 ? '#7c8a5a44' : '#4a573844';
    gCtx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 4, 2 + rand() * 4);
  }
  // Packed Normandy limestone courtyard in center.
  gCtx.fillStyle = '#a99776';
  gCtx.beginPath();
  gCtx.roundRect(172, 168, 168, 178, 24);
  gCtx.fill();
  // Crossroads lanes radiating north-south & east-west.
  gCtx.strokeStyle = '#b9a37b';
  gCtx.lineWidth = 42;
  gCtx.lineCap = 'round';
  gCtx.beginPath();
  gCtx.moveTo(256, 20);
  gCtx.lineTo(256, 492);
  gCtx.moveTo(20, 176);
  gCtx.lineTo(492, 176);
  gCtx.stroke();
  // Tire ruts leading out of courtyard toward the east lane.
  gCtx.strokeStyle = '#7e6c4e99';
  gCtx.lineWidth = 4;
  for (const offset of [-8, 8]) {
    gCtx.beginPath();
    gCtx.moveTo(298 + offset, 224);
    gCtx.quadraticCurveTo(300 + offset, 186, 360, 176 + offset);
    gCtx.lineTo(490, 176 + offset);
    gCtx.stroke();
  }
  // Courtyard stone speckles.
  for (let i = 0; i < 1800; i++) {
    const cx = 172 + rand() * 168,
      cy = 168 + rand() * 178;
    gCtx.fillStyle = rand() > 0.5 ? '#cbb99744' : '#73654e44';
    gCtx.fillRect(cx, cy, 3 + rand() * 5, 2 + rand() * 4);
  }
  const gTex = new T.CanvasTexture(gCtx.canvas);
  gTex.colorSpace = T.SRGBColorSpace;
  gTex.anisotropy = 4;

  const groundGeo = new T.PlaneGeometry(86, 86, 68, 68);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i),
      gz = gPos.getZ(i);
    gPos.setY(i, groundY(gx, gz));
  }
  groundGeo.computeVertexNormals();
  const groundMesh = new T.Mesh(
    groundGeo,
    new T.MeshStandardMaterial({ map: gTex, roughness: 0.98 }),
  );
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // 3. Stone courtyard walls, west Normandy barn gable, and gateway pillars.
  // West low stone wall (where Ellis stands).
  box(0.75, 1.35, 11.4, -7.8, 0.67, 0.4, stone);
  box(0.92, 0.16, 11.6, -7.8, 1.4, 0.4, '#b8a88b');
  block(-7.8, 0.4, 0.5, 5.8);

  // West stone barn / courtyard farmhouse behind the wall.
  box(6.4, 4.4, 9.2, -12.6, 2.2, -1.2, plaster);
  box(6.6, 0.9, 9.4, -12.6, 0.45, -1.2, stone);
  // Pitched slate roof on barn.
  box(4.6, 0.25, 9.6, -14.2, 5.2, -1.2, slateRoof, 0, 0, 0.52);
  box(4.6, 0.25, 9.6, -11.0, 5.2, -1.2, slateRoof, 0, 0, -0.52);
  // Warm barn doorway & shuttered windows.
  box(0.18, 2.35, 1.75, -9.35, 1.18, -1.2, timber);
  for (const wz of [-3.6, 1.4]) {
    box(0.16, 1.1, 0.95, -9.35, 2.45, wz, '#e8b36b');
    box(0.2, 1.18, 0.12, -9.32, 2.45, wz - 0.5, timber);
    box(0.2, 1.18, 0.12, -9.32, 2.45, wz + 0.5, timber);
  }
  block(-12.6, -1.2, 3.4, 4.8);

  // South courtyard wall with entrance gap.
  box(5.6, 1.25, 0.72, -5.0, 0.62, 7.6, stone);
  box(5.6, 1.25, 0.72, 5.0, 0.62, 7.6, stone);
  block(-5.0, 7.6, 2.9, 0.5);
  block(5.0, 7.6, 2.9, 0.5);

  // North stone wall flanking the crossroads gateway pillars.
  box(4.6, 1.35, 0.72, -5.4, 0.67, -6.4, stone);
  box(4.2, 1.35, 0.72, 5.8, 0.67, -6.4, stone);
  // Gateway pillars.
  box(0.95, 2.3, 0.95, -2.8, 1.15, -6.4, stone);
  box(1.12, 0.22, 1.12, -2.8, 2.36, -6.4, '#c4b496');
  box(0.95, 2.3, 0.95, 3.4, 1.15, -6.4, stone);
  box(1.12, 0.22, 1.12, 3.4, 2.36, -6.4, '#c4b496');
  block(-5.4, -6.4, 2.8, 0.55);
  block(5.8, -6.4, 2.5, 0.55);

  // East hedgerow stone border.
  box(0.72, 1.15, 12.0, 8.6, 0.57, 1.2, stone);
  block(8.6, 1.2, 0.5, 6.0);

  // 4. Crossroads timber signpost (where Lane stands, x = -0.8, z = -7.6).
  box(0.18, 3.05, 0.18, -0.8, 1.52, -7.6, timber);
  box(1.48, 0.24, 0.08, -0.18, 2.68, -7.58, '#dfd1b1', 0.12);
  box(1.32, 0.24, 0.08, -1.32, 2.34, -7.62, '#d5c5a2', -0.18);
  block(-0.8, -7.6, 0.35, 0.35);

  // 5. Supply crate staging area (east-south courtyard, where Bell stands).
  box(1.25, 0.85, 0.95, 4.2, 0.42, 2.6, crateMat, 0.14);
  box(0.95, 0.72, 0.82, 5.35, 0.36, 2.2, crateMat, -0.18);
  box(0.84, 0.62, 0.74, 4.45, 1.14, 2.55, '#6d5b3d', 0.32);
  // Ammo box & jerrycans beside crates.
  box(0.54, 0.34, 0.3, 3.55, 0.17, 3.2, '#4f5841', 0.4);
  box(0.26, 0.48, 0.38, 5.4, 0.24, 3.15, '#585c42', 0.12);
  box(0.26, 0.48, 0.38, 5.74, 0.24, 3.05, '#51563d', -0.08);
  block(4.65, 2.6, 1.55, 1.15);

  // Branch-reactive props: folded blanket roll (helped) & creased map sheet (route).
  const blanketRoll = new T.Mesh(
    new T.CylinderGeometry(0.14, 0.14, 0.64, 12),
    new T.MeshStandardMaterial({ color: 0x8e7c5b, roughness: 0.92 }),
  );
  blanketRoll.rotation.z = Math.PI / 2;
  blanketRoll.rotation.y = 0.28;
  blanketRoll.position.set(4.45, 1.58, 2.55);
  blanketRoll.castShadow = true;
  scene.add(blanketRoll);

  const mapSheet = new T.Mesh(
    new T.BoxGeometry(0.52, 0.02, 0.42),
    new T.MeshStandardMaterial({ color: 0xefe3c2, roughness: 0.88 }),
  );
  mapSheet.position.set(5.35, 0.74, 2.2);
  mapSheet.rotation.y = -0.18;
  scene.add(mapSheet);

  // 6. Parked idling olive-drab Willys-style Jeep (x = 4.9, z = -2.4, facing NE toward lane).
  const jeep = new T.Group();
  jeep.position.set(4.9, 0, -2.4);
  jeep.rotation.y = -0.52;
  const jeepOlive = new T.MeshStandardMaterial({
    color: 0x4f5a41,
    roughness: 0.82,
  });
  const jeepDark = new T.MeshStandardMaterial({
    color: 0x2d3228,
    roughness: 0.9,
  });
  const jeepCanvas = new T.MeshStandardMaterial({
    color: 0x8e8061,
    roughness: 0.94,
  });
  const headlightMat = new T.MeshStandardMaterial({
    color: 0xfff1c4,
    emissive: 0xffd27a,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });

  const jeepBody = new T.Group();
  jeep.add(jeepBody);
  function jPart(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = jeepBody) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  // Chassis tub & hood.
  jPart(new T.BoxGeometry(1.56, 0.56, 3.25), jeepOlive, 0, 0.72, 0);
  jPart(new T.BoxGeometry(1.42, 0.46, 1.15), jeepOlive, 0, 1.06, -0.96);
  // Front grill & bumper.
  jPart(new T.BoxGeometry(1.68, 0.14, 0.18), jeepDark, 0, 0.54, -1.68);
  jPart(new T.BoxGeometry(1.36, 0.42, 0.08), jeepDark, 0, 1.0, -1.55);
  // Warm headlights.
  jPart(new T.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat, -0.46, 1.04, -1.58, Math.PI / 2);
  jPart(new T.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat, 0.46, 1.04, -1.58, Math.PI / 2);
  // Windshield frame.
  jPart(new T.BoxGeometry(1.44, 0.08, 0.08), jeepOlive, 0, 1.82, -0.38);
  jPart(new T.BoxGeometry(0.08, 0.62, 0.08), jeepOlive, -0.68, 1.54, -0.38);
  jPart(new T.BoxGeometry(0.08, 0.62, 0.08), jeepOlive, 0.68, 1.54, -0.38);
  // Seats & canvas rear pack.
  jPart(new T.BoxGeometry(0.54, 0.52, 0.16), jeepCanvas, -0.38, 1.22, 0.36);
  jPart(new T.BoxGeometry(0.54, 0.52, 0.16), jeepCanvas, 0.38, 1.22, 0.36);
  jPart(new T.BoxGeometry(1.28, 0.42, 0.85), jeepCanvas, 0, 1.18, 1.05);
  // Four wheels + rear spare wheel.
  const wheelGeo = new T.CylinderGeometry(0.38, 0.38, 0.24, 16);
  for (const [wx, wz] of [
    [-0.82, -1.08],
    [0.82, -1.08],
    [-0.82, 1.05],
    [0.82, 1.05],
  ]) {
    jPart(wheelGeo, jeepDark, wx, 0.38, wz, 0, 0, Math.PI / 2, jeep);
  }
  jPart(wheelGeo, jeepDark, 0, 0.92, 1.72, Math.PI / 2, 0, 0);
  scene.add(jeep);
  block(4.9, -2.4, 1.65, 1.95);

  // Subtle warm headlight spill onto courtyard cobbles.
  const lampLight = new T.PointLight(0xffd28c, 1.4, 11, 1.7);
  lampLight.position.set(3.2, 1.3, -4.4);
  scene.add(lampLight);

  // 7. Hedgerow trees & Normandy bocage framing the crossroads.
  function tree(x, z, scale = 1) {
    const y = groundY(x, z);
    const trunkH = 2.6 * scale;
    put(
      new T.CylinderGeometry(0.16 * scale, 0.26 * scale, trunkH, 7),
      x,
      y + trunkH * 0.5,
      z,
      bark,
    );
    const foliageColor = rand() > 0.45 ? '#586d46' : '#65784d';
    put(
      new T.DodecahedronGeometry(1.55 * scale, 1),
      x,
      y + trunkH + 0.95 * scale,
      z,
      foliageColor,
    );
    put(
      new T.DodecahedronGeometry(1.15 * scale, 1),
      x + 0.7 * scale,
      y + trunkH + 0.55 * scale,
      z - 0.4 * scale,
      '#4f633e',
    );
  }
  const treeSpots = [
    [-12.5, -11.5, 1.25],
    [-7.2, -12.8, 1.05],
    [8.8, -12.4, 1.2],
    [13.4, -7.8, 1.1],
    [12.6, 2.4, 1.15],
    [11.8, 10.2, 1.0],
    [-11.2, 9.8, 1.15],
    [-15.5, 4.2, 1.3],
    [2.6, -15.4, 1.25],
    [-5.8, -17.2, 1.3],
  ];
  for (const [tx, tz, sc] of treeSpots) tree(tx, tz, sc);

  // Low hedgerow berms along the crossroads lane.
  for (const [hx, hz, w, d] of [
    [-6.6, -10.4, 6.2, 1.8],
    [8.4, -10.2, 6.4, 1.8],
    [11.2, -2.2, 1.8, 9.2],
    [-10.4, 9.2, 7.6, 1.8],
    [8.2, 10.2, 7.4, 1.8],
  ]) {
    const hy = groundY(hx, hz);
    box(w, 1.35, d, hx, hy + 0.62, hz, '#4d613e');
  }

  // Merge static batches for crisp performance.
  for (const [mat, geos] of batches.entries()) {
    const merged = mergeGeometries(geos);
    const mesh = new T.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    for (const g of geos) g.dispose();
  }

  // 8. Drifting golden-hour dawn mist ribbons with soft feathered alpha edges.
  const mistCanvas = makeCanvas(256, 64);
  const mg = mistCanvas.createRadialGradient(128, 32, 12, 128, 32, 126);
  mg.addColorStop(0, 'rgba(255, 238, 198, 0.34)');
  mg.addColorStop(0.55, 'rgba(251, 231, 190, 0.16)');
  mg.addColorStop(1, 'rgba(251, 231, 190, 0)');
  mistCanvas.fillStyle = mg;
  mistCanvas.fillRect(0, 0, 256, 64);
  const mistTex = new T.CanvasTexture(mistCanvas.canvas);
  mistTex.colorSpace = T.SRGBColorSpace;
  const mistMat = new T.MeshBasicMaterial({
    map: mistTex,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const mists = [];
  for (let i = 0; i < 6; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(16 + i * 2, 3.0), mistMat);
    const baseX = -10 + i * 4.2;
    const baseZ = -12 + (i % 3) * 5.2;
    const baseY = 1.25 + (i % 2) * 0.55;
    m.position.set(baseX, baseY, baseZ);
    m.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.28;
    scene.add(m);
    mists.push({ mesh: m, baseX, baseY, phase: i * 1.15 });
  }

  let atmClock = 0;
  function updateAtmosphere(dt) {
    atmClock += dt || 0;
    // Gentle golden-hour mist drift & lift.
    for (const item of mists) {
      item.mesh.position.x =
        item.baseX + Math.sin(atmClock * 0.22 + item.phase) * 1.8;
      item.mesh.position.y =
        item.baseY + Math.sin(atmClock * 0.35 + item.phase) * 0.22;
    }
    // Subtle idling Jeep body vibration.
    jeepBody.position.y = Math.sin(atmClock * 28) * 0.0045;
  }

  function updateProps({ helped }) {
    blanketRoll.visible = Boolean(helped);
  }

  function valid(x, z) {
    if (x < -10.2 || x > 10.2 || z < -11.4 || z > 10.2) return false;
    for (const [bx, bz, hx, hz] of bounds) {
      if (Math.abs(x - bx) < hx && Math.abs(z - bz) < hz) return false;
    }
    return true;
  }

  return { valid, groundY, updateProps, updateAtmosphere };
}
