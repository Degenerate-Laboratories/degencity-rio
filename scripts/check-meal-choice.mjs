// Exercise the same Farol do Lido decision from the console, pause menu and a resume.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";

const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
page.setDefaultTimeout(120000);
page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
await page.routeWebSocket("**/*",()=>{});
await page.addInitScript(()=>localStorage.setItem("rio-quality","high"));
const leads=page.getByRole("dialog",{name:"Choose a lead"});
async function play(){
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000,state:"attached"});
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log("Renderer",renderer);
  if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU");
  await page.locator("#play").click();
}
async function code(text){
  await page.keyboard.press("Slash");await page.keyboard.press("KeyX");
  const field=page.getByLabel("Test code");
  await field.fill(text);await applyInPlace(page,()=>field.press("Enter"));
}
async function decision(){
  await leads.waitFor();
  assert.equal(await leads.locator("button[aria-keyshortcuts]").count(),4);
  assert.match(await leads.locator(":focus").innerText(),/Go to the police/i);
  const state=await page.evaluate(()=>__campaign.ctx.state);
  assert.ok(state.flags.copaLeadChoice&&!state.flags.copaBreakfast&&!state.track);
  assert.ok(state.notes["Tomé · ransom"]&&state.notes["Alto da Coruja"]&&state.clues.includes("C2"));
  assert.ok(Math.hypot(state.lastPlace.x-513.5,state.lastPlace.z-5513.7)<25);
  assert.ok(Math.hypot(state.lastPlace.x-state.bikePlace.x,state.lastPlace.z-state.bikePlace.z)<15);
}
async function checkTrack(track){
  await page.waitForFunction(track=>window.__campaign?.ctx.state.track===track&&!__campaign.ctx.state.flags.copaLeadChoice,track);
  assert.equal(await leads.isVisible(),false);
  await page.locator("#shot-loading:not([hidden]),#arrival-loading:not([hidden])").waitFor({state:"hidden"});
  console.log("Resumed",track);
}
try{
  await page.goto(process.argv[2]??"http://127.0.0.1:4199/",{waitUntil:"domcontentloaded"});
  await play();await code("skip3");await decision();
  if(process.env.RIO_CAPTURES)await page.screenshot({path:process.env.RIO_CAPTURES+"/skip3.jpg",quality:90});
  await page.reload();await play();await decision();
  await leads.getByRole("button",{name:/other gang/i}).click();await checkTrack("rival");
  await page.locator("#map-button").click();await page.locator("#cheats-tab").click();
  await applyInPlace(page,()=>page.locator('#cheat-groups [data-code="skip3"]').click());
  await decision();
  await leads.getByRole("button",{name:/Earn your own money/i}).click();await checkTrack("money");
  assert.equal(await page.evaluate(()=>__campaign.objective()?.label),undefined);
  await code("skip3");await decision();
  await leads.getByRole("button",{name:/Find Neblina/i}).click();await checkTrack("gang");
  assert.match(await page.evaluate(()=>__campaign.objective()?.label),/Neblina|Pluma Dourada/i);
  await page.reload({waitUntil:"domcontentloaded"});await play();await checkTrack("gang");
  await code("skip3");await decision();await page.keyboard.press("f");await checkTrack("police");
  await code("skip4");await page.waitForFunction(()=>__campaign.objective()?.label.includes("helicopter"));
  assert.deepEqual(errors,[]);
  console.log("PASS skip3, resume, all four leads and skip4 at the police finale");
}catch(e){
  console.error(await page.evaluate(()=>({ready:document.querySelector("#view").dataset.ready,mark:performance.getEntriesByType("mark").at(-1)?.name,body:document.body.innerText.slice(0,470)})).catch(()=>null));
  throw e;
}finally{await browser.close();}
