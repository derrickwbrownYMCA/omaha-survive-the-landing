import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waterTower } from '../opening/tower.mjs';

export const tankX = 3.7,
  tankZ = -6.5;

// The grass runs down to the lip behind the player. Keep the foreground level so
// the actors, the carried roll and the movement bounds agree in both views.
export function buildBluff(scene) {
  let seed = 19440606;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const pick = (a) => a[Math.floor(random() * a.length)];
  const sky = new T.Mesh(
    new T.SphereGeometry(184, 36, 20),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;
   float h(vec2 p){return fract(sin(dot(p,vec2(13.2,57.73)))*28513.2);}
   float clouds(vec2 p){
     vec2 i=floor(p),f=smoothstep(vec2(0.),vec2(1.),fract(p));
     return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
   }
   void main(){
     vec3 d=normalize(dir);
     float sun=length(d-normalize(vec3(-.29,.192,-1.)));
     vec2 p=d.xz*2.1/(max(0.,d.y)+.16);
     float n=clouds(p)*.5+clouds(p*2.7)*.3+clouds(p*6.4)*.2;
     vec3 tint=mix(vec3(.95,.72,.47),vec3(.12,.26,.34),smoothstep(-.13,.54,d.y));
     tint=mix(tint,vec3(.72,.68,.59),smoothstep(.3,.7,n)*.76);
     tint+=vec3(1.,.66,.25)*exp(-sun*5.2)*1.25;
     tint+=vec3(1.)*(1.-smoothstep(.033,.037,sun));
     gl_FragColor=vec4(tint,1.);
     #include <colorspace_fragment>
   }`,
    }),
  );
  scene.add(sky);
  const tower = waterTower(T, mergeGeometries);
  tower.group.position.set(tankX, 0, tankZ);
  scene.add(tower.group);
  const box = new T.BoxGeometry(),
    stone = new T.DodecahedronGeometry(0.5),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 8),
    blade = new T.ConeGeometry(0.5, 1, 3);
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
  const stones = [0x807564, 0x736f5d, 0x9b907b],
    leaf = [0x465536, 0x647441, 0x777d41, 0x535e31, 0x8a8546];
  block(0x878644, 0, -0.9, -16, 85, 1.8, 62);
  block(0xd3b780, 0, -11.96, 33, 168, 0.54, 36);
  block(0x736748, 0, -7, 15, 78, 11, 4);
  // A moor, furrowed fields and low hedges around the lane.
  for (let i = 0; i < 78; i++) {
    const x = random() * 122 - 61,
      z = -27 - random() * 48;
    place(
      stone,
      pick(leaf),
      x,
      -2,
      z,
      14 + 18 * random(),
      5 + 14 * random(),
      15 + 14 * random(),
      random(),
    );
  }
  function tree(x, z, s) {
    place(pole, 0x493927, x, s * 0.37, z, s * 0.085, s * 0.78, s * 0.085, 0, random() * 0.19 - 0.095);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        k = 1 + random() * 0.36;
      place(
        stone,
        pick(leaf),
        x + s * 0.19 * Math.sin(a),
        s * (0.68 + 0.24 * random()),
        z + s * 0.2 * Math.cos(a),
        s * 0.51 * k,
        s * 0.48 * k,
        s * 0.45 * k,
        a,
      );
    }
  }
  for (let i = 0; i < 38; i++) tree(random() * 64 - 32, -16 - random() * 14, 3 + random() * 6);
  for (const [x, z, size] of [
    [-10, 1, 7],
    [-8, -9, 5],
    [-11, 11, 8],
    [10, 4, 7],
    [9, -9, 5],
    [9.8, 12, 6],
  ])
    tree(x, z, size);
  function cottage(x, z, w) {
    block(0xe2cfab, x, 1.64, z, w, 3.28, 4.2);
    for (const side of [-1, 1]) {
      block(0x684236, x, 3.92, z + side * 1.16, w + 0.37, 0.21, 2.9, 0, 0, side * 0.55);
      block(0x383a30, x + side * w * 0.29, 1.8, z + 2.13, 0.86, 1.28, 0.15);
      block(0xb7a783, x + side * w * 0.29, 1.8, z + 2.22, 0.05, 1.3, 0.04);
    }
    block(0x505546, x, 1.05, z + 2.16, 1.05, 2.1, 0.14);
    block(0x8d6952, x + w * 0.31, 4.39, z, 0.58, 2, 0.65);
  }
  cottage(-8, -15, 6.7);
  cottage(3, -20, 6);
  cottage(13, -11, 5);
  const path = (z) => -1.5 + 1.1 * Math.sin(z * 0.33);
  for (let i = 0; i < 530; i++) {
    const z = 15 - random() * 32,
      x = path(z) + (random() - 0.5) * 2.75;
    place(
      stone,
      pick([0x9d844f, 0xb49b62, 0xbba474, 0xa69059]),
      x,
      0.003,
      z,
      0.55 + random(),
      0.054,
      0.8 + random(),
      random() * 2,
    );
  }
  for (let i = 0; i < 1350; i++) {
    const x = random() * 23 - 11.5,
      z = random() * 28 - 13.2;
    if (Math.abs(x - path(z)) < 1.6 || Math.hypot(x - tankX, z - tankZ) < 3.4) continue;
    const ht = 0.06 + random() * 0.22;
    for (let j = 0; j < 3; j++)
      place(
        blade,
        pick(leaf),
        x + 0.062 * j,
        ht * 0.47,
        z,
        ht * 0.22,
        ht * (0.82 + random() * 0.5),
        0.063,
        i,
        (j - 1) * 0.4,
      );
    if (i % 17 === 0)
      place(stone, i % 51 ? 0xd6bb68 : 0xb63b22, x + 0.1, ht + 0.042, z, 0.096, 0.08, 0.09, i);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 14; i++) {
      const z = -12.5 + i * 2,
        x = side * 8.5;
      block(0x58432e, x, 0.59, z, 0.18, 1.32, 0.2, 0, (random() - 0.5) * 0.11);
      for (const y of [0.48, 1.02]) block(0x836a46, x, y, z + 0.95, 0.095, 0.14, 2.05);
      for (let j = 0; j < 4; j++)
        place(stone, pick(leaf), x + side * 0.45, random() * 0.9, z + random(), 1.6, 1.27, 1.7, j);
    }
  for (let i = 0; i < 76; i++) {
    const x = random() * 36 - 18;
    place(
      stone,
      pick(stones),
      x,
      -0.25,
      14 + random() * 1.5,
      1.3 + random() * 2,
      0.73 + random() * 0.57,
      2,
      random(),
    );
  }
  for (const z of [-0.35, 7.4]) {
    block(0x6e5334, -4.9, 1.04, z, 0.16, 2.3, 0.16);
    block(0x9e8351, -4.9, 1.83, z, 1.72, 0.43, 0.14);
    block(0xdac492, -4.9, 1.83, z + 0.075, 0.86, 0.075, 0.03);
    for (const k of [-1, 1])
      block(0xdac492, -5.23, 1.83 + 0.048 * k, z + 0.075, 0.31, 0.07, 0.032, 0, -k * 0.43);
  }
  // A ribbon of shingle, then the returning traffic offshore.
  for (let i = 0; i < 24; i++) {
    const x = ((i % 8) - 3.5) * 15 + random() * 7,
      z = 52 + Math.floor(i / 8) * 20 + random() * 15,
      s = 0.8 + random() * 0.34;
    block(0x344549, x, -11.69, z, 3.55 * s, 0.86 * s, 8.74 * s);
    block(0x273739, x, -11.19, z, 2.84 * s, 0.26 * s, 8 * s);
    for (const side of [-1, 1]) {
      block(0x6e7673, x + side * 1.65 * s, -10.81, z, 0.32 * s, 1.35 * s, 8.6 * s);
      block(0xcbd6d3, x + side * 2.05 * s, -11.81, z + 0.5 * s, 0.42, 0.045, 6.2 * s, -side * 0.08);
    }
    block(0x485354, x, -10.36, z + 3.12 * s, 3.1 * s, 2.2 * s, 2.4 * s);
    block(0x525a59, x, -10.85, z - 4 * s, 3.1 * s, 1.62 * s, 0.2 * s);
    block(0x404946, x + s, -9.1, z + 3.21 * s, 0.088, 2.2, 0.1);
  }
  for (let i = 0; i < 38; i++) {
    const x = random() * 100 - 50,
      z = 39 + random() * 11;
    place(pole, 0x414637, x, -11.24, z, 0.37, 0.83, 0.37);
    place(stone, 0x4f5540, x, -10.73, z, 0.4, 0.36, 0.45);
  }
  for (let i = 0; i < 11; i++) {
    const x = i * 22 - 101,
      z = 114 + random() * 25;
    block(0x4d5858, x, -10.95, z, 16, 2.6, 5);
    block(0x5d6463, x, -9.25, z, 6, 2.4, 3);
    block(0x414948, x, -6.65, z, 0.3, 5, 0.33);
  }
  const matte = new T.MeshStandardMaterial({ roughness: 1, flatShading: true });
  for (const [geo, items] of batches) {
    const mesh = new T.InstancedMesh(geo, matte, items.length);
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new T.Color(c));
    });
    mesh.castShadow = geo !== blade;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const time = { value: 0 };
  const water = new T.Mesh(
    new T.PlaneGeometry(300, 160),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;uniform float time;
    void main(){
      float a=p.z*.93+sin(p.x*.32+time*.31)*.61+time*.84;
      float r=sin(7.8*a+2.35*sin(p.x*.93-p.z*.82))*.46+cos(3.*a+p.x*.72+time)*.22;
      vec3 col=mix(vec3(.04,.16,.18),vec3(.25,.44,.47),.5+r*.31);
      col+=vec3(.55,.45,.34)*smoothstep(.54,.66,r);
      col=mix(col,vec3(.97,.83,.66),smoothstep(.52,.98,cos(a)+r*.66)*(1.-smoothstep(52.,59.,p.z)));
      col=mix(col,vec3(.82,.72,.6),smoothstep(47.,157.,length(p-cameraPosition)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -11.87, 122);
  scene.add(water);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (elapsed) => {
    if (!still) {
      time.value = elapsed;
      tower.wave(elapsed);
    }
  };
}
