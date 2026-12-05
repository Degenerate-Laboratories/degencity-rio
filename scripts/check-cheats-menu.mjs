// Open Cheats as an ordinary player and run a campaign jump through the menu.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.setDefaultTimeout(90000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({cash:731,campaign:{opening:"routes",flags:{nandoRang:true}}}));
  });
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
    await page.waitForFunction(()=>!!window.__campaign);
  };
  const openCheats=async()=>{
    await page.keyboard.press("m");
    await page.getByRole("tab",{name:"Cheats",exact:true}).click();
  };
  await page.goto(process.argv[2]??"http://127.0.0.1:4422/");
  await play();await page.keyboard.press("m");
  // Tab reaches the tab bar within a few presses (Resume comes first when the dialog itself took the focus).
  for(let i=0;i<3&&await page.evaluate(()=>document.activeElement.id)!=="streets-tab";i++)await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"streets-tab");
  await page.keyboard.press("ArrowRight");await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#cheats-tab").getAttribute("aria-selected"),"true");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"cheats-tab");
  assert.match(await page.locator("#cheat-modes").innerText(),/Test save\s*Off/i);
  const field=page.getByLabel("Enter a cheat code");
  await field.press("m");
  assert.equal(await field.inputValue(),"m");
  await field.fill("mock invalid code");await field.press("Enter");
  await page.locator("#cheat-status").getByText("Code not recognized.").waitFor();
  const jump=page.locator('#cheats-panel button[data-code="cop1"]');
  assert.ok(await jump.count(),"The Cheats catalogue includes the station checkpoint");
  await Promise.all([page.waitForEvent("domcontentloaded"),jump.click()]);
  await play();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="police"&&
    window.__campaign.objective()?.label==="Show Ferraz the gold at Posto 6");
  await openCheats();
  assert.match(await page.locator("#cheat-modes").innerText(),/Test save\s*On/i);
  await Promise.all([page.waitForEvent("domcontentloaded"),page.locator("#leave-cheats").click()]);
  await play();
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),731);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-on")),null);
  assert.deepEqual(errors,[]);
  console.log("Cheats menu rejected an invalid code, jumped to Ferraz and restored the regular save.");
}finally{await browser.close();}
