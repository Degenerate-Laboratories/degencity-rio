// node scripts/station-stills.mjs <dev server url> <out prefix> [setup ...]
// A still of each DOPA station camera setup (src/campaign/police-world.ts marks), for framing and for the clip's first frame.
import {applyInPlace} from "./qa-in-place.mjs";
import {chromium} from "@playwright/test";
const [base,out,...only]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await (await browser.newContext({viewport:{width:1344,height:768}})).newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>console.log("PAGE ERROR",e.message));
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("cop1");
  await applyInPlace(page,()=>field.press("Enter"));
  await page.waitForFunction(()=>window.__campaign&&window.__stationShot);
  const names=only.length?only:await page.evaluate(()=>Object.keys(window.__stationMarks));
  for(const name of names){
    await page.evaluate(n=>window.__stationShot(window.__campaign.ctx,n),name);
    await page.waitForFunction(()=>document.getElementById("shot-loading").hidden,null,{timeout:60000}).catch(()=>{});
    await page.waitForTimeout(1500);
    await page.evaluate(()=>{for(const id of ["subtitles","hint"])document.getElementById(id).textContent="";});
    await page.screenshot({path:`${out}-${name}.png`});console.log(name);
  }
}finally{await browser.close();}
