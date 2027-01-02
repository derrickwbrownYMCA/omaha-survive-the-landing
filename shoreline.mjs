// Beach lighting, contact shadows and persistent damage for one landing.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const timber=new Set(['log','crate','timber']);

export function damageWood(prop,amount){
  if(!prop||!timber.has(prop.type)||!(amount>0)||prop.broken)return false;
  prop.health=(prop.health??(prop.type==='crate'?4:7))-amount;
  prop.broken=prop.health<=0;
  return prop.broken;
}

// Deform only the affected terrain cells. Use the original height as a floor,
// so overlapping shell bursts do not create pits too steep to climb out of.
export function scoop(geometry,base,x,z,radius,refresh){
  const {width,height,widthSegments:n,heightSegments:m}=geometry.parameters;
  const {position:p,color}=geometry.attributes;
  const r=Math.max(radius,1.85*Math.max(width/n,height/m)),reach=r*1.33;
  const i0=clamp(Math.floor((.5+(x-reach)/width)*n),0,n),i1=clamp(Math.ceil((.5+(x+reach)/width)*n),0,n);
  const j0=clamp(Math.floor((.5+(z-reach)/height)*m),0,m),j1=clamp(Math.ceil((.5+(z+reach)/height)*m),0,m);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const k=j*(n+1)+i,d=Math.hypot(p.getX(k)-x,p.getZ(k)-z)/r;
    if(d>=1.33)continue;
    const y0=base[k*3+1],y=p.getY(k);
    const cut=.68*Math.max(0,1-d*d)**2;
    const ridge=.18*Math.exp(-((d-1)**2)/.038);
    const h=cut>.005?Math.min(y,y0-cut):Math.min(y0+.21,y+ridge);
    p.setY(k,h);
    if(color&&d<1){
      const shade=1-.26*(1-d);
      color.setXYZ(k,Math.max(.16,color.getX(k)*shade),Math.max(.14,color.getY(k)*shade),Math.max(.12,color.getZ(k)*shade));
    }
  }
  p.needsUpdate=true;if(color)color.needsUpdate=true;
  refresh(geometry,n,m,i0,i1,j0,j1);
  return r;
}

