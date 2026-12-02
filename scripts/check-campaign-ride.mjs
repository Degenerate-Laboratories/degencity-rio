// Drive from the ordinary dawn checkpoint. Fast-forward the inter-call timer only.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try{
  const page=await browser.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    performance.setResourceTimingBufferSize(5000);
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({
      cash:40,campaign:{opening:"bike",flags:{nandoRang:true},steps:{rideSeconds:8.5}}
    }));
  });
  await page.goto(process.argv[2]??"http://127.0.0.1:4202/");
  await page.waitForFunction(()=>document.querySelector("canvas")?.dataset.ready==="true",null,{timeout:90000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>__controller.state.canEnter);
  await page.keyboard.press("e");await page.waitForFunction(()=>__controller.state.mode==="drive");
  await page.keyboard.down("w");
  await page.waitForFunction(()=>__campaign.ctx.state.steps.rideBeat===1,null,{timeout:24000});
  await page.keyboard.up("w");
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("I got tired of waiting"),null,{timeout:25000});
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("Leave his collar alone"),null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("barks, then whimpers"),null,{timeout:15000});
  assert.ok(await page.evaluate(()=>performance.getEntriesByType("resource").some(r=>r.name.endsWith("/sound/home/bark-2.ogg"))));
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("take good care of her"),null,{timeout:15000});
  assert.equal(await page.evaluate(()=>__controller.state.mode),"drive");
  assert.deepEqual(errors,[]);
  console.log("Motorcycle movement triggered Tomé’s recorded call, stressed Luana, the dog cue and the full promise without leaving the bike.");
}finally{await browser.close();}
