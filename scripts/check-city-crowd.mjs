import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base=process.argv[2] || "http://127.0.0.1:5192/";
const backend=process.argv[3] || "webgpu";
const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--mute-audio"]});
const context=await browser.newContext({viewport:{width:1280,height:800}});
const page=await context.newPage();
const errors=[], failures=[], outside=new Set();
page.on("pageerror",e=>{errors.push(String(e));console.error(e.message);});
page.on("response",r=>{if(r.status()>=400)failures.push([r.status(),r.url()]);});
page.on("request",r=>{if(/^https?:/.test(r.url()) && new URL(r.url()).origin!==new URL(base).origin) outside.add(r.url());});
page.on("console",m=>{if(m.type()==="error" || m.text().includes("Street cast unavailable"))console.error(m.text().slice(0,350));});
const url=new URL(base);url.searchParams.set("freeroam","1");
if(backend==="webgl2")url.searchParams.set("renderer","webgl2");
async function play(){
  await page.getByRole("button",{name:"Play",exact:true}).click({timeout:60000});
  await page.locator("#hud").waitFor({timeout:120000});
  await page.waitForFunction(()=>window.__streetLife?.crowd.actors().length===10,null,{timeout:120000});
}
try {
  await page.goto(url.href,{waitUntil:"domcontentloaded"});await play();
  const info=await page.evaluate(()=>{
    const g=window.__gun,actors=window.__streetLife.crowd.actors();
    const cards=g.weapons();return {renderer:document.querySelector("#view").dataset.renderer,held:cards[g.held],slots:cards.length,locked:cards.filter(c=>c.locked).length,actors};
  });
  console.log("entry",JSON.stringify(info));
  assert.equal(info.renderer,backend==="webgl2"?"WebGL 2":"WebGPU");assert.equal(info.held.id,"unarmed");assert.equal(info.slots,33);assert.equal(info.locked,32);
  assert.equal(new Set(info.actors.map(a=>a.id)).size,10);
  assert(await page.evaluate(()=>window.__camera.getObjectByName("Léo · first-person arms")?.geometry.index.count>6000));
  await page.waitForFunction(before=>{
    const current=window.__streetLife.crowd.actors();
    return before.filter(a=>current.some(b=>b.id===a.id&&Math.hypot(b.x-a.x,b.z-a.z)>.3)).length===10;
  },info.actors,{timeout:60000});
  const frameMs=await page.evaluate(async()=>{
    const stamps=[];
    while(stamps.length<91)stamps.push(await new Promise(resolve=>requestAnimationFrame(resolve)));
    const gaps=stamps.slice(1).map((n,i)=>n-stamps[i]).sort((a,b)=>a-b);
    return {median:+gaps[45].toFixed(1),p95:+gaps[85].toFixed(1),frames:gaps.length};
  });
  // Weapons start locked: a number key does nothing until one is bought.
  await page.keyboard.press("5");assert.equal(await page.evaluate(()=>window.__gun.held),0);
  await page.evaluate(()=>{const g=window.__gun;g.grant("minigun");g.grant("heavy");g.equip(0);});
  await page.keyboard.press("5");assert.equal(await page.evaluate(()=>window.__gun.weapons()[window.__gun.held].id),"minigun");
  await page.keyboard.down("Tab");await page.keyboard.press("ArrowRight");await page.keyboard.up("Tab");
  assert.equal(await page.evaluate(()=>window.__gun.held),6);
  const result=await page.evaluate(()=>{
    const g=window.__gun;
    for(const c of g.weapons())if(c.id!=="unarmed")g.grant(c.id==="pistol"?"sidearm":c.id);
    const names=g.weapons().map((_,i)=>{g.equip(i);return g.weapons()[g.held].id;});
    g.equip(5);g.shoot();const left=g.ammo;g.equip(3);g.equip(5);
    return {distinct:new Set(names).size,left,saved:g.ammo};
  });
  assert.deepEqual(result,{distinct:33,left:95,saved:95});
  // Exercise the held trigger and reload through the normal canvas inputs.
  await page.keyboard.press("5");
  await page.locator("#view").click({position:{x:640,y:180}});
  await page.waitForFunction(()=>document.pointerLockElement===document.querySelector("#view"));
  await page.mouse.down();
  await page.waitForFunction(()=>window.__gun.ammo<=90);
  await page.mouse.up();
  await page.keyboard.press("r");
  await page.waitForFunction(()=>window.__gun.ammo>=96,null,{timeout:45000});
  await page.evaluate(()=>document.exitPointerLock());
  await page.keyboard.press("3");
  // Move the player to a street runner for an eye-height inspection of the actual city mesh.
  const review=await page.evaluate(()=>{
    const p=window.__streetLife.crowd.actors()[0], car=window.__raceCar.car;
    const ped=window.__raceCar.sim.street.peds.find(q=>q.state==="walk" && q.x===p.x && q.z===p.z);
    const dx=Math.sin(ped.heading),dz=-Math.cos(ped.heading);
    window.__controller.reset({x:p.x+dx*4,z:p.z+dz*4,yaw:Math.atan2(-dx,dz)}, {x:car.pos.x,z:car.pos.z,yaw:car.yaw});
    return p.id;
  });
  await page.waitForTimeout(350);await page.screenshot({path:"/private/tmp/rio-city-crowd-"+backend+".png"});
  const impacts=await page.evaluate(()=>{
    const g=window.__gun,c=window.__camera.position,street=window.__raceCar.sim.street;
    // One standing: the minigun burst above can leave the nearest flat on the ground, under the shot.
    const p=street.peds.filter(p=>p.state==="walk"&&p.mood!=="down").sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0];
    g.equip(3);const hits=[];
    for(let i=0;i<2;i++)hits.push(g.shoot({x:p.x,y:p.y+1.2,z:p.z}));
    return {hits,state:p.state,ammo:g.ammo};
  });
  console.log("city interaction",JSON.stringify({review,impacts}));
  assert(impacts.hits[0]?.startsWith("body"));assert.equal(impacts.state,"ragdoll");assert.equal(impacts.ammo,4);
  await page.waitForFunction(()=>window.__injuries.stats().some(s=>s.wounds && s.blood<1),null,{timeout:30000});
  // Restart keeps the weapons bought and the rounds left in them.
  await page.keyboard.press("m");await page.locator("#restart").click();
  assert.deepEqual(await page.evaluate(()=>[window.__gun.weapons()[window.__gun.held].id,window.__gun.ammo]),["pump",4]);
  await page.keyboard.press("m");await page.locator("#places [data-id=beach]").click();await page.locator("#arrive").click();
  await page.waitForFunction(()=>document.querySelector("#view").dataset.district==="copa" && window.__streetLife.crowd.actors().length===10,null,{timeout:90000});
  // Offline play comes from the service worker, which only a production build registers: a dev server skips this step.
  const offline=!await page.evaluate(()=>!!document.querySelector('script[src*="/@vite/client"]'));
  if(offline){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:120000});
    await context.setOffline(true);await page.reload({waitUntil:"domcontentloaded"});await play();
    assert.equal(await page.evaluate(()=>window.__gun.weapons()[window.__gun.held].id),"unarmed");
  } else console.log("offline skipped: dev server has no service worker");
  const story=new URL(url);story.searchParams.set("story","1.01");
  await page.goto(story.href,{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await page.waitForFunction(()=>window.__story?.scene==="1.01" && window.__raceVenues?.stats().cast.length===26,null,{timeout:120000});
  // Own the slot first, so only the campaign's disarm can keep the key from drawing it.
  await page.evaluate(()=>{const g=window.__gun;g.grant("minigun");g.equip(0);});
  await page.keyboard.press("5");
  assert.equal(await page.evaluate(()=>window.__gun.held),0);
  story.searchParams.set("story","1.03");
  await page.goto(story.href,{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await page.waitForFunction(()=>window.__castPeople && [...window.__castPeople].filter(p=>p.kind==="story passenger" && p.actor && p.visible).length===2,null,{timeout:120000});
  const passengers=await page.evaluate(()=>[...window.__castPeople].filter(p=>p.kind==="story passenger").map(p=>p.id).sort());
  assert.deepEqual(passengers,["leo","lia"]);
  await page.screenshot({path:"/private/tmp/rio-story-seats-"+backend+".png"});
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);assert.deepEqual([...outside],[]);
  console.log(JSON.stringify({backend,citySlots:33,frameMs,tenDistinctMovingRunners:true,review,impacts,restart:true,travel:true,offline,heldTriggerAndReload:true,campaignSpectators:26,passengers}));
} finally {await browser.close();}
