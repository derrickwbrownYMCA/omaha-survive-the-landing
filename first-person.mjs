// Camera-space poses. Durations come from the weapon's existing reload timer.
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)};
export function reloadPose(key,u){
  const clip=key==='garand';
  const raise=smooth(0,.22,u)*(1-smooth(.82,1,u));
  const out=clip?0:smooth(.17,.42,u);
  const seat=smooth(.49,.74,u);
  const hand=smooth(.02,.18,u)*(1-smooth(.76,.98,u));
  return {raise,hand,clip,seat,travel:clip?1-seat:out*(1-seat),
    visible:clip?u>.22&&u<.76:true,catch:smooth(.73,.79,u)*(1-smooth(.79,.88,u))};
}

export function createHands(T,merge,root){
  const arms=new T.Group();arms.matrixAutoUpdate=false;root.add(arms);
  const v=(...a)=>new T.Vector3(...a);
  const skin=0xb67954,shade=0x8a553c;
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  function hand(side,open){
    const parts=[];
    function oval(x,y,z,w,h,d,rot,color=skin,tilt=0){
      const geo=new T.SphereGeometry(1,10,7);
      geo.scale(w,h,d);geo.rotateX(tilt);geo.rotateZ(rot*side);geo.translate(x*side,y,z);
      const c=new T.Color(color),values=new Float32Array(geo.attributes.position.count*3);
      for(let i=0;i<values.length;i+=3)c.toArray(values,i);
      geo.setAttribute('color',new T.BufferAttribute(values,3));parts.push(geo);
    }
    oval(0,0,-.037,.043,.024,.063,.08);
    oval(0,-.002,.014,.037,.027,.036,0,shade);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.019,length=[.071,.079,.072,.056][i];
      if(open){
        oval(x,-.006,-.088,.010,.011,.032,0,skin,-.13);
        oval(x*1.14,-.013,-.095-length*.43,.009,.009,length*.42,0,skin,-.06);
      }else{
        oval(x,.014,-.082,.011,.028,.014,0,skin,-.26);
        oval(x,.037,-.071,.010,.013,.024,0,skin,.26);
      }
    }
    oval(-.039,.008,-.033,.017,.015,.039,-.26,skin,.62);
    oval(-.048,.028,-.058,.013,.012,.026,.27,skin,.38);
    const m=new T.Mesh(merge(parts,false),material);arms.add(m);return m;
  }
  function arm(side){
    const sleeve=new T.Mesh(new T.CylinderGeometry(.047,.077,1,12),
      new T.MeshStandardMaterial({color:0x625f46,roughness:.96}));
    const cuff=new T.Mesh(new T.CylinderGeometry(.048,.051,.056,12),
      new T.MeshStandardMaterial({color:0x4a4937,roughness:.92}));
    const fist=hand(side,false),palm=hand(side,true);
    arms.add(sleeve,cuff);
    const up=v(0,1,0),dir=v(),elbow=v(),target=v();
    return (wrist,roll,open,reach)=>{
      const m=open?palm:fist;
      palm.visible=open;fist.visible=!open;
      m.position.copy(wrist);m.rotation.set(open?-.04:.2,side*.11,roll,'YXZ');
      // The elbow follows the reaching arm out of the lower edge of the view.
      elbow.set(side*(.29+.065*reach),-.41-.05*reach,-.09-.17*reach);
      target.copy(wrist);target.z+=.015;
      dir.subVectors(target,elbow);
      sleeve.scale.y=dir.length();sleeve.position.lerpVectors(elbow,target,.5);
      sleeve.quaternion.setFromUnitVectors(up,dir.normalize());
      cuff.quaternion.copy(sleeve.quaternion);
      cuff.position.copy(target).addScaledVector(dir,-.022);
    };
  }
  const left=arm(-1),right=arm(1),a=v(),b=v(),world=v(),offset=v();
  let crawl=0,breath=0,lagX=0,lagY=0,lastYaw,lastPitch;
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  return function update({dt,key,mesh,u,reloading,stance,phase,limbs,ads,stamina,suppression,yaw,pitch}){
    const pose=reloadPose(key,u),gun=mesh.userData;
    const rate=1-Math.exp(-dt*12);
    const down=stance==='crawl'||stance==='dive';
    crawl+=((down&&!reloading?1:0)-crawl)*rate;
    breath+=dt*(1.65+1.4*(1-stamina/100)+suppression*.01);
    const shake=(reduced?.2:1)*(1-.88*ads);
    const inertia=x=>Math.max(-.06,Math.min(.06,x));
    lagX+=(inertia(((lastYaw??yaw)-yaw)/Math.max(dt,.01)*.018)-lagX)*rate;
    lagY+=(inertia(((lastPitch??pitch)-pitch)/Math.max(dt,.01)*.018)-lagY)*rate;
    lastYaw=yaw;lastPitch=pitch;
    root.rotation.y+=lagX*shake;root.rotation.x+=lagY*shake;
    root.position.y+=Math.sin(breath)*.004*shake;
    root.position.x-=pose.raise*.13;
    root.position.y+=pose.raise*(pose.clip?.072:.096)-.014*pose.catch;
    root.rotation.z+=(pose.clip?.43:-.67)*pose.raise;
    root.rotation.y+=pose.raise*.18;
    root.position.z+=crawl*(.049-.115*limbs.armR);
    root.position.y+=crawl*(-.039+.041*limbs.liftR);
    root.rotation.z+=crawl*.65;root.rotation.y+=crawl*.22;
    const item=gun.feed,origin=gun.feedAt;
    item.visible=pose.clip?reloading&&pose.visible:true;
    item.position.copy(origin);
    if(pose.clip){
      item.position.x-=.22*(1-smooth(.21,.46,u));
      item.position.y+=.153*pose.travel-.04*pose.seat;
    }else{
      item.position.y-=.185*pose.travel;item.position.x-=.09*pose.travel;
    }
    gun.bolt.position.z=gun.boltRest+.06*(reloading?(pose.clip?1-smooth(.74,.84,u):pose.catch):0);
    // Both wrists share the weapon transform, including recoil. The supporting
    // hand releases the stock to take the magazine or brace on the ground.
    a.set(-.017,-.054,key==='bar'?-.24:-.185);
    b.set(.034,-.056,.112);
    if(reloading){
      offset.copy(item.position).add(world.set(pose.clip?-.066:-.045,pose.clip?-.009:-.028,.051));
      if(pose.clip)offset.y-=.22*(1-smooth(.18,.42,u));
      a.lerp(offset,pose.hand);
    }
    a.applyQuaternion(root.quaternion).add(root.position);
    b.applyQuaternion(root.quaternion).add(root.position);
    a.lerp(world.set(-.237+.028*Math.sin(phase*6.283),-.267+.055*limbs.liftL,-.36-.275*limbs.armL),crawl);
    // The arms are siblings of the weapon within the camera's viewmodel.
    root.updateMatrix();
    arms.matrix.copy(root.matrix).invert();arms.matrixWorldNeedsUpdate=true;
    left(a,-.35-.78*pose.hand+.35*crawl+root.rotation.z*(1-crawl),crawl>.42,limbs.armL*crawl);
    right(b,.85+root.rotation.z,false,limbs.armR*crawl);
  };
}
