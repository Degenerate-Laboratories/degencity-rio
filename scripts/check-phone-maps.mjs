// Run against a local game with node scripts/check-phone-maps.mjs http://127.0.0.1:4465/
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";

const act=JSON.parse(await readFile(new URL("../src/story/acts/act-5.json",import.meta.url),"utf8"));
const table=act.scenes.find(scene=>scene.id==="5.32").rows;
// The old voiceover grouping the leads into three options was cut.
const lines=[1,2,3,4,5,7].map(n=>table.find(row=>row.id==="5.32.0"+n));
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US",serviceWorkers:"block"});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
page.setDefaultTimeout(45000);
const phone=page.locator('#phone.up[data-page="maps"]'),map=page.locator("#map[open] #map-leads");
const play=async()=>{
  await page.locator('#view[data-ready="true"]').waitFor({timeout:90000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign,undefined,{timeout:90000});
};
const regular=()=>page.evaluate(()=>{
  const {cash,campaign}=JSON.parse(localStorage.getItem("rio-save"));
  return [cash,campaign.track,campaign.flags["raceWon:atlantica"],campaign.clues];
});
async function checkPaths(panel){
  await panel.waitFor();
  const paths=await panel.locator("button[data-path]").evaluateAll(buttons=>buttons.map(b=>b.dataset.path).sort());
  assert.deepEqual(paths,["gang","money","police","rival"]);
}
async function choose(panel,path){
  await panel.locator("button[data-path="+path+"]").click();
  await checkPaths(panel);
  const active=panel.locator('button[data-path][aria-pressed="true"]');
  assert.equal(await active.getAttribute("data-path"),path);
  const state=await page.evaluate(()=>__campaign.ctx.state);
  assert.equal(state.track,path);
  assert.equal(state.phone.waypoint,undefined);
  assert.equal(state.steps.trackedClue,undefined);
  assert.ok(!state.flags.corujasPinned);
  assert.equal(state.flags["raceWon:aterro"],true,"Switching leads reset race progress");
  assert.equal(state.steps.policeStep,4,"Switching leads reset police progress");
}
const pin=()=>page.evaluate(()=>{
  const s=__campaign.ctx.state;
  s.phone.waypoint={x:-580,z:6262,name:"Posto 6"};
  s.steps.trackedClue=1;
  s.flags.corujasPinned=true;
});

try{
  await page.addInitScript(()=>{
    if(sessionStorage.getItem("maps-test-seeded"))return;
    sessionStorage.setItem("maps-test-seeded","1");
    localStorage.setItem("rio-save",JSON.stringify({key:"maps-test",cash:634,
      campaign:{opening:"routes",track:"money",steps:{rideBeat:5},flags:{nandoRang:true,"raceWon:atlantica":true},clues:["C2"],minutes:123}}));
    localStorage.setItem("rio-quality","low");
  });
  await page.goto(process.argv[2]??"http://127.0.0.1:5173/",{waitUntil:"domcontentloaded"});
  await play();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-on")),null);
  const before=await regular();
  await page.keyboard.press("Slash");
  await page.keyboard.press("x");
  const code=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await code.fill("skip2");
  await applyInPlace(page,()=>code.press("Enter"));
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("rio-qa-on")),"1");

  for(const line of lines){
    await page.waitForFunction(text=>document.querySelector("#subtitles").textContent.includes(text),line.text);
    assert.equal(await page.locator("#phone.up").count(),0,"Maps opened during "+line.id);
    if(line===lines[0]){
      const {x,z,bike,minutes,track}=await page.evaluate(()=>{
        const {player,state}=__campaign.ctx;
        return {x:player.x,z:player.z,bike:state.bikePlace,minutes:state.minutes,track:state.track};
      });
      assert.ok(Math.hypot(x-522.19,z-5521.17)<2,"Léo missed the Farol do Lido table");
      assert.ok(Math.hypot(bike.x-527.97,bike.z-5523.58)<2,"The bike missed the kerb");
      assert.ok(minutes>=100&&minutes<105);
      assert.equal(track,undefined);
      await page.screenshot({path:"test-results/phone-maps/table.png"});
    }
    assert.ok(await page.evaluate(()=>__campaign.skipLine(false)),line.id);
  }
  const leads=page.locator(".campaign-phone[open]").filter({hasText:"Choose a lead"});
  await leads.waitFor();
  assert.equal(await leads.locator("button[aria-keyshortcuts]").count(),4);
  assert.equal(await page.locator("#phone.up,#phone[data-guide]").count(),0);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.track),undefined);
  await leads.getByRole("button",{name:/Earn your own money/}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.track==="money"&&!__campaign.talking);
  await page.keyboard.press("KeyP");
  await page.locator("#phone.up").getByRole("button",{name:"Maps",exact:true}).click();
  await checkPaths(phone);
  assert.equal(await phone.locator("button[data-path=money]").getAttribute("aria-pressed"),"true");
  await page.screenshot({path:"test-results/phone-maps/phone.png"});
  console.log("SKIP2 reached the table. All six lines played before the four-way lead choice.");

  // Start with a paid race and a police step that allows free travel.
  await page.evaluate(()=>{
    __campaign.ctx.state.flags["raceWon:aterro"]=true;
    __campaign.ctx.state.steps.policeStep=4;
  });
  await pin();
  await choose(phone,"police");
  await choose(phone,"rival");
  await choose(phone,"money");
  await choose(phone,"gang");
  await choose(phone,"money");
  await page.keyboard.press("KeyP");
  await page.locator("#phone.up").waitFor({state:"detached"});
  await page.keyboard.press("KeyP");
  await page.locator("#phone.up").getByRole("button",{name:"Maps",exact:true}).click();
  await checkPaths(phone);
  await phone.getByRole("button",{name:"Open full map"}).click();
  await checkPaths(map);
  await page.locator("#map-to-phone").click();
  await checkPaths(phone);
  assert.equal(await phone.locator("button[data-path=money]").getAttribute("aria-pressed"),"true");
  await page.keyboard.press("Escape");
  await page.locator("#phone.up").waitFor({state:"detached"});
  assert.equal(await page.locator("#map[open]").count(),0);

  await page.keyboard.press("KeyM");
  await checkPaths(map);
  assert.equal(await map.locator("button[data-path=money]").getAttribute("aria-pressed"),"true");
  await pin();
  await choose(map,"gang");
  await choose(map,"police");
  await choose(map,"rival");
  await choose(map,"money");
  await page.screenshot({path:"test-results/phone-maps/map.png"});
  await page.keyboard.press("Escape");
  await page.locator("#map[open]").waitFor({state:"detached"});
  await page.waitForFunction(()=>{
    const s=JSON.parse(sessionStorage.getItem("rio-qa-save")).campaign;
    return s.track==="money"&&s.flags["raceWon:aterro"]&&s.steps.policeStep===4&&!s.phone?.waypoint;
  });
  await page.reload({waitUntil:"domcontentloaded"});
  await play();
  const resumed=await page.evaluate(()=>__campaign.ctx.state);
  assert.equal(resumed.track,"money");
  assert.equal(resumed.flags["raceWon:aterro"],true);
  assert.equal(resumed.steps.policeStep,4);
  assert.ok(!resumed.phone?.waypoint&&!resumed.steps.trackedClue&&!resumed.flags.corujasPinned);
  assert.ok(!resumed.flags.copaBreakfast&&!resumed.flags.copaTableOnly);
  assert.deepEqual(await regular(),before,"QA changed the regular campaign");
  assert.deepEqual(errors,[]);
  console.log("Phone and full Maps switched all four leads. Race and police progress and the separate regular save survived reload.");
}catch(error){
  await page.screenshot({path:"test-results/phone-maps/failure.png"}).catch(()=>{});
  console.error(await page.evaluate(()=>({subtitle:document.querySelector("#subtitles")?.textContent,phone:document.querySelector("#phone.up")?.dataset.page,
    map:document.querySelector("#map")?.open,track:window.__campaign?.ctx.state.track})).catch(()=>null),errors);
  throw error;
}finally{await browser.close();}
