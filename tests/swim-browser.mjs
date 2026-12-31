// Deep water: men past chest depth swim at the surface; on the sand they still walk and crawl.
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out=process.env.OUTPUT || '/tmp/swim';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:.65});
 page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>{if(!/pointer lock/.test(e.message))errors.push(e.message)});
 await checkout(page);
 await page.addInitScript(()=>{localStorage.setItem('omahaMute','true');localStorage.setItem('omahaQuality','low')});
 await page.goto('http://checkout.test/');
 await page.waitForFunction(()=>window.__omaha?.modelInfo.loaded);
 await page.evaluate(()=>{
   window.passengers=__omaha.soldiers.filter(s=>s.boat);
   __omaha.instantDropIn();
 });
 const step=n=>page.evaluate(n=>__omaha.step(n,1/30),n);
 await step(120);
 // The normal landing now stays in the shallows. Exercise deep water
 // separately by moving background extras offshore, away from the craft.
 await page.evaluate(()=>{
   if(!window.passengers.some(s=>!s.boat)||window.passengers.some(s=>s.act==='Swim'))
     throw Error('Expected the boat team to wade ashore');
   const extras=__omaha.soldiers.filter(s=>!window.passengers.includes(s)&&s.alive&&!s.down&&!s.wounded&&!s.script&&s.model&&!s.rz?.st);
   extras.slice(0,6).forEach((s,i)=>Object.assign(s,{x:12+i*2,z:84,aiState:'advance',aiUntil:__omaha.time+3,heading:0}));
 });
 await step(17);
 // Back (hips) of a figure, relative to the still-water line.
 const hipsY=`(m=>{m.updateMatrixWorld(true);const o=m.getObjectByName('DEF-hips');return o.getWorldPosition(o.position.clone()).y-.075})`;
 const ai=await page.evaluate(h=>{__omaha.step(1,1/30);const hy=eval(h);return __omaha.soldiers.filter(s=>s.alive&&!s.boat&&!s.down&&!s.wounded&&s.model&&s.act==='Swim'&&s.acts.Swim.getEffectiveWeight()>.95) // skip the ~0.25 s blend in from wading
   .map(s=>({d:__omaha.waterDepth(s.z,s.x),hips:hy(s.model)}))},hipsY);
 console.log('AI swimmers',ai.length);
 assert(ai.length>=4,'the offshore extras swim through deep water');
 for(const s of ai){assert(s.d>1.05,`swimming only in deep water (${s.d.toFixed(2)} m)`);assert(Math.abs(s.hips)<.3,`swimmer floats at the surface (hips ${s.hips.toFixed(2)} m)`)}
 const wading=await page.evaluate(()=>__omaha.soldiers.filter(s=>s.alive&&!s.boat&&s.model&&s.act==='Swim'&&__omaha.waterDepth(s.z,s.x)<1).length);
 assert.equal(wading,0,'no one swims in the shallows');

 await page.evaluate(()=>{const p=__omaha.player;p.x=0;p.z=86;p.stamina=100;__omaha.setYaw(0);__omaha.view('third')});
 await page.keyboard.down('w');await step(45);
 // Step and read in one call so the page's own render loop cannot redraw the body in between with no movement.
 const body=await page.evaluate(h=>{__omaha.step(1,1/30);const b=__omaha.thirdPerson.body;return{act:b.act,ts:b.acts.Swim.timeScale,hips:eval(h)(b.model),cam:__omaha.cam.y}},hipsY);
 console.log('player swimming',body);
 assert.equal(body.act,'Swim');assert(body.ts>=.6);assert(Math.abs(body.hips)<.3,'player floats at the surface');
 await page.screenshot({path:`${out}/third-swim.png`});
 await page.keyboard.up('w');await step(20);
 const tread=await page.evaluate(()=>{const b=__omaha.thirdPerson.body;return{act:b.act,ts:b.acts.Swim.timeScale}});
 assert.deepEqual(tread,{act:'Swim',ts:.35},'stopped in deep water: slow stroke, treading water');
 await page.keyboard.press('t');await step(3);
 assert(await page.evaluate(()=>__omaha.cam.y>.075),'first-person view rides above the surface');
 await page.screenshot({path:`${out}/first-swim.png`});
 // Back on the sand he walks again, and prone he crawls with the baked crawl.
 await page.evaluate(()=>{__omaha.player.z=20});await page.keyboard.press('t');
 await page.keyboard.down('w');await step(20);
 assert.notEqual(await page.evaluate(()=>__omaha.thirdPerson.body.act),'Swim','walks on the sand');
 await page.keyboard.up('w');await page.keyboard.press('z');await step(22);await page.keyboard.down('w');await step(8);
 assert.equal(await page.evaluate(()=>__omaha.thirdPerson.body.act),'Crawl','crawls on the sand');
 await page.keyboard.up('w');
 await page.screenshot({path:`${out}/sand-crawl.png`});
 assert.deepEqual(errors,[]);
 console.log('swim-browser ok');
}finally{await browser.close()}
