// Ground frame at the centre of a prone body. The rendered terrain is a triangle
// mesh, so sample across the length and width of the body to soften seams.
export function groundFrame(x, z, heading, ground) {
  const s = Math.sin(heading), c = Math.cos(heading);
  const grade = (dx, dz, r) => Math.atan(Math.max(-.5, Math.min(.5,
    (ground(x+dx*r,z+dz*r)-ground(x-dx*r,z-dz*r))/(2*r))));
  return { pitch: grade(s,c,.86), roll: grade(-c,s,.38) };
}

// Average two consecutive errors without shrinking the distribution of fire.
// Uniform random draws are mapped back through the triangular distribution's CDF.
export function burstOffset(previous, sample) {
  if (previous == null) return sample;
  const sum = previous + sample;
  return Math.sign(sum) * (1 - (2-Math.abs(sum))**2/4);
}

export function createBeachContact(T, scene, ground, water, low) {
  const temp = new T.Object3D(), color = new T.Color(), up = new T.Vector3(0,1,0);
  const velocity = new T.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function pool(geometry, material, capacity) {
    const mesh = new T.InstancedMesh(geometry,material,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false; mesh.count=0; mesh.visible=false;
    scene.add(mesh);
    return {mesh, slots:Array.from({length:capacity},()=>({life:0})),cursor:0};
  }
  const chips=pool(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial(),240);
  // Irregular edges and a soft centre so a series of overlapping marks
  // reads as disturbed sand rather than a row of hard circles.
  const texels=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const edge=Math.hypot(x-31.5,y-31.5)/32;
    const grain=.55+.45*Math.random();
    texels.set([255,255,255,255*grain*Math.max(0,Math.min(1,(1-edge)*2.7))],(y*64+x)*4);
  }
  const imprint=new T.DataTexture(texels,64,64);
  imprint.magFilter=imprint.minFilter=T.LinearFilter;imprint.needsUpdate=true;
  const marks=pool(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:imprint,transparent:true,opacity:.35,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),320);
  function take(p) { return p.slots[p.cursor++ % (low()?p.slots.length/2:p.slots.length)]; }
  const lens=document.createElement('canvas');
  lens.width=768; lens.height=432; lens.setAttribute('aria-hidden','true');
  lens.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0';
  document.getElementById('hud').prepend(lens);
  const ctx=lens.getContext('2d');
  let lensLife=0, lensMax=1, contacts=new WeakMap();
  function splash(wet, strength) {
    if (reduced.matches || !ctx || strength<.12 || lensLife>.45) return;
    ctx.clearRect(0,0,768,432);
    for(let i=0;i<12+strength*26;i++){
      const a=Math.random()*Math.PI*2,r=.36+Math.random()*.8;
      const x=384+375*r*Math.cos(a),y=216+213*r*Math.sin(a),size=2+Math.random()**3*17;
      const g=ctx.createRadialGradient(x,y,0,x,y,size);
      g.addColorStop(0,wet?'#d7eeff12':'#57402eaa');
      g.addColorStop(.65,wet?'#38566a55':'#80604770');
      g.addColorStop(.8,wet?'#eafcff88':'#92765944');
      g.addColorStop(1,'#66524400');
      ctx.fillStyle=g; ctx.fillRect(x-size,y-size,size*2,size*2);
    }
    lensLife=lensMax=.32+.8*strength;
  }
  function strike(x,y,z,type,dist,dx=0,dz=0) {
    if(dist>(low()?24:46))return;
    const steel=type==='steel'||type==='stake',wet=type==='water',dive=type==='dive';
    const speed=steel?9:wet?3:dive?3.5:2;
    const count=(low()?4:8)*(dive?3:1);
    for(let i=0;i<count;i++){
      const p=take(chips),a=Math.random()*Math.PI*2,v=speed*(.25+Math.random()*.75);
      p.x=x;p.z=z;p.y=y;
      p.dx=Math.cos(a)*v+dx*speed*.45;p.dz=Math.sin(a)*v+dz*speed*.45;
      p.dy=(steel?7:wet?6:dive?2:3.8)*(.25+Math.random()*.75);
      p.life=p.start=steel?.11+Math.random()*.13:Math.min(.85,p.dy*.2);
      p.size=steel?.012:wet?.024:.018+Math.random()*.023;
      p.stretch=steel?7:wet?2.7:1.4;
      p.tint=steel?(i%2?0xffac36:0xfff5a0):wet?(i%2?0xe1f5ff:0x94bac9):type==='wood'?0x77553c:i%2?0xb99e77:0x806c52;
    }
    if(dist<1.65 && !dive && (type==='sand'||wet))splash(wet,.7*(1-dist/1.65));
  }
  function stamp(x,z,yaw,w,l) {
    const y=ground(x,z);
    if((z>=35&&y<water-.025) || z<-189)return;
    const m=take(marks),f=groundFrame(x,z,yaw,ground);
    Object.assign(m,{x,z,y:y+.012,yaw,w,l,...f,tint:y<water+.45?0x3e3833:0x655139});
    m.life=y<water+.45?16:8;
  }
  function track(actor,x,z,flat,dive=false) {
    const last=contacts.get(actor);
    if(!last||last.flat!==flat||Math.hypot(x-last.x,z-last.z)>2){
      contacts.set(actor,{x,z,flat,side:1});
      if(!dive)return;
    }
    const p=contacts.get(actor),dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz);
    if(!dive&&len<(flat?.21:.71))return;
    const yaw=Math.atan2(-dx,-dz),s=Math.sin(yaw),c=Math.cos(yaw);
    p.x=x;p.z=z;p.side*=-1;
    if(dive) {
      const gy=ground(x,z),wet=z>=35&&gy<water;
      strike(x,(wet?water:gy)+.04,z,wet?'water':'dive',0,-s,-c);
      stamp(x,z,yaw,.25,.57);
    } else if(flat) {
      stamp(x,z,yaw,.21,.32);
      stamp(x+c*p.side*.35-s*.46,z-s*p.side*.35-c*.46,yaw,.065,.14);
    } else {
      const bx=x+c*p.side*.105,bz=z-s*p.side*.105;
      stamp(bx-s*.06,bz-c*.06,yaw,.056,.098);
      stamp(bx+s*.075,bz+c*.075,yaw,.045,.05);
    }
  }
  function update(dt) {
    if(lensLife>0){
      lensLife=Math.max(0,lensLife-dt);
      lens.style.opacity=String(.8*(lensLife/lensMax)**2);
    }
    for(const p of [chips,marks]){
      const mesh=p.mesh;let n=0;
      for(const a of p.slots){
        if(a.life<=0||(a.life-=dt)<=0)continue;
        if(p===chips){
          a.dy-=dt*10;a.x+=a.dx*dt;a.y+=a.dy*dt;a.z+=a.dz*dt;
          temp.quaternion.setFromUnitVectors(up,velocity.set(a.dx,a.dy,a.dz).normalize());
          const r=a.size*Math.min(1,2*a.life/a.start);
          temp.scale.set(r,r*a.stretch,r);
        }else{
          const fade=Math.min(1,a.life*.5);
          temp.rotation.set(a.pitch,a.yaw,a.roll,'YXZ');
          temp.scale.set(a.w*fade,1,a.l*fade);
        }
        temp.position.set(a.x,a.y,a.z);temp.updateMatrix();
        mesh.setMatrixAt(n,temp.matrix);mesh.setColorAt(n++,color.setHex(a.tint));
      }
      mesh.visible=!!n;mesh.count=n;
      if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true}
    }
  }
  function clearTracks(x,z,radius){
    for(const a of marks.slots)if(a.life>0&&Math.hypot(a.x-x,a.z-z)<radius)a.life=0;
  }
  function reset(){
    for(const p of [chips,marks]){for(const a of p.slots)a.life=0;p.mesh.count=0;p.mesh.visible=false}
    contacts=new WeakMap();lensLife=0;lens.style.opacity='0';
  }
  return {track,strike,splash,update,reset,forget:s=>contacts.delete(s),
    clearTracks,stats:()=>({particles:chips.mesh.count,marks:marks.mesh.count,lens:lensLife})};
}
