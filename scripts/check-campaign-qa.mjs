// Uses the ignored local QA credentials without writing them to logs.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const codes=Object.fromEntries(readFileSync(".env.rio-cheats","utf8").trim().split("\n").map(line=>line.split("=")));
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try{
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(95000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({cash:731,campaign:{opening:"routes",flags:{nandoRang:true}}}));
  });
  const ready=()=>page.waitForFunction(()=>document.querySelector("canvas")?.dataset.ready==="true");
  const consoleDialog=page.getByRole("dialog",{name:"QA console"});
  async function open(){
    await page.locator('dialog[aria-label="QA console"]').waitFor({state:"attached"});
    await page.keyboard.press("Slash");await page.keyboard.press("x");await consoleDialog.waitFor();
  }
  async function run(name){
    await open();
    await consoleDialog.getByLabel("Test code").fill(codes["RIO_"+name]);
    await Promise.all([page.waitForEvent("domcontentloaded"),consoleDialog.getByRole("button",{name:"Run code"}).click()]);
    await ready();await page.locator("#play").click();
  }
  await page.goto(process.argv[2]??"http://127.0.0.1:4202/");
  await open();await consoleDialog.getByLabel("Test code").fill("invalid");await consoleDialog.getByRole("button",{name:"Run code"}).click();
  await consoleDialog.getByRole("status").getByText("Code not recognized.").waitFor();await page.keyboard.press("Escape");
  await run("RIDGE");console.log("QA ridge checkpoint loaded");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.opening==="routes");
  await page.keyboard.press("m");await page.getByRole("button",{name:"Vila do Mirante · Alto da Coruja"}).click();
  await page.locator("#resume").click();
  // Checkpoint travel sets the start of the encounter. The real campaign frame runs its capture/release.
  await page.evaluate(()=>__campaign.ctx.travel({x:-1860,z:3365.2,name:"Gate"},0));
  await page.waitForFunction(()=>!!__campaign.prompt());
  await page.keyboard.press("f");
  const choices=page.getByRole("dialog",{name:"Léo’s phone"});
  if(await choices.isVisible())await choices.getByRole("button",{name:"Surrender to Os Corujas"}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.flags.ridgeCaptured&&document.querySelector("#hud[data-cinematic]"));
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("Look at me, Léo"));
  if(process.env.RIO_CAPTURES)await page.screenshot({path:process.env.RIO_CAPTURES+"/ridge-warning.jpg"});
  await page.waitForFunction(()=>__campaign.ctx.state.flags.ridgeWarned&&__campaign.ctx.state.flags.ridgeBandage&&!document.querySelector("#hud[data-cinematic]"));
  if(process.env.RIO_CAPTURES)await page.screenshot({path:process.env.RIO_CAPTURES+"/ridge-release.jpg"});
  console.log("Ridge warning and release passed");
  await run("WEAPON_CARBINE");
  assert.ok(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-save")).kit.some(w=>w.id==="carbine")));
  assert.ok(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-save")).campaign.flags.ridgeWarned));
  await run("0_04");
  await page.waitForFunction(()=>document.body.dataset.storyScene==="0.04");
  await run("EXIT");
  await page.waitForFunction(()=>__campaign.ctx.state.opening==="routes");
  assert.equal(await page.evaluate(()=>__money.wallet.cash),731);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-save")),null);
  assert.deepEqual(errors,[]);
  console.log("QA console invalid code, private checkpoint, map, warning and release, persistent bandage, weapon, scene and normal-save restoration passed.");
}finally{await browser.close();}
