import { morningAir } from './morning.mjs';
import { plantBocage } from './bocage.mjs';
import { buildHamlet } from './hamlet.mjs';
import { texture } from './normandy-materials.mjs';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waterTower } from '../opening/tower.mjs';
import { tankX, tankZ, bluffY, track } from './bluff-ground.mjs';
import { buildMeadow } from './bluff-meadow.mjs';

export function buildBluff(scene) {
  let seed = 19440606;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const pick = (a) => a[Math.floor(random() * a.length)];
  const time = { value: 0 };
  buildMeadow(T, scene, time, random);
  morningAir(scene, time);
  const tower = waterTower(T, mergeGeometries);
  tower.group.position.set(tankX, bluffY(tankX, tankZ), tankZ);
  const iron = tower.group.children[0];
  iron.material.map = texture(T, 'oxide');
  iron.material.roughness = .8;
  iron.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float height;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nheight = position.y;');
    shader.fragmentShader = 'varying float height;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 oxide = texture2D(map, vMapUv).rgb * vec3(2.2,2.65,3.1);
      diffuseColor.rgb *= mix(vec3(.93) + .31 * oxide.r, oxide, smoothstep(4.8, 5.7, height));
    `);
  };
  scene.add(tower.group);
  const box = new T.BoxGeometry(),
    stone = new T.DodecahedronGeometry(0.5),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  const batches = new Map(),
    dummy = new T.Object3D();
  function place(geo, c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo).push([dummy.matrix.clone(), c]);
  }
  const block = (...a) => place(box, ...a);
  const stones = [0x837c6c, 0x706958, 0xa39a84, 0xaaa38e],
    leaf = [0x375335, 0x637f47, 0x819448, 0x485d35, 0x799055];
  // A moor, furrowed fields and low hedges around the lane.
  for (let i = 0; i < 78; i++) {
    const x = random() * 122 - 61,
      z = -46 - random() * 40;
    place(
      stone,
      pick(leaf),
      x,
      -2,
      z,
      14 + 18 * random(),
      4 + 9 * random(),
      14 + 9 * random(),
      random(),
    );
  }
  plantBocage(scene, time, bluffY);
  buildHamlet(scene, bluffY);

  // Flint and chalk fragments collect in the wheel marks and at the verge.
  for (let i = 0; i < 570; i++) {
    const z = 13.4 - random() * 29;
    const x = track(z) + (random() < 0.5 ? -1 : 1) * (i % 4 ? 1.2 + random() * 0.66 : random());
    const scale = 0.035 + random() ** 2 * 0.135;
    place(stone, pick(stones), x, bluffY(x, z) + 0.004, z, scale, 0.38 * scale, 0.78 * scale, i);
  }
  for (const z of [-0.35, 7.4]) {
    const y = bluffY(-4.9, z);
    block(0x694e38, -4.9, y + 1.04, z, 0.15, 2.3, 0.16, 0, -0.035);
    block(0x89653f, -4.9, y + 1.81, z, 1.7, 0.37, 0.13);
    block(0x604932, -4.9, y + 1.56, z, 1.5, 0.12, 0.13);
    block(0xffedc7, -4.9, y + 1.81, z + 0.075, 0.86, 0.062, 0.03);
    for (const k of [-1, 1]) {
      block(0xffedc7, -5.23, y + 1.81 + 0.062 * k, z + 0.075, 0.31, 0.07, 0.032, 0, -k * 0.43);
      place(stone, 0x3d3832, -4.24, y + 1.81 + k * 0.09, z + 0.074, 0.045, 0.045, 0.032);
    }
  }
  // Break up the clifftop silhouette, keeping a natural window onto the sea.
  for (let i = 0; i < 190; i++) {
    const x = random() * 62 - 31, z = 14 + random() * 8.3;
    const s = 0.58 + random() * 2.2;
    place(stone, pick(stones), x, bluffY(x, z) - 0.25, z, s, s * 0.73, s * 0.92, i);
  }
  for (let i = 0; i < 126; i++) {
    const x = random() * 118 - 59, z = 22 + random() * 17, k = 0.22 + random();
    place(stone, i % 4 ? 0x968267 : 0x65563f, x, bluffY(x, z), z, k * 1.29, k * 0.27, k * 0.61, i);
  }
  // A few loose groups of boats offshore. Their wakes converge at the bows.
  for (let i = 0; i < 16; i++) {
    const x = (i % 6 - 2.5) * 21 + random() * 15;
    const z = 49 + Math.floor(i / 6) * 21 + random() * 16;
    const s = 0.65 + random() * 0.38, yaw = (random() - 0.5) * 0.79;
    const plank = (color, dx, dy, dz, w, h, d, angle = 0) => {
      block(color, x + s * (dx * Math.cos(yaw) + dz * Math.sin(yaw)), -11.87 + s * dy,
        z + s * (dz * Math.cos(yaw) - dx * Math.sin(yaw)), w * s, h * s, d * s, yaw + angle);
    };
    plank(0x344549, 0, 0.07, 0, 3.55, 0.86, 8.74);
    plank(0x273739, 0, 0.51, 0, 2.84, 0.26, 8);
    for (const side of [-1, 1]) {
      plank(0x647378, side * 1.65, 0.89, 0, 0.32, 1.35, 8.6);
      plank(0xdfe2d7, side * 2.39, 0.035, 0.8, 0.32, 0.03, 9.8, side * 0.15);
      plank(0xb9d0c9, side * 3.63, 0.03, 9.68, 0.18, 0.022, 7.36, side * 0.123);
    }
    plank(0x485354, 0, 1.31, 3.12, 3.1, 2.2, 2.4);
    plank(0x535d61, 0, 0.85, -4, 3.1, 1.62, 0.2);
    plank(0x404946, 1, 2.6, 3.21, 0.088, 2.2, 0.1);
  }
  for (let i = 0; i < 42; i++) {
    const k = i % 4, x = Math.sin(i - k) * 47 + random() * 4.2, z = 25 + Math.cos(i - k) * 5 + 8 + k * 1.36;
    const y = bluffY(x, z), s = 0.82 + random() * 0.18;
    for (const side of [-1, 1]) place(pole, 0x4a4636, x + side * 0.1, y + 0.36 * s, z, 0.155, 0.78 * s, 0.15, 0, side * 0.1);
    place(pole, 0x53563f, x, y + 1.02 * s, z, 0.48, 0.76 * s, 0.36);
    place(stone, 0x34412d, x, y + 1.53 * s, z, 0.36, 0.37, 0.39);
  }
  for (let i = 0; i < 9; i++) {
    const x = i * 27 - 101 + 12 * random(), z = 107 + random() * 36, k = 0.46 + random() * 0.74;
    block(0x34474e, x, -11.27, z, 16 * k, 2.4 * k, 4.65 * k);
    block(0x525f60, x + k, -11 + 1.68 * k, z, 5 * k, 2.35 * k, 3 * k);
    block(0x34454b, x - k * 2, -11 + k * 3.27, z, 1.07 * k, 2.9 * k, 1.27 * k);
    block(0x414948, x + k, -11 + 4.32 * k, z, 0.22, 4.8 * k, 0.24);
  }
  const matte = new T.MeshStandardMaterial({ roughness: 1, flatShading: true });
  for (const [geo, items] of batches) {
    const mesh = new T.InstancedMesh(geo, matte, items.length);
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new T.Color(c));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const water = new T.Mesh(
    new T.PlaneGeometry(300, 160),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;uniform float time;
    void main(){
      float a=p.z*.93+sin(p.x*.32+time*.31)*.61+time*.84;
      float r=sin(7.8*a+2.35*sin(p.x*.93-p.z*.82))*.46+cos(3.*a+p.x*.72+time)*.22;
      float line=43.+1.34*sin(p.x*.13)+.49*cos(p.x*.35);
      float sea=p.z-line;
      vec3 col=mix(vec3(.028,.112,.145),vec3(.18,.36,.38),.25+r*.24+.35*exp(-.024*abs(sea)));
      col+=vec3(.7,.59,.43)*smoothstep(.55,.67,r)*(.18+.68*exp(-abs(p.x-9.)*.05));
      float foam=sin(sea*1.65+time*1.21+.4*sin(p.x*.42)+.7*r);
      col=mix(col,vec3(.94,.91,.8),max(1.-smoothstep(.2,1.7,sea+r),smoothstep(.63,1.,foam)*(1.-smoothstep(3.,14.,sea)))*.8);
      col=mix(col,vec3(.77,.74,.68),smoothstep(44.,164.,length(p-cameraPosition)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -11.87, 114);
  scene.add(water);
  // A small flight of gulls just below the headland gives the overlook scale.
  const wing = new T.BufferGeometry(), silhouette = [];
  for (const side of [-1, 1]) silhouette.push(
    0, 0, -0.11, 0, 0, 0.16, side * 0.43, 0.08, 0.09,
    0, 0, -0.11, side * 0.43, 0.08, 0.09, side * 0.81, -0.065, -0.12,
    0, 0, 0.29, side * 0.088, -0.048, -0.34, 0, 0.025, -0.19,
  );
  wing.setAttribute('position', new T.Float32BufferAttribute(silhouette, 3));
  const plumage = new T.MeshBasicMaterial({ color: 0xfbf7e7, side: T.DoubleSide });
  plumage.onBeforeCompile = shader => {
    shader.uniforms.flightTime = time;
    shader.vertexShader = 'uniform float flightTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float beat = flightTime + float(gl_InstanceID);
      transformed.y += max(0., abs(position.x)-.09) * (.09 + .31 * sin(beat * 6.4) * max(0., cos(beat * 1.6)));
    `);
  };
  const gulls = new T.InstancedMesh(wing, plumage, 5);
  gulls.frustumCulled = false;
  scene.add(gulls);
  function glide(t) {
    for (let i = 0; i < 5; i++) {
      const a = t * 0.114 + i * 0.17 - 0.49;
      const tilt = Math.sin(a * 3.1) * 0.17;
      dummy.position.set(32 * Math.sin(a), -4.1 + Math.sin(t * 0.46 + i * 4), 37 + (i % 3) * 3.4 + 12 * Math.cos(a));
      dummy.rotation.set(0, Math.atan2(32 * Math.cos(a), -12 * Math.sin(a)), tilt, 'YXZ');
      dummy.scale.setScalar(0.81 + 0.04 * i);
      dummy.updateMatrix();
      gulls.setMatrixAt(i, dummy.matrix);
    }
    gulls.instanceMatrix.needsUpdate = true;
  }
  glide(0);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (elapsed) => {
    if (!still) {
      time.value = elapsed;
      tower.wave(elapsed);
      glide(elapsed);
    }
  };
}
