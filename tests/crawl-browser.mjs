// Real controls and rendered frames. Stage on dry sand beside generated cover, not synthetic props.
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out=process.env.OUTPUT || '/tmp/crawl';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
try {
 const touch=process.env.SCREEN==='touch';
 const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:720},isMobile:touch,hasTouch:touch,deviceScaleFactor:.65});
 page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 await checkout(page);
 await page.addInitScript(()=>{localStorage.setItem('omahaMute','true');localStorage.setItem('omahaQuality','low')});
 await page.goto('http://checkout.test/');
 await page.waitForFunction(()=>window.__omaha?.modelInfo.loaded);
 await page.evaluate(()=>__omaha.instantDropIn());
 const step=n=>page.evaluate(n=>__omaha.step(n,1/30),n);
 await step(315);
 const cover=await page.evaluate(()=>{
   const o=__omaha,p=o.player;
   for(const b of o.props.filter(b=>['log','timber'].includes(b.type)&&b.z>-178&&Math.abs(b.x)<400&&b.halfL>.6&&Math.abs(Math.sin(b.rot))*b.halfL<.85).sort((a,b)=>(b.h+.06*b.halfD)-(a.h+.06*a.halfD))){
     p.x=b.x;p.z=b.z+1.05;
     const r=o.coverReading();if(!r.lowHint||r.protection>.1)continue;
     o.cam.x=p.x;o.cam.z=p.z;o.aimAt(p.x,o.cam.y-2,p.z-8);return b;
   }
 });
 console.log(cover);assert(cover);
 if(touch){
   const cdp=await page.context().newCDPSession(page);
   const low=page.locator('#mobCrouch'),box=await low.boundingBox();
   const check=async mode=>{await step(3);assert.equal(await page.evaluate(()=>__omaha.arc.stance.mode),mode)};
   await low.tap();await check('crouch');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
   await step(14);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await check('prone');assert.equal(await low.textContent(),'PRONE');
   await page.locator('#mobSprint').tap();await check('stand');
   await page.screenshot({path:`${out}/touch.png`});
 }else{
 async function capture(mode){
   const state=await page.evaluate(()=>({mode:__omaha.arc.stance.mode,cover:__omaha.coverReading(),hud:document.querySelector('#coverdetail').textContent}));
   console.log(state);assert.equal(state.mode,mode);
   assert(state.hud.includes(Math.round(state.cover.protection*100)+'%'));
   await page.screenshot({path:`${out}/${mode}.png`});return state.cover.protection;
 }
 await step(35);assert(await capture('stand')<.15);
 await page.keyboard.press('c');await step(15);assert(await capture('crouch')<.25);
 await page.keyboard.press('z');await step(22);assert(await capture('prone')>.65);
 await page.keyboard.down('w');await step(4);assert(await capture('crawl')>.55);
 await page.keyboard.up('w');await step(5);
 await page.keyboard.press('q');await step(20);assert(await page.evaluate(()=>__omaha.arc.stance.eye>.76));
 await page.keyboard.press('q');await page.keyboard.press('t');await step(12);
 assert.equal(await page.evaluate(()=>__omaha.thirdPerson.body.act),'Crawl');
 assert.equal(await page.evaluate(()=>__omaha.thirdPerson.body.acts.Crawl.getClip().userData.source),'baked-crawl');
 await page.screenshot({path:`${out}/third.png`});
 await page.keyboard.press('Shift');await step(3);assert.equal(await page.evaluate(()=>__omaha.arc.stance.mode),'stand');
 await page.keyboard.down('c');await step(14);await page.keyboard.up('c');assert.equal(await page.evaluate(()=>__omaha.arc.stance.mode),'prone');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
