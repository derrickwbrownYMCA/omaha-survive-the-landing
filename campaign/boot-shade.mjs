import * as T from 'three';

// Contact shade follows the playable surface, including the two hollows in
// the wheel tracks. A single dynamic mesh covers all visible squad members.
export function bootShade(scene, actors, ground) {
  const grid = 6;
  const geo = new T.BufferGeometry();
  const uv = [], indices = [];
  for (let i = 0; i < actors.length; i++) {
    for (let z = 0; z <= grid; z++) for (let x = 0; x <= grid; x++) {
      const v = uv.length / 2;
      uv.push(x / grid, z / grid);
      if (x && z) indices.push(v - grid - 2, v - 1, v, v - grid - 2, v, v - grid - 1);
    }
  }
  const vertices = new T.BufferAttribute(new Float32Array(uv.length * 1.5), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', vertices);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const mesh = new T.Mesh(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 xy;
      void main(){
        xy = uv - .5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 xy;
      void main() {
        float s = exp(-14.0*dot(xy,xy));
        gl_FragColor = vec4(.065,.056,.042,.62*s*(1.-smoothstep(.27,.51,length(xy))));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.name = 'Boot contact shade';
  scene.add(mesh);
  return () => {
    let vertex = 0, visible = 0;
    for (const { group } of actors) {
      if (!group.visible) continue;
      const p = group.position;
      for (let v = 0; v <= grid; v++) for (let u = 0; u <= grid; u++) {
        const x = p.x + 1.32 * (u / grid - .5), z = p.z + 1.04 * (v / grid - .5);
        vertices.setXYZ(vertex++, x, ground(x, z) + .019, z);
      }
      visible++;
    }
    geo.setDrawRange(0, visible * grid * grid * 6);
    vertices.needsUpdate = true;
  };
}
