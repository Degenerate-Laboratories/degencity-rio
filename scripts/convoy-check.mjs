// node scripts/convoy-check.mjs <dev server url> <still prefix> [--fast]
// Boards the squad pickup at the raid column, rides to Alto da Coruja with a still every 8 s, and checks that the tank
// flattens the gate and the raid starts when the column stops. --fast presses Space throughout (it speeds the ride only in a playtest session).
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4410/",out="/tmp/rio-convoy"]=process.argv.slice(2).filter(a=>!a.startsWith("--"));
const fast=process.argv.includes("--fast");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE ERROR",e.message);});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("cop5");await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);await play();
  await page.waitForFunction(()=>window.__campaign?.objective());
  const label=await page.evaluate(()=>{const c=window.__campaign,o=c.objective();c.ctx.travel({...o.at,name:"x"},0);return o.label;});
  await page.waitForTimeout(3000);
  await page.screenshot({path:out+"-00-muster.jpg",type:"jpeg",quality:65});
  await page.evaluate(()=>{const c=window.__campaign;c.objective().use(c.ctx);});
  console.log("boarded · "+label);
  const t0=Date.now();let shot=0,crushedAt=0;
  for(;;){
    const s=await page.evaluate(()=>{const c=window.__campaign.ctx;return {m:Math.round(c.state.steps.policeConvoyDistance??0),step:c.state.steps.policeStep,
      crushed:!!c.state.flags.gateCrushed,riding:!!c.state.flags.convoyRiding,line:document.getElementById("subtitles").textContent.slice(0,70)};});
    if(s.crushed&&!crushedAt){crushedAt=Date.now();await page.screenshot({path:out+"-gate.jpg",type:"jpeg",quality:65});}
    if(!s.riding){console.log(`arrived · ${((Date.now()-t0)/1000).toFixed(0)} s · step ${s.step}`);break;}
    if(!fast&&(Date.now()-t0)/8000>=shot){shot++;await page.screenshot({path:`${out}-${String(shot).padStart(2,"0")}.jpg`,type:"jpeg",quality:65});console.log(shot,s.m+" m",s.line);}
    assert.ok(Date.now()-t0<300000,"still riding after five minutes");
    if(fast)await page.keyboard.press("Space");
    await page.waitForTimeout(fast?250:1000);
  }
  await page.waitForTimeout(1500);await page.screenshot({path:out+"-raid.jpg",type:"jpeg",quality:65});
  const end=await page.evaluate(()=>{const c=window.__campaign;return {objective:c.objective()?.label,assault:!!c.ctx.state.flags.policeAssault,crushed:!!c.ctx.state.flags.gateCrushed};});
  console.log(JSON.stringify(end));
  assert.ok(end.crushed,"the tank flattened the gate");assert.ok(end.assault,"the raid started");
  assert.deepEqual(errors,[]);console.log("convoy check ok");
}finally{await browser.close();}
