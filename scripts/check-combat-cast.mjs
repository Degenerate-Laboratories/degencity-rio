// Exercise the exact shipped cast on the court (WebGPU, the game's renderer) and in the destruction workshop.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.argv[2] ?? 'http://127.0.0.1:5173';
const output=process.env.RIO_CAPTURES ?? 'artifacts/combat-cast';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--mute-audio']});
const results=[];
try {
 for(const renderer of (process.env.RIO_WORKSHOP_ONLY ? [] : ['webgpu'])) for(const actor of (process.env.RIO_CAST ? [process.env.RIO_CAST] : ['lia','davi'])) {
  const context=await browser.newContext({viewport:{width:1280,height:720}}), page=await context.newPage();
  const errors=[], failed=[], outside=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.text()))errors.push(m.text()+" "+JSON.stringify(m.location()));});
  page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)outside.push(r.url());});
  await page.goto(`${base}/gyms/combat/?actor=${actor}&renderer=${renderer}`);
  await page.waitForFunction(()=>!!window.__gym,null,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__gym.opponent.castId),actor);
  await page.locator('#auto-reports').uncheck(); await page.locator('#play').click();
  await page.evaluate(()=>{
   document.exitPointerLock();const g=window.__gym;g.equip('sidearm');g.sim.mode='passive';g.reset(3);
   for(let i=0;i<3;i++)g.sim.opponentAt(i).t=999;
   g.watch([2,1.8,-6.6,4.6,1,-4.5]);
  });
  await page.waitForTimeout(600);
  await page.screenshot({path:`${output}/${renderer}-${actor}-whole.png`});
  // A real shot must produce a persistent mesh wound. Aim using the actual hit rig.
  await page.evaluate(()=>{
   const g=window.__gym;g.watch(null);g.place(4.6,1.5,0,0);g.aim(true);
  });
  await page.waitForTimeout(250);
  await page.evaluate(()=>{
   const g=window.__gym,p=g.sim.player.pos,o=g.sim.opp.pos;
   const dx=o.x-p.x,dz=o.z-p.z;g.rig.yaw=Math.atan2(-dx,-dz);g.rig.pitch=Math.atan2(o.y+1.42-(p.y+g.sim.eyeHeight),Math.hypot(dx,dz));
  });
  await page.waitForTimeout(200);await page.evaluate(()=>window.__gym.press('fire'));
  await page.waitForFunction(()=>window.__gym.opponent.destruction.wounds>0,null,{timeout:5000});
  assert.ok(await page.evaluate(()=>window.__gym.opponent.destruction.stats().wounds>0),'shot opens the rendered skin');
  // Deterministic joint fixtures cover every cut, independent opponents and post-defeat damage.
  const damage=await page.evaluate(async()=>{
   const g=window.__gym,sim=g.sim,enemy=sim.enemies[0];
   const at={x:enemy.state.pos.x,y:1.3,z:enemy.state.pos.z},dir={x:0,y:0,z:-1};
   for(const link of [4,3,6,5,8,7,10,9,2,1])sim.injure(enemy,link,220,dir,at);
   await new Promise(r=>setTimeout(r,1800));
   g.watch([2,2,-6.6,4.6,.4,-4.5]);
   let pieces=0;g.opponent.root.traverse(m=>{if(m.isSkinnedMesh&&m.name.includes(' cut '))pieces++;});
   return {interior:g.opponent.destruction.stats(),cuts:sim.bodyDamage().severed,rendered:[...g.opponent.destruction.severed],pieces,
    blood:g.opponent.destruction.bloodRemaining,otherWounds:g.opponents[1].destruction.wounds,kills:sim.stats.kills,
    finite:Array.from(sim.rigAt(0).current).every(Number.isFinite)};
  });
  assert.equal(damage.cuts.length,10);assert.equal(damage.rendered.length,10);assert.ok(damage.pieces>=8);
  assert.ok(damage.finite&&damage.blood<1);assert.ok(damage.interior.organs>=9 && damage.interior.lowestOrgan>0,"released organs collide with the floor");assert.equal(damage.kills,1);assert.equal(damage.otherWounds,0);
  await page.screenshot({path:`${output}/${renderer}-${actor}-cut.png`});
  await context.setOffline(true);
  await page.keyboard.press('Enter');await page.waitForTimeout(300);
  const reset=await page.evaluate(()=>({cuts:window.__gym.sim.bodyDamage().severed,wounds:window.__gym.opponent.destruction.wounds,blood:window.__gym.opponent.destruction.bloodRemaining}));
  assert.deepEqual(reset,{cuts:[],wounds:0,blood:1});
  await page.screenshot({path:`${output}/${renderer}-${actor}-reset.png`});
  assert.deepEqual(failed,[], 'failed asset requests');assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  results.push({renderer,actor,damage,reset});await context.close();console.log(`${renderer} ${actor}: damage and offline reset passed`);
 }
 for(const actor of (process.env.RIO_CAST ? [process.env.RIO_CAST] : ['lia','davi'])) {
  const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.text()))errors.push(m.text()+" "+JSON.stringify(m.location()));});
  await page.goto(`${base}/gyms/combat/workshop/?actor=${actor}`);
  await page.waitForFunction(()=>!!window.TS,null,{timeout:60000});
  assert.equal(await page.locator('#player-model').inputValue(),actor);
  await page.locator('#auto-reports').uncheck();await page.locator('#workshop-play').click();await page.waitForTimeout(500);
  await page.screenshot({path:`${output}/workshop-${actor}-whole.png`});
  await page.locator('#palette button[data-id="sidearm"]').click();
  const aim=await page.evaluate(()=>{
    const g=window.TS,p=g.camera.position.clone();g.ragdoll.frames.torso.getWorldPosition(p);p.project(g.camera);
    const rect=g.renderer.domElement.getBoundingClientRect();return {x:rect.x+(p.x+1)*rect.width/2,y:rect.y+(1-p.y)*rect.height/2};
  });
  await page.mouse.click(aim.x,aim.y);
  await page.waitForFunction(()=>window.TS.gore.stats().wounds>0,null,{timeout:5000}).catch(async error=>{
    console.log(errors);
    console.log(await page.evaluate(aim=>{const g=window.TS,e={clientX:aim.x,clientY:aim.y},ray=g.ray(e).ray;
      const hit=g.physics.raycast(ray.origin,ray.direction,100);
      return {aim,tool:g.tool?.id,last:g.tool?.last,time:g.time,gore:g.settings.gore,element:document.elementFromPoint(aim.x,aim.y)?.id,
        hit:hit&&{tag:hit.tag,point:hit.point,normal:hit.normal},lastContact:g.tool?.lastContact,lastHit:g.gore.lastHit};},aim));
    throw error;
  });
  await page.locator('#reset').click();
  const result=await page.evaluate(async()=>{
   const g=window.TS,r=g.ragdoll;
   const cuts=[],caps={};for(const key of ['foreL','armL','foreR','armR','shinL','legL','shinR','legR','head','torso']) {
    if(r.sever(key)){g.gore.makeStump(key);cuts.push(key);caps[key]=r.sections.show(key).length;}
   }
   await new Promise(resolve=>setTimeout(resolve,600));
   const stats=g.gore.stats();return {cuts,caps,sections:stats.sections,bleeders:stats.bleeders,reserve:g.gore.circulation.reserve};
  });
  assert.equal(result.cuts.length,10);assert.equal(result.sections,10,JSON.stringify(result.caps));assert.ok(Object.values(result.caps).every(count=>count===2),JSON.stringify(result.caps));assert.ok(result.reserve<1);
  await page.screenshot({path:`${output}/workshop-${actor}-cut.png`});
  await page.locator('#reset').click();
  const reset=await page.evaluate(()=>({severed:[...window.TS.ragdoll.segs.keys()].filter(k=>window.TS.ragdoll.isSevered(k)),reserve:window.TS.gore.circulation.reserve,sections:window.TS.gore.stats().sections}));
  assert.deepEqual(reset,{severed:[],reserve:1,sections:0});assert.deepEqual(errors,[]);
  results.push({workshop:actor,...result,reset});await page.close();console.log(`workshop ${actor}: cuts, circulation and reset passed`);
 }
 await writeFile(`${output}/results.json`,JSON.stringify(results,null,2)+'\n');
} finally {await browser.close();}
