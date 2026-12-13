import { bluffY, track, laneWeight, yard, smooth } from './bluff-ground.mjs';

function samples(from, to, lo, hi) {
  const values = [];
  for (let t = from; t < to; t += (t < lo || t >= hi) ? 1 : 0.25) values.push(t);
  return [...values, to];
}

// A tiny tile of irregular grit gives the foreground a finer grain than the
// quarter-metre grid. Generate it once and let mipmaps soften the distance.
function soilGrain(T) {
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 1027;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const v = 248 - Math.floor((seed / 4294967296) ** 3 * 89);
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  const texture = new T.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function surface(T, scene, random) {
  const [grass, straw, moss, gravel, rut, loam, chalk, sand, wet] = [
    0x627742, 0x92944f, 0x485f36, 0xb1a775, 0x806442, 0xd2b67a, 0x858477, 0xd7b98d, 0x776450,
  ].map(n => new T.Color(n));
  // Concentrate vertices on the playable lane. The outer fields and tidal
  // shelf use one metre cells and share the same edge vertices.
  const xs = samples(-86, 86, -12, 12), zs = samples(-49, 52, -14, 16);
  const xyz = [], uv = [], color = [], index = [], tint = new T.Color();
  for (let j = 0; j < zs.length; j++) {
    const z = zs[j];
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i], y = bluffY(x, z);
      const patch = 0.5 + 0.28 * Math.sin(1.34 * x + 0.35 * z) + 0.2 * Math.sin(x + 1.51 * z);
      const grit = random() - 0.5;
      const d = Math.abs(x - track(z));
      const trackWear = 1 - smooth(0, 0.26, Math.abs(d - 0.78 + grit * 0.08));
      const path = laneWeight(x, z);
      const worn = 1 - smooth(1.6, 3.25, Math.hypot(x - 0.46, z + 2.25) + grit * 0.44);
      const shoulder = smooth(1.52, 3.4, d);
      tint.copy(grass).lerp(straw, patch * 0.56)
        .lerp(moss, Math.min(1, shoulder * 0.26 + smooth(5.5, 8.9, Math.abs(x)) * 0.8))
        .lerp(gravel, 0.38 * yard(x, z))
        .lerp(loam, Math.max(path * (0.79 + 0.18 * patch), worn * 0.78))
        .lerp(rut, path * trackWear * (0.55 + patch * 0.35));
      if (z > 13) {
        tint.lerp(chalk, smooth(13.6, 16.2, z));
        tint.lerp(sand, smooth(18, 25, z + grit * 2.2));
        tint.lerp(wet, 0.86 * (1 - smooth(-11.89, -11.5, y)));
      }
      tint.multiplyScalar(1.07 + grit * 0.19 + 0.07 * Math.sin(2 * x + z * 0.6));
      xyz.push(x, y, z);
      uv.push(x * 0.24, z * 0.24);
      color.push(tint.r, tint.g, tint.b);
      if (i && j) {
        const k = i + j * xs.length, r = k - xs.length;
        index.push(r - 1, k - 1, k, r - 1, k, r);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const land = new T.Mesh(geo, new T.MeshStandardMaterial({ map: soilGrain(T), vertexColors: true, roughness: 1 }));
  land.name = 'Chalk bank and cart track';
  land.receiveShadow = true;
  scene.add(land);
}

export function buildMeadow(T, scene, wind, random) {
  surface(T, scene, random);
  const xyz = [], rgb = [], triangles = [], bend = [], tint = new T.Color();
  const paint = [0x819244, 0x6b8544, 0x98a85a, 0xa2a453, 0x577346, 0xb6b865].map(n => new T.Color(n));
  const flowers = [0xe95235, 0xf1be56, 0xf9efd1].map(n => new T.Color(n));
  function vertex(x, y, z, col, light, weight) {
    xyz.push(x, y, z);
    rgb.push(col.r * light, col.g * light, col.b * light);
    bend.push(weight);
  }
  for (let i = 0; i < 4400; i++) {
    const x = random() * 21 - 10.5, z = random() * 29 - 14.7;
    const island = Math.sin(x * 1.7 + z * 0.75) + Math.sin(2.1 * z - x * 0.54);
    const road = laneWeight(x, z), clearing = yard(x, z);
    if (road > 0.68 || (clearing > 0.9 && random() < 0.94) || island < -1.24) continue;
    const density = (1 - road) * (1 - clearing * 0.55);
    const y = bluffY(x, z) - 0.018;
    const size = (0.22 + 0.14 * random() + island * 0.064) * density;
    tint.copy(paint[i % paint.length]).multiplyScalar(0.76 + 0.1 * island + 0.3 * random());
    for (let j = 0; j < 4; j++) {
      const a = 2.4 * j + i, r = 0.08 * random(), h = size * (0.65 + random() * 0.56);
      const dx = Math.sin(a), dz = Math.cos(a), w = 0.012 + 0.012 * random();
      const u = x + r * dx, v = z + r * dz, k = bend.length;
      const lean = 0.38 * h;
      vertex(u - w * dz, y, v + w * dx, tint, 0.34, 0);
      vertex(u + w * dz, y, v - w * dx, tint, 0.34, 0);
      vertex(u + dx * lean + h * 0.13, y + h, v + dz * lean, tint, 1.42, h);
      triangles.push(k, k + 1, k + 2);
    }
    // Red poppies and little cream flower heads along the two verges.
    if (size > 0.16 && Math.sin(x * 2.2 + z) * Math.sin(z * 1.41) > 0.32 && i % 2) {
      const col = flowers[Math.floor(x * 0.6 + z * 0.54 + 40) % 3];
      const h = size * 1.27, radius = 0.03 + random() * 0.029;
      const k = bend.length;
      vertex(x - 0.007, y, z, tint, 0.55, 0);
      vertex(x + 0.007, y, z, tint, 0.55, 0);
      vertex(x, y + h, z, tint, 0.9, h);
      triangles.push(k, k + 1, k + 2);
      vertex(x, y + h, z, col, 0.6, h);
      for (let j = 0; j < 5; j++) {
        const a = i + j * Math.PI * 0.4;
        vertex(x + radius * Math.sin(a), y + h + radius * (0.6 + 0.37 * Math.cos(a)), z + radius * Math.cos(a), col, 1.25, h);
        triangles.push(k + 3, k + 4 + j, k + 4 + (j + 1) % 5);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute('bend', new T.Float32BufferAttribute(bend, 1));
  geo.setIndex(triangles);
  // Upward normals let either side of a blade catch the same sky light.
  const normals = new Float32Array(xyz.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new T.BufferAttribute(normals, 3));
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.meadowTime = wind;
    shader.vertexShader = 'uniform float meadowTime; attribute float bend;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float gust = sin(position.x * .75 + position.z * 1.18 - meadowTime * 2.1);
        transformed.x += bend * (.07 + .17 * gust + .04 * sin(5. * position.z + meadowTime * 3.1));
        transformed.z -= bend * .09 * gust;
      `);
  };
  const field = new T.Mesh(geo, material);
  field.name = 'Verge grass and poppies';
  field.receiveShadow = true;
  scene.add(field);
}
