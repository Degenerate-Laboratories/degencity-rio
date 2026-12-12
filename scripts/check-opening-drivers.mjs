// Start at the saved dawn checkpoint and exercise both seats on Léo's own motorcycle.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const url=process.argv[2]??"http://127.0.0.1:5173/?campaign=1";
const out=process.argv[3];
if(out)await mkdir(out,{recursive:true});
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
  await page.waitForFunction(()=>__controller.state.canEnter&&document.querySelector("#shot-loading").hidden);
  await page.keyboard.press("e");
  await page.getByRole("button",{name}).click();
  await page.waitForFunction(()=>__controller.state.mode==="drive"&&__campaign.ctx.state.opening==="crash");
  await page.waitForFunction(()=>{
    const occupants=[...__castPeople].filter(p=>(p.kind==="player"||p.kind==="passenger")&&p.root.parent===__scene);
    return occupants.length===2&&occupants.every(p=>p.actor&&p.actor.clip===p.motorcycleClip);
  });
  return page;
}
function pose(page) {
  return page.evaluate(()=>{
    const {mode,x,z,heading,speedKmh:kmh}=__controller.state;
    const nando=[...__castPeople].find(p=>p.kind==="passenger"&&p.id==="nando"&&p.root.parent===__scene);
    const leo=[...__castPeople].find(p=>p.kind==="player");
    function seated(p){
      const a=p?.actor;
      if(!a||!["motorcycle","pillion"].includes(a.clip))return;
      const point=name=>a.root.worldToLocal(a.bone(name).getWorldPosition(a.root.position.clone()));
      const hip=point("hips"),chest=point("chest"),leftKnee=point("leftLowerLeg"),rightKnee=point("rightLowerLeg");
      const pair=name=>[point("left"+name).toArray(),point("right"+name).toArray()];
      const shoulders=pair("UpperArm");
      return {clip:a.clip,hip:hip.toArray(),lean:chest.x-hip.x,shoulderTurn:shoulders[0][2]-shoulders[1][2],
        kneeWidth:leftKnee.x-rightKnee.x,feet:pair("Foot"),hands:pair("Hand")};
    }
    const friend=seated(nando),player=seated(leo);
    return {mode,x,z,heading,kmh,personal:__fleet.current.personal,nandoAhead:friend&&player?friend.hip[2]-player.hip[2]:0,
      seated:!!friend&&!!player,guided:__campaign.ctx.state.flags.nandoDrives,friend,player};
  });
}
function fits(occupants){
  for(const occupant of [occupants.player,occupants.friend]){
    assert.ok(Math.abs(occupant.lean)<.04&&Math.abs(occupant.shoulderTurn)<.06,"chest is square over the pelvis");
    assert.ok(occupant.kneeWidth>.28,"knees straddle the bike");
    assert.ok(occupant.feet.every(([x,y])=>Math.abs(x)>.17&&Math.abs(y-.484)<.025),"feet reach both pegs");
    if(occupant.clip==="motorcycle")assert.ok(occupant.hands.every(([x,y,z])=>
      Math.abs(Math.abs(x)-.285)<.04&&Math.abs(y-1.138)<.045&&Math.abs(z-.295)<.045),`wrists reach both grips: ${JSON.stringify(occupant.hands)}`);
  }
}
async function still(page,name){
  if(!out)return;
  await page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:87});
  await page.evaluate(()=>{
    const camera=window.__camera,original=camera.lookAt;
    camera.lookAt=function(...target){
      const bike=window.__fleet.bike;
      if(!bike)return original.apply(this,target);
      const sin=Math.sin(bike.yaw),cos=Math.cos(bike.yaw);
      this.position.set(bike.x+2.65*cos+.58*sin,bike.y+1.48,bike.z+2.65*sin-.58*cos);
      return original.call(this,bike.x,bike.y+.90,bike.z);
    };
    window.restoreReviewCamera=()=>{camera.lookAt=original;delete window.restoreReviewCamera;};
  });
  try{
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:join(out,name+"-side.jpg"),type:"jpeg",quality:92});
  }finally{await page.evaluate(()=>window.restoreReviewCamera());}
}
try {
  const guided=await start(/^Nando, you drive/);
  await guided.waitForFunction(()=>__controller.state.x> -1420);
  const first=await pose(guided);
  assert.ok(first.seated&&first.nandoAhead>.35&&first.guided);await still(guided,"nando-driving");fits(first);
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
  const maps=guided.locator('#phone.up[data-page="maps"]');
  await maps.waitFor();
  for(const path of ["police","paid","gang"]){
    assert.equal(await maps.locator(`[data-path="${path}"]`).isVisible(),true);
  }
  await maps.locator('[data-path="police"]').click();
  await guided.keyboard.press("Escape");
  await guided.locator("#phone.up").waitFor({state:"hidden"});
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
  assert.ok(moving.seated&&moving.nandoAhead<-.35&&!moving.guided);await still(manual,"leo-driving");fits(moving);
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
