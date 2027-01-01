// Local surf disturbances are entirely cosmetic. They never feed movement,
// hits, damage, armour, AI or the random stream used by those systems.
import {landing, rampPitch} from './landing.mjs';

export function gateTip(t) {
  const a=rampPitch(t);
  return {z:landing.boatZ-7.65+1.95*Math.sin(a),y:1.4+1.95*Math.cos(a)};
}

export function createSpray(T, scene, weather, surface, ground) {
  // One batch for the expanding wakes and another for airborne fans of spray
  // and dust. Edge noise breaks up the shape as it thins in the wind.
  const temp=new T.Object3D(),foot=new T.Vector3();
  const clock={value:0};
  let seed=813,state=new WeakMap(),lastTime=-Infinity;
  const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  function pool(size,flat) {
    const g=new T.PlaneGeometry(2,2);
    if(flat)g.rotateX(-Math.PI/2);
    const age=new T.InstancedBufferAttribute(new Float32Array(size*3),3);
    g.setAttribute('effect',age);
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{weather:{value:weather},clock},
      vertexShader:`
        attribute vec3 effect;
        varying vec2 st;
        varying vec3 info;
        void main(){
          st=uv*2.-1.;
          info=effect;
          vec4 p=modelViewMatrix*instanceMatrix*vec4(${flat?'position':'vec3(0.)'},1.);
          ${flat?'':'p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);'}
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform float clock;
        uniform sampler2D weather;
        varying vec2 st;
        varying vec3 info;
        void main(){
          vec2 uv=st;
          float t=info.x;
          float noise=texture2D(weather,uv*.44+info.y+vec2(-clock*.04,-t*.25)).r;
          float grain=texture2D(weather,uv*1.4+info.y).r;
          float a;
          vec3 col;
          ${flat?`
            float radius=length(uv)+.29*(noise-.5);
            float rim=1.-smoothstep(.03,.26,abs(radius-.66));
            float foam=smoothstep(.27,.69,noise*.64+.36*grain);
            a=(1.-smoothstep(.73,.98,radius))*(.52+.48*rim)*(.32+foam);
            col=mix(vec3(.27,.40,.43),vec3(.94,.97,.95),min(1.,foam+.48*rim));`:`
            float h=uv.y*.5+.5;
            float edge=abs(uv.x)/(.29+.76*h);
            float fan=1.-smoothstep(.38,1.04,edge+.44*(noise-.5));
            a=fan*smoothstep(.0,.1,h)*(1.-smoothstep(.21,.95,h+.84*(noise-.48)));
            a*=smoothstep(.09,.54,grain*.44+.56*noise-.17*h);
            col=info.z<0.?vec3(.52,.43,.32)+noise*.21:vec3(.76,.835,.85)+grain*.21;`}
          gl_FragColor=vec4(col,clamp(a*(1.-t)*abs(info.z),0.,.94));
        }`,
    });
    const mesh=new T.InstancedMesh(g,material,size);
    mesh.name=flat?'Boot wakes':'Spray and sand';
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.renderOrder=flat?5:6;
    mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
    const slots=Array.from({length:size},()=>({life:0}));
    let cursor=0;
    return {
      emit(x,y,z,width,height,life,vx,vz,strength) {
        const p=slots[cursor++%size];
        Object.assign(p,{x,y,z,width,height,life,vx,vz,strength,start:clock.value,salt:random()});
      },
      draw(reset) {
        let i=0;
        for(const p of slots) {
          if(!p.life)continue;
          const elapsed=clock.value-p.start, u=elapsed/p.life;
          if(reset||u>=1||u<0){p.life=0;continue}
          const x=p.x+p.vx*elapsed,z=p.z+p.vz*elapsed;
          if(flat){
            temp.scale.set(p.width*(.45+u),1,p.height*(.47+u));
            temp.position.set(x,surface(x,z,clock.value)+.041,z);
          }else{
            const h=p.height*(.4+Math.sin(Math.PI*u)*.78);
            temp.scale.set(p.width*(.61+u),h*.5,1);
            temp.position.set(x,p.y+h*.44,z);
          }
          temp.updateMatrix();
          mesh.setMatrixAt(i,temp.matrix);
          age.setXYZ(i++,u,p.salt,p.strength);
        }
        mesh.count=i;mesh.visible=i>0;
        if(i){mesh.instanceMatrix.needsUpdate=true;age.needsUpdate=true}
      }
    };
  }
  const wakes=pool(112,true),fans=pool(172,false);
  function splash(x,z,strength,dx=0,dz=.66) {
    const y=surface(x,z,clock.value);
    wakes.emit(x,y,z,.51*strength,.72*strength,.91,dx*.4,dz*.57,1);
    fans.emit(x,y,z,.38*strength,.52*strength,.41,dx,dz,1.36);
  }
  function strike(x,z,wet,blast=false) {
    const y=wet?surface(x,z,clock.value):ground(x,z);
    const scale=blast?3.2:1;
    if(wet)wakes.emit(x,y,z,.82*scale,.91*scale,1.08,.07,.18,1.13);
    const count=blast?9:3;
    for(let i=0;i<count;i++){
      const dx=(random()-.5)*scale*1.6;
      fans.emit(x+dx*.11,y,z+(random()-.5)*.43,.16*scale+random()*.24*scale,
        scale*(wet?1.48:.75)*(.51+random()),(blast?1.42:.48)+random()*.25,
        dx+(wet?0:.29),(random()-.35)*.8,wet?1.42:-1.52);
    }
  }
  function track(actor,x,z,model,phase) {
    if(z<35||z>69||ground(x,z)>.062)return;
    let f=state.get(actor);
    const half=phase==null?null:Math.floor(phase*2);
    if(!f||Math.hypot(x-f.x,z-f.z)>3){
      f={x,z,half,side:1,feet:model?['L','R'].map(side=>model.getObjectByName('DEF-foot'+side)):[]};
      state.set(actor,f);
      splash(x,z,1.12);return;
    }
    const dx=x-f.x,dz=z-f.z,step=Math.hypot(dx,dz);
    // Gait clips alternate stance legs at half cycles. Distance covers the
    // first-person camera and the first few frames of a gait crossfade.
    if(step<.24||(half===f.half&&step<(half==null?.89:1.52)))return;
    f.x=x;f.z=z;f.half=half;f.side*=-1;
    let bx=x-f.side*dz*.13/step,bz=z+f.side*dx*.13/step;
    if(f.feet[0]&&f.feet[1]){
      f.feet[0].getWorldPosition(foot);
      const lx=foot.x,ly=foot.y,lz=foot.z;
      f.feet[1].getWorldPosition(foot);
      bx=ly<foot.y?lx:foot.x;bz=ly<foot.y?lz:foot.z;
    }
    splash(bx,bz,.89+random()*.36,-dx/step*.63,-dz/step*.63);
  }
  function update(t,phase,actors,player,body,low) {
    clock.value=t;
    if(t<lastTime)reset();
    if(phase==='boat'&&t>landing.lowerAt&&lastTime>=landing.lowerAt){
      const tip=gateTip(t);
      if(tip.y<=.11&&gateTip(lastTime).y>.11)
        for(let i=-6;i<=6;i++)splash(i*.49,tip.z,1.68,i*.21,-1.4);
    }
    if(phase==='beach'&&player.z>5){
      const visit=(actor,x,z,rig)=>{
        const action=rig?.acts?.[rig.act];
        track(actor,x,z,rig?.model,action?action.time/action.getClip().duration:null);
      };
      visit(player,player.x,player.z,body);
      for(const s of actors){
        if(!s.alive||s.boat||s.wounded||s.down||s.act==='Swim'||s.act==='Crawl')continue;
        if(Math.hypot(s.x-player.x,s.z-player.z)<(low?14:25))visit(s,s.x,s.z,s);
      }
    }
    lastTime=t;
    wakes.draw();fans.draw();
  }
  function reset(){
    state=new WeakMap();lastTime=-Infinity;
    wakes.draw(true);fans.draw(true);
  }
  return {update,strike,reset};
}
