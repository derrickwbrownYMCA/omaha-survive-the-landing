import { track, yard } from './bluff-ground.mjs';
import * as T from 'three';
import { texture } from './normandy-materials.mjs';

// Draw a branch spray once. Transparent gaps, rather than an opaque core,
// break up the outline and let the sun cast dappled shadows on the track.
function spray(random, grass) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  if (grass) {
    for (let i = 0; i < 146; i++) {
      const x = 12 + random() * 232;
      const tip = x + (random() - .46) * 57;
      const y = 225 - random() * 193 * Math.sin(Math.PI * x / 256);
      c.fillStyle = `hsl(53,29%,${31 + random() * 52}%)`;
      c.beginPath();
      c.moveTo(x - 2.5, 256);
      c.quadraticCurveTo(x, y + 40, tip, y);
      c.quadraticCurveTo(x + 3, y + 40, x + 2.5, 256);
      c.fill();
      if (i % 8 === 0) {
        c.fillStyle = '#e7d89e';
        c.beginPath();
        c.ellipse(tip, y, 2, 14, (tip - x) * .014, 0, Math.PI * 2);
        c.fill();
      }
    }
  } else {
    for (let i = 0; i < 48; i++) {
      const a = i * 2.4, radius = 85 * Math.sqrt(random());
      const x = 128 + radius * Math.cos(a), y = 127 + radius * Math.sin(a);
      c.strokeStyle = '#5c5135';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(125, 167);
      c.quadraticCurveTo((x + 126) / 2, y + 14, x, y);
      c.stroke();
      for (let j = 0; j < 26; j++) {
        const angle = j * 2.4 + a, reach = Math.sqrt(random()) * 33;
        c.fillStyle = `hsl(${55 + random() * 27},${12 + 24 * random()}%,${32 + random() * 39 + (180 - y) * .1}%)`;
        c.beginPath();
        c.ellipse(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach,
          3.3 + random() * 3, 5 + random() * 7, angle, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 1;
  return t;
}

export function plantBocage(scene, time, height, village = false) {
  let seed = 226;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const branches = [], leaves = [], tufts = [];
  const dummy = new T.Object3D();
  function card(list, x, y, z, w, h, turn, roll, tint, tilt = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, turn, roll, 'YXZ');
    dummy.scale.set(w, h, 1);
    dummy.updateMatrix();
    list.push([dummy.matrix.clone(), tint]);
  }
  function branch(start, end, radius) {
    const delta = end.clone().sub(start);
    dummy.position.copy(start).lerp(end, .5);
    dummy.scale.set(radius, delta.length(), radius);
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
    dummy.updateMatrix();
    branches.push([dummy.matrix.clone(), new T.Color(0x9e9990)]);
  }
  function crown(x, y, z, radius, color, count) {
    for (let k = 0; k < count; k++) {
      const a = k * 2.4 + rand() * .5;
      const r = Math.sqrt(rand()) * radius * .69;
      const dy = (.5 - rand()) * radius;
      const scale = radius * (1.1 + .65 * rand());
      const tint = color.clone().multiplyScalar(.56 + .67 * dy / radius + rand() * .49);
      card(leaves, x + Math.cos(a) * r, y + dy, z + Math.sin(a) * r,
        scale, scale * (.79 + .21 * rand()), a, rand() * 3.14, tint, (rand() - .5) * 1.45);
    }
  }
  function tree(x, z, h, poplar, far) {
    const base = new T.Vector3(x, height(x, z) - .14, z);
    const fork = base.clone().add(new T.Vector3(h * (rand() - .5) * .09, h * .33, 0));
    const top = fork.clone().add(new T.Vector3(h * (rand() - .5) * .13, h * .56, 0));
    const tint = new T.Color([0x677e42, 0x88954f, 0x919559, 0x77975b, 0x738057][Math.floor(rand() * 5)]);
    branch(base, fork, h * (poplar ? .023 : .035));
    branch(fork, top, h * .019);
    const count = far ? 5 : 12;
    for (let j = 0; j < count; j++) {
      const u = j / count, a = j * 2.4;
      const spread = (poplar ? .087 : .28) * h * (1 - .74 * u) * (.64 + rand() * .52);
      const root = fork.clone().lerp(top, u * .86);
      const end = root.clone().add(new T.Vector3(Math.cos(a) * spread, h * (.14 + rand() * .09), Math.sin(a) * spread));
      const elbow = root.clone().lerp(end, .57);
      elbow.y -= .04 * h;
      if (!far) {
        branch(root, elbow, h * .013);
        branch(elbow, end, h * .008);
      }
      const size = (poplar ? .102 : .166) * h * (.82 + rand() * .38) * (far ? 1.38 : 1);
      crown(end.x, end.y, end.z, size, tint.clone().multiplyScalar(.67 + .71 * u), far ? 3 : 8);
    }
  }
  for (let i = 0; i < 44; i++) {
    const x = rand() * 88 - 44, z = -(village ? 31 : 24) - rand() * 22;
    tree(x, z, 4.6 + rand() * 7.5, i % 5 === 0, true);
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const z = 13 - 5.8 * j + rand() * 3;
      const x = side * ((village ? 15 : 11) + rand() * 3);
      tree(x, z, 6 + rand() * 5, j % 3 === 0, j > 4);
    }
    // Hedge on the far side of the stone boundary. No new collision volumes.
    for (let i = 0; i < 49; i++) {
      const z = 13 - i * .72;
      const x = side * ((village ? 11.9 : 8.83) + rand() * .6);
      const h = .65 + .29 * Math.sin(z * 1.1) + rand() * .38;
      crown(x, height(x, z) + .55 * h, z, h, new T.Color(i % 2 ? 0x778633 : 0x627d3d), 8);
    }
  }
  // Low distant hedges close the gap between the trunks at the horizon.
  for (let j = 0; j < 39; j++) {
    const x = j * 1.68 - 32, z = (village ? -38 : -29) + 2.1 * Math.sin(x * .31);
    crown(x, .85, z, 1.74 + .56 * rand(), new T.Color(0x66773c), 4);
  }
  const near = village
    ? [[-10.9, 6, 8], [12, -6, 11], [-4, -17, 9], [4, -23, 10], [-12.5, -10, 11]]
    : [[-8.9, 3, 7.6], [9.1, 6, 8.4], [-12.5, -13, 10], [7.7, -15.5, 9.5], [-4.9, -19, 9]];
  for (const [x, z, h] of near) tree(x, z, h, h > 8.8, false);
  // Small clumps share the meadow wind and soften the edges of the road.
  for (let i = 0; i < 1750; i++) {
    const z = 13 - rand() * (village ? 41 : 27);
    const x = (rand() - .5) * 22;
    const exclusion = village ? Math.abs(x) - 5.5 - Math.sin(z * .84)
      : Math.abs(x - track(z));
    if (village ? exclusion < 0 || (x < 0 && z < 3.8 && z > -4.5)
      : exclusion < 1.7 || yard(x,z) > .19) continue;
    const h = .13 + .34 * rand() + .12 * Math.sin(z * 1.64 + x);
    const tint = new T.Color(i % 5 ? 0x8b995c : 0xbba569);
    const y = height(x, z) + h * .46 - .025;
    for (let j = 0; j < 2; j++) card(tufts, x, y, z, h * 2.4, h, j * 1.57 + i, 0, tint);
  }

  function batch(geo, material, items, name, casts) {
    const mesh = new T.InstancedMesh(geo, material, items.length);
    items.forEach(([matrix, tint], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tint); });
    mesh.name = name;
    mesh.castShadow = casts;
    mesh.receiveShadow = !material.isMeshBasicMaterial;
    scene.add(mesh);
  }
  batch(new T.CylinderGeometry(.61, 1, 1, 7), new T.MeshLambertMaterial({ map: texture(T, 'bark') }),
    branches, 'Oak and poplar trunks', true);
  for (const grass of [false, true]) {
    const Surface = grass ? T.MeshLambertMaterial : T.MeshBasicMaterial;
    const mat = new Surface({
      map: spray(rand, grass), side: T.DoubleSide, alphaTest: .39, alphaToCoverage: true,
    });
    // A sky-facing normal keeps the two sides of each leaf equally lit.
    mat.onBeforeCompile = shader => {
      shader.uniforms.breeze = time;
      shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader
        .replace('#include <defaultnormal_vertex>', `
          #include <defaultnormal_vertex>
          transformedNormal = mat3(viewMatrix) * normalize(vec3(.09, 1., .18));
        `)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 origin = instanceMatrix[3].xyz;
          float wind = sin(origin.x * .58 + origin.z * 1.2 - breeze * 2.1);
          transformed.x += uv.y * (.034 * wind + .018 * sin(origin.z * 3. + breeze * 3.1));
        `);
      if (grass) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    };
    mat.customProgramCacheKey = () => grass ? 'verge' : 'canopy';
    batch(new T.PlaneGeometry(), mat, grass ? tufts : leaves, grass ? 'Seed heads' : 'Hedgerows and crowns', !grass);
  }
}
