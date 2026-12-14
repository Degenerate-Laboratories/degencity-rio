// Returning players keep their shortcuts without replaying a jump or silently enabling tools.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";

const base=process.argv[2]??"http://127.0.0.1:4199/";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname));
const out=process.env.RIO_CAPTURES;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--enable-gpu","--use-angle=metal","--mute-audio"]});
const errors=[];
async function visit(storageState,fromLibrary=false){
  const context=await browser.newContext({viewport:{width:1280,height:720},locale:"en-US",storageState});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror",error=>{errors.push(error.message);console.error(error.stack);});
  await page.routeWebSocket("**/*",()=>{});
  if(!storageState)await page.addInitScript(()=>{
    localStorage.setItem("rio-quality","high");
    localStorage.setItem("rio-save",JSON.stringify({cash:731,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:280,clues:["C2"],
      lastPlace:{x:640.5,z:5411.5,name:"Leme",yaw:-1.33}
    }}));
  });
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGPU");
  if(fromLibrary){
    await page.locator("#startup-saves").click();
    await page.locator('.save-library [data-kind="autosave"] .save-load').click();
  }else await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign);
  await page.locator("#arrival-loading").waitFor({state:"hidden"});
  return page;
}
const menu=async page=>{
  await page.keyboard.press("KeyM");
  await page.locator("#cheats-tab").click();
};
const active=page=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-tools")));
const cash=page=>page.evaluate(()=>__campaign.ctx.cash());
const remembered=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("rio-used-cheats")));
try{
  const first=await visit();
  await menu(first);
  const field=first.locator("#cheat-code");
  await field.fill("invalid");await field.press("Enter");await first.locator("#cheat-status").waitFor();
  await field.fill(" gamedev ");await applyInPlace(first,()=>field.press("Enter"));
  await first.keyboard.press("Slash");await first.keyboard.press("KeyX");
  const consoleCode=first.getByLabel("Test code");
  await consoleCode.fill("replaygod");await applyInPlace(first,()=>consoleCode.press("Enter"));
  await menu(first);
  await applyInPlace(first,()=>first.locator('[data-code="pay2"]').click());
  assert.equal(await cash(first),75040);
  assert.deepEqual(await remembered(first),["PAY2","REPLAYGOD","GAMEDEV"]);
  const tools={travel:true,replay:true};
  assert.deepEqual(await active(first),tools);
  // A fresh browser context gets local storage and no session storage.
  const state=await first.context().storageState();
  await first.context().close();
  const next=await visit(state,true);
  assert.equal(await cash(next),731);assert.equal(await active(next),null);
  await menu(next);
  await next.getByRole("button",{name:"Resume saved cheats"}).waitFor();
  if(out)await next.screenshot({path:out+"/saved-cheats.jpg",quality:90});
  await next.getByRole("button",{name:"Forget REPLAYGOD"}).click();
  assert.deepEqual(await remembered(next),["PAY2","GAMEDEV"]);
  await applyInPlace(next,()=>next.getByRole("button",{name:"Resume saved cheats"}).click());
  assert.equal(await cash(next),731);assert.deepEqual(await active(next),tools);
  await menu(next);
  await applyInPlace(next,()=>next.locator("#cheat-history .qa-run",{hasText:"PAY2"}).click());
  assert.equal(await cash(next),75040);assert.deepEqual(await remembered(next),["PAY2","GAMEDEV"]);
  await menu(next);
  await applyInPlace(next,()=>next.locator("#leave-cheats").click());
  assert.equal(await cash(next),731);assert.equal(await active(next),null);
  assert.equal(await next.evaluate(()=>localStorage.getItem("rio-saved-cheat-modes")),null);
  await next.context().close();
  const jump=await visit(state);
  await menu(jump);
  await applyInPlace(jump,()=>jump.locator('#cheat-history .qa-run',{hasText:"PAY2"}).click());
  assert.deepEqual(await active(jump),tools);assert.equal(await cash(jump),75040);
  await jump.context().close();
  const plain=await visit(state);
  await menu(plain);
  await plain.getByRole("button",{name:"Forget modes"}).click();
  await plain.locator("#saved-cheat-modes").waitFor({state:"hidden"});
  await plain.keyboard.press("Escape");
  await plain.keyboard.press("Slash");await plain.keyboard.press("KeyX");
  await applyInPlace(plain,()=>plain.locator('.qa-history .qa-run',{hasText:"PAY2"}).click());
  assert.equal(await cash(plain),75040);
  assert.deepEqual(await active(plain),{});
  assert.deepEqual(errors,[]);
  console.log("PASS WebGPU successful code history, deduplication, forget, regular launch, mode resume, jump and back0");
}finally{await browser.close();}
