// A small local team works around the existing fall, rescue and engineer scripts.
// Make decisions in simulation time. A long render frame never queues extra shots.
export function chooseCover(s, gun, props, ground, shield, occupied) {
  let best=null,score=.13;
  for(const p of props){
    if(p.type==='bunker'||Math.abs(s.x-p.x)>18||Math.abs(s.z-p.z)>18)continue;
    const dx=p.x-gun.x,dz=p.z-gun.z,len=Math.hypot(dx,dz);
    if(len<1)continue;
    const offset=(p.r||1)+.54;
    const x=p.x+dx/len*offset,z=p.z+dz/len*offset;
    const d=Math.hypot(x-s.x,z-s.z);
    if(z<-183||z>s.z+5||d>18)continue;
    const target={x,z,y:ground(x,z),crouched:true};
    const protection=shield(gun,target,p);
    const value=protection-.022*d-(occupied.has(p)?.35:0)+.006*(s.z-z);
    if(value>score){best={x,z,p,protection};score=value}
  }
  return best;
}

export function createFireTeam(){
  let memory=new WeakMap(),losses=[],nextThink=0,nextShot=0,lastShooter=null,shots=0;
  function reset(){memory=new WeakMap();losses=[];nextThink=nextShot=shots=0;lastShooter=null}
  function forget(s){memory.delete(s);s.teamCoverUntil=0;if(lastShooter===s)lastShooter=null}
  function rescue(s,now){memory.set(s,{saved:now,owed:true})}
  function loss(s,now){
    losses.push({x:s.x,z:s.z,at:now});
    if(losses.length>24)losses.shift();
  }
  function tick({now,members,guns,player,props,ground,shield,blinded,fire,call,draw=false}){
    if(now<nextThink)return;
    nextThink=now+.25;
    losses=losses.filter(l=>now-l.at<5);
    const able=members.filter(s=>s.alive&&!s.down&&!s.wounded&&!s.script&&!s.boat&&!s.rz?.st&&
      !s.rz?.swim&&ground(s.x,s.z)>-.25);
    if(!able.length)return;
    let gun=null,score=-Infinity;
    for(const g of guns){
      if(!g||g.dead||g.on===false||g.silentUntil>now||Math.abs(g.x-player.x)>170)continue;
      const near=g.state==='burst'&&(g.onPlayer||Math.hypot(g.aimX-player.x,g.aimZ-player.z)<32);
      const rank=(near?300:0)-Math.hypot(g.x-player.x,g.z-player.z);
      if(rank>score){gun=g;score=rank}
    }
    if(!gun)return;
    const hot=gun.state==='burst'&&score>0&&!(gun.supp>0)&&!blinded(gun,player.x,player.z);
    const windowOpen=gun.state==='reload'||gun.supp>0||blinded(gun,player.x,player.z);
    const ready=[],occupied=new Set();
    for(const s of able){
      const m=memory.get(s)||{};memory.set(s,m);
      const fallen=losses.filter(l=>Math.hypot(l.x-s.x,l.z-s.z)<12);
      const last=fallen.at(-1);
      if(last&&last.at!==m.seen){
        m.seen=last.at;m.shakenUntil=now+(fallen.length>1?3.1:1.05)+((s.seed||0)%1);
      }
      if(m.shakenUntil>now){
        if(windowOpen || (m.saved!=null&&now-m.seen>1)){
          m.shakenUntil=0;call('rally',s);
        } else {
          if(!draw){s.aiState='hold';s.aiUntil=now+.4;s.waveUntil=0}
          continue;
        }
      }
      ready.push(s);
    }
    // A saved man returns the favour on a later burst. Otherwise rotate the
    // supporting rifle so the previous shooter can make the next bound.
    const helper=ready.find(s=>memory.get(s).owed&&now-memory.get(s).saved>=3);
    let shooter=null;
    if(hot&&now>=nextShot&&(ready.length>=2||helper)){
      const candidates=ready.filter(s=>!blinded(gun,s.x,s.z));
      shooter=candidates.includes(helper)?helper:candidates.find(s=>s!==lastShooter)||candidates[0];
      if(shooter&&fire(shooter,gun,shooter===helper)){
        const m=memory.get(shooter);m.firingUntil=now+.78;
        if(shooter===helper){m.owed=false;call('returnFire',shooter)}
        else call('covering',shooter);
        shots++;nextShot=now+4.8;lastShooter=shooter;
      }else shooter=null;
    }
    if(draw)return;
    for(const s of ready){
      const m=memory.get(s);
      if(m.firingUntil>now){
        s.aiState='hold';s.aiUntil=now+.35;s.waveUntil=0;
        s.face=Math.atan2(gun.x-s.x,s.z-gun.z);continue;
      }
      if(shooter||s.waveUntil>now&&now>=s.waveAt){
        if(shooter){s.waveAt=now;s.waveUntil=now+1.55}
        s.aiState='advance';s.heading=Math.max(-.4,Math.min(.4,s.heading*.6));s.aiUntil=s.waveUntil;
      }else if(hot&&!(s.waveUntil>now)){
        const goal=chooseCover(s,gun,props,ground,shield,occupied);
        if(goal){occupied.add(goal.p);s.aiState='cover';s.goalX=goal.x;s.goalZ=goal.z;s.teamCoverUntil=now+1.8}
        else s.aiState='hold';
        s.aiUntil=now+1.8;
      }
    }
  }
  return {tick,rescue,loss,reset,forget,remembered:s=>memory.get(s)?.saved!=null,
    firing:(s,now)=>memory.get(s)?.firingUntil>now,shots:()=>shots};
}
