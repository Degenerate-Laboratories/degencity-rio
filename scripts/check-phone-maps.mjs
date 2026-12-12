// Run against a local game with node scripts/check-phone-maps.mjs http://127.0.0.1:4465/
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const act=JSON.parse(await readFile(new URL("../src/story/acts/act-5.json",import.meta.url),"utf8"));
const lines=act.scenes.find(scene=>scene.id==="5.32").rows.filter(row=>row.kind==="line");
assert.equal(lines.length,8);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US",serviceWorkers:"block"});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
page.setDefaultTimeout(15000);
const phone=page.locator('#phone.up[data-page="maps"]'),map=page.locator("#map[open] #map-leads");
const play=async()=>{
  await page.locator('#view[data-ready="true"]').waitFor({timeout:90000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign,undefined,{timeout:90000});
};
const regular=()=>page.evaluate(()=>{
  const {cash,campaign}=JSON.parse(localStorage.getItem("rio-save"));
  return [cash,campaign.track,campaign.steps.runsDone,campaign.clues];
});
async function checkPaths(panel){
  await panel.waitFor();
  const paths=await panel.locator("button[data-path]").evaluateAll(buttons=>buttons.map(b=>b.dataset.path).sort());
  assert.deepEqual(paths,["gang","paid","police"]);
}
async function choose(panel,path,expected=path){
  await panel.locator(path==="money"?"button[data-job=money]":"button[data-path="+path+"]").click();
  await checkPaths(panel);
  const active=panel.locator('button[data-path][aria-pressed="true"]');
  assert.equal(await active.getAttribute("data-path"),path==="money"?"paid":path);
  if(expected==="money"||expected==="rival"){
    assert.equal(await panel.locator('button[data-job][aria-pressed="true"]').getAttribute("data-job"),expected);
  }
  const state=await page.evaluate(()=>__campaign.ctx.state);
  assert.equal(state.track,expected);
  assert.equal(state.phone.waypoint,undefined);
  assert.equal(state.steps.trackedClue,undefined);
  assert.ok(!state.flags.corujasPinned);
  assert.equal(state.steps.runsDone,2,"Switching leads reset Duda’s completed runs");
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
      campaign:{opening:"routes",track:"money",steps:{runsDone:1},flags:{nandoRang:true},clues:["C2"],minutes:123}}));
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
  await Promise.all([page.waitForEvent("domcontentloaded"),code.press("Enter")]);
  await play();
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
  await checkPaths(phone);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.track),undefined);
  assert.equal(await phone.locator('button[data-path][aria-pressed="true"]').count(),0);
  await phone.evaluate(node=>Promise.all(node.getAnimations().map(a=>a.finished)));
  await page.screenshot({path:"test-results/phone-maps/phone.png"});
  console.log("SKIP2 reached the table. All eight lines played before Maps opened.");

  // Two Duda runs and the trip to the march (Truck), a police step that allows free travel.
  await page.evaluate(()=>Object.assign(__campaign.ctx.state.steps,{runsDone:2,policeStep:4}));
  await pin();
  await choose(phone,"police");
  await choose(phone,"paid","rival");
  await choose(phone,"money");
  await choose(phone,"gang");
  await choose(phone,"paid","money");
  await page.keyboard.press("KeyP");
  await page.locator("#phone.up").waitFor({state:"detached"});
  await page.keyboard.press("KeyP");
  await page.locator("#phone.up").getByRole("button",{name:"Maps",exact:true}).click();
  await checkPaths(phone);
  await phone.getByRole("button",{name:"Open full map"}).click();
  await checkPaths(map);
  await page.locator("#map-to-phone").click();
  await checkPaths(phone);
  assert.equal(await phone.locator("button[data-job=money]").getAttribute("aria-pressed"),"true");
  await page.keyboard.press("Escape");
  await page.locator("#phone.up").waitFor({state:"detached"});
  assert.equal(await page.locator("#map[open]").count(),0);

  await page.keyboard.press("KeyM");
  await checkPaths(map);
  assert.equal(await map.locator("button[data-job=money]").getAttribute("aria-pressed"),"true");
  await pin();
  await choose(map,"gang");
  await choose(map,"police");
  await choose(map,"paid","money");
  await page.screenshot({path:"test-results/phone-maps/map.png"});
  await page.keyboard.press("Escape");
  await page.locator("#map[open]").waitFor({state:"detached"});
  await page.waitForFunction(()=>{
    const s=JSON.parse(sessionStorage.getItem("rio-qa-save")).campaign;
    return s.track==="money"&&s.steps.runsDone===2&&s.steps.policeStep===4&&!s.phone?.waypoint;
  });
  await page.reload({waitUntil:"domcontentloaded"});
  await play();
  const resumed=await page.evaluate(()=>__campaign.ctx.state);
  assert.equal(resumed.track,"money");
  assert.equal(resumed.steps.runsDone,2);
  assert.equal(resumed.steps.policeStep,4);
  assert.ok(!resumed.phone?.waypoint&&!resumed.steps.trackedClue&&!resumed.flags.corujasPinned);
  assert.ok(!resumed.flags.copaBreakfast&&!resumed.flags.copaTableOnly);
  assert.deepEqual(await regular(),before,"QA changed the regular campaign");
  assert.deepEqual(errors,[]);
  console.log("Phone and full Maps switched all three leads. Duda, progress and the separate regular save survived reload.");
}catch(error){
  await page.screenshot({path:"test-results/phone-maps/failure.png"}).catch(()=>{});
  console.error(await page.evaluate(()=>({subtitle:document.querySelector("#subtitles")?.textContent,phone:document.querySelector("#phone.up")?.dataset.page,
    map:document.querySelector("#map")?.open,track:window.__campaign?.ctx.state.track})).catch(()=>null),errors);
  throw error;
}finally{await browser.close();}
