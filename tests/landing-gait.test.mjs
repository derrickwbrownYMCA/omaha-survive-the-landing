import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createCrowdRig} from '../crowd-rig.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
test('support boot stays fixed across speeds and a pause, including on sloped sand',()=>{
 const rig=createCrowdRig(THREE,mergeGeometries,new THREE.Scene(),1),s={seed:0,x:0,z:0,heading:0,state:'running',speed:3};
 const floor=(x,z)=>.1*z,m=new THREE.Matrix4();let t=0;
 function foot(){rig.pose(0,s,t,floor);rig.boots.getMatrixAt(0,m);return new THREE.Vector3().setFromMatrixPosition(m)}
 const planted=foot();for(const v of [1,3,0,4,2,1]){t+=.04;s.z-=v*.04;assert.ok(foot().distanceTo(planted)<1e-6)}
});
test('skinned walk-to-jog transition preserves the supporting leg through the crossfade',()=>{
 const setAct=new Function(section('const contactPhase=', 'const GAIT=')+';return setAct')();
 const mixer=new THREE.AnimationMixer(new THREE.Group()),act=(n,d)=>mixer.clipAction(new THREE.AnimationClip(n,d,[]));
 const s={acts:{Walk:act('Walk',1.333),Jog:act('Jog',.933)},act:'Walk',arm:''};s.acts.Walk.play().time=.20*1.333;
 setAct(s,'Jog');assert.ok(Math.abs(s.acts.Jog.time/.933-.15)<1e-8);assert.ok(s.acts.Walk.isRunning()&&s.acts.Jog.isRunning());
});
test('nearby soldiers match clip speed to actual world speed and retain their gait around thresholds',()=>{
 const pick=new Function('rzFlag','clamp','waterDepth',section('const TERRAIN_GAIT=', '// ----- 4.')+';return TERRAIN_GAIT.pick.bind(TERRAIN_GAIT)')(()=>true,THREE.MathUtils.clamp,()=>0);
 for(const gait of ['Walk','Jog']){const [name,rate]=pick({hs:1.02,z:0,act:gait},{},2.08);assert.equal(name,gait);assert.ok(Math.abs(rate*(gait==='Walk'?1.1:5.9)*.95*1.02-2.08)<1e-8)}
});

test('inland feet share a phase through starts, pace changes and stops', async () => {
  const {createStride} = await import('../campaign/stride.mjs');
  const mixer = new THREE.AnimationMixer(new THREE.Group());
  const action = (name, seconds) => mixer.clipAction(new THREE.AnimationClip(name, seconds, [])).play();
  const idle = action('Idle', 2.5), walk = action('Walk', 4/3), jog = action('Jog', 14/15);
  const step = createStride(idle, walk, jog, 1);
  for (const speed of [1.1, 3.35, 5.2, 3.35, 0]) {
    const before = walk.time;
    for (let i=0; i<30; i++) {
      step(1/30, speed, speed>4);
      mixer.update(1/30);
      const walkPhase = walk.time / walk.getClip().duration;
      const jogPhase = jog.time / jog.getClip().duration;
      assert.ok(Math.abs((walkPhase + .95) % 1 - jogPhase) < 1e-6);
      assert.ok(Math.abs(walk.weight + jog.weight + idle.weight - 1) < 1e-6);
      if (i===0 && !speed) assert.ok(idle.weight < 1, 'ease into idle');
    }
    if (!speed) assert.equal(walk.time,before,'feet stop advancing when stationary');
    if (speed===1.1) assert.ok(Math.abs(walk.time - 1) < 1e-6);
  }
  assert.ok(idle.weight > .999);
});
