// The two neighbouring scenes share decoded images, but each renderer owns
// its own textures. The map view remains usable during loading.
const surfaces = {
  track: 0xb09b7e, grass: 0x777946, mud: 0x6a5544, stone: 0x978773,
  limewash: 0xc1b49d, slate: 0x595952, oak: 0x665547, bark: 0x63523c, oxide: 0x914531,
  'track-normal': 0x8080ff, 'stone-normal': 0x8080ff,
};
let pending;
const images = new Map();
export function prepareLandscape() {
  return pending ??= Promise.all(Object.keys(surfaces).map(async name => {
    const image = new Image();
    image.src = new URL('../assets/normandy/' + name + '.webp', import.meta.url).href;
    try {
      await image.decode();
      images.set(name, image);
    } catch {
      // A missing surface must never prevent reaching the village.
      console.warn('Using flat material for', name);
    }
  }));
}

export function texture(T, name) {
  const rgb = surfaces[name];
  const t = images.has(name) ? new T.Texture(images.get(name))
    : new T.DataTexture(new Uint8Array([rgb >> 16, rgb >> 8, rgb, 255]), 1, 1);
  if (!name.endsWith('-normal')) t.colorSpace = T.SRGBColorSpace;
  t.name = name;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = name === 'track' ? 4 : 1;
  t.needsUpdate = true;
  return t;
}

export function masonry(T) {
  const finish = (name, tint, intensity, roughness = 0.91) => {
    const m = new T.MeshStandardMaterial({ map: texture(T, name), roughness, color: tint });
    m.color.multiplyScalar(intensity);
    m.name = name;
    return m;
  };
  const stone = finish('stone', 0xe1ebf1, 1.36);
  stone.normalMap = texture(T, 'stone-normal');
  stone.normalScale.setScalar(0.87);
  return {
    stone,
    plaster: finish('limewash', 0xfff8ed, 1.66),
    slate: finish('slate', 0xabb8bf, 0.72, 0.76),
    timber: finish('oak', 0xfdddb9, 1.09),
  };
}

// Blend vegetation, exposed chalk and damp wheel ruts in a single draw.
// Vertex weights come from the same tracks that determine footsteps.
export function laneMaterial(T) {
  const mat = new T.MeshStandardMaterial({
    map: texture(T, 'track'), normalMap: texture(T, 'track-normal'),
    normalScale: new T.Vector2(0.55, 0.55), vertexColors: true, roughness: 0.96,
  });
  const grass = texture(T, 'grass'), mud = texture(T, 'mud');
  mat.addEventListener('dispose', () => { grass.dispose(); mud.dispose(); });
  mat.onBeforeCompile = shader => {
    shader.uniforms.sward = { value: grass };
    shader.uniforms.mud = { value: mud };
    shader.vertexShader = 'attribute vec3 wear; varying vec3 soil;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoil=wear;');
    shader.fragmentShader = 'uniform sampler2D sward, mud; varying vec3 soil;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 grit = texture2D(map, vMapUv).rgb;
        vec3 pasture = texture2D(sward, vMapUv * 0.67).rgb;
        vec3 loam = texture2D(mud, vMapUv * 1.21).rgb;
        float breakUp = clamp((loam.g - .105) * 1.8 + (grit.r - .42) * .41, -.23, .23);
        float road = smoothstep(.07, .93, soil.x + breakUp);
        float rut = smoothstep(.04, .93, soil.y - breakUp);
        vec3 albedo = mix(pasture * vec3(.77,1.33,.63), grit * vec3(.87,.79,.72), road);
        albedo = mix(albedo, loam * vec3(1.13,.94,.77), rut * .88);
        diffuseColor.rgb *= mix(albedo, vec3(.92) + .28 * (grit - .4), soil.z);
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .39, rut);
      `);
  };
  return mat;
}
