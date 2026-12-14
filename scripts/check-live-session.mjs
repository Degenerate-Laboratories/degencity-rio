// Exercise the full transition on one canvas, including a jump out of a running prologue.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";

const base=process.argv[2]??"http://127.0.0.1:4199/";
const browser=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=metal","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"});
const errors=[];
page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
page.on("response",r=>{if(r.status()>=400)console.error(r.status(),r.url());});
page.setDefaultTimeout(15000);
await page.routeWebSocket("**/*",()=>{});
await page.addInitScript(()=>{
  localStorage.setItem("rio-quality","high");
  localStorage.setItem("rio-save",JSON.stringify({cash:731,campaign:{opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:280,clues:["C2"],lastPlace:{x:640.5,z:5411.5,name:"Leme",yaw:-1.33}}}));
});
const read=()=>page.evaluate(()=>{
  const s=window.__campaign?.ctx.state;
  return {cash:document.querySelector("#view").dataset.cash,scene:document.body.dataset.storyScene,
    mode:sessionStorage.getItem("rio-qa-tools"),slot:sessionStorage.getItem("rio-qa-on"),
    track:s?.track,opening:s?.opening,labels:document.querySelector("#cheat-status").textContent,
    visible:[...document.querySelectorAll("dialog[open],#entry:not([hidden]),#arrival-loading:not([hidden])")].map(n=>n.id||n.ariaLabel)};
});
const code=async value=>{
  const start=Date.now();
  await page.keyboard.press("Slash");await page.keyboard.press("KeyX");
  const field=page.getByLabel("Test code");
  await field.fill(value);
  await applyInPlace(page,()=>field.press("Enter"));
  console.log(value,Date.now()-start,await read());
};
try{
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:90000});
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log(renderer);assert.equal(renderer,"WebGPU");
  await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign);
  await page.locator("#arrival-loading").waitFor({state:"hidden"});
  await page.evaluate(()=>{
    window.firstMission=__campaign;window.loads=[];
    const observer=new MutationObserver(entries=>{for(const e of entries)if(e.oldValue!==null)loads.push(e.target.id);});
    for(const id of ["entry","arrival-loading"])observer.observe(document.getElementById(id),{attributes:true,attributeOldValue:true,attributeFilter:["hidden"]});
  });
  await code("gamedev");
  assert(await page.evaluate(()=>window.firstMission===__campaign));
  await page.keyboard.press("KeyM");await page.locator("#map[open]").waitFor();
  assert(await page.locator("#landmark-list [data-travel]:not([hidden])").count()>0);
  await page.locator("#cheats-tab").click();
  await applyInPlace(page,()=>page.locator('[data-code="skip2"]').first().click());
  assert(await page.evaluate(()=>__campaign.ctx.state.opening==="routes"&&!__campaign.ctx.state.track&&JSON.parse(sessionStorage.getItem("rio-qa-tools")).travel));
  await code("cop1");assert.equal((await read()).track,"police");
  await code("intro2");await page.waitForFunction(()=>document.body.dataset.storyScene==="0.02");
  await code("skip2");assert.equal((await read()).scene,undefined);
  await code("pay2");assert.equal((await read()).cash,"75040");
  await code("godmode");await code("replaygod");
  await code("playtest");assert.equal((await read()).opening,"bike");
  await code("back0");const recovered=await read();
  assert.equal(recovered.cash,"731");assert.equal(recovered.track,"money");
  assert.equal(recovered.slot,null);assert.equal(recovered.mode,null);
  assert.deepEqual(await page.evaluate(()=>window.loads),[]);
  assert.deepEqual(errors,[]);
  console.log("PASS one WebGPU canvas, no entry or arrival overlay, regular save restored");
}catch(e){console.error(await read().catch(()=>null));throw e;}finally{await browser.close();}
