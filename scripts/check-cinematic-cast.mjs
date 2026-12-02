// Hold an actual actor download beyond the former reveal timeout, then let it complete.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173/";
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--enable-unsafe-webgpu","--ignore-gpu-blocklist","--mute-audio"]});
async function visit(path, asset, seed) {
  const context=await browser.newContext({viewport:{width:960,height:640},serviceWorkers:"block"});
  if(seed)await context.addInitScript(data=>localStorage.setItem("rio-save",JSON.stringify(data)),seed);
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(110000);page.on("pageerror",e=>errors.push(e.message));
  let release,requested=0;
  const hold=new Promise(done=>{release=done;});
  await page.route(asset, async route=>{
    if(route.request().resourceType()!=="fetch")return route.continue();
    // First download fails; hold the real retry as a slow connection would.
    if(++requested===1)return route.fulfill({status:503,body:"Unavailable"});
    await hold;
    await route.continue().catch(()=>{});
  });
  await page.goto(new URL(path,base).href);
  await page.locator("#view[data-ready=true]").waitFor({state:"attached"});
  await page.locator("#play").click();
  return {page,context,release,errors,requests:()=>requested};
}
try {
  const scene=await visit("?campaign=1",/\/coruja-young(?:-[\w-]+)?\.rioped(?:\?.*)?$/,{prologue:{scene:"0.07",cleaned:[]}});
  try {
    await scene.page.getByText(/Character download interrupted/).waitFor();
    await scene.page.waitForTimeout(7200);
    assert.ok(scene.requests()>=2);
    assert.deepEqual(await scene.page.evaluate(()=>[document.body.dataset.storyRow,getComputedStyle(document.querySelector(".story-black")).opacity]),["-1","1"]);
    scene.release();
    await scene.page.waitForFunction(()=>document.body.dataset.storyScene==="0.07"&&Number(document.body.dataset.storyRow)>=0);
    const cast=await scene.page.evaluate(()=>[...__castPeople].filter(p=>p.kind==="story"&&p.root.visible).map(p=>{
      let skinned=false;
      p.actor?.root.traverseVisible(mesh=>{if(mesh.isSkinnedMesh)skinned=true;});
      return {id:p.id,skinned};
    }));
    assert.equal(cast.length,8);assert.ok(cast.every(p=>p.skinned));
    assert.deepEqual(scene.errors,[]);console.log("All eight kidnapping actors had their skinned rigs at reveal, including the silent extra delayed past seven seconds.");
  } finally {scene.release();await scene.context.close();}
  const ridge=await visit("?campaign=1",/\/tome\.face(?:-[\w-]+)?\.rioped(?:\?.*)?$/,{campaign:{opening:"routes",flags:{ridgeCaptured:true}}});
  try{
    await ridge.page.locator("#shot-loading:not([hidden])").waitFor();
    await ridge.page.getByText(/Character download interrupted/).waitFor();
    await ridge.page.waitForTimeout(7000);
    assert.ok(ridge.requests()>=2);
    assert.equal(await ridge.page.evaluate(()=>__campaign.ctx.state.flags.ridgeCaptured),true);
    assert.equal(await ridge.page.locator("#shot-loading").isVisible(),true);
    ridge.release();
    await ridge.page.waitForFunction(()=>document.querySelector("#shot-loading").hidden && !__campaign.ctx.state.flags.ridgeWarned);
    await ridge.page.waitForFunction(()=>__campaign.ctx.state.flags.ridgeWarned===true);
    assert.deepEqual(ridge.errors,[]);console.log("The ridge camera waited for Tomé’s actual face, retried, played the warning and released Léo.");
  }finally{ridge.release();await ridge.context.close();}
}finally{await browser.close();}
