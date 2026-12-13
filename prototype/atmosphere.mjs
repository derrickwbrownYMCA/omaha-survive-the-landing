import * as T from 'three';

export function atmosphere(scene) {
  const t = { value: 0 };
  const sky = new T.Mesh(
    new T.SphereGeometry(150, 40, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { t },
      vertexShader: `varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
      uniform float t;
      float hash(vec2 p) {return fract(sin(dot(p,vec2(13.37,71.1)))*8432.);}
      float noise(vec2 p) {
        vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
        vec4 h=vec4(hash(a),hash(a+vec2(1.,0.)),hash(a+vec2(0.,1.)),hash(a+1.));
        return mix(mix(h.x,h.y,b.x),mix(h.z,h.w,b.x),b.y);
      }
      void main(){
        vec3 d=normalize(v);
        vec3 sun=normalize(vec3(-.32,.145,-1.));
        float dist=length(d-sun);
        float h=clamp(d.y*1.7,0.,1.);
        vec3 col=mix(vec3(.98,.76,.47),vec3(.12,.25,.34),sqrt(h));
        vec2 p=d.xz/(.09+max(0.,d.y))*1.2+vec2(t*.003,0.);
        float a=noise(p)*.56+noise(p*2.5)*.25+noise(p*7.)*.13+noise(p*19.)*.06;
        col=mix(col,mix(vec3(.31,.40,.45),vec3(1.,.87,.64),exp(-dist*4.)),smoothstep(.38,.71,a)*smoothstep(-.08,.12,d.y));
        col+=vec3(1.,.61,.27)*exp(-dist*9.)*.85;
        col+=vec3(1.,.94,.73)*(1.-smoothstep(.032,.035,dist));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  scene.add(sky);
  const sea = new T.Mesh(
    new T.PlaneGeometry(170, 235, 68, 84),
    new T.ShaderMaterial({
      uniforms: { t },
      vertexShader: `varying vec3 v;uniform float t;
    void main(){
      v=(modelMatrix*vec4(position,1.)).xyz;
      v.y+=sin(v.x*2.+v.z*.26-t*1.6)*.064+cos(v.z*1.1-t)*.028;
      gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
    }`,
      fragmentShader: `varying vec3 v;uniform float t;
      void main(){
        float s=v.x+sin(v.z*1.4+t)*.22+sin(v.z*.8)*.3;
        float r=sin(s*4.-t*2.1+sin(v.z*6.))*.5+cos(v.z*15.+s*2.+sin(v.x*12.)+t)*.25;
        float f=sin(s*2.7-t*1.4+r*.43);
        vec3 col=mix(vec3(.055,.15,.174),vec3(.28,.43,.44),.5+r*.34+f*.12);
        float foam=smoothstep(-13.,-8.,s)*smoothstep(.47,.96,f+r*.4);
        col=mix(col,vec3(.89,.88,.71),foam*.9+smoothstep(-8.86,-8.43,s)*.4);
        float dist=length(cameraPosition-v);
        col+=vec3(.85,.69,.43)*smoothstep(.52,.75,r);
        gl_FragColor=vec4(mix(col,vec3(.84,.67,.47),smoothstep(10.,94.,dist)),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(-93.25, -0.07, 0);
  scene.add(sea);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const haze = new T.CanvasTexture(canvas);
  const puffs = [];
  for (let i = 0; i < 47; i++) {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ color: 0x4a4540, map: haze, transparent: true, depthWrite: false }),
    );
    scene.add(puff);
    puffs.push(puff);
  }
  return (elapsed, inland) => {
    t.value = elapsed;
    for (const [i, p] of puffs.entries()) {
      const k = (i * 0.317 + elapsed * 0.038) % 1,
        size = 2 + 14 * k;
      const x = [-15, -30, -65][i % 3];
      p.position.set(x - k * 15 + Math.sin(i * 3.4 + k) * 2, 0.2 + k * 16, -35 - (i % 3) * 6);
      p.scale.set(size, size * 1.36, 1);
      p.material.opacity = (1 - k) * 0.67;
      p.visible = !inland;
    }
  };
}
