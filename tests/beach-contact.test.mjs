import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bakeCrawlClip,CRAWL} from '../crawl-clip.mjs';
import {groundFrame,burstOffset,createBeachContact} from '../beach-contact.mjs';
import {obstacleShield} from '../tactics.mjs';
import {chooseCover,createFireTeam} from '../fire-team.mjs';

test('real GI rig loops without drift and plants alternate wrists, elbows and knees',async()=>{
  const data=readFileSync(new URL('../assets/models/gi.glb',import.meta.url));
  const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(data).buffer,'');
  // The GI geometry uses a reflected third axis for the grip.
  const grip=new T.Matrix4().makeRotationY(1.3).scale(new T.Vector3(1,1,-1));
  scene.userData.propGripFrame=grip.toArray();
  const clip=bakeCrawlClip(T,scene,animations.find(a=>a.name==='Swim_Fwd_Loop'));
  for(const t of clip.tracks){
    const n=t.getValueSize();
    for(let j=0;j<n;j++)assert.ok(Math.abs(t.values[j]-t.values[t.values.length-n+j])<1e-5,t.name);
  }
  const holder=new T.Group();holder.add(scene);
  holder.rotation.set(.22,Math.PI,0,'YXZ');holder.position.y=-.84;
  const mixer=new T.AnimationMixer(scene),action=mixer.clipAction(clip).play();
  const pos=name=>scene.getObjectByName('DEF-'+name).getWorldPosition(new T.Vector3());
  const anchor={};
  for(let k=0;k<48;k++){
    action.time=clip.duration*k/48;mixer.update(0);holder.updateMatrixWorld(true);
    const barrel=new T.Vector3(1,0,0).transformDirection(
      scene.getObjectByName('DEF-handR').matrixWorld.clone().multiply(grip));
    assert.ok(barrel.z<-.86&&Math.abs(barrel.y)<.1,'rifle should point forward and clear the sand');
    const side=k<24?'L':'R',hand=pos('hand'+side);
    hand.z-=CRAWL.TRAVEL_SPEED*action.time;
    anchor[side]??=hand;
    assert.ok(hand.distanceTo(anchor[side])<.02,'support wrist should not skate');
    for(const suffix of 'LR'){
      for(const n of ['forearm','shin','foot']){
        const y=pos(n+suffix).y;
        assert.ok(y>.02&&y<.12,n+' height '+y);
      }
    }
  }
});

test('prone frame follows uphill, downhill and cross slope',()=>{
  const plane=(x,z)=>.1*x-.19*z;
  const a=groundFrame(0,0,0,plane),b=groundFrame(0,0,Math.PI,plane);
  assert.ok(a.pitch<0&&a.roll<0);
  assert.ok(Math.abs(a.pitch+b.pitch)<1e-8&&Math.abs(a.roll+b.roll)<1e-8);
});

test('adjacent burst offsets retain spread and stay inside the beaten zone',()=>{
  let sum=0,squares=0;
  for(let i=0;i<100;i++)for(let j=0;j<100;j++){
    const v=burstOffset((i+.5)/50-1,(j+.5)/50-1);
    assert.ok(Math.abs(v)<=1);sum+=v;squares+=v*v;
  }
  assert.ok(Math.abs(sum)<1e-8&&Math.abs(squares/1e4-1/3)<.001);
});

test('effects stay bounded, expire, clear on reset and respect reduced motion',()=>{
  const oldDoc=globalThis.document,oldMatch=globalThis.matchMedia;
  try{
    globalThis.document={createElement:()=>({style:{},setAttribute(){},getContext:()=>({})}),getElementById:()=>({prepend(){}})};
    globalThis.matchMedia=()=>({matches:true});
    const scene=new T.Scene(),fx=createBeachContact(T,scene,(x,z)=>z>0?-1:.18,.075,()=>true);
    const actor={};fx.track(actor,0,43,false);fx.track(actor,0,42,false);fx.update(.01);
    assert.equal(fx.stats().marks,0);
    // A low shell hole inland is dry. A second blast erases the tracks.
    fx.track(actor,0,3,false);fx.track(actor,0,2,false);fx.update(.01);
    assert.equal(fx.stats().marks,2);
    fx.clearTracks(0,2,6);fx.update(.01);assert.equal(fx.stats().marks,0);
    for(let i=0;i<300;i++){
      fx.track(actor,0,-i*.25,true);
      fx.strike(0,1,0,['steel','water','sand','wood'][i%4],.3);
    }
    fx.update(.016);
    assert.deepEqual(fx.stats(),{particles:120,marks:160,lens:0});
    fx.update(1);assert.equal(fx.stats().particles,0);
    fx.update(16);assert.equal(fx.stats().marks,0);
    fx.track(actor,0,-75,true,true);fx.update(.01);assert.ok(fx.stats().particles);
    fx.reset();assert.deepEqual(fx.stats(),{particles:0,marks:0,lens:0});
  }finally{globalThis.document=oldDoc;globalThis.matchMedia=oldMatch}
});

const soldier=x=>({x,z:0,alive:true,heading:0,seed:0});
const gun={x:0,y:9,z:-150,state:'burst',onPlayer:true};
const steel={x:0,y:0,z:-6,h:2,r:1.3,type:'steel'};
test('cover planner prefers protection along incoming fire over a closer exposed obstacle',()=>{
  const low={...steel,x:1,h:.09,z:-2,type:'timber'};
  const goal=chooseCover(soldier(0),gun,[low,steel],()=>0,obstacleShield,new Set());
  assert.equal(goal.p,steel);assert.ok(goal.z>steel.z&&goal.protection>.8);
});

function fixture(){
  const team=createFireTeam(),members=[soldier(0),soldier(2),soldier(-1)],calls=[],shots=[];
  const tick=(now,overrides={})=>team.tick({members,now,guns:[gun],player:soldier(0),ground:()=>0,
    shield:obstacleShield,props:[steel],blinded:()=>false,call:key=>calls.push(key),
    fire:(s,g,helper)=>{shots.push({s,helper});return true},...overrides});
  return {team,members,calls,shots,tick};
}
test('covering fire alternates, saved allies return the favour only once, memory resets',()=>{
  const {team,members:[a,b,c],tick,shots}=fixture();
  tick(0);assert.ok(team.firing(a,0));assert.equal(b.aiState,'advance');
  tick(.5);assert.equal(shots.length,1);
  tick(5);assert.equal(shots[1].s,b);
  team.rescue(c,6);tick(10);assert.deepEqual(shots[2],{s:c,helper:true});
  tick(15);assert.equal(shots[3].helper,false);
  assert.equal(team.remembered(c),true);team.forget(c);assert.equal(team.remembered(c),false);
  team.rescue(b,16);team.reset();assert.equal(team.remembered(b),false);
});
test('nearby losses pin men, reload rallies them, smoke and scripted actors prevent fire',()=>{
  const {team,members:[a,b,c],tick,shots,calls}=fixture();
  team.loss(soldier(2),1);tick(1.1);assert.equal(a.aiState,'hold');assert.equal(shots.length,0);
  tick(1.5,{guns:[{...gun,state:'reload'}]});assert.ok(calls.includes('rally'));
  tick(3,{blinded:()=>true});assert.equal(shots.length,0);
  a.script=true;b.wounded=true;c.down=12;tick(6);assert.equal(shots.length,0);
});
