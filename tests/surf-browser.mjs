// Exercise the actual ramp and beach without placing the player on shore.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { landing, exitZ } from '../opening/landing.mjs';

const { CHROMIUM, OUTPUT } = process.env;
if (OUTPUT) await mkdir(OUTPUT, {recursive:true});
const browser = await chromium.launch({
  executablePath: CHROMIUM || undefined,
  args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],
});
try {
  for (const touch of [false,true]) {
    const mode = touch ? 'touch' : 'desktop';
    const page = await browser.newPage({
      viewport: touch ? {width:844,height:390} : {width:1100,height:675},
      deviceScaleFactor:.75, isMobile:touch, hasTouch:touch,
    });
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{
      if(m.type()==='error'&&/shader|webgl/i.test(m.text())) errors.push(m.text());
    });
    page.setDefaultTimeout(120000);
    await checkout(page);
    await page.addInitScript(()=>{
      localStorage.setItem('omahaQuality','low');
      localStorage.setItem('omahaMute','true');
      // Same crowd and waves on repeat runs.
      let n = 73;
      Math.random = () => ((n = (Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    });
    await page.goto('http://checkout.test/');
    await page.waitForFunction(()=>window.__omaha?.modelInfo.loaded);
    if (touch) {
      await page.locator('#start').tap();
      await page.locator('#cineSkip').tap();
    } else {
      await page.locator('#setup > summary').click();
      await page.locator('[data-cam="third"]').click();
      await page.locator('#setup > summary').click();
      await page.locator('#instantDrop').click();
    }
    const start = await page.evaluate(()=>{
      const o=__omaha;
      window.boatParty=o.soldiers.filter(s=>s.boat);
      return {phase:o.phase,time:o.time};
    });
    assert.equal(start.phase,'boat');
    assert.ok(touch ? start.time<2 : start.time>=landing.lowerAt && start.time<landing.leaveAt);
    const cdp=await page.context().newCDPSession(page);
    if (touch) {
      const b=await page.locator('#joystick').boundingBox();
      const p={id:1,x:b.x+b.width/2,y:b.y+b.height/2};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,y:p.y-40}]});
    } else await page.keyboard.down('w');
    const entry = await page.evaluate(at=>{
      const o=__omaha;
      o.step(Math.ceil((at-o.time)*30)+1,1/30);
      const p=o.player;
      const squad=window.boatParty.filter(s=>!s.down&&!s.wounded);
      return {phase:o.phase,z:p.z,d:o.waterDepth(p.z,p.x),boat:o.boatZ,
        wakes:o.soldiers[0].g.parent.getObjectByName('Boot wakes').count,
        count:squad.length,clear:squad.every(s=>!s.boat&&s.z<p.z&&o.waterDepth(s.z,s.x)<.65),
        hint:document.querySelector('#objectiveText').textContent};
    },landing.leaveAt);
    console.log(mode,'entry',entry);
    assert.equal(entry.phase,'beach');
    assert.equal(entry.boat,landing.boatZ);
    assert.ok(entry.wakes>1,'boots disturb the water on the first step');
    assert.ok(entry.z<=exitZ && entry.z>exitZ-.5 && entry.d>.25 && entry.d<.65);
    assert.ok(entry.count>=12 && entry.clear,'boat team exits ahead in shallow water');
    assert.match(entry.hint,touch?/left stick/:/Hold W/);
    const sample = ticks=>page.evaluate(n=>{
      const o=__omaha;
      // Third-person speed uses the last individual render interval.
      if(n>1)o.step(n-1,1/30);
      o.step(1,1/30);
      const p=o.player,b=o.thirdPerson.body;
      return {t:o.time,z:p.z,y:o.cam.y,stamina:p.stamina,body:b?.act,health:p.health,
        swim:window.boatParty.some(s=>s.act==='Swim'||s.rz?.swim),
        submerged:+getComputedStyle(document.querySelector('#underwater')).opacity,
        hint:document.querySelector('#objectiveText').textContent};
    },ticks);
    const first = await sample(15);
    if (OUTPUT) await page.screenshot({path:join(OUTPUT,mode+'-wade.png')});
    const frames=[first];
    while(frames.at(-1).z>=landing.sandZ && frames.at(-1).t-landing.leaveAt<6) {
      frames.push(await sample(frames.at(-1).z>38?24:6));
    }
    if(touch) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    else await page.keyboard.up('w');
    const sand=frames.at(-1);
    console.log(mode,'reached',sand.z,'after',(sand.t-landing.leaveAt).toFixed(2),'seconds',sand.health,'health');
    assert.ok(sand.z<landing.sandZ && sand.t-landing.leaveAt<5);
    assert.match(sand.hint,/Cross the exposed sand/);
    for (const f of frames) {
      assert.ok(!f.swim && f.submerged===0 && f.y>.8 && f.stamina>95,JSON.stringify(f));
      if (!touch) assert.match(f.body,/^(Walk|Jog)$/);
    }
    if (OUTPUT) await page.screenshot({path:join(OUTPUT,mode+'-sand.png')});
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await browser.close()}
