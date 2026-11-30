// Reproducible art review of a live landing NPC. Local runs fulfill unchanged static
// responses from the supplied checkout; GAME_URL runs the same checks on Pages.
import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import assert from 'node:assert/strict';
const [subject='.',output='tests/output/study',layout='desktop',mode='all']=process.argv.slice(2),touch=layout==='touch';
const base=process.env.GAME_URL||'https://landing.test/',types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.glb':'model/gltf-binary','.ogg':'audio/ogg','.wav':'audio/wav','.mp3':'audio/mpeg','.flac':'audio/flac'};
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
try{
const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:960,height:540},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);
if(!process.env.GAME_URL)await page.route('**/*',async route=>{const u=new URL(route.request().url()),cdn='https://cdn.jsdelivr.net/npm/three@0.165.0/';
 const path=u.href.startsWith(cdn)?join(import.meta.dirname,'node_modules/three',u.href.slice(cdn.length)):u.origin===new URL(base).origin?join(resolve(subject),u.pathname==='/'?'index.html':u.pathname):null;
 if(!path)return route.abort();try{await route.fulfill({body:await readFile(path),contentType:types[extname(path)],headers:{'Access-Control-Allow-Origin':'*'}})}catch{await route.fulfill({status:404,body:''})}});
await page.addInitScript(()=>{localStorage.setItem('omahaMute','true');localStorage.setItem('omahaQuality','low');let seed=3917;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
await page.goto(base);await page.waitForFunction(()=>window.__omaha?.modelInfo?.loaded||window.__omaha?.modelInfo?.error);assert.equal(await page.evaluate(()=>__omaha.modelInfo.error),null);
await page.locator('#start')[touch?'tap':'click']();await page.waitForFunction(()=>__omaha.soldiers.find(s=>s.ensembleRole==='net')?.hi);
const save=async(name,png)=>writeFile(join(output,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
const views=await page.evaluate(async()=>{const T=await import('three'),o=__omaha;o.cine.seek(9.95);const s=o.soldiers.find(s=>s.ensembleRole==='net'),parent=s.g.parent,scene=new T.Scene(),cam=new T.OrthographicCamera(-.69,.69,1.06,-1.06,.01,20);
 const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(420,644);scene.background=new T.Color(0xb4ada0);scene.add(new T.HemisphereLight(0xfff3dd,0xc3bdac,1.8));const sun=new T.DirectionalLight(0xfffaf0,2.4);sun.position.set(3,5,4);scene.add(sun);
 scene.add(s.g);s.g.updateMatrixWorld(true);const origin=s.g.position.clone();origin.y+=.9*s.hs;let out=[];
 try{for(const a of [Math.PI,Math.PI*.5,0]){cam.position.set(Math.sin(a)*4,.05,Math.cos(a)*4).applyAxisAngle(new T.Vector3(0,1,0),s.g.rotation.y).add(origin);cam.lookAt(origin);sun.position.set(2.4,3.8,4).applyAxisAngle(new T.Vector3(0,1,0),a+s.g.rotation.y).add(origin);sun.target.position.copy(origin);sun.target.updateMatrixWorld();r.render(scene,cam);out.push(r.domElement.toDataURL())}}
 finally{parent.add(s.g);r.dispose();r.forceContextLoss()}return out});for(let i=0;i<3;i++)await save(['front','side','rear'][i],views[i]);
if(touch)await page.locator('#cineSkip').tap();else await page.keyboard.press('Space');await page.evaluate(()=>__omaha.step(Math.ceil((18.1-__omaha.time)*30),1/30));assert.equal(await page.evaluate(()=>__omaha.phase),'beach');
const perf=await page.evaluate(()=>new Promise(done=>{const deltas=[];let t;function next(n){if(t)deltas.push(n-t);t=n;if(deltas.length<12)return requestAnimationFrame(next);done({ms:deltas,render:__omaha.renderInfo,model:__omaha.modelInfo.tris,phase:__omaha.phase})}requestAnimationFrame(next)}));
await page.screenshot({path:join(output,'landing.png')});
if(mode==='motion'){
 const result=await page.evaluate(async()=>{const T=await import('three'),o=__omaha,s=o.soldiers.find(s=>s.ensembleRole==='net');if(!s?.model||s.down||s.wounded)throw Error('Net-helmet cast member unavailable');
 // Stage only the tracking shot: same cast role and travel speed, normal gameplay mover/mixer, dry lane clear for the full take.
 let lane;for(let x=210;x<395&&!lane;x+=4){if([-40,-46,-52,-58].every(z=>!o.nearestObstacle(x,z,13)&&o.soldiers.every(n=>n===s||Math.hypot(n.x-x,n.z-z)>14)))lane=x}if(!lane)throw Error('No clear sand lane');
 Object.assign(s,{boat:false,script:false,x:lane,px:lane,z:-40,pz:-40,speed:2.7,heading:0,aiState:'advance',aiUntil:o.time+8,low:false});s.rz.st='';o.player.x=s.x+2.35;o.player.z=s.z-1.2;let scene=s.g;while(scene.parent)scene=scene.parent;
 const old=scene.onBeforeRender,after=scene.onAfterRender,images=[],acts=[],trace=[],v=new T.Vector3(),eye=v.clone(),q=new T.Quaternion();let frame;
 scene.onBeforeRender=function(r,sc,c,...rest){old.call(this,r,sc,c,...rest);eye.copy(c.position);q.copy(c.quaternion);v.copy(s.g.position);v.y+=.85;c.position.copy(v);c.position.x+=2.35;c.position.z-=1.20;c.position.y+=.12;c.lookAt(v);c.updateMatrixWorld()};
 scene.onAfterRender=function(r,sc,c,...rest){after.call(this,r,sc,c,...rest);frame=r.domElement.toDataURL('image/jpeg',.82);c.position.copy(eye);c.quaternion.copy(q);c.updateMatrixWorld()};
 try{for(let i=0;i<48;i++){o.step(2,1/30);if(!s.hi.visible)throw Error('Tracking shot selected distant LOD');images.push(frame);acts.push(s.act);trace.push([s.x,s.z])}}finally{scene.onBeforeRender=old;scene.onAfterRender=after}return {images,acts,trace,staging:{role:s.ensembleRole,seed:s.seed,laneX:lane,startZ:-40,speed:2.7}}});
 assert.ok(Math.hypot(result.trace.at(-1)[0]-result.trace[0][0],result.trace.at(-1)[1]-result.trace[0][1])>1,'subject moved at least one metre');await writeFile(join(output,'motion.json'),JSON.stringify({acts:result.acts,trace:result.trace,staging:result.staging}));await mkdir(join(output,'frames'),{recursive:true});for(const [i,img] of result.images.entries())await writeFile(join(output,'frames',String(i).padStart(3,'0')+'.jpg'),Buffer.from(img.split(',')[1],'base64'));console.log('Motion:',[...new Set(result.acts)],result.trace[0],result.trace.at(-1));}
await writeFile(join(output,'timing.json'),JSON.stringify({layout,...perf,errors},null,2));console.log(JSON.stringify({layout,...perf,errors}));assert.deepEqual(errors,[]);
}finally{await browser.close()}
