// node scripts/ending-replay.mjs <base url> <still prefix>
// Replays the police ending from the checklist (fresh campaign, nothing built), then from the results menu, then restarts at dawn.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base,out]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE ERROR",e.message);});
  page.on("console",m=>{if(m.type()==="error")console.log("console.error",m.text().slice(0,240));});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  // A fresh campaign at the first bend: no route chosen, the compound and station not built. The checklist's ending rows start here.
  await field.fill("ride3");
  await applyInPlace(page,()=>field.press("Enter"));
  await page.waitForFunction(()=>window.__campaign);await page.waitForTimeout(2500);
  await page.keyboard.press("Escape");
  await page.evaluate(()=>{document.querySelector("dialog[open]")?.close();window.__campaign.ctx.finish("police");});
  const film=page.locator("dialog.ending-film");
  const watch=async label=>{
    await film.waitFor();const seen=new Set();const t0=Date.now();
    while(await film.count()&&Date.now()-t0<120000){
      const s=await film.evaluate(d=>d.dataset.scene?d.dataset.scene+"|"+d.dataset.medium:"").catch(()=>""); // no scene while it loads
      if(s&&!seen.has(s)){seen.add(s);if(s.startsWith("police-crossing")){await page.waitForTimeout(3000);await page.screenshot({path:out+"-"+label+"-terrace.jpg",type:"jpeg",quality:72});}}
      await page.waitForTimeout(150);
    }
    console.log(label,[...seen].join(" "));
    assert.equal(seen.size,5,label+": five scenes in the world");
    for(const s of seen)assert.match(s,/\|world$/);
  };
  await watch("checklist");
  const menu=page.locator("dialog[open]");
  await menu.getByRole("button",{name:"Replay ending"}).click();
  await watch("results");
  await menu.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForTimeout(4000);
  const after=await page.evaluate(()=>({ending:window.__campaign?.ctx.state.ending,opening:window.__campaign?.ctx.state.opening,objective:window.__campaign?.objective()?.label,cinematic:"cinematic" in document.getElementById("hud").dataset}));
  console.log("after restart",after);
  assert.equal(after.ending,undefined);assert.equal(after.cinematic,false);assert.ok(after.objective);
  await page.screenshot({path:out+"-restart.jpg",type:"jpeg",quality:72});
  assert.equal(errors.length,0);
  console.log("ending replay ok");
}finally{await browser.close();}
