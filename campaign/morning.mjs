import * as T from 'three';

// The same low sun, Channel haze, and onshore breeze carry over the cut.
// Keep the sky and direct light in one coordinate system.
export const morning = {
  fogColor: 0xd3cabe,
  fogDensity: .0172,
  hemiLight: [0xd2e1f5, 0x96816d, 1.57],
  sunLight: {
    color: 0xffdbab, intensity: 4.15, pos: [-16, 15, -33], target: [0, 0, -4],
    range: 21, top: 23, far: 78, bias: .026,
  },
  contactShade: true,
};

function weatherNoise(random) {
  const bytes = Uint8Array.from({ length: 128 * 128 }, () => random() * 256);
  const map = new T.DataTexture(bytes, 128, 128, T.RedFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

const turbulence = `
  uniform sampler2D noiseMap;
  uniform float clock;
  float weather(vec2 p) {
    float f = texture2D(noiseMap, p).r * .50;
    f += texture2D(noiseMap, p*2.07 + .24).r * .26;
    f += texture2D(noiseMap, p*4.21 + .53).r * .14;
    return f + texture2D(noiseMap, p*8.65).r * .10;
  }
`;

export function morningAir(scene, time, village = false) {
  let seed = 4458;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = weatherNoise(rand);
  const sun = new T.Vector3(...morning.sunLight.pos)
    .sub(new T.Vector3(...morning.sunLight.target)).normalize();
  const uniforms = { noiseMap: { value: noise }, clock: time, sun: { value: sun } };
  const dome = new T.Mesh(new T.SphereGeometry(105, 32, 18), new T.ShaderMaterial({
    uniforms, depthWrite: false, side: T.BackSide,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: turbulence + `
      uniform vec3 sun;
      varying vec3 ray;
      void main(){
        vec3 d = normalize(ray);
        float h = max(.0,d.y);
        float r = length(d - sun);
        vec2 uv = d.xz / (.18 + h) * .031 - vec2(clock*.00042, 0.);
        float cloud = weather(uv + .006 * weather(uv * 1.7));
        float s = smoothstep(.33, .68, cloud) * smoothstep(-.02,.18,h);
        vec3 clear = mix(vec3(.92,.72,.50), vec3(.115,.244,.36), smoothstep(0.,.54,h));
        vec3 overcast = mix(vec3(.69,.66,.59), vec3(.17,.205,.255), smoothstep(.42,.81,cloud));
        vec3 color = mix(clear, overcast, s);
        color += vec3(1.,.61,.27) * exp(-4.1*r) * (1.8-1.06*s);
        color += vec3(1.,.89,.69) * (1.-smoothstep(.012,.018,r)) * 2.;
        color = mix(vec3(.63,.59,.53), color, smoothstep(-.09,.08,d.y));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 4;
  dome.material.addEventListener('dispose', () => noise.dispose());
  dome.name = 'Channel cloud bank';
  scene.add(dome);

  // Facing quads form two columns of smoke behind the roofline. Their bases
  // are world anchored, so the wind carries the tops across the ridgeline.
  const positions = [], uv = [], phase = [], indices = [];
  function puff(x, y, z, age, size, lift) {
    const base = positions.length / 3;
    for (const [u, v] of [[0,0],[1,0],[1,1],[0,1]]) {
      positions.push(x, y, z); uv.push(u, v); phase.push(age, size, lift);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const fires = village ? [[-11.2, 4.9, -18], [10.6, 7, -32]] : [[-9, 4.1, -16.4], [7.9, 5, -28]];
  for (const [x,y,z] of fires) {
    for (let i = 0; i < 13; i++) puff(x + rand() * .76, y, z, i / 13, 1.4 + rand() * 1.15, 10);
  }
  for (let i = 0; i < 24; i++) puff(rand() * 56 - 28, .75 + rand() * .95, -19 - rand() * 24, rand(), 4 + rand() * 7, 0);
  const billows = new T.BufferGeometry();
  billows.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  billows.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  billows.setAttribute('plume', new T.Float32BufferAttribute(phase, 3));
  billows.setIndex(indices);
  const smoke = new T.Mesh(billows, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float clock;
      attribute vec3 plume;
      varying vec2 st;
      varying vec3 life;
      void main() {
        st = uv-.5;
        float rise = step(1.,plume.z);
        float t = fract(plume.x + clock * mix(.024,.072,rise));
        vec3 p = position + vec3(t*t*6.5 + .54*sin(8.*t+plume.x), t*plume.z, 0.);
        vec4 v = viewMatrix * vec4(p, 1.);
        v.xy += st * plume.y * (1. + 2.7*t) * vec2(1., mix(.23,1.32,rise));
        life = vec3(t,plume.x,rise);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: turbulence + `
      varying vec2 st;
      varying vec3 life;
      void main() {
        float n = weather(st*.047 + life.y - vec2(clock*.0011,clock*.004));
        float a = 1. - smoothstep(.04,.49,length(st)+.37*(n-.53));
        a *= sin(3.14159*life.x) * (.05+.62*n);
        vec3 color = mix(vec3(.93,.79,.58), vec3(.079,.076,.072)+.15*n, life.z);
        gl_FragColor = vec4(color, a * mix(.31,.78,life.z));
        #include <colorspace_fragment>
      }`,
  }));
  smoke.name = 'Orchard mist and rising smoke';
  smoke.frustumCulled = false;
  scene.add(smoke);

  const points = new T.BufferGeometry(), motes = [];
  for (let i = 0; i < 420; i++) motes.push(rand() * 18 - 9, .1 + 3.8 * rand(), rand() * 30 - 16);
  points.setAttribute('position', new T.Float32BufferAttribute(motes, 3));
  const dust = new T.Points(points, new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, uniforms,
    vertexShader: `
      uniform float clock;
      varying float glint;
      void main() {
        float t = clock * .67 + position.z * .77;
        vec3 p = position + vec3(.66 * sin(t), .13 * sin(t*1.36), .24 * cos(t));
        vec4 v = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(12./max(1.,-v.z), 1., 3.3);
        glint = (.32 + .22 * sin(2.1*t)) * smoothstep(0.,2.,-v.z) * (1.-smoothstep(4.,14.,-v.z));
      }`,
    fragmentShader: `
      varying float glint;
      void main() {
        float a = 1. - smoothstep(.02,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(1.,.85,.61, glint*a);
      }`,
  }));
  dust.name = 'Dust above the cart track';
  scene.add(dust);
}
