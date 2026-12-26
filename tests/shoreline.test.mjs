import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createShoreline, damageWood, scoop} from '../shoreline.mjs';
import {createHands, reloadPose} from '../first-person.mjs';
import {muzzleCoverHit, rayCoverShield} from '../tactics.mjs';

const plane=()=>new T.PlaneGeometry(40,40,40,40).rotateX(-Math.PI/2);
function beach(props=[],craft=[]){
  const terrain=new T.Mesh(plane()),scene=new T.Scene();
  scene.fog=new T.FogExp2();
  const water={material:{uniforms:{uHaze:{value:new T.Color()},uSun:{value:new T.Vector3()}}}};
  const hits=[],cleared=[];
  const ground=(x,z)=>terrain.geometry.attributes.position.getY(41*(20+z)+20+x);
  const contact={strike:(...args)=>hits.push(args),clearTracks:(...args)=>cleared.push(args)};
  const shore=createShoreline(T,{terrain,scene,water,ground,props,craft,contact,
    refresh:geo=>geo.computeVertexNormals(),texture:()=>new T.Texture()});
  return {shore,hits,cleared,ground,scene};
}

test('shell holes are local, with a bounded floor and lip even after repeated bursts',()=>{
  const geo=plane(),p=geo.attributes.position,base=p.array.slice();
  const y=i=>p.getY(41*20+20+i);
  let patch;
  for(let i=0;i<12;i++)scoop(geo,base,0,0,6,(...args)=>{patch=args.slice(3)});
  assert.ok(Math.abs(y(0)+.68)<1e-5);
  assert.ok(y(6)>.17&&y(6)<=.211);
  assert.equal(y(10),base[(41*20+30)*3+1]);
  assert.deepEqual(patch,[12,28,12,28]);
  scoop(geo,base,20,20,7,geo=>geo.computeVertexNormals());
  assert.ok(geo.attributes.normal.array.every(Number.isFinite));
});

test('wood takes cumulative damage and metal stays intact',()=>{
  for(const type of ['timber','log']){
    const p={type};
    assert.equal(damageWood(p,6),false);
    assert.equal(damageWood(p,1),true);
    assert.equal(damageWood(p,1),false);
  }
  const steel={type:'steel'};
  assert.equal(damageWood(steel,80),false);
  assert.deepEqual(steel,{type:'steel'});
});

test('a destroyed crate stops intercepting rounds and sheds splinters only once',()=>{
  const crate={type:'crate',x:0,y:0,z:-2,mesh:new T.Mesh()},props=[crate];
  const {shore,hits}=beach(props);
  const shoot=()=>muzzleCoverHit(0,.4,0,0,0,-1,{props});
  const impact=shoot();
  assert.equal(impact.prop,crate);
  assert.ok(!Object.keys(impact).includes('prop'));
  for(let i=0;i<3;i++)shore.hit(shoot());
  assert.ok(crate.mesh.visible&&shoot());
  shore.hit(shoot());shore.hit(impact);
  assert.equal(crate.mesh.visible,false);
  assert.equal(shoot(),null);
  assert.equal(hits.length,3);
});

test('shell holes give low cover regardless of the visual effect pool',()=>{
  const {shore,ground,cleared}=beach();
  const r=shore.blast(0,0,3);
  shore.blast(0,0,5);
  assert.equal(shore.craters.length,1);
  assert.equal(shore.craters[0].cr,r);
  assert.equal(cleared.length,2);
  const shield=stance=>rayCoverShield({x:0,y:3,z:-100},{x:0,y:ground(0,0),z:0,stance},
    {craters:shore.craters,seawall:false,shingle:false});
  assert.ok(shield('prone')>.7);
  assert.ok(shield('prone')>shield('stand'));
});

test('a craft ignites once and offshore blasts leave sand and the draw unchanged',()=>{
  const boat=new T.Group();boat.position.set(0,0,47);
  const {shore,cleared}=beach([],[boat]);
  shore.blast(0,47,1);shore.blast(1,47,2);shore.blast(0,-183,3);
  assert.equal(boat.userData.burning,true);
  assert.equal(shore.stats().fires,1);
  assert.equal(shore.craters.length,0);
  assert.equal(cleared.length,0);
});

for(const key of ['garand','bar','carbine','thompson']){
  test(key+' reload seats the feed, returns the bolt and releases the support hand',()=>{
    const root=new T.Group(),mesh=new T.Group(),feed=new T.Group(),bolt=new T.Group();
    root.add(mesh);mesh.add(feed,bolt);
    const feedAt=new T.Vector3(0,key==='garand'?.035:-.07,-.05);
    Object.assign(mesh.userData,{feed,feedAt,bolt,boltRest:-.049});
    const hands=createHands(T,mergeGeometries,root);
    for(let i=0;i<=60;i++){
      const u=i/60,pose=reloadPose(key,u);
      root.rotation.set(0,0,0);root.position.set(.2,-.2,-.4);
      hands({dt:1/60,key,mesh,u,reloading:i<60,stance:'stand',phase:0,
        limbs:{armL:0,armR:0,liftL:0,liftR:0},ads:0,stamina:80,suppression:5,yaw:0,pitch:0});
      root.updateMatrixWorld(true);
      root.traverse(n=>assert.ok(n.matrixWorld.elements.every(Number.isFinite)));
      if(i===27){
        assert.ok(feed.visible);
        assert.ok(key==='garand'?feed.position.y>feedAt.y:feed.position.y<feedAt.y);
        assert.equal(pose.hand,1);
      }
      if(i===60){
        assert.equal(pose.hand,0);assert.equal(pose.raise,0);
        assert.equal(feed.visible,key!=='garand');
        if(feed.visible)assert.ok(feed.position.equals(feedAt));
        assert.equal(bolt.position.z,-.049);
      }
    }
  });
}
