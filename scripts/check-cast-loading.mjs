// make check-cast-loading BASE=http://127.0.0.1:4547
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4547",only]=process.argv.slice(2);
const args=["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"];
const browser=await chromium.launch({channel:"chrome",args});
const run=(name,verify)=>!only||only===name?withPage(name,verify):undefined;

async function withPage(name,verify){
  const page=await browser.newPage();
  page.setDefaultTimeout(120_000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  try{
    await verify(page);
    assert.deepEqual(errors,[],name+" page errors");
  }finally{await page.close();}
}

async function play(page){
  await page.locator('#view[data-ready="true"]').waitFor({state:"attached"});
  await page.locator("#play").click();
}

function waits(page){
  return page.evaluate(()=>performance.getEntriesByType("measure").filter(e=>e.name.startsWith("cast-wait:"))
    .map(e=>({phase:e.name.slice(10),ms:Math.round(e.duration)})));
}

try{
  await run("story",async page=>{
    let broken=true,failures=0;
    await page.route(/\/faisca\.rioped(?:\?|$)/,async route=>{
      if(broken){
        if(++failures===1)await new Promise(resolve=>setTimeout(resolve,12_500));
        return route.abort().catch(()=>{});
      }
      return route.continue();
    });
    await page.goto(new URL("?story=5.03",base).href,{waitUntil:"domcontentloaded"});
    await play(page);
    await page.locator(".story-retry").waitFor({state:"visible"});
    assert.ok(failures>=3,"the missing cast asset used its automatic retries");
    assert.equal(await page.locator(".story-loading").isVisible(),true);
    assert.equal(await page.locator("body").getAttribute("data-story-row"),"-1","the story waited before its first line");
    broken=false;
    await page.locator(".story-retry").press("Enter");
    await page.waitForFunction(()=>performance.getEntriesByName("cast-wait:story:5.03").length>0);
    await page.waitForFunction(()=>Number(document.body.dataset.storyRow)>=0&&document.body.dataset.storyScene==="5.03");
    assert.ok(await page.evaluate(()=>[...window.__castPeople].some(p=>p.id==="faisca"&&p.kind==="story"&&p.actor)));
    const timed=await waits(page);
    assert.ok(timed.some(wait=>wait.phase==="story:5.03"&&wait.ms>=12_000),"the opening stayed covered through the stalled response");
    console.log("Vouch scene held on Retry and revealed after recovery:",timed);
  });

  for(const [checkpoint,phase,asset] of [
    ["gang:convoy","gang-raid","davi-19.face"],
    ["gang:assault","gang-raid","davi-19.face"],
    ["police:yard","police-raid","police-2"],
    ["rival:climb","aurelio-raid","aurelio"],
  ])await run(checkpoint,async page=>{
    let release,requested=0;
    const held=new Promise(resolve=>{release=resolve;});
    await page.route(url=>url.pathname.endsWith("/"+asset+".rioped"),async route=>{
      requested++;
      await held;
      await route.continue();
    });
    await page.goto(new URL("?campaign",base).href,{waitUntil:"domcontentloaded"});
    await page.evaluate(async id=>{
      const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
      localStorage.setItem("rio-save",JSON.stringify(qaCheckpoint(id)));
    },checkpoint);
    await page.reload({waitUntil:"domcontentloaded"});
    await play(page);
    try{
      await page.locator("#shot-loading").waitFor({state:"visible"});
      await page.waitForFunction(()=>window.__campaign);
      await page.waitForTimeout(1500);
      assert.ok(requested>0,"the checkpoint requested its high-detail model");
      assert.equal(await page.locator("#shot-loading").isVisible(),true,"the reveal stayed covered while the model was held");
    }finally{release();}
    await page.waitForFunction(name=>performance.getEntriesByName("cast-wait:"+name+":preload").length>0,phase);
    await page.locator("#shot-loading").waitFor({state:"hidden"});
    const nearLods=await page.evaluate(()=>{
      const batch=window.__scene.getObjectByName("Rio cast distance mesh");
      if(!batch?.visible)return 0;
      const matrix=batch.instanceMatrix.array,eye=window.__camera.position;
      let close=0;
      for(let i=0;i<batch.count;i++){
        const at=i*16+12;
        if(Math.hypot(matrix[at]-eye.x,matrix[at+1]-eye.y,matrix[at+2]-eye.z)<=12)close++;
      }
      return close;
    });
    assert.equal(nearLods,0,"the first playable checkpoint frame had no low LOD inside 12 m");
    console.log(checkpoint+" resumed after its cast preload:",await waits(page));
  });
}finally{await browser.close();}
