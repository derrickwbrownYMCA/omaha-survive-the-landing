// One seamless field drives the overcast, surf and wind on the tidal flats.
// Bake the octave stack once. Sampling it with mipmaps avoids distant shimmer.
import * as T from 'three';

export function weatherField() {
  let state = 5721;
  const n = 256, bytes = new Uint8Array(n*n*4);
  const h = new Float32Array(n*n);
  const fade = t => t*t*(3-2*t);
  const mix = (x,y,t) => x+(y-x)*t;
  for (let step=32, gain=.51; step>=1; step/=2, gain*=.58) {
    const size = n/step;
    const lattice = Float32Array.from({length:size*size}, () =>
      (state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296-.5);
    const at = (i,j) => lattice[(i%size)+size*(j%size)];
    for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
      const i=x/step|0, j=y/step|0, u=fade(x/step-i), v=fade(y/step-j);
      h[x+n*y]+=gain*mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
    }
  }
  const at = (x,y) => h[(x&255)+n*(y&255)];
  const encode = v => Math.round(255*T.MathUtils.clamp(.5+v,0,1));
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const k=4*(x+y*n);
    bytes[k]=encode(at(x,y));
    bytes[k+1]=encode(3.7*(at(x+1,y)-at(x-1,y)));
    bytes[k+2]=encode(3.7*(at(x,y+1)-at(x,y-1)));
    bytes[k+3]=255;
  }
  const map = new T.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function channelSky(field, clock) {
  return new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{uTop:{value:new T.Vector3(.2,.31,.4)},uHorizon:{value:new T.Vector3(.62,.66,.66)},
      uLower:{value:new T.Vector3(.46,.52,.54)},uWarm:{value:.08},weather:{value:field},clock},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 uTop,uHorizon,uLower;
      uniform float uWarm,clock;
      uniform sampler2D weather;
      varying vec3 ray;
      void main() {
        vec3 d=normalize(ray);
        float h=max(.0,d.y), r=length(d-normalize(vec3(-.28,.178,-1.)));
        vec2 p=d.xz*.23/(h+.155)-vec2(clock*.002,0.);
        vec3 a=texture2D(weather,p).rgb;
        float n=a.r*.72+.28*texture2D(weather,p*3.7+.085*a.gb+clock*.0007).r;
        float bank=smoothstep(.28,.69,n+.045);
        float opening=exp(-r*4.2);
        vec3 air=mix(uHorizon*1.28,uTop*1.21,smoothstep(.01,.57,h));
        vec3 shade=mix(vec3(.83,.81,.75),vec3(.19,.234,.285),smoothstep(.32,.81,n));
        shade+=.083*(a.g-.47);
        vec3 col=mix(air,shade,bank);
        col+=vec3(1.,.67,.35)*opening*(.60+uWarm*.38)*(1.-.69*bank);
        col+=vec3(1.,.84,.58)*exp(-r*14.)*(1.-.7*bank);
        col+=vec3(.58,.56,.48)*(1.-smoothstep(.012,.021,r));
        vec3 horizon=mix(uLower,uHorizon*1.16,smoothstep(-.1,.01,d.y));
        gl_FragColor=vec4(mix(horizon,col,smoothstep(-.026,.106,d.y)),1.);
      }`,
  });
}

// The wave displacement matches oceanHeightAt in the main simulation. Smaller
// capillaries only perturb reflected light and never move the player.
export function channelWater(field, clock, blast) {
  return new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    uniforms:{weather:{value:field},uTime:clock,uBlast:blast,
      uSun:{value:new T.Vector3(-.54,.63,-.56).normalize()},uHaze:{value:new T.Color(0xb5bbbd)}},
    vertexShader:`
      uniform float uTime;
      varying vec3 point;
      varying float chop;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        float x=w.x,z=w.z,t=uTime;
        float a=.12*sin(z*.14-t*1.35+x*.022)+.07*sin(x*.09+z*.055+t*1.64)+.035*sin(z*.37+x*.17-t*2.4);
        float swell=.22*sin(z*.043-t*.67+x*.012);
        float breaker=.14*sin(z*.27-t*1.86+x*.019)*exp(-((z-58.)*(z-58.))/(34.*34.));
        chop=(a+swell+breaker)*smoothstep(36.,70.,z);
        w.y+=chop;
        point=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform sampler2D weather;
      uniform float uTime;
      uniform vec3 uSun,uHaze;
      uniform vec4 uBlast;
      varying vec3 point;
      varying float chop;
      void main(){
        float t=uTime;
        vec2 p=point.xz;
        vec3 V=normalize(cameraPosition-point);
        vec3 broad=texture2D(weather,p*vec2(.023,.044)+vec2(t*-.008,t*.027)).rgb;
        vec3 detail=texture2D(weather,p*vec2(.133,.24)+broad.gb*.024+vec2(-t*.041,t*.056)).rgb;
        vec3 ripple=texture2D(weather,p.yx*vec2(.42,.32)+vec2(t*.103,t*.027)).rgb;
        float swell=p.y*.83+t*2.22+.72*sin(p.x*.33+t*.5)+2.45*broad.r;
        float front=sin(swell);
        vec2 slope=.245*(broad.gb-.5)+.17*(detail.gb-.5)+.105*(ripple.gb-.5);
        slope.y+=.065*cos(swell)+.036*sin(p.x*.63+p.y*2.3-t*2.);
        vec3 N=normalize(vec3(slope.x,1.,slope.y));
        vec3 reflection=reflect(-V,N);
        float fresnel=.084+.765*pow(1.-max(0.,dot(N,V)),3.8);
        float depth=smoothstep(35.,94.,p.y);
        vec3 sea=mix(vec3(.20,.325,.345),vec3(.063,.166,.225),depth);
        sea+=.095*chop+.11*(broad.r-.5)+.034*front;
        vec3 sky=mix(vec3(.83,.818,.765),vec3(.275,.414,.515),smoothstep(0.,.88,reflection.y));
        vec3 sun=normalize(vec3(-.28,.178,-1.));
        float spec=max(.0,dot(reflection,sun));
        vec3 col=mix(sea,sky,fresnel);
        col+=vec3(1.,.77,.47)*(.42*pow(spec,21.)+.82*pow(spec,370.));
        col+=.16*pow(max(0.,dot(reflection,uSun)),90.);
        float seaward=1.-smoothstep(51.,80.,p.y);
        float tide=37.4+sin(t*.97+p.x*.19)*1.9+.73*sin(.54*p.x-t*.78);
        float lip=abs(p.y-tide+(broad.r-.5)*3.2);
        float froth=.55*detail.r+.29*ripple.r+.16*broad.r;
        float crest=smoothstep(.41,.98,front+.86*(broad.r-.52));
        float white=smoothstep(.57,.76,froth+.23*crest+.22*(1.-smoothstep(.16,2.8,lip)));
        float lace=(1.-smoothstep(.11,.6,lip))*smoothstep(.16,.67,froth);
        float foam=max(white*(.16+.84*seaward),lace);
        col=mix(col,vec3(.89,.926,.90)+.11*(ripple.r-.5),foam*.92);
        float flare=length((p-uBlast.xy)*vec2(1.,.35));
        col+=vec3(1.,.49,.19)*uBlast.z*exp(-flare*.25)*(.34+detail.r);
        float haze=1.-exp(-length(cameraPosition-point)*.0023);
        col=mix(col,uHaze,haze);
        float edge=smoothstep(35.,36.9,p.y)*smoothstep(33.2,37.7,p.y+1.4*(broad.r-.5)+.55*front);
        gl_FragColor=vec4(col,edge*(.80+.18*foam+.16*depth));
      }`,
  });
}

// World-anchored fires lean with the cloud bank. One draw for all columns and
// the ribbons of sea mist between them. Keep the white pennant clear.
export function windSmoke(scene,field,clock) {
  const particles=[];
  for(const [x,z,h] of [[-112,-139,55],[78,-116,49],[164,-223,77],[-37,-201,28],[-242,-123,43]]){
    for(let i=0;i<15;i++)particles.push([x,z,h,i/15]);
  }
  for(let i=0;i<24;i++)particles.push([220*Math.sin(i*21.43),-34-(i*137)%179,0,i/24]);
  const quad=new T.PlaneGeometry();
  const data=new T.InstancedBufferAttribute(new Float32Array(particles.flat()),4);
  quad.setAttribute('plume',data);
  const mesh=new T.InstancedMesh(quad,new T.ShaderMaterial({
    uniforms:{weather:{value:field},clock},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 plume;
      uniform float clock;
      varying vec2 st;
      varying vec3 phase;
      void main(){
        float fire=step(1.,plume.z);
        float t=fract(clock*mix(.023,.061,fire)+plume.w+plume.x*.07);
        vec3 p=vec3(plume.x+t*t*(plume.z*.68+12.)+1.83*sin(13.*t+plume.y),
                    1.35+plume.z*t,plume.y);
        vec4 v=viewMatrix*vec4(p,1.);
        v.xy+=position.xy*mix(vec2(50.,4.2),vec2(.94,1.2)*(9.+t*plume.z*.54),fire);
        phase=vec3(t,plume.w+plume.y,fire);
        st=position.xy;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec3 phase;
      uniform sampler2D weather;
      uniform float clock;
      void main(){
        float n=texture2D(weather,st*.59+phase.y-vec2(clock*.022,clock*.055)).r;
        float f=1.-smoothstep(.025,.5,length(st)+.43*(n-.52));
        float a=f*sin(phase.x*3.14159)*mix(.155,.63,phase.z);
        vec3 soot=mix(vec3(.122,.117,.109),vec3(.51,.53,.54),n*.58+phase.x*.45);
        gl_FragColor=vec4(mix(vec3(.89,.826,.735),soot,phase.z),a);
      }`,
  }),particles.length);
  mesh.renderOrder=7;
  mesh.name='Onshore drift';mesh.frustumCulled=false;scene.add(mesh);
}
