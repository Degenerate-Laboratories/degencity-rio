// Exercise the independent campaign and the normal map, race and ransom controls.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.argv[2]??"http://127.0.0.1:4274/";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on("pageerror",error=>{errors.push(error.message);console.error(error.message);});
  await page.routeWebSocket("**/*",()=>{});
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-quality","low");
    localStorage.setItem("rio-save",JSON.stringify({cash:80040,campaign:{
      opening:"routes",track:"money",minutes:120,clues:["C2"],notes:{"Three leads":"See Duda at Farol do Lido."},
      flags:{nandoRang:true,escortRiding:true},steps:{moneyJob:1,parcelPhase:2,runsDone:3,rideBeat:5},
      messages:{"mission:old-job":{who:"Duda",subject:"Last takings",lines:["My till."]}},
      lastPlace:{x:513,z:5511,yaw:0,name:"Farol do Lido"},
    }}));
  });
  await page.goto(new URL("?campaign&renderer=webgl2",base).href);
  async function play(){
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign);
  }
  await play();
  console.log("Campaign started");
  assert.deepEqual(await page.evaluate(()=>[
    __campaign.ctx.cash(),__campaign.objective()?.label??null,
    __campaign.ctx.state.steps.moneyJob??null,__campaign.ctx.state.flags.escortRiding??null,
    Object.keys(__campaign.ctx.state.messages??{}),
  ]),[80040,null,null,null,[]]);

  await page.keyboard.press("m");
  const map=page.locator("#map");
  const list=map.locator("#landmark-list");
  async function travel(id){
    await list.locator(`[data-travel="${id}"]`).click();
    await map.waitFor({state:"hidden"});
    // The panel closes before the destination and its nearby cast are ready for input.
    await page.waitForFunction(()=>!document.querySelector("#arrival-loading:not([hidden]), #shot-loading:not([hidden])"));
  }
  await list.locator('[data-id="race-atlantica"]').click();
  assert.match(await map.locator("#district-copy").textContent(),/First place.*20[.,]000/);
  assert.equal(await list.locator("[data-travel]:visible").count(),0);
  await map.getByRole("tab",{name:"Quest progression"}).click();
  assert.match(await map.locator("#quests-panel").textContent(),/Earn your own money/);
  assert.doesNotMatch(await map.locator("#quests-panel").textContent(),/Duda|Last takings/);
  await map.getByRole("tab",{name:"Cheats"}).click();
  await applyInPlace(page,()=>page.evaluate(()=>document.querySelector('button[data-code="gamedev"]').click()));
  await page.keyboard.press("m");
  assert.equal(await list.locator("[data-travel]:visible").count(),await list.locator("[data-id]").count());
  assert.equal(await list.locator('[data-travel="galeao"]').isDisabled(),true);
  await travel("race-atlantica");
  await page.waitForFunction(()=>window.__fleet.bike&&Math.hypot(__fleet.bike.x-__controller.state.x,__fleet.bike.z-__controller.state.z)<50);
  await page.locator("#hint").filter({hasText:"Get in a vehicle to race"}).waitFor();
  await page.keyboard.press("f");
  assert.equal(await page.evaluate(()=>!!__raceCar.sim.race),false,"an entrant needs a vehicle");

  // Mount the parked bike using the same controller as the other campaign QA
  // checks. F starts each race and countdown releases all three drivers.
  async function mountAtGrid(){
    await page.evaluate(()=>{if(!__fleet.mountPersonal())throw Error("Bike missing at arrival");__controller.ride();});
    // The walking prompt also contains the purse. Wait for the driving prompt.
    await page.locator("#hint").filter({hasText:"Enter race"}).waitFor();
    // The rider is loaded after mounting. F stays blocked while the cast loads.
    await page.locator("#shot-loading").waitFor({state:"hidden"});
  }
  await mountAtGrid();
  assert.match(await page.locator("#hint").textContent(),/20[.,]000/);
  await page.keyboard.press("f");
  await page.waitForFunction(()=>__raceCar.sim.race?.state==="countdown",null,{timeout:10000});
  assert.equal(await page.evaluate(()=>__scene.getObjectByName("Street race checkpoints").count===2*__raceCar.sim.race.gates.length),true);
  assert.deepEqual(await page.evaluate(()=>__raceCar.sim.race.entrants.slice(1).map(e=>e.car.spec.id)),["jaguar","garra"]);
  assert.equal(await page.evaluate(()=>__raceCar.sim.race.entrants.length),3);
  await page.keyboard.press("f");
  await page.waitForFunction(()=>!__raceCar.sim.race&&__raceCar.sim.cars.length===1);
  assert.equal(await page.evaluate(()=>__money.wallet.cash),80040);
  await page.keyboard.press("f");
  if(process.env.RIO_RACE_FRAMES){
    await page.waitForFunction(()=>__raceCar.sim.race?.clock<1.15);
    await page.screenshot({path:process.env.RIO_RACE_FRAMES+"/grid.jpg"});
    await page.waitForFunction(()=>__raceCar.sim.race?.clock<.07);
    await page.screenshot({path:process.env.RIO_RACE_FRAMES+"/go.jpg"});
  }
  await page.waitForFunction(()=>__raceCar.sim.race?.state==="running");
  console.log("Atlântica grid and countdown passed");
  await page.keyboard.down("w");
  try{await page.waitForFunction(()=>__raceCar.sim.race?.entrants[0].passed>0,null,{timeout:20000});}finally{await page.keyboard.up("w");}
  // Traverse each remaining gate in order using the actual Race.step
  // crossing rule. The main loop, rather than this probe, settles the prize.
  const finishSprint=()=>page.evaluate(()=>{
    const race=__raceCar.sim.race,entrant=race.entrants[0];
    for(let i=entrant.next;i<race.gates.length;i++){
      const g=race.gates[i];
      entrant.last={x:g.x-g.fx,y:g.y,z:g.z-g.fz};
      Object.assign(entrant.car.pos,{x:g.x+g.fx,y:g.y+.5,z:g.z+g.fz});
      race.step(1/120);
    }
  });
  await finishSprint();
  await page.waitForFunction(()=>__money.wallet.cash===100040&&!__raceCar.sim.race);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.flags["raceWon:atlantica"]),true);

  // Crossing R$ 100,000 opens the legit route choice automatically. Book and
  // cancel the meeting once so the paid race can be replayed before a new call.
  const choice=page.getByRole("dialog",{name:"Choose how to reach Tomé"});
  const book=async()=>{
    await choice.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true}).click();
    await page.waitForFunction(()=>__campaign.ctx.state.flags.paymentMeeting===true);
    assert.match(await page.evaluate(()=>__campaign.objective().label),/Ring the bell/);
  };
  await book();
  await page.waitForFunction(()=>{__campaign.skipLine();return !__campaign.talking&&!__campaign.inCall;});
  await page.evaluate(()=>__campaign.phoneActions().find(a=>a.label.startsWith("Cancel the gate meeting")).pick());
  await page.waitForFunction(()=>{__campaign.skipLine();return !__campaign.talking&&!__campaign.ctx.state.flags.paymentMeeting;});

  // Replay at full ransom balance. The F prompt at a race grid must be
  // able to start another race even when calling Tomé is available.
  await page.keyboard.press("m");
  await travel("race-atlantica");
  await mountAtGrid();
  assert.match(await page.locator("#hint").textContent(),/Prize already paid/);
  await page.keyboard.press("f");
  await page.waitForFunction(()=>__raceCar.sim.race?.state==="running");
  await finishSprint();
  await page.waitForFunction(()=>!__raceCar.sim.race);
  assert.equal(await page.evaluate(()=>__money.wallet.cash),100040);

  await page.keyboard.press("m");
  await list.locator('[data-id="race-atlantica"]').click();
  assert.match(await map.locator("#district-copy").textContent(),/Prize already paid/);
  for(const [id,x,z] of [["dopa",-746,6420],["ilha-do-vento",3950,6040]]){
    await travel(id);
    assert.ok(await page.evaluate(([x,z])=>Math.hypot(__controller.state.x-x,__controller.state.z-z)<20,[x,z]),id+" arrival");
    await page.keyboard.press("m");
  }
  await travel("quiosque");
  assert.ok(await page.evaluate(()=>Math.hypot(__controller.state.x-508.8,__controller.state.z-5590.3)<30));
  await page.reload();
  await play();
  assert.equal(await page.evaluate(()=>__money.wallet.cash),100040);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.flags["raceWon:atlantica"]),true);
  await page.waitForFunction(()=>__campaign.phoneActions().some(a=>a.label==="Choose how to reach Tomé"));
  await page.evaluate(()=>__campaign.phoneActions().find(a=>a.label==="Choose how to reach Tomé").pick());
  await book();
  assert.deepEqual(errors,[]);
  console.log("PASS old dispatch save, open earning, race marker and grid, cancel, checkpoint, prize and reload, gamedev landmark travel, and Tomé’s call");
}finally{await browser.close();}
