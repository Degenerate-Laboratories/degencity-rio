// Vite only. The seed is the last position we set directly. Every trip below
// uses a player's map, handset and keyboard while Ferraz is still waiting.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";

const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
url.searchParams.set("campaign","1");
const browser=await chromium.launch({channel:"chrome",args:[
  "--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio",
]});
const page=await browser.newPage({locale:"en-US",viewport:{width:1280,height:820}});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
page.setDefaultTimeout(90000);
const key=k=>page.keyboard.press(k);
const map=page.locator("#map[open]"),phone=page.locator("#phone.up");
const handset=label=>phone.getByRole("button",{name:label,exact:true});
const ready=()=>page.waitForFunction(()=>!__campaign.talking&&!__campaign.busy&&
  !document.querySelector("dialog[open],#phone.up,#arrival-loading:not([hidden]),#shot-loading:not([hidden])"));
const progress=()=>page.evaluate(()=>{
  const {opening,track,steps,flags}=__campaign.ctx.state;
  return [opening,track,steps.policeStep??0,!!flags.goldGiven,__campaign.objective()?.label,__campaign.ctx.cash()];
});
const mode=()=>page.evaluate(()=>__controller.state.mode);
const skip=async()=>{await ready();await key(await mode()==="drive"?"Enter":"Space");};
async function pin(id,onPhone){
  await key(onPhone?"p":"m");
  if(onPhone)await handset("Maps").click();
  const panel=onPhone?phone:map;
  await panel.locator('[data-stop="'+id+'"]').click();
  await page.waitForFunction(()=>!!__campaign.ctx.state.phone?.waypoint);
  await key("Escape");
  await ready();
}
async function abandon(){
  await key("m");
  await map.getByRole("button",{name:"Abandon side quest"}).click();
  await page.waitForFunction(()=>!__sideQuests.active);
  await key("Escape");
  await ready();
}
try{
  await page.routeWebSocket("**/*",()=>{});
  await page.route("**/api/**",route=>route.fulfill({status:204}));
  await page.addInitScript(()=>{
    localStorage.setItem("rio-quality","medium");
    localStorage.setItem("rio-save",JSON.stringify({cash:510,campaign:{
      runId:"navigation",opening:"routes",track:"police",steps:{rideBeat:5},minutes:10,clues:["C2"],
      flags:{nandoRang:true,ransomHeard:true,travelPolice:true},
      lastPlace:{x:522,z:5521,yaw:0,name:"Farol do Lido"},
    }}));
  });
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGPU");
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__sideQuests);
  await ready();
  const story=await progress();
  assert.deepEqual(story,["routes","police",0,false,"Show Ferraz the gold at Posto 6",510]);
  await pin("side-tuneis",true);
  await key("Space");
  await page.waitForFunction(()=>__controller.state.mode==="foot"&&!!__campaign.ctx.state.phone?.waypoint);
  assert(await page.evaluate(()=>Math.hypot(__controller.state.x-522,__controller.state.z-5521)<10),"regular Space moved to the pin");
  await key("m");await page.locator("#cheats-tab").click();
  const code=page.locator("#cheat-code");
  await code.fill("gamedev");await applyInPlace(page,()=>code.press("Enter"));
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("rio-qa-tools")).travel),true);

  // Both bank destinations pass close to other givers. This also exercises
  // discovered pins, which point directly to the giver instead of the venue.
  for(const [id,person,bank] of [
    ["tuneis","Dito",true],["reboucas","Zeca",true],["lapa","Bia",false],
    ["atlantica","Beto",false],["aterro","Malú",false],
  ]){
    if(id!=="tuneis")await pin("side-"+id,id==="lapa"||id==="aterro");
    await skip();
    await page.waitForFunction(name=>!__campaign.ctx.state.phone?.waypoint&&
      __sideQuests.prompt(__controller.state)?.includes(name),person);
    await ready();
    assert.equal(await mode(),"foot");
    await key("f");
    await page.waitForFunction(()=>__sideQuests.prompt(__controller.state)?.includes("Accept"));
    assert.equal(await page.evaluate(()=>__sideQuests.active),false);
    await key("f");await page.waitForFunction(()=>__sideQuests.active);
    const leg=await page.evaluate(()=>__sideQuests.target().text);
    assert.match(leg,bank?/Meet the crew/:/Drive through the start/);
    await skip();
    if(bank){
      await page.waitForFunction(()=>__sideQuests.prompt(__controller.state)?.includes("Start bank job"));
      assert.equal(await mode(),"foot");
    }else{
      await page.waitForFunction(()=>__sideQuests.target()?.text.includes("Gate 1/"));
      assert.equal(await mode(),"drive");
      const first=await page.evaluate(()=>__sideQuests.target().at);
      await ready();await key("Space");
      assert.match(await page.evaluate(()=>__sideQuests.target().text),/Gate 1\//);
      await key("Enter");
      await page.waitForFunction(()=>__sideQuests.target()?.text.includes("Gate 2/"));
      assert(await page.evaluate(p=>Math.hypot(__controller.state.x-p.x,__controller.state.z-p.z)<18,first));
      assert.equal(await mode(),"drive");
    }
    await ready();await abandon();
    assert.deepEqual(await progress(),story);
    console.log(person,bank?"bank ready for F":"first checkpoint crossed");
  }
  await skip();
  await page.waitForFunction(()=>{
    const {at,radius}=__campaign.objective(),s=__controller.state;
    return Math.hypot(s.x-at.x,s.z-at.z)<(radius??4);
  });
  await ready();
  assert.deepEqual(await progress(),story);
  assert.deepEqual(errors,[]);
  console.log("PASS WebGPU, both maps, five offers, bank arrivals, race grids, one gate per Enter and Ferraz fallback.");
}catch(error){
  console.error(await page.evaluate(()=>({
    scene:document.body.dataset.storyScene,dialog:document.querySelector("dialog[open]")?.id, state:window.__campaign?.ctx.state.opening, hint:document.querySelector("#hint")?.textContent,focus:document.activeElement?.id,
    waypoint:window.__campaign?.ctx.state.phone?.waypoint,leg:window.__sideQuests?.target()?.text,
    mode:window.__controller?.state.mode,talking:window.__campaign?.talking,
  })).catch(()=>null),errors);
  throw error;
}finally{await browser.close();}
