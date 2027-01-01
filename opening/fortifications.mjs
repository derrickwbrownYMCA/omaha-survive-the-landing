import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const waterline = .075;
const up = new T.Vector3(0, 1, 0);
const stone = new T.Color();
const tune = { low: .48, balanced: .72, sharp: .89, ultra: 1 };

function randomFrom(seed) {
  return (min = 0, max = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + (max - min) * seed / 4294967296;
  };
}

function paintedParts() {
  const parts = [];
  function add(geometry, color, position, quaternion) {
    if (quaternion) geometry.applyQuaternion(quaternion);
    if (position) geometry.translate(...position);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(3 * count);
    stone.set(color);
    for (let i = 0; i < count; i++) stone.toArray(colors, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometry.deleteAttribute('uv');
    parts.push(geometry);
  }
  function box(color, position, size, quaternion) {
    add(new T.BoxGeometry(...size), color, position, quaternion);
  }
  function bar(color, a, b, width, depth = width) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a));
    const middle = a.map((v, i) => (v + b[i]) / 2);
    const len = dir.length();
    if (len < .001) return;
    box(color, middle, [width, len, depth], new T.Quaternion().setFromUnitVectors(up, dir.normalize()));
  }
  function geometry() {
    // The custom plates and primitives share position, normal and color.
    for (const part of parts) {
      if (part.index) continue;
      const count = part.attributes.position.count;
      part.setIndex(Array.from({ length: count }, (_, i) => i));
    }
    const result = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return result;
  }
  return { add, box, bar, geometry };
}

const mottling = `
  float coastHash(vec3 p) {
    p = fract(p * .3183099 + vec3(.17, .36, .61));
    p *= 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float coastNoise(vec3 p) {
    vec3 i=floor(p), t=fract(p); t=t*t*(3.-2.*t);
    return mix(mix(mix(coastHash(i),coastHash(i+vec3(1,0,0)),t.x),
                   mix(coastHash(i+vec3(0,1,0)),coastHash(i+vec3(1,1,0)),t.x),t.y),
               mix(mix(coastHash(i+vec3(0,0,1)),coastHash(i+vec3(1,0,1)),t.x),
                   mix(coastHash(i+vec3(0,1,1)),coastHash(i+vec3(1,1,1)),t.x),t.y),t.z);
  }
`;

