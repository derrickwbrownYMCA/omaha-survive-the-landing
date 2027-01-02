import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import {createSpray,gateTip} from '../opening/spray.mjs';
import {landing,exitZ} from '../opening/landing.mjs';

function surf() {
  const scene=new T.Scene();
  const spray=createSpray(T,scene,new T.Texture(),()=>.075,()=>-.22);
  return {scene,spray,wakes:scene.getObjectByName('Boot wakes'),fans:scene.getObjectByName('Spray and sand')};
}

test('the ramp makes one bow wave as the gate enters the water, before control',()=>{
  const {spray,wakes}=surf();
  let events=0,previous=0;
  for(let t=landing.lowerAt;t<landing.leaveAt;t+=1/30){
    spray.update(t,'boat');
    if(wakes.count>previous){
      events++;
      assert.ok(gateTip(t).y<=.11);
      assert.ok(gateTip(t).z>exitZ);
    }
    previous=wakes.count;
  }
  assert.equal(events,1);
});

test('a planted foot leaves an expanding wake, staying still creates no more',()=>{
  const {spray,wakes}=surf(),player={x:0,z:exitZ};
  const action={time:.08,getClip:()=>({duration:1})}, body={act:'Jog',acts:{Jog:action}};
  const tick=t=>spray.update(t,'beach',[],player,body,false);
  tick(15);assert.equal(wakes.count,1);
  const size=wakes.instanceMatrix.array[0];
  player.z-=.4;tick(15.1);
  assert.equal(wakes.count,1);
  assert.ok(wakes.instanceMatrix.array[0]>size);
  action.time=.52;tick(15.23);assert.equal(wakes.count,2);
  tick(16.4);assert.equal(wakes.count,0);
  player.z=34;tick(16.5);assert.equal(wakes.count,0);
});

test('tracer hits and shell fountains have bounded pools and clear on restart',()=>{
  const {scene,spray,wakes,fans}=surf();
  spray.update(8,'boat');
  spray.strike(5,12,false);spray.update(8.02,'boat');
  assert.equal(wakes.count,0);assert.ok(fans.count>0);
  for(let i=0;i<500;i++)spray.strike(i,.5,true,true);
  spray.update(8.04,'boat');
  assert.equal(scene.children.length,2);
  for(const mesh of [wakes,fans]){
    assert.equal(mesh.count,mesh.instanceMatrix.count);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  spray.reset();
  assert.equal(wakes.count+fans.count,0);
});

test('six local foreshore material maps fit a 600 KiB transfer budget',()=>{
  let bytes=0;
  for(const m of ['tide','shingle','sand'])for(const suffix of ['','-normal']){
    const b=readFileSync(new URL('../assets/normandy/'+m+suffix+'.webp',import.meta.url));
    assert.equal(b.toString('ascii',8,12),'WEBP');
    bytes+=b.length;
  }
  assert.ok(bytes<600*1024);
});
