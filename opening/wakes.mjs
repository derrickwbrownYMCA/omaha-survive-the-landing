import * as T from 'three';

// One instanced foam layer. The surge follows the hulls in X/Z but lies on
// the water, so pitching a boat never tips a sheet of white water into view.
export function createWakes(scene, hulls) {
  const clock = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 loc;
      varying float seed;
      void main(){
        loc=position.xz;
        vec4 p=instanceMatrix*vec4(position,1.);
        seed=p.x;
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 loc;
      varying float seed;
      uniform float clock;
      void main(){
        float z=loc.y+7.;
        float x=abs(loc.x);
        float phase=z*2.1-clock*9.+seed;
        float ripple=sin(loc.x*7.1+phase)+sin(phase*2.34-x*3.21)+sin(phase*6.91+x*28.2);
        float rim=abs(x-(3.0+z*.22+.19*sin(phase*.4)+.26*ripple));
        float bow=(1.-smoothstep(.22,1.7+z*.043,rim));
        float tail=(1.-smoothstep(1.9,4.6,x))*smoothstep(11.,16.,z)*.62;
        float s=smoothstep(-1.,3.,z)*(1.-smoothstep(17.,42.,z));
        float foam=max(bow,tail)*s*clamp(.61+ripple*.24,0.,1.);
        gl_FragColor=vec4(.94,.957,.89,foam*.84);
      }`,
  });
  const shape = new T.PlaneGeometry(30, 46).rotateX(-Math.PI / 2).translate(0, 0, 13);
  const wash = new T.InstancedMesh(shape, material, hulls.length);
  // The translucent ocean has no depth write and is drawn at order 2.
  wash.renderOrder = 3;
  wash.frustumCulled = false;
  const transform = new T.Matrix4();
  scene.add(wash);
  return (t, visible) => {
    wash.visible = visible;
    if (!visible) return;
    clock.value = t;
    hulls.forEach((boat, i) =>
      wash.setMatrixAt(i, transform.makeTranslation(boat.position.x, 0.13, boat.position.z)),
    );
    wash.instanceMatrix.needsUpdate = true;
  };
}
