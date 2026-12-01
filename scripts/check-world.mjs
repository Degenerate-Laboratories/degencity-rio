import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:4176/";
const backend = process.argv[3] || "auto";
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--mute-audio"]});
try {
  const context=await browser.newContext({viewport:{width:1366,height:768}});
  const page=await context.newPage();
  const errors=[],outside=new Set(),networkFailures=[],consoleErrors=[],warnings=new Set();
  page.on("pageerror",error=>errors.push(String(error)));
  page.on("console",msg=>{if(msg.type()==="error")consoleErrors.push(msg.text());if(msg.type()==="warning")warnings.add(msg.text());});
  page.on("response",res=>{if(res.status()>=400)networkFailures.push([res.status(),res.url()]);});
  page.on("request",req=>{if(/^https?:/.test(req.url()) && new URL(req.url()).origin!==new URL(base).origin)outside.add(req.url());});
  const url=new URL(base);url.searchParams.set("freeroam","1");
  if(backend==="webgl2")url.searchParams.set("renderer","webgl2");
  const view=page.locator("#view");
  async function state(){return view.evaluate(el=>({...el.dataset}));}
  async function captureFrame(name){if(capture)await page.screenshot({path:capture+"/"+name+".png"});}
  async function openMap(){await page.keyboard.press("KeyM");await page.locator("#map[open]").waitFor();}
  async function travel(id){
    await openMap();
    await page.locator("#places [data-id="+id+"]").click();
    if(id==="arches")await captureFrame("map");
    await page.locator("#arrive").click();
    await page.locator("#map").waitFor({state:"hidden"});
    await page.waitForFunction(expected=>{
      const s=document.querySelector("#view").dataset;
      return s.district===expected&&Number(s.movingTraffic)>0;
    },id==="arches"?"lapa":id==="beach"?"copa":id,{timeout:60000});
    if(id==="arches")await page.waitForFunction(()=>document.querySelector("#place").textContent==="Arcos da Lapa");
  }

  // Hold the dynamic world module until the document slideshow has changed twice.
  // Clicking while it is held exercises the entry queue on a genuinely cold boot.
  let releaseWorld;
  const held=new Promise(resolve=>{releaseWorld=resolve;});
  await page.route(/\/assets\/main-[^/]+\.js$/,async route=>{await held;await route.continue();});
  await page.goto(url.href,{waitUntil:"commit"});
  await page.waitForFunction(()=>document.querySelector("#slide")?.naturalWidth>0);
  const slides=[await page.locator("#slide").getAttribute("data-slide")];
  for(let i=0;i<2;i++){
    await page.waitForFunction(prev=>document.querySelector("#slide").dataset.slide!==prev,slides.at(-1));
    slides.push(await page.locator("#slide").getAttribute("data-slide"));
  }
  assert.equal(new Set(slides).size,3);
  assert.equal(await page.locator("#entry").isVisible(),true);
  await captureFrame("cast");
  await page.getByRole("button",{name:"Play",exact:true}).click();
  assert.equal(await page.locator("#play").isDisabled(),true);
  assert.equal(await page.locator("#load").textContent(),"Loading Lapa…");
  releaseWorld();
  await page.locator("#hud").waitFor({timeout:120000}).catch(async error=>{
    console.error("Boot diagnostics",await page.locator("#entry").evaluate(e=>({text:e.innerText,queued:e.dataset.playRequested,canvas:document.querySelector("#view").dataset})),{errors,consoleErrors,networkFailures,warnings:[...warnings]});
    throw error;
  });
  await page.waitForFunction(()=>Number(document.querySelector("#view").dataset.movingTraffic)>0);
  const first=await state(),readyMs=Math.round(await page.evaluate(()=>performance.now()));
  if(backend==="webgl2")assert.equal(first.renderer,"WebGL 2");
  await page.waitForTimeout(700);
  await captureFrame("lapa");
  const districts={lapa:await state()};
  await page.keyboard.down("KeyS");await page.waitForTimeout(600);await page.keyboard.up("KeyS");
  await page.waitForFunction(v=>{const d=document.querySelector("#view").dataset;return d.x!==v.x||d.z!==v.z;},first);
  await openMap();
  const paused=await state();
  await page.keyboard.down("KeyW");await page.waitForTimeout(430);await page.keyboard.up("KeyW");
  assert.deepEqual(await state(),paused);
  await page.locator("#resume").click();
  for(const id of ["arches","marina","estate","airport","hillside","beach","copa"]){
    await travel(id);
    await page.waitForTimeout(650);
    districts[id]=await state();await captureFrame(id);
  }
  await page.keyboard.press("KeyE");
  await page.locator("#view[data-mode=drive]").waitFor({timeout:30000});
  await page.keyboard.down("KeyW");
  try {await page.waitForFunction(()=>parseInt(document.querySelector("#car-state").textContent)>4,null,{timeout:30000});}
  finally {await page.keyboard.up("KeyW");}
  const drive={state:await state(),speed:await page.locator("#car-state").textContent()};
  await captureFrame("driving");
  await openMap();await page.locator("#restart").click();
  await page.locator("#view[data-mode=foot]").waitFor();
  const restarted=await state();
  assert.equal(restarted.x,districts.copa.x);assert.equal(restarted.z,districts.copa.z);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:60000});
  await page.unrouteAll({behavior:"wait"});
  await context.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await page.locator("#hud").waitFor({timeout:120000});
  await travel("marina");
  assert.equal((await state()).mode,"foot");
  console.log(JSON.stringify({renderer:first.renderer,readyMsIncludingHeldModule:readyMs,slides,districts,drive,restarted,offlineReloadAndTravel:true,externalRequests:[...outside],errors,consoleErrors,networkFailures,warnings:[...warnings]}));
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(networkFailures,[]);assert.deepEqual([...outside],[]);
} finally {await browser.close();}