export function createShoreline(T,{scene,terrain,water,ground,props,craft,refresh,texture,contact}){
  const base=terrain.geometry.attributes.position.array.slice();
  const craters=[],fires=[],flashes=[];
  const clock={value:0},sun={value:new T.Vector3()},sky={value:new T.Color()};
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const mat=terrain.material;
  // Keep the normal lighting and shadow pipeline. The wet film catches the
  // colour of the horizon at glancing angles and breaks up over the sand.
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{shoreClock:clock,shoreSun:sun,shoreSky:sky});
    shader.vertexShader='varying vec3 shorePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nshorePoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 shorePoint; uniform float shoreClock; uniform vec3 shoreSun,shoreSky;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 beach=shorePoint.xz;
      vec2 wind=beach+vec2(1.9,.54)*shoreClock;
      float cloud=sin(wind.x*.041+sin(wind.y*.06))+.7*cos(dot(wind,vec2(.022,.057)))+.22*sin(wind.y*.114);
      outgoingLight*=mix(vec3(.68,.74,.83),vec3(1.06,1.04,1.),smoothstep(-1.3,.96,cloud));
      float tide=sin(beach.x*.19+shoreClock*.8)+.55*sin(beach.x*.4-shoreClock*.57);
      float film=smoothstep(-24.,37.,beach.y+6.*tide)*(1.-smoothstep(.26,.75,shorePoint.y));
      vec3 eyeDir=normalize(cameraPosition-shorePoint);
      vec3 wetNormal=normalize(vec3(.019*sin(beach.x*3.5+beach.y),1.,.027*cos(beach.y*7.+tide)));
      float grazing=pow(1.-clamp(dot(wetNormal,eyeDir),0.,1.),4.);
      float glint=pow(max(0.,dot(reflect(-eyeDir,wetNormal),shoreSun)),96.);
      outgoingLight=mix(outgoingLight,shoreSky,film*(.024+.23*grazing))+vec3(1.,.79,.56)*glint*film*.65;
      float haze=(1.-exp(-distance(cameraPosition,shorePoint)*.0013))*(1.-smoothstep(1.,22.,shorePoint.y));
      outgoingLight=mix(outgoingLight,shoreSky,haze);
      #include <opaque_fragment>`);
  };
  const shadowMap=texture('rgba(255,255,255,1)','rgba(255,255,255,.44)');
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x241c19,map:shadowMap,transparent:true,opacity:.55,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),180);
  shadows.frustumCulled=false;shadows.count=0;scene.add(shadows);
  const tmp=new T.Object3D(),warm=new T.Color(0xffaa59),drift=new T.Color(0x3a3b3d);
  function shadow(x,z,yaw,flat){
    if(shadows.count>=180)return;
    const y=ground(x,z);
    if(z>33&&y<.07)return;
    const s=Math.sin(yaw),c=Math.cos(yaw),l=flat?1.04:.61;
    const pitch=Math.atan((ground(x+s*l,z+c*l)-ground(x-s*l,z-c*l))/(2*l));
    const roll=Math.atan((ground(x-c*.3,z+s*.3)-ground(x+c*.3,z-s*.3))/.6);
    tmp.rotation.set(-pitch,yaw,-roll,'YXZ');tmp.position.set(x,y+.025,z);
    tmp.scale.set(flat?.39:.37,1,l);tmp.updateMatrix();shadows.setMatrixAt(shadows.count++,tmp.matrix);
  }
  function hit(hit,amount=1){
    const p=hit?.prop;
    if(!p||!timber.has(p.type)||p.broken)return;
    const gone=damageWood(p,amount);
    if(!gone){
      if(p.mesh&&p.health<=3&&!p.scuffed){
        p.scuffed=true;p.mesh.material=p.mesh.material.clone();
        p.mesh.material.color.multiplyScalar(.62);
      }
      return;
    }
    if(p.mesh)p.mesh.visible=false;
    const i=props.indexOf(p);if(i!==-1)props.splice(i,1);
    for(let j=-1;j<=1;j++)contact.strike(p.x+j*.32,p.y+.25,p.z,'wood',0,j,.25);
  }
  function ignite(boat,t){
    if(boat.userData.burning)return;
    boat.userData.burning=true;
    boat.rotation.z+=.14;boat.position.y-=.38;
    const origin=boat.position.clone();
    const glow=new T.Sprite(new T.SpriteMaterial({map:texture('#fff4c0','rgba(255,92,12,.56)'),transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    glow.position.set(origin.x,origin.y+2.3,origin.z);scene.add(glow);
    const smoke=Array.from({length:6},()=>{
      const sp=new T.Sprite(new T.SpriteMaterial({map:shadowMap,transparent:true,depthWrite:false}));
      scene.add(sp);return sp;
    });
    fires.push({origin,glow,smoke,start:t});
  }
  function blast(x,z,t){
    flashes.push({x,z,t});if(flashes.length>8)flashes.shift();
    for(const b of craft)if(Math.hypot(b.position.x-x,b.position.z-z)<10)ignite(b,t);
    for(let i=props.length-1;i>=0;i--){
      const p=props[i];if(!timber.has(p.type))continue;
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<8)hit({prop:p},Math.ceil(12*(1-d/8)));
    }
    // Leave the scripted wire cut, draw and underwater approach intact.
    if(z< -164||z>26)return;
    const radius=scoop(terrain.geometry,base,x,z,5.8+Math.random()*1.9,refresh);
    contact.clearTracks(x,z,radius*1.4);
    if(!craters.some(c=>Math.hypot(c.cx-x,c.cz-z)<2))craters.push({cx:x,cz:z,cr:radius,coverH:.54});
    for(const p of props){
      if(!p.mesh||Math.hypot(p.x-x,p.z-z)>radius*1.5)continue;
      const height=ground(p.x,p.z);
      p.mesh.position.y+=height-p.y;p.y=height;
    }
    return radius;
  }
  function update(t,light,actors,body,player,stance,yaw,plumes){
    clock.value=reduced?0:t;
    sky.value.copy(scene.fog.color);sun.value.copy(light.position).normalize();
    water.material.uniforms.uHaze.value.copy(sky.value);
    water.material.uniforms.uSun.value.copy(sun.value);
    shadows.count=0;
    for(const a of actors){
      if(a.boat||!a.alive||!a.g.visible||Math.hypot(a.x-player.x,a.z-player.z)>50)continue;
      shadow(a.x,a.z,-(a.face||0),a.down||a.wounded||a.act==='Crawl');
    }
    if(body)shadow(player.x,player.z,yaw,['prone','crawl','dive'].includes(stance));
    shadows.instanceMatrix.needsUpdate=true;
    while(flashes.length&&t-flashes[0].t>1.15)flashes.shift();
    for(const p of plumes)if(p.life>0){
      let glow=0;
      for(const f of flashes){
        const d=p.sp.position;
        glow=Math.max(glow,(1-Math.hypot(d.x-f.x,d.z-f.z)/16)*Math.exp(-4*(t-f.t)));
      }
      p.sp.material.color.setHex(0x9d8d70).lerp(warm,clamp(glow,0,1));
    }
    for(const f of fires){
      const age=t-f.start,k=reduced?1:1+.12*Math.sin(age*9)+.08*Math.sin(age*17);
      f.glow.scale.set(5*k,6*k,1);
      f.smoke.forEach((s,i)=>{
        const u=(age*.083+i/6)%1;
        s.position.set(f.origin.x+u*u*24,2+u*34,f.origin.z+u*5);
        s.scale.set(3+u*14,4+u*16,1);
        s.material.opacity=Math.min(1,age*.8)*(1-u)*.75;
        s.material.color.copy(drift).lerp(warm,Math.max(0,1-u*6));
      });
    }
  }
  return {hit,blast,update,craters,stats:()=>({fires:fires.length,craters:craters.length,shadows:shadows.count})};
}
