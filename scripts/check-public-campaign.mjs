// node scripts/check-public-campaign.mjs --local
// Or run node scripts/check-public-campaign.mjs --base https://degencity.ai
// Fresh Chrome context only. No save injection, external writes, snapshots or leaderboards.
import assert from "node:assert/strict";
import {mkdir,readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import {chromium} from "@playwright/test";

const {values:{local,base}}=parseArgs({options:{local:{type:"boolean"},base:{type:"string"}}});
assert(Boolean(local)!==Boolean(base),"Choose --local or --base <origin>");
const root=fileURLToPath(new URL("../dist-public/",import.meta.url));
const sw=await readFile(root+"play/sw.js","utf8");
const expected=sw.match(/^const revision = "([a-f0-9]+)";/m)?.[1];
assert(expected,"No revision in dist-public/play/sw.js");
const inventory=["coreFiles","deferredFiles"].flatMap(name=>JSON.parse(sw.match(new RegExp("const "+name+" = (\\[.*?\\]);"))[1]));
await mkdir("test-results",{recursive:true});
const started=Date.now(),log=(...msg)=>console.log("+"+((Date.now()-started)/1000).toFixed(1)+"s",...msg);
let server,browser,page,phase="entry",offline=false;
const issues=[],blocked=new Set();
try{
  if(local){
    const {preview}=await import("vite");
    server=await preview({root,configFile:false,build:{outDir:root},preview:{port:0,host:"127.0.0.1"},logLevel:"error"});
  }
  const url=new URL(local?server.resolvedUrls.local[0]:base);
  assert(url.origin==="https://degencity.ai"||["localhost","127.0.0.1","[::1]"].includes(url.hostname),"Expected degencity.ai or loopback");
  assert.equal(url.pathname+url.search+url.hash,"/","Use the landing page origin");
  const scope=new URL("/play/",url).href;
  log("Expected",expected,url.origin,inventory.length,"game files");
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--force-effective-connection-type=4G","--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
  const context=await browser.newContext({viewport:{width:1280,height:720},locale:"en-US",serviceWorkers:"allow"});
  // Intercept the live host's automatic performance reports and every leaderboard request in this isolated profile.
  await context.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname;
    blocked.add(path);
    return route.fulfill({status:204});
  });
  page=await context.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror",e=>issues.push(phase+" exception "+e.message));
  page.on("response",res=>{
    const path=new URL(res.url()).pathname;
    if(res.status()>=400&&path.startsWith("/play/")&&!path.endsWith("/favicon.ico"))issues.push(phase+" "+res.status()+" "+path);
  });
  page.on("console",m=>{if(m.type()==="error"&&/Story scene .* stopped|Uncaught|Failed to boot|device lost/i.test(m.text()))issues.push(phase+" "+m.text().slice(0,220))});
  const startGame=async()=>{
    await page.locator("#entry #play").click();
    await page.locator('#view[data-ready="true"]').waitFor({state:"attached"});
    await page.locator("#hud:not([hidden])").waitFor({state:"attached"});
    await page.locator("#entry").waitFor({state:"hidden"});
  };
  const state=()=>page.evaluate(()=>{
    const view=document.querySelector("#view")?.dataset??{},c=window.__campaign;
    return {renderer:view.renderer,district:view.district,mode:view.mode,x:+view.x,z:+view.z,traffic:+view.movingTraffic,scene:document.body.dataset.storyScene,opening:c?.ctx.state.opening,track:c?.ctx.state.track,entry:document.querySelector("#entry:not([hidden]) #load")?.textContent,offline:!navigator.onLine};
  });
  const ready=()=>page.waitForFunction(()=>{
    const v=document.querySelector("#view").dataset;
    return window.__campaign?.ctx.state.track==="gang"&&v.mode==="foot"&&!!v.district&&Number.isFinite(+v.x)&&Number.isFinite(+v.z)&&
      !document.querySelector("#hud[data-cinematic],#arrival-loading:not([hidden]),#shot-loading:not([hidden]),dialog[open]")&&!document.body.dataset.storyScene;
  });
  async function walk(){
    const distance=await page.evaluate(async()=>{
      const player=window.__campaign.ctx.player;
      return {x:player.x,z:player.z};
    });
    await page.locator("#view").focus();
    for(const key of ["KeyW","KeyS","KeyD","KeyA"]){
      await page.keyboard.down(key);
      try{
        const moved=await page.waitForFunction(start=>{
          const p=window.__campaign.ctx.player;
          return Math.hypot(p.x-start.x,p.z-start.z)>.3;
        },distance,{timeout:1600}).then(()=>true,e=>{if(e.name==="TimeoutError")return false;throw e});
        if(moved)return;
      }finally{await page.keyboard.up(key)}
    }
    assert.fail("No movement from keyboard input");
  }
  const landing=await page.goto(url.href,{waitUntil:"domcontentloaded"});
  assert(landing?.ok(),"Landing failed");
  const play=page.locator('a.play[href^="/play/"]').first();
  const gameURL=await play.evaluate(a=>a.href);
  assert.equal(new URL(gameURL).origin,url.origin);
  await Promise.all([page.waitForURL(gameURL,{waitUntil:"domcontentloaded"}),play.click()]);
  assert.equal(await page.evaluate(()=>localStorage.getItem("rio-save")),null,"Fresh profile already has a save");
  await startGame();
  phase="prologue";
  await page.waitForFunction(()=>document.body.dataset.storyScene==="0.01");
  log("Fresh Play",await state());await page.waitForTimeout(1000);await page.screenshot({path:"test-results/rio-ship-"+(local?"local":"live")+".jpg"});
  // N is the game's normal scene-skip key. Let each scene enter before skipping it.
  const prologue=[];
  for(let i=0;i<12;i++){
    const scene=await page.evaluate(()=>document.body.dataset.storyScene);
    if(!scene)break;
    assert.match(scene,/^0\./);
    prologue.push(scene);
    await page.keyboard.press("KeyN");
    await page.waitForFunction(old=>document.body.dataset.storyScene!==old,scene,{timeout:60_000});
  }
  log("Prologue",prologue.join(", "));
  phase="breakfast";
  await page.waitForFunction(()=>{
    const c=window.__campaign;
    if(c?.ctx.state.flags.copaBreakfast)c.skipLine();
    return c&&!c.ctx.state.flags.copaBreakfast&&document.querySelector(".campaign-phone[open]")?.textContent.includes("Find Neblina");
  },null,{polling:180});
  await page.locator(".campaign-phone[open] button").filter({hasText:"Find Neblina"}).click();
  await ready();
  await walk();
  const first=await state();await page.screenshot({path:"test-results/rio-ship-"+(local?"local":"live")+"-gang.jpg"});
  assert.equal(first.opening,"routes");
  log("Keyboard movement after breakfast",first);
  phase="district";
  // A regular campaign does not expose map fast travel. Use the game's travel
  // hook with its own district spawn, without enabling a test session or cheats.
  const target=await page.evaluate(()=>{
    const {x,z,yaw}=window.__region.spawn("marina");
    window.__campaign.ctx.travel({x,z,name:"Marina da Glória"},yaw);
    return {x,z};
  });
  await page.waitForFunction(at=>{
    const s=document.querySelector("#view").dataset;
    return s.district==="marina"&&Math.hypot(+s.x-at.x,+s.z-at.z)<8&&+s.movingTraffic>0;
  },target);
  await ready();
  const arrival=await state();
  assert.notEqual(first.district,arrival.district);
  assert(Math.hypot(first.x-arrival.x,first.z-arrival.z)>100);
  log("District travel",arrival);
  phase="worker";
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated",null,{timeout:300_000});
  const worker=await page.evaluate(async()=>{
    const control=navigator.serviceWorker.controller;
    const {port1,port2}=new MessageChannel();
    const reply=new Promise((ok,no)=>{
      const timer=setTimeout(()=>no(Error("Worker status timeout")),20000);
      port1.onmessage=e=>{clearTimeout(timer);ok(e.data)};
    });
    control.postMessage({type:"rio-offline",download:false},[port2]);
    try{return {url:control.scriptURL,...await reply}}finally{port1.close()}
  });
  assert.equal(worker.url,new URL("sw.js",scope).href);
  assert.equal(worker.revision,expected,"Active worker differs from dist-public/play");
  log("Active worker",worker.revision);
  // Let the actual idle warmer finish, then compare all cached URLs with the build inventory.
  const cached=await page.evaluate(async({scope,expected,inventory})=>{
    const cacheName="degencity-rio/"+scope+"/"+expected;
    if(!await caches.has(cacheName))throw Error("Active worker cache missing");
    const cache=await caches.open(cacheName),deadline=Date.now()+900000;
    while(!await cache.match(new URL(".offline-complete",scope))){
      if(Date.now()>deadline)throw Error("Offline warmup timed out at "+(await cache.keys()).length+" entries");
      await new Promise(r=>setTimeout(r,500));
    }
    const files=new Set((await cache.keys()).map(k=>k.url));
    const missing=inventory.filter(p=>!files.has(new URL(p,scope).href));
    if(missing.length)throw Error("Missing cached assets "+missing.slice(0,6).join(", "));
    return files.size;
  },{scope,expected,inventory});
  log("Complete cache",cached,"entries");
  phase="offline";
  await context.setOffline(true);
  offline=true;
  const disconnected=()=>page.evaluate(async()=>!navigator.onLine&&await fetch("./",{method:"HEAD",cache:"no-store"}).then(()=>false,()=>true));
  assert(await disconnected(),"Chrome still has a network path");
  const navigation=await page.reload({waitUntil:"domcontentloaded"});
  assert(navigation?.ok()&&navigation.fromServiceWorker(),"Offline navigation was not served by the worker");
  await startGame();
  await ready();
  assert(await disconnected(),"Chrome reconnected after reload");
  await walk();
  const final=await state();
  assert.equal(final.track,first.track);
  assert.equal(final.opening,first.opening);
  assert.deepEqual([...new Set(issues)],[]);
  log("PASS offline campaign resumed, keyboard input working",final,"intercepted API paths",[...blocked]);
}catch(error){
  console.error("Failed at",phase,await page?.evaluate(()=>({path:location.pathname,online:navigator.onLine,scene:document.body.dataset.storyScene,load:document.querySelector("#load")?.innerText,dialog:document.querySelector("dialog[open]")?.innerText?.slice(0,120),view:{...document.querySelector("#view")?.dataset}})).catch(()=>null),issues.slice(0,10));
  throw error;
}finally{
  await browser?.close();
  await server?.close();
}
