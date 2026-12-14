// node scripts/save-check.mjs <url>
// A test start from Load game, Save game, another start, the save loaded back in place, then a page reload restores it.
import {applyInPlace,loadManualSave} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4410/"]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  let loads=0;page.on("domcontentloaded",()=>loads++);
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const job=()=>page.evaluate(()=>window.__campaign?.objective()?.label);
  const at=()=>page.evaluate(()=>{const p=window.__campaign.ctx.player;return [Math.round(p.x),Math.round(p.z)];});
  const menu=async()=>{await page.locator("#map-button").click();await page.locator("#saves-tab").click();await page.locator("#load-game").click();};
  await page.goto(base);await play();
  await menu();await page.locator("details.test-starts summary").click();
  await applyInPlace(page,()=>page.getByRole("button",{name:"Police · Ferraz at DOPA Posto 6"}).click());
  await page.waitForFunction(()=>window.__campaign?.objective()?.label);
  const saved=await job();console.log("start · "+saved);
  await page.evaluate(()=>{const c=window.__campaign.ctx,p=c.player;c.travel({x:p.x+6,z:p.z+4,name:"a step away"},0);});
  await page.waitForTimeout(600);const place=await at();
  await page.locator("#map-button").click();await page.locator("#saves-tab").click();await page.locator("#save-game").click();
  await page.keyboard.press("Escape");
  const before=loads;
  await menu();await page.locator("details.test-starts summary").click();
  await applyInPlace(page,()=>page.getByRole("button",{name:"Scout Alto da Coruja",exact:true}).click());
  await page.waitForFunction(s=>window.__campaign?.objective()?.label&&window.__campaign.objective().label!==s,saved);
  console.log("other start · "+await job());
  await menu();await loadManualSave(page);
  await page.waitForFunction(s=>window.__campaign?.objective()?.label===s,saved,{timeout:15000});
  const back=await at();console.log("loaded · "+await job()+" at "+back+" (saved at "+place+")");
  assert.equal(loads,before,"loading inside the campaign is in place");
  assert.ok(Math.hypot(back[0]-place[0],back[1]-place[1])<3,"back where it was saved");
  await page.reload();await play();await page.waitForFunction(s=>window.__campaign?.objective()?.label===s,saved,{timeout:60000});
  const again=await at();console.log("after reload · "+await job()+" at "+again);
  assert.ok(Math.hypot(again[0]-place[0],again[1]-place[1])<3,"a reload restores the place");
  assert.deepEqual(errors,[]);
  console.log("save check ok");
}finally{await browser.close();}