function weatheredMaterial(kind, options) {
  const mat = new T.MeshStandardMaterial(options);
  mat.customProgramCacheKey = () => 'omaha-coast-' + kind;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 coastPoint;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `
      #include <worldpos_vertex>
      vec4 coastVertex = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        coastVertex = instanceMatrix * coastVertex;
      #endif
      coastPoint = (modelMatrix * coastVertex).xyz;
    `);
    shader.fragmentShader = 'varying vec3 coastPoint;\n' + mottling + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 cp = coastPoint;
      ${{
        steel: `
          float plates = coastNoise(cp * vec3(3.5, 1.7, 3.5));
          float flakes = coastNoise(cp * 31.);
          float runs = coastNoise(cp * vec3(29., 2.8, 29.));
          float rust = smoothstep(.42, .73, plates*.60 + flakes*.22 + runs*.18);
          diffuseColor.rgb *= .73 + .43*flakes;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25,.098,.037) * (.63 + .65*flakes), rust * .89);
          float feet = 1. - smoothstep(.08,.45,cp.y + (plates-.5)*.23);
          float band = 1. - smoothstep(.06,.18,abs(cp.y-${waterline}-(plates-.5)*.23));
          float salt = band * smoothstep(.40,.67,flakes*.67+runs*.33);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.56,.70,.54), feet*.69);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34,.31,.22), salt*.7);
        `,
        bluff: `
          float fields = coastNoise(cp * vec3(.045,.10,.11));
          float patches = coastNoise(cp * vec3(.14,.28,.14));
          float speckle = coastNoise(cp * 4.5);
          float bedding = sin(cp.y*2.6 + cp.x*.071 + fields*2.6 + patches*.9);
          float seams = smoothstep(.39,.92,bedding*.5+.5);
          float grass = smoothstep(.39,.72,fields*.58+patches*.31+smoothstep(12.,18.,cp.y)*.30);
          vec3 chalk = mix(vec3(.143,.123,.095),vec3(.285,.254,.194),.37+.43*seams);
          chalk *= .71 + .49*speckle + .10*patches;
          vec3 scrub = mix(vec3(.077,.086,.043),vec3(.157,.163,.077),patches);
          diffuseColor.rgb = mix(chalk,scrub,grass);
        `,
        concrete: `
          float mottled = coastNoise(cp * 2.4);
          float streak = coastNoise(cp * vec3(5.,.62,5.));
          float grain = coastNoise(cp * 23.);
          diffuseColor.rgb *= .64 + .25*mottled + .19*grain + .27*streak;
        `
      }[kind]}
    `);
  };
  return mat;
}

function hedgehogGeometry() {
  const model = paintedParts();
  const headTurn = new T.Quaternion().setFromUnitVectors(up, new T.Vector3(1, 0, 0));
  for (let i = 0; i < 3; i++) {
    // Three perpendicular rolled sections. All six ends are visible as I profiles.
    const angle = i * TAU / 3;
    const axis = new T.Vector3(Math.sin(angle) * .8164966, .5773503, Math.cos(angle) * .8164966);
    const tilt = new T.Quaternion().setFromUnitVectors(up, axis);
    const center = [0, .98, 0];
    const at = (x, y, z) => new T.Vector3(x, y, z).applyQuaternion(tilt).add(new T.Vector3(...center)).toArray();
    const length = [3.71, 3.56, 3.68][i];
    model.box(0x4d4239, center, [.071, length, .327], tilt);
    for (const side of [-1, 1]) {
      model.box(side === 1 ? 0x6a5142 : 0x5b473b, at(0, 0, side * .181), [.43, length, .068], tilt);
      model.box(0x51382d, at(side * .057, 0, 0), [.049, .67, .30], tilt);
      for (const y of [-.26, .26]) {
        const bolt = new T.CylinderGeometry(.049, .055, .034, 6, 1, true);
        bolt.clearGroups();
        model.add(bolt, 0x4a3c34, at(side * .095, y, 0), tilt.clone().multiply(headTurn));
        const cap = new T.CircleGeometry(.049, 6).rotateY(side * Math.PI / 2);
        model.add(cap, 0x786052, at(side * .112, y, 0), tilt);
      }
    }
  }
  return model.geometry();
}

function placeHedgehogs(root, props) {
  const geo = hedgehogGeometry();
  const mat = weatheredMaterial('steel', { vertexColors: true, roughness: .84, metalness: .36 });
  const proxy = new T.MeshBasicMaterial({ visible: false });
  const random = randomFrom(0x755e21d2), chunks = new Map(), entries = [];
  const pose = new T.Object3D();
  const color = new T.Color();
  for (const prop of props) {
    if (prop.type !== 'steel' || !prop.mesh?.children[0]?.isMesh) continue;
    // Keep the old raycast geometry in place for the third-person collision grid.
    prop.mesh.children[0].material = proxy;
    const key = Math.floor(prop.x / 145);
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push({
      prop, scale: prop.r / 1.9, yaw: prop.mesh.rotation.y + random(-.26, .26),
      pitch: random(-.036, .036), roll: random(-.047, .047), tone: random(.76, 1.13)
    });
  }
  function place(entry) {
    const { prop, scale, yaw, pitch, roll, mesh, index } = entry;
    pose.position.copy(prop.mesh.position);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    mesh.setMatrixAt(index, pose.matrix);
  }
  for (const chunk of chunks.values()) {
    const mesh = new T.InstancedMesh(geo, mat, chunk.length);
    mesh.name = 'Weathered Czech hedgehogs';
    mesh.receiveShadow = true;
    chunk.forEach((entry, index) => {
      Object.assign(entry, { mesh, index });
      place(entry);
      mesh.setColorAt(index, color.setScalar(entry.tone));
      entries.push(entry);
    });
    root.add(mesh);
  }
  return (x, z, radius) => {
    const changed = new Set();
    for (const entry of entries) {
      if (Math.hypot(entry.prop.x - x, entry.prop.z - z) > radius) continue;
      place(entry);
      changed.add(entry.mesh);
    }
    for (const mesh of changed) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  };
}

// Sample the same two triangles per panel as coastalBluff(), including the irregular crest.
function bluffSurface(bluff, x, row, depth) {
  const pos = bluff.geometry.attributes.position, stride = 4;
  const start = pos.getX(0), end = pos.getX(pos.count - 1);
  const panel = (x - start) / (end - start) * (pos.count / stride - 1);
  const i = Math.floor(panel) * stride + row, u = panel % 1;
  const triangle = u + depth <= 1
    ? [[i, 1 - u - depth], [i + stride, u], [i + 1, depth]]
    : [[i + stride + 1, u + depth - 1], [i + stride, 1 - depth], [i + 1, 1 - u]];
  return triangle.reduce((out, [vertex, w]) => {
    out.y += pos.getY(vertex) * w;
    out.z += pos.getZ(vertex) * w;
    return out;
  }, { x, y: 0, z: 0 });
}

function meadowGeometry() {
  const pos = [], colors = [];
  const rand = randomFrom(0x0e61c135);
  function blade(a, b, c, color) {
    pos.push(...a, ...b, ...c);
    stone.set(color);
    for (let i = 0; i < 3; i++) colors.push(stone.r, stone.g, stone.b);
  }
  for (let i = 0; i < 9; i++) {
    const x = rand(-.65, .65), z = rand(-.50, .5), h = rand(.24, .88), w = rand(.05, .145);
    const angle = rand(0, TAU), u = Math.sin(angle)*w, v = Math.cos(angle)*w;
    const a = [x-u, 0, z-v], b = [x+u, 0, z+v];
    const c = [x+.11, h*.62, z+v*.63], d = [x+.11-u, h*.62, z-v*.63];
    blade(a, c, b, i % 3 ? 0x4f5540 : 0x716a47);
    blade(a, d, c, 0x565c3f);
    blade(d, [x+.32, h, z+.065], c, i % 4 ? 0x6b6e49 : 0x9c8859);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function cliffScenery(root, bluff, heightAt) {
  if (!bluff) return [];
  const matt = weatheredMaterial('bluff', { roughness: 1, side: T.DoubleSide });
  bluff.material = matt;
  const rand = randomFrom(0x814712d3), pose = new T.Object3D();
  const meadow = new T.InstancedMesh(meadowGeometry(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 710);
  const scree = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), 265);
  const shrubs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), 226);
  const trees = paintedParts();
  meadow.name = 'Cliff grasses and sea oats';
  scree.name = 'Weathered chalk scree';
  shrubs.name = 'Wind-shaped coastal scrub';
  function put(mesh, i, point, scale, color, slant = .12) {
    pose.position.set(point.x, point.y, point.z);
    pose.rotation.set(rand(-slant, slant), rand(0, TAU), rand(-slant, slant));
    pose.scale.set(...scale);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, color);
  }
  for (let i = 0; i < meadow.count; i++) {
    const x = rand(-690, 690), row = rand() < .35 ? 0 : rand() < .61 ? 1 : 2;
    const point = bluffSurface(bluff, x, row, rand(.10, .91));
    point.y = Math.max(point.y, heightAt(point.z, x)) - .12;
    const size = rand(.75, 2.3);
    put(meadow, i, point, [size, rand(.65, 1.3), size * rand(.7, 1.4)], stone.setScalar(rand(.65, 1.18)));
  }
  for (let i = 0; i < scree.count; i++) {
    const x = rand(-710, 710), row = rand() < .76 ? 0 : 1;
    const point = bluffSurface(bluff, x, row, rand(-.19, .92));
    point.y = Math.max(point.y, heightAt(point.z, x)) - rand(.05, .34);
    const size = rand(.35, 1.7) * (i % 7 === 0 ? 1.6 : 1);
    put(scree, i, point, [size * rand(.8, 1.35), size * rand(.44, .74), size * rand(.69, 1.05)],
      stone.setHSL(rand(.085, .13), rand(.08, .21), rand(.30, .47)), .45);
  }
  let shrubCount = 0;
  for (let i = 0; i < 45; i++) {
    const cx = rand(-670, 670);
    if (cx > 14 && cx < 63) continue; // Keep the white pennant in open sky.
    for (let j = 0; j < 5; j++) {
      const x = cx + rand(-5.4, 5.4);
      const point = bluffSurface(bluff, x, 2, rand(.035, .44));
      point.y = Math.max(point.y, heightAt(point.z, x));
      const size = rand(.52, 1.75);
      put(shrubs, shrubCount++, point, [size * rand(1.05, 1.75), size * rand(.42, .82), size],
        stone.setHSL(rand(.16, .22), rand(.17, .32), rand(.16, .29)), .30);
    }
    if (i % 3 !== 0) continue;
    const p = bluffSurface(bluff, cx, 2, rand(.24, .51));
    p.y = Math.max(p.y, heightAt(p.z, cx)) - .18;
    const bottom = [p.x, p.y, p.z], scale = rand(.8, 1.75);
    const fork = [p.x+.35*scale, p.y+1.35*scale, p.z];
    trees.bar(0x4c4535, bottom, fork, .15 * scale);
    for (let j = 0; j < 4; j++) {
      const tip = [p.x+rand(-.45, 1.66)*scale, p.y+rand(1.9, 2.9)*scale, p.z+rand(-.85,.90)*scale];
      trees.bar(0x514a37, fork, tip, .075 * scale);
      trees.add(new T.IcosahedronGeometry(1, 0).scale(rand(.70, 1.3)*scale, rand(.38,.78)*scale, rand(.56,.99)*scale),
        j % 2 ? 0x454b36 : 0x4d5138, tip);
    }
  }
  shrubs.count = shrubCount;
  root.add(meadow, scree, shrubs);
  const crown = new T.Mesh(trees.geometry(), new T.MeshLambertMaterial({ vertexColors: true }));
  crown.name = 'Wind-pruned hawthorn silhouettes';
  root.add(crown);
  return [[meadow, meadow.count], [scree, scree.count], [shrubs, shrubs.count]];
}

function bunkerDetail(root, bluff, guns) {
  const p = paintedParts();
  const chalk = 0x8c8777, face = 0x777669, recess = 0x292b2a, moss = 0x535641;
  for (const { x, z, gy, fz } of guns) {
    // Drip caps and retaining cheeks frame the six existing working embrasures.
    p.box(chalk, [x, gy + 2.53, fz + .19], [8.25, .16, .40]);
    for (const side of [-1, 1]) {
      p.box(face, [x + side * 3.82, gy + .53, fz + .12], [.56, 1.32, .42]);
      p.box(chalk, [x + side * 2.45, gy + 1.25, fz + .034], [2.06, .09, .15]);
      p.box(moss, [x + side * 2.2, gy + 2.77, z - 2.49], [2.15, .10, 1.2]);
    }
  }
  if (bluff) {
    const x = -64, pt = bluffSurface(bluff, x, 1, .31);
    const z = pt.z + 1.35, y = pt.y - .32;
    // A partly buried observation post, with a projecting slab and a recessed slit.
    p.box(face, [x, y + .24, z - 1.6], [10.8, 2.75, 4.0]);
    p.box(chalk, [x, y + 1.72, z - .93], [11.65, .60, 5.7]);
    p.box(0x696153, [x, y + 2.05, z - 2.02], [10.45, .20, 3.0]);
    p.box(face, [x, y - .27, z + .65], [10.65, 1.24, .68]);
    p.box(chalk, [x, y + 1.15, z + .65], [10.65, .61, .66]);
    p.box(recess, [x, y + .64, z + .42], [7.00, .53, .15]);
    for (const side of [-1, 1]) {
      p.box(face, [x + side * 4.39, y + .60, z + .68], [1.83, .66, .65]);
      p.box(face, [x + side * 5.65, y - .31, z + .14], [.73, 2.23, 2.79]);
    }
  }
  if (!guns.length && !bluff) return;
  const mesh = new T.Mesh(p.geometry(), weatheredMaterial('concrete', { vertexColors: true, roughness: .98 }));
  mesh.name = 'Weathered casemate masonry';
  mesh.receiveShadow = true;
  root.add(mesh);
}

function craftWreck(root, heightAt) {
  const p = paintedParts();
  const panels = 0x555c59, frame = 0x333c3a, primer = 0x754d3c, inner = 0x45423a, edges = 0x777568;
  const rand = randomFrom(0x1d958cf2);
  const hull = [
    [-6.95, 1.50, .97], [-5.60, 2.12, 1.33], [-1.95, 2.26, 1.40],
    [1.80, 2.26, 1.44], [5.38, 1.95, 1.58], [6.56, 1.46, 1.55]
  ];
  function putPlate(a, b, c, d, color) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    p.add(geo, color);
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < hull.length; i++) {
      const [za, wa, ha] = hull[i-1], [zb, wb, hb] = hull[i];
      const from = [side * wa, ha, za], to = [side * wb, hb, zb];
      const a = [side * wa * .79, -.28, za], b = [side * wb * .79, -.24, zb];
      if (side === 1 && i === 2) {
        putPlate(a, b, [side * 2.00, .72, zb], [side * 1.92, .28, za], primer);
        p.bar(edges, from, [side * 2.12, .47, -4.30], .14);
        p.bar(frame, [side * 2.11, .50, -3.62], to, .14);
      } else {
        putPlate(a, b, to, from, i % 2 ? panels : 0x5b6260);
        p.bar(frame, from, to, .14);
      }
      p.bar(primer, [a[0] * 1.04, .033, za], [b[0] * 1.04, .033, zb], .18);
      p.bar(edges, [a[0] * .97, .12, za], [from[0] * .98, from[1] -.08, za], .075);
    }
  }
  p.box(inner, [0, .07, -.18], [3.62, .22, 11.4]);
  for (let i = 0; i < 14; i++) p.box(0x555148, [0, .205, -5.31 + .82 * i], [3.62, .068, .079]);
  p.box(panels, [0, .61, 5.68], [3.36, 1.28, 1.08]);
  p.box(frame, [-.44, 1.42, 4.54], [1.48, 1.74, 1.88]);
  p.box(edges, [-.44, 2.31, 4.54], [1.64, .12, 2.00]);
  p.box(0x28302d, [-.44, 1.78, 3.575], [1.09, .31, .08]);
  p.bar(frame, [.64, .64, 5.11], [1.17, 3.15, 4.23], .10);
  p.bar(primer, [-1.40, .32, -6.18], [-1.74, -.18, -9.74], .138);
  p.bar(primer, [1.41, .32, -6.18], [1.10, -.17, -10.04], .14);
  putPlate([-1.43,.35,-6.25], [1.41,.35,-6.25], [1.1,-.13,-10.04], [-1.74,-.12,-9.74], panels);
  for (let i = 0; i < 7; i++) {
    const r = i / 6, z = -6.43 - r*3.32, y = .35-r*.45;
    p.box(edges, [-r*.29, y+.025, z], [2.79, .052, .08]);
  }
  const material = weatheredMaterial('steel', { vertexColors: true, side: T.DoubleSide, roughness: .94, metalness: .18 });
  const wreck = new T.Mesh(p.geometry(), material);
  wreck.name = 'Damaged landing craft and bent ramp';
  const x = 59, z = 31;
  wreck.position.set(x, heightAt(z, x) + .22, z);
  wreck.rotation.set(.033, .57, -.155);
  root.add(wreck);
  const flotsam = paintedParts();
  for (let i = 0; i < 28; i++) {
    const xb = x + rand(-13, 10), zb = z + rand(-21, 1.5), y = heightAt(zb, xb) + rand(-.03, .07);
    const turn = new T.Quaternion().setFromAxisAngle(up, rand(0, TAU));
    flotsam.box([0x534b3f, 0x696358, 0x3f4945, 0x644739][i % 4], [xb, y, zb],
      [rand(.2, .91), rand(.085, .25), rand(.4, 2.55)], turn);
  }
  const debris = new T.Mesh(flotsam.geometry(), material);
  debris.name = 'Landing craft wreckage on the foreshore';
  root.add(debris);
}

function brokenEntanglements(root, heightAt) {
  const p = paintedParts(), wire = [], rand = randomFrom(0x52186cc1);
  const segments = [
    [-137,-157,22], [-96,-170,14], [93,-172,18], [146,-182,30], [216,-177,15], [-254,-180,28]
  ];
  function line(a, b) { wire.push(...a, ...b); }
  for (const [cx, cz, len] of segments) {
    const start = cx - len / 2;
    const point = (dx, y, dz) => {
      const x = start + dx, z = cz + dz + dx*.075;
      return [x, heightAt(z, x) + y, z];
    };
    for (let dx = 0; dx <= len; dx += 4) {
      const lean = rand(-.58,.37);
      p.bar(0x4c4437, point(dx,-.06,0), point(dx+lean,rand(.73,1.21),rand(-.19,.45)), .092);
    }
    // A broken double strand and low coils caught on the remaining posts.
    for (const y of [.35,.71]) for (let dx = 0; dx < len - 1; dx++) {
      if (dx > len * .47 && dx < len * .59) continue;
      line(point(dx, y-.13*Math.sin(dx*TAU/4), -.03),
        point(dx+1, y-.13*Math.sin((dx+1)*TAU/4), -.03));
      if (dx % 2 === 0) line(point(dx-.07, y-.17, -.11), point(dx+.08, y+.10, .06));
    }
    let prev;
    for (let i = 0; i <= len * 6; i++) {
      const angle = i * Math.PI / 4;
      const pt = point(i / 6, .47 + Math.sin(angle)*.42, -.53 + Math.cos(angle)*.51);
      if (prev && i !== Math.floor(len * 2.8)) line(prev, pt);
      prev = pt;
    }
  }
  const posts = new T.Mesh(p.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  posts.name = 'Weathered obstacle stakes';
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(wire, 3));
  const coils = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x4c493f, transparent: true, opacity: .72 }));
  coils.name = 'Broken concertina wire and barbs';
  root.add(posts, coils);
}

export function finishDefenses({ scene, props, guns, heightAt, quality = 'balanced' }) {
  const root = new T.Group();
  root.name = 'Opening coastal fortifications';
  scene.add(root);
  const syncHedgehogs = placeHedgehogs(root, props);
  const bluff = scene.getObjectByName('coastalBluff');
  const scatter = cliffScenery(root, bluff, heightAt);
  bunkerDetail(root, bluff, guns);
  craftWreck(root, heightAt);
  brokenEntanglements(root, heightAt);

  function setQuality(mode) {
    const density = tune[mode] ?? tune.balanced;
    for (const [mesh, capacity] of scatter) {
      mesh.count = Math.floor(capacity * density);
      mesh.computeBoundingSphere();
    }
  }
  setQuality(quality);
  return { setQuality, syncHedgehogs };
}
