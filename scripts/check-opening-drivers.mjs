// Start at the saved dawn checkpoint and exercise both seats on Léo's own motorcycle.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const url=process.argv[2]??"http://127.0.0.1:5173/?campaign=1";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
async function load(page) {
  await page.goto(url);
  await page.waitForFunction(()=>document.querySelector("#view")?.dataset.ready==="true");
  await page.locator("#play").click();
}
async function start(name) {
  const page=await browser.newPage({viewport:{width:960,height:640}});
  page.setDefaultTimeout(90000);
  await page.addInitScript(()=>{
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({campaign:{opening:"bike",flags:{nandoRang:true}}}));
  });
  await load(page);
  await page.waitForFunction(()=>__controller.state.canEnter);
  await page.keyboard.press("e");
  await page.getByRole("button",{name}).click();
  await page.waitForFunction(()=>__controller.state.mode==="drive"&&__campaign.ctx.state.opening==="crash");
  return page;
}
function pose(page) {
  return page.evaluate(()=>{
    const {mode,x,z,heading,speedKmh:kmh}=__controller.state;
    const nando=[...__castPeople].find(p=>p.kind==="passenger"&&p.id==="nando"&&p.root.parent===__scene);
    const leo=[...__castPeople].find(p=>p.kind==="player");
    const bike=__fleet.bike;
    const dx=nando&&leo?nando.root.position.x-leo.root.position.x:0,dz=nando&&leo?nando.root.position.z-leo.root.position.z:0;
    return {mode,x,z,heading,kmh,personal:__fleet.current.personal,nandoAhead:dx*Math.sin(bike.yaw)-dz*Math.cos(bike.yaw),seated:nando?.pose==="seat"&&leo?.pose==="seat",guided:__campaign.ctx.state.flags.nandoDrives};
  });
}
try {
  const guided=await start(/^Nando, you drive/);
  await guided.waitForFunction(()=>__controller.state.x> -1420);
  const first=await pose(guided);
  assert.ok(first.seated&&first.nandoAhead>.35&&first.guided);
  await load(guided);
  await guided.waitForFunction(()=>__controller.state.mode==="drive"&&__controller.state.speedKmh>3);
  const resumed=await pose(guided);
  assert.ok(resumed.x>-1428&&resumed.guided);
  await guided.waitForFunction(()=>__controller.state.mode==="foot",null,{timeout:120000}).catch(async e=>{console.log("Last guided pose",await pose(guided));throw e;});
  const parked=await pose(guided);
  assert.ok(Math.hypot(parked.x+1338.4,parked.z-3396)<7);
  assert.ok(!parked.guided);
  console.log("Nando drove, resumed and parked",JSON.stringify({first,resumed,parked}));
  if(await guided.locator('.campaign-call[data-phase="ringing"]').isVisible())await guided.keyboard.press("j");
  await guided.keyboard.press("f");
  await guided.waitForFunction(()=>__campaign.ctx.state.opening==="routes");
  const phone=guided.locator(".campaign-phone[open]");
  for(const name of [/^Go to the police/,/^Talk to the other gang/,/^Work for yourself/]){
    assert.equal(await phone.getByRole("button",{name}).isVisible(),true);
  }
  await phone.getByRole("button",{name:/^Go to the police/}).click();
  // The lead is chosen at the kerb and the trip to the station is Léo's to ride: no offer to skip it.
  await guided.waitForFunction(()=>__campaign.ctx.state.track==="police");
  assert.equal(await guided.getByRole("button",{name:/Skip the ride/}).count(),0);
  await guided.close();

  const manual=await start(/^I’ll drive/);
  const launch=await pose(manual);
  await manual.waitForTimeout(800); // no key repeats here: a W pressed while the menu closes is cleared with it
  await manual.keyboard.down("w");
  await manual.waitForFunction(from=>__controller.state.speedKmh>14 && Math.hypot(__controller.state.x-from.x,__controller.state.z-from.z)>4,launch);
  await manual.keyboard.up("w");
  const moving=await pose(manual);
  assert.ok(moving.seated&&moving.nandoAhead<-.35&&!moving.guided);
  assert.ok(Math.hypot(moving.x-launch.x,moving.z-launch.z)>2);
  await manual.keyboard.down("d");
  await manual.waitForFunction(heading=>__controller.state.heading-heading>.045,moving.heading);
  await manual.keyboard.up("d");
  await manual.keyboard.down("s");
  await manual.waitForFunction(()=>__controller.state.canExit);
  await manual.keyboard.press("e");await manual.keyboard.up("s");
  await manual.waitForFunction(()=>__controller.state.mode==="foot");
  await manual.close();

  const early=await start(/^Nando, you drive/);
  await early.waitForFunction(()=>__controller.state.x> -1436 && __controller.state.speedKmh>8);
  await early.keyboard.press("e");
  await early.waitForFunction(()=>__controller.state.mode==="foot");
  const stopped=await pose(early);
  assert.ok(stopped.x< -1400&&!stopped.guided);
  await early.waitForFunction(()=>__controller.state.canEnter);
  await early.keyboard.press("e");
  await early.waitForFunction(()=>__controller.state.mode==="drive");
  await early.close();
  console.log(JSON.stringify({nando:{first,resumed,parked,stopped},leo:{launch,moving}}));
} finally {await browser.close();}
