// make check-campaign-gang BASE=http://127.0.0.1:4440. The gang lead's S1 (docs/GANG-ROUTE.md): the lead picked at
// breakfast, the Pluma Dourada sit-down (5.01–5.02), the drive with Thaís and Bruna and the chasers, the police held at
// the boca, the quadra, the walk up to Casa do Neblina, the vouch (5.03) and a reload at "Stay close". The page plays a
// regular campaign save (no ?story=, ?review= or QA session); scenes are skipped with N, travel with the gang skip.
// S2 (G6) carries on from the reload: Stay close → the party laje at sundown (5.20–5.21) → the baile live (crowd and
// projector) → hold F at Neide's kiosk → the batismo count → Kauã's clip and two lines over black → Hospital do Leme at
// the knockout rule's clock (Day 2 14:00 with Tiziu as the ally, 15:00 without).
// S3 (G4, the bucket) sits between them: from the reload, hold F at the Casa's back gate → the set-up (5.04) → the live
// window, where Léo shoots Fabinho after the hand → the table after and the close (5.05–5.06) → Neblina down the back
// route → a reload at step 9. Then the gang:bucket jump scripts all five outcomes from a fresh page each: shoot at
// +1 s (kill first), shoot at −0.5 s (early), F at +2 s (the bullet), nothing (miss), shoot Tiziu (wrong man).
// S4 (G5) runs from the regular back gate through the surf, waterborne shot, Forte chase, marina and garage. Fresh checkpoint
// runs verify the spotted branch and the road retry. Keyboard drives and swims; target coordinates aim the test round.
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "@playwright/test";
import {applyInPlace} from "./qa-in-place.mjs";
import gangTimeline from "../public/film/endings/gang-timeline.json" with {type:"json"};

const args=process.argv.slice(2);
const [address="http://127.0.0.1:4440",out=args.includes("--kill")?"artifacts/gang-check/kill":"artifacts/gang-check"]=args.filter(arg=>!arg.startsWith("--"));
const startUrl=new URL(address);
if(args.includes("--gl")||args.includes("--g5-offline")){startUrl.searchParams.set("renderer","webgl2");startUrl.searchParams.set("campaign","1");}
const base=startUrl.href;
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.error("pageerror",e.message);});
  if(args.includes("--gl"))await page.addInitScript(()=>localStorage.setItem("rio-quality","low"));
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();await page.waitForFunction(()=>!!window.__campaign);};
  const shot=name=>page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:84});
  const steps=()=>page.evaluate(()=>({...window.__campaign.ctx.state.steps,flags:window.__campaign.ctx.state.flags,track:window.__campaign.ctx.state.track}));
  const clock=()=>page.evaluate(()=>window.__campaign.ctx.state.minutes);
  const inspect=()=>page.evaluate(()=>{const i=window.__campaign.gangInspect();return JSON.parse(JSON.stringify({...i,drive:i.drive&&{...i.drive,hit:undefined}}));});
  const bucket=()=>page.evaluate(()=>window.__campaign.gangInspect().bucket);
  // The live window: wait until Fabinho's clock passes `at` (seconds from his hand going under the shirt).
  const windowAt=at=>page.waitForFunction(at=>{const b=window.__campaign.gangInspect().bucket;return !b||b.outcome||b.t>=b.hand+at;},at,{timeout:40000,polling:16});
  // Léo stays in his chair: aiming is a turn of the seat (yaw only, eye level), then a real left click.
  const aimAt=who=>page.evaluate(who=>{const b=window.__campaign.gangInspect().bucket,t=b.cast[who],s=b.seat;window.__campaign.ctx.seat({x:s.x,y:s.y,z:s.z,yaw:Math.atan2(t.x-s.x,-(t.z-s.z))});},who);
  const trigger=async()=>{await page.mouse.down();await page.waitForTimeout(50);await page.mouse.up();};
  async function openWindow(){
    await page.waitForFunction(()=>window.__campaign.gangInspect().bucket?.started,undefined,{timeout:60000});
    if(!await page.evaluate(()=>!!document.pointerLockElement)){
      await page.locator("#view").click({position:{x:640,y:360}});
      await page.waitForFunction(()=>!!document.pointerLockElement,undefined,{timeout:5000});
    }
    const b=await bucket();
    assert.equal((await steps()).gang,7,"the live window");
    assert.equal(await page.evaluate(()=>document.getElementById("hint")?.textContent),"F · Stand","Stand on screen");
    assert.ok(b.hand>=b.walk,"the hand after the walk");
    return b;
  }
  const boatPhase=phase=>page.waitForFunction(phase=>window.__campaign.ctx.state.steps.gang===phase,phase);
  const boatView=()=>page.evaluate(()=>window.__campaign.gangInspect().boat);
  const helmState=()=>page.evaluate(()=>({...window.__controller.state}));
  const waitForSwim=()=>page.waitForFunction(()=>window.__controller.swim.swimming);
  async function overboard(){
    await boatPhase(10);
    await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.boarding);
    await page.locator("#view").focus();
    await page.keyboard.press("f");
    await boatPhase(11);
    await waitForSwim();
    await shot("g5-overboard");
  }
  async function shootRat(){
    const marked=()=>page.evaluate(()=>!!window.__scene.getObjectByName("Rio campaign · faisca")?.getObjectByName("raid-marker")?.visible);
    assert(await marked(),"Sorriso has the red arrow");
    await shot("g5-sorriso");
    const result=await page.evaluate(()=>{
      const {rat}=window.__campaign.gangInspect().boat;
      const gun=window.__gun,ammo=gun.ammo;
      for(const height of [.94,.73,1.37,1.62]){
        if(window.__campaign.ctx.state.steps.gang!==11)break;
        gun.shoot({x:rat.x,y:rat.y+height,z:rat.z});
      }
      return {used:ammo-gun.ammo,swim:window.__controller.swim};
    });
    assert(result.used>0&&result.swim.swimming&&!result.swim.underwater,"sidearm rounds leave the surface");
    await boatPhase(12);
    assert.equal(await marked(),false,"swimming back clears the target");
  }
  async function swimToBreakers(){
    await page.keyboard.down("w");
    try{
      await page.waitForFunction(()=>window.__controller.state.x<-935);
    }finally{await page.keyboard.up("w");}
  }
  async function swimToBoat(){
    await page.keyboard.down("s");
    try{
      await page.waitForFunction(()=>{
        const boat=window.__campaign.gangInspect().boat,me=window.__controller.state;
        return Math.hypot(boat.x-me.x,boat.z-me.z)<5;
      });
    }finally{await page.keyboard.up("s");}
    await page.keyboard.press("f");
    await boatPhase(13);
  }
  async function driveTo(at,radius,{until={},bike=false,limit=65}={}){
    const pressed=new Set();
    const stop=async()=>{for(const key of pressed)await page.keyboard.up(key);};
    const began=Date.now();
    try{
      while(Date.now()-began<55000){
        const {me,stage}=await page.evaluate(()=>({me:{...window.__controller.state},stage:{...window.__campaign.ctx.state.steps}}));
        if(Object.keys(until).length&&Object.entries(until).every(([key,value])=>stage[key]===value))return;
        const distance=Math.hypot(me.x-at.x,me.z-at.z);
        if(distance<radius)return;
        const wanted=Math.atan2(at.x-me.x,me.z-at.z)-me.heading;
        const delta=Math.atan2(Math.sin(wanted),Math.cos(wanted));
        const deadband=bike?.075:.13,brake=bike&&(me.speedKmh>limit||Math.abs(delta)>.43&&me.speedKmh>17);
        const keys=[brake?"s":"w",delta>deadband?"d":delta< -deadband?"a":""].filter(Boolean);
        for(const key of pressed)if(!keys.includes(key)){await page.keyboard.up(key);pressed.delete(key);}
        for(const key of keys)if(!pressed.has(key)){await page.keyboard.down(key);pressed.add(key);}
        await page.waitForTimeout(bike?65:85);
      }
      assert.fail("Vehicle never reached "+JSON.stringify(at)+" from "+JSON.stringify(await helmState()));
    }finally{await stop();}
  }
  const transferBeat=beat=>page.waitForFunction(beat=>window.__campaign.gangInspect().garageBeat===beat,beat,{timeout:20000});
  async function checkGetaway(reloadAtQuay=false){
    const route=await page.evaluate(async()=>{
      const {seaCourse,harbourChannel,marinaMoor,marinaBike,streetCourse,garageMouth,garageInside}=await import("/src/campaign/gang-boat-places.ts");
      return {seaCourse,harbourChannel,marinaMoor,marinaBike,streetCourse,garageMouth,garageInside};
    });
    const began=Date.now();
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars()),3);
    assert.equal((await boatView()).launches,2);
    assert.equal((await boatView()).flotilla.parties,14);
    assert.match(await page.locator("#view").getAttribute("data-ocean"),/^Coastal (swells|FFT)$/);
    // Boarding changes the step before the new crew is ready to accept input.
    // Wait for the player's action prompt and the cast hold to clear.
    await page.waitForFunction(()=>document.querySelector("#shot-loading").hidden &&
      document.querySelector("#hint").textContent.includes("Pop smoke"),undefined,{timeout:30000});
    await page.keyboard.press("f");
    await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.screen>0,undefined,{timeout:5000});
    await shot("g5-escape-start");
    for(const [i,at] of route.seaCourse.entries()){
      await driveTo(at,i===2?10:at.radius-4,{until:{gang:14}});
      if(i===0||i===3){
        const fleet=(await boatView()).flotilla;
        console.log("Forte gate",i+1,fleet);
        assert.ok(fleet.crashes&&fleet.calls,"Patrol collision and guest reactions");
      }
      if(i===1)await shot("g5-patrol-pass");
    }
    await boatPhase(14);
    await transferBeat(0);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars()),0,"Forte breaks pursuit before the marina");
    for(const at of route.harbourChannel)await driveTo(at,at.radius-2);
    await driveTo(route.marinaMoor,7);
    await page.waitForFunction(()=>Math.abs(window.__controller.boat?.speed??0)<7);
    await page.keyboard.press("f");
    await transferBeat(1);
    await shot("g5-mooring");
    if(reloadAtQuay){
      await page.reload();await play();await transferBeat(1);
      assert.equal(await page.evaluate(()=>!!window.__controller.boat),false,"quay reload keeps the mooring");
    }
    const bike=route.marinaBike;
    // Face the waiting bike from the actual disembark point, then walk and mount it.
    const at=await helmState(),yaw=Math.atan2(bike.x-at.x,at.z-bike.z);
    await page.evaluate(yaw=>{const {ctx}=window.__campaign;ctx.travel({...ctx.player,name:"Marina da Glória · quay"},yaw,ctx.state.bikePlace);},yaw);
    await page.locator("#view").focus();
    await page.keyboard.down("w");
    try{await page.waitForFunction(()=>window.__controller.state.canEnter,undefined,{timeout:15000});}
    finally{await page.keyboard.up("w");}
    await page.keyboard.press("e");
    await transferBeat(2);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.ridingBike()),true);
    assert.ok(await page.evaluate(()=>window.__campaign.ctx.stars())>=2);
    for(const at of route.streetCourse)await driveTo(at,at.radius-5,{bike:true});
    await page.waitForFunction(()=>window.__heat.unitList.some(unit=>unit.type==="viatura"),undefined,{timeout:12000});
    await shot("g5-street-pursuit");
    await driveTo(route.garageMouth,3,{bike:true,limit:26});
    await driveTo(route.garageInside,2,{bike:true,limit:18,until:{gangEscape:3}});
    await transferBeat(3);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars()),0);
    await page.waitForFunction(()=>window.__story?.scene==="5.10",undefined,{timeout:30000});
    await shot("g5-garage");
    // Let the three recorded lines and the story director's hand-off run.
    await boatPhase(15);
    const arrival=await helmState();
    assert.ok(Math.hypot(arrival.x+945,arrival.z-5397)<100,"back at the Casa do Neblina path");
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars()),0);
    console.log("G5 · Forte, marina, motorcycle and garage",((Date.now()-began)/1000).toFixed(1),"s wall time");
  }
  async function openBoatCheckpoint(id){
    await page.goto(base);
    await page.evaluate(async id=>{
      const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
      localStorage.setItem("rio-save",JSON.stringify(qaCheckpoint(id)));sessionStorage.clear();
    },id);
    await page.reload();await play();
  }
  async function skipStory(through){
    await page.waitForFunction(()=>!!window.__story?.scene,undefined,{timeout:60000});
    const seen=[];
    for(let i=0;i<40;i++){
      const scene=await page.evaluate(()=>window.__story?.scene);
      if(!scene)break;
      if(!seen.includes(scene)){seen.push(scene);await page.waitForTimeout(2500);await shot("story-"+scene);}
      await page.keyboard.press("n");await page.waitForTimeout(700);
    }
    await page.waitForFunction(()=>!window.__story,undefined,{timeout:30000});
    assert.ok(seen.includes(through),"story played "+seen.join(", ")+", expected "+through);
    console.log("story",seen.join(" → "));
  }

  async function checkConvoy(){
    await page.waitForFunction(()=>window.__campaign.ctx.state.flags.gangHospitalWake&&!document.querySelector("#hud[data-cinematic]"),
      undefined,{timeout:30000});
    await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.id==="davi-19"&&p.kind==="campaign"&&p.visible));
    const walkout=await page.evaluate(()=>{
      const {ctx}=window.__campaign,{x,z}=ctx.player;
      return {x,z,clear:!ctx.streetBlocked(x,z,.35)};
    });
    assert.ok(walkout.clear,"clinic exit is walkable");
    await shot("g7-hospital-walkout");
    await page.locator("#view").focus();
    await page.keyboard.down("w");
    try{await page.waitForFunction(()=>window.__story?.scene==="5.30",undefined,{timeout:18000});}
    finally{await page.keyboard.up("w");}
    await skipStory("5.30");
    assert.equal(await page.evaluate(()=>window.__campaign.objective()?.label),"Start the raid");
    await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.id==="davi-19"&&p.kind==="campaign"&&p.visible));
    await shot("g7-crew-ready");
    await page.locator("#view").focus();await page.keyboard.press("f");
    await page.waitForFunction(()=>window.__campaign.gangInspect().convoy);
    const stopped=await page.evaluate(()=>window.__campaign.ctx.state.minutes);
    await page.waitForFunction(()=>document.querySelector(".raid-sight")?.dataset.state==="live");
    await page.mouse.move(640,360);await page.mouse.down();
    try{await page.waitForFunction(()=>document.querySelector(".raid-sight meter")?.value>.025,undefined,{timeout:5000});}
    finally{await page.mouse.up();}
    const impact=await page.evaluate(()=>{
      const {ctx}=window.__campaign;
      const run=window.__raidRun, before=ctx.state.steps.raidTank;
      run.impact({...ctx.player,y:ctx.ground(ctx.player.x,ctx.player.z),bystanders:20});
      const afterResidents=ctx.state.steps.raidResidents??0;
      run.testRocket();
      return {before,after:ctx.state.steps.raidTank,afterResidents,failing:run.failing,damage:run.rocketDamage};
    });
    assert.equal(impact.afterResidents,0,"resident hits do not affect convoy success");
    assert.equal(impact.failing,false);
    assert.equal(impact.damage,6);
    assert.equal(impact.after,impact.before-impact.damage,"one rocket removes six armour points");
    await page.waitForFunction(()=>document.querySelector(".raid-factions:not([hidden])")?.textContent.includes("Marimbondos"));
    await shot("g8-rpg-hit");
    await page.waitForTimeout(10000);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.minutes),stopped,"raid clock frozen");
    // Preserve the column until the halfway checkpoint so the scripted failure tests that restart mark.
    const preserve=async predicate=>page.waitForFunction(predicate,undefined,{timeout:240000,polling:100});
    await preserve(()=>{
      const c=window.__campaign,{ctx}=c,run=c.gangInspect().convoy;
      if(!run)return false;
      ctx.state.steps.raidTank=Math.max(80,ctx.state.steps.raidTank);ctx.recoverAtClinic();
      return ctx.state.steps.raidRunFrom===run.halfway;
    });
    const halfway=await page.evaluate(()=>{
      const c=window.__campaign,{ctx}=c;
      ctx.state.steps.raidTank=window.__raidRun.rocketDamage;window.__raidRun.testRocket();
      return {from:ctx.state.steps.raidRunFrom,armour:ctx.state.steps.raidTank,failing:c.gangInspect().convoy.failing};
    });
    assert.equal(halfway.armour,0);assert.equal(halfway.failing,true);
    await page.waitForFunction(()=>document.querySelector(".raid-run")?.textContent.includes("Lead pickup lost"));
    await shot("g8-lead-pickup-burning");
    await page.waitForFunction(()=>window.__campaign.ctx.state.steps.raidTank===100,undefined,{timeout:10000});
    const reset=await page.evaluate(()=>window.__campaign.gangInspect().convoy.distance);
    assert.ok(Math.abs(reset-halfway.from)<12,"restart starts halfway up the climb");
    await preserve(()=>{
      const c=window.__campaign,convoy=c.gangInspect().convoy;
      c.ctx.state.steps.raidTank=Math.max(80,c.ctx.state.steps.raidTank);c.ctx.recoverAtClinic();
      return convoy&&convoy.distance>=convoy.advanceLimit&&convoy.advanceLimit<convoy.gate;
    });
    await page.waitForTimeout(1600);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.gang),22,"passive convoy stops at the last launcher");
    await shot("g8-final-launcher");
    // Isolate the clear condition from pointer-lock and shot transport, which were exercised at the start.
    const sites=await page.evaluate(()=>window.__raidRun.sites.map(site=>site.m));
    assert.equal(new Set(sites).size,sites.length,"each fixed G8 roadside wave has one site");
    await page.evaluate(()=>window.__raidRun.testClearRoadblock());
    await page.waitForFunction(()=>{
      const c=window.__campaign,run=c.gangInspect().convoy;
      return c.ctx.state.steps.gang===23||run&&window.__raidRun.advanceLimit===run.gate;
    });
    await preserve(()=>{
      const c=window.__campaign;
      if(c.ctx.state.steps.gang===23)return true;
      c.ctx.state.steps.raidTank=Math.max(80,c.ctx.state.steps.raidTank);c.ctx.recoverAtClinic();
      return false;
    });
    assert.ok(await page.evaluate(()=>{
      const {ctx}=window.__campaign,{x,z}=ctx.player;
      return !ctx.streetBlocked(x,z,.35)&&ctx.armory.firearm;
    }),"armed handoff to a walkable arrival");
    await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.id==="davi-19"&&p.kind==="campaign"&&p.visible));
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.minutes),stopped,"clock still frozen at the gate");
    await shot("g8-alto-da-coruja-gate");
  }

  async function checkFinale(outcome){
    const advance=async label=>{
      await page.waitForFunction(text=>window.__campaign.objective()?.label.includes(text),label);
      await page.evaluate(()=>{
        const c=window.__campaign,a=c.objective();
        c.ctx.travel(a.at,a.at.arrivalHeading);a.use(c.ctx);c.ctx.save();
      });
    };
    const waitForChoice=async label=>{
      const button=page.getByRole("button",{name:label,exact:true});
      const timeout=Date.now()+60000;
      while(!await button.isVisible()){
        assert.ok(Date.now()<timeout,"standoff choice available: "+label);
        await page.evaluate(()=>window.__campaign.skipLine(false));
        await page.waitForTimeout(200);
      }
      await button.click();
    };
    const stopped=await clock();
    await advance("Take Alto da Coruja");
    await page.waitForFunction(()=>window.__campaign.ctx.state.rivalRecovery?.foot.campaign.flags.rivalAssault);
    await page.waitForFunction(()=>window.__scene.getObjectByName("Neblina's lead pickup"));
    await page.evaluate(async()=>{
      const {people}=await import("/src/client/phone/contacts.ts");
      const s=window.__campaign.ctx.state;
      if(people.some(p=>["Seu Aurélio","Sabiá","Luz","Dona Bete"].includes(p.name)&&p.known(s)))
        throw new Error("Aurélio's contacts unlocked in the gang finale");
    });
    await page.reload();await play();
    await page.waitForFunction(()=>window.__campaign.ctx.state.rivalRecovery?.foot.campaign.flags.rivalAssault);
    assert.equal((await steps()).rivalCorujas,12,"fresh G9 checkpoint has twelve defenders");
    await advance("Unhook the east wicket");
    await page.waitForFunction(()=>{
      const ridge=window.__rivalFight?.ridge;
      const allyCount=window.__campaign.ctx.state.flags.gangAlly?3:2;
      return ridge&&[...window.__castPeople].filter(p=>p.kind==="gang ally"&&p.root.position.x<ridge.x+35.6).length===allyCount;
    },undefined,{timeout:25000});
    const crew=await page.evaluate(()=>[...window.__castPeople].filter(p=>p.kind==="gang ally").map(p=>({side:p.raidSide,damageable:p.damageable})));
    assert.ok(crew.length>=2&&crew.every(p=>p.side==="ally"&&!p.damageable),"green-marked gang allies are protected");
    await page.waitForFunction(()=>{
      const t=window.__rivalFight?.fight;
      return t?.live.size>0&&t.aimLimit===2;
    },null,{timeout:30000});
    assert.equal(await page.locator(".raid-factions").innerText(),"Marimbondos · green / Corujas · red");
    assert.equal(await page.locator(".rival-fight").innerText(),"Corujas left: 12");
    if(args.includes("--s6")){
      const framed=await page.evaluate(()=>{
        const {ctx}=window.__campaign,{nav}=window.__rivalFight;
        const ally=[...window.__castPeople].find(p=>p.id==="davi-19"&&p.kind==="gang ally"&&p.visible);
        if(!ally?.raidMarker?.visible)return false;
        const {x,y,z}=ally.position,to={x,y:y+1.45,z};
        for(let i=0;i<32;i++){
          const yaw=i*Math.PI/16,from={x:x+Math.sin(yaw)*39.5,y:y+7.75,z:z+Math.cos(yaw)*39.5};
          if(from.y<ctx.ground(from.x,from.z)+1||!nav.sees(from,{x,y:y+2.6,z}))continue;
          ctx.shot(from,to,10,undefined,true);
          return true;
        }
        return false;
      });
      assert.ok(framed,"unobstructed 40 m camera found for Neblina's yard marker");
      await page.waitForFunction(()=>{
        const person=[...window.__castPeople].find(p=>p.id==="davi-19"&&p.kind==="gang ally");
        return person?.raidMarker?.visible&&Math.abs(window.__camera.position.distanceTo(person.position)-40)<2;
      });
      await shot("g9-yard-allies-40m");
      await page.evaluate(()=>window.__campaign.ctx.endShot());
    }else await shot("g9-yard-allies");
    await advance("Lift the kennel latch");
    await page.waitForFunction(()=>window.__campaign.ctx.state.rivalRecovery?.last.campaign.flags.farofaFree);
    await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.id==="serginho"&&p.kind==="gang ally"));
    assert.ok((await steps()).rivalCorujas<=12,"the gang yard uses its own roster");
    await shot("g9-kennel");
    await advance("Drive Os Corujas out");
    let retried=false;
    // Apply single combat hit notifications, then let the real spawner deliver each reinforcement.
    for(let i=0;i<12&&(await steps()).rivalCorujas>0;i++){
      await page.waitForFunction(()=>{
        const c=window.__campaign;
        if(c.ctx.scenePending)c.skipLine(false);
        return window.__rivalFight.fight.live.size||window.__rivalFight.fight.left===0;
      },null,{timeout:45000});
      const sample=await page.evaluate(()=>{
        const c=window.__campaign,{fight}=window.__rivalFight;
        const before=fight.left,active=fight.live.size,waves=fight.waves;
        const g=[...fight.live.keys()].find(g=>g.p.health>0);
        if(g){g.p.health=0;c.castHit(g.p,g.p.root.position,true);}
        return {before,after:fight.left,active,waves};
      });
      assert.ok(sample.active<=6&&sample.waves<=2,"defender and wave budgets");
      assert.equal(sample.after,sample.before-(sample.active?1:0));
      if(args.includes("--s6")&&!retried&&sample.waves===1){
        await page.evaluate(()=>window.__campaign.rivalDown());
        await page.getByRole("dialog",{name:"Knocked down · back to the last recovery point"}).waitFor();
        await page.keyboard.press("Space");
        await page.waitForFunction(left=>window.__rivalFight?.fight.left===left&&!window.__campaign.busy,sample.after,{timeout:30000});
        assert.equal((await steps()).rivalCorujas,sample.after,"knockdown keeps yard casualties");
        retried=true;
      }
    }
    if(args.includes("--s6"))assert.ok(retried,"retry exercised during relief");
    await page.waitForFunction(()=>{
      const c=window.__campaign,{fight}=window.__rivalFight;
      return fight.left===0&&fight.live.size===0&&fight.waves===2&&c.ctx.state.flags.tomeKey&&
        c.objective()?.label.includes("framed photo");
    });
    await page.waitForTimeout(4500);
    assert.equal(await page.locator(".rival-fight").innerText(),"Corujas left: 0");
    assert.deepEqual(await page.evaluate(()=>[window.__rivalFight.fight.live.size,window.__rivalFight.fight.waves]),[0,2]);
    await advance("Inspect the framed photo");
    await advance("Face Tomé");
    if(outcome==="kill"){
      await waitForChoice("Raise the gun");
      await waitForChoice("Shove Luana and fire");
    }else await waitForChoice("Let Tomé live");
    const ending="rival-"+outcome;
    await page.waitForFunction(id=>{
      const c=window.__campaign;
      c.skipLine(false);
      return c.ctx.state.ending===id;
    },ending,{timeout:60000,polling:200});
    assert.equal(await clock(),stopped,"deadline stays frozen through G9 and ending");
    const film=page.locator(`dialog.ending-film[data-variant="gang"][data-ending="${ending}"]`);
    await film.waitFor();
    const title=outcome==="kill"?"A cadeira":"Dia cinco";
    const cut=gangTimeline.cuts.find(c=>c.id===ending);
    const lastShot=cut?.scenes.findLast(scene=>!scene.black);
    assert.equal(lastShot?.id,outcome==="kill"?"rival-chair":"gang-bruna-date","last live shot of "+title);
    // The chair now appears more than two minutes in. Allow for the film's
    // runtime and time spent holding for the cast or scenery on slower GPUs.
    await page.waitForFunction(id=>document.querySelector(".ending-film")?.dataset.scene===id,
      lastShot.id,{timeout:Math.ceil((lastShot.start+60)*1000)});
    await page.locator("dialog.ending-credits").waitFor({timeout:90000});
    await page.locator("dialog.ending-credits").getByRole("heading",{name:title,exact:true}).waitFor();
    await page.getByRole("button",{name:/^Skip (credits|slideshow)$/}).click();
    await page.getByRole("button",{name:"Replay ending"}).waitFor({timeout:120000});
    await page.getByRole("heading",{name:title,exact:true}).waitFor();
    assert.equal(await clock(),stopped,"deadline stays frozen through the results screen");
    await shot("g9-"+outcome);
    console.log("G9 ·",title,"·",ending,"· clock",stopped);
  }

  if(args.includes("--g5-offline")){
    // Serve the production build. A Test start and every recording must survive an offline reload.
    await page.goto(base);
    await page.locator('#view[data-ready="true"]').waitFor();
    await page.locator("#play").click();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:240000});
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const code=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await code.fill("playtest");
    await applyInPlace(page,()=>code.press("Enter"));
    await page.locator("#map-button").click();await page.locator("#saves-tab").click();await page.locator("#load-game").click();
    await page.locator("details.test-starts summary").click();
    await page.getByRole("button",{name:"Neblina · inside the garage",exact:true}).click();
    await transferBeat(3);
    await page.context().setOffline(true);
    const navigation=await page.reload();
    assert(navigation?.fromServiceWorker(),"production reload used the installed offline worker");
    await play();
    await page.waitForFunction(()=>window.__story?.scene==="5.10");
    const localLines=await page.evaluate(async()=>{
      const ids=["5.08.02","5.09.03","5.09.05","5.09.06","5.09.09","5.10.01","5.10.02","5.10.03"];
      return (await Promise.all(ids.map(async id=>{
        const voice=await fetch("./sound/story/"+id+".ogg");
        return voice.ok&&(await voice.arrayBuffer()).byteLength>2000;
      }))).every(Boolean);
    });
    assert(localLines,"G5 recordings are available while disconnected");
    await boatPhase(15);
    assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars()),0);
    assert.deepEqual(errors,[]);
    console.log("G5 installed game check ok · WebGL 2, offline garage reload, local recordings and G6");
  }else if(args.includes("--g5-surf")){
    await openBoatCheckpoint("gang:boat");
    await overboard();
    const insert=async id=>{
      const video=page.locator("video.surf-insert");
      await video.waitFor({state:"attached",timeout:2200});
      await page.waitForFunction(()=>document.querySelector("video.surf-insert")?.currentTime>.14,undefined,{timeout:2000});
      assert.match(await video.getAttribute("src"),new RegExp("g5-"+id));
      await shot("g5-"+id);
      await video.waitFor({state:"detached",timeout:2500});
    };
    await insert("dive");
    await swimToBreakers();
    await page.keyboard.press("c");
    await page.waitForFunction(()=>window.__controller.swim.underwater&&window.__controller.swim.breath<11);
    await shot("g5-underwater");
    await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.signal>0);
    await page.keyboard.down("Space");
    try{await page.waitForFunction(()=>!window.__controller.swim.underwater);}
    finally{await page.keyboard.up("Space");}
    await shootRat();
    await swimToBoat();
    await insert("rise");
    await checkGetaway();
    assert.deepEqual(errors,[]);
    console.log("G5 dive, rise, swim, chase and handoff passed");
  }else if(args.includes("--g5")){
    await openBoatCheckpoint("gang:escape");
    await page.waitForFunction(()=>window.__controller.boat&&window.__campaign.ctx.stars()===3);
    await page.reload();await play();
    await page.waitForFunction(()=>window.__controller.boat&&window.__campaign.ctx.stars()===3);
    assert.ok((await boatView()).hull>=95);
    await checkGetaway(true);
    if(args.includes("--gl"))assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
    await openBoatCheckpoint("gang:harbour");await transferBeat(0);
    await page.waitForFunction(()=>window.__controller.boat&&window.__campaign.ctx.stars()===0);
    await openBoatCheckpoint("gang:motorcycle");await transferBeat(1);
    await openBoatCheckpoint("gang:garage");
    await page.waitForFunction(()=>window.__story?.scene==="5.10");
    await page.reload();await play();
    await page.waitForFunction(()=>window.__story?.scene==="5.10");
    await boatPhase(15);
    assert.deepEqual(errors,[],"page errors");
    console.log("G5 chase and checkpoint check ok");
  }else if(args.includes("--s6")){
    await openBoatCheckpoint("gang:assault");
    await page.waitForFunction(()=>{
      const {ctx}=window.__campaign;
      return ctx.armory.firearm&&!ctx.streetBlocked(ctx.player.x,ctx.player.z,.35);
    });
    await shot("g9-assault-checkpoint");
    await openBoatCheckpoint("gang:gate");
    await page.waitForFunction(()=>window.__campaign.ctx.armory.firearm);
    await checkFinale(args.includes("--kill")?"kill":"spare");
  }else if(args.includes("--s5")){
    await openBoatCheckpoint("gang:hospital");
    await page.waitForTimeout(3000);
    await checkConvoy();
    await openBoatCheckpoint("gang:convoy");
    await page.waitForFunction(()=>window.__campaign.gangInspect().convoy);
    assert.deepEqual(errors,[],"page errors");
    console.log("S5 hospital and convoy check ok");
  }else{
  // A regular campaign at breakfast: leads open, no QA session.
  await page.goto(base);
  await page.evaluate(async()=>{
    const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
    const save=qaCheckpoint("breakfast");localStorage.setItem("rio-save",JSON.stringify(save));sessionStorage.clear();
  });
  await page.reload();await play();
  await page.waitForFunction(()=>{
    window.__campaign?.skipLine();
    return window.__campaign?.ctx.state.flags.copaLeadChoice&&!!document.querySelector('.campaign-phone[open]');
  },undefined,{timeout:90000,polling:200});
  const pick=await page.evaluate(()=>window.__campaign.leadChoices().find(c=>c.label==="Find Neblina")?.note);
  assert.match(pick??"",/Pluma Dourada/);
  await page.locator('.campaign-phone[open]').getByRole("button",{name:/Find Neblina/}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.track==="gang"&&!__campaign.busy);
  let s=await steps();assert.equal(s.track,"gang");assert.ok(s.flags.travelGang);
  console.log("lead picked ·",pick);

  // G1: walk in at the Pluma door.
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at,x:o.at.x+2,z:o.at.z+.5},-1.78);});
  await page.waitForTimeout(2500);await shot("g1-pluma-door");
  assert.match(await page.evaluate(()=>window.__campaign.objective().label),/Pluma Dourada/);
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at},-1.78);});
  await page.waitForTimeout(800);
  await page.keyboard.press("f");
  await skipStory("5.02");
  await page.waitForTimeout(1500);
  s=await steps();assert.equal(s.gang,2,"drive after the club");
  const car=await page.evaluate(()=>window.__campaign.ctx.car());
  assert.equal(car?.model,"barca","Léo drives the sedan");
  let i=await inspect();
  assert.equal(i.drive.chasers.length,3,"two bikes and a hatchback");
  assert.equal(i.drive.girls.length,2,"Thaís and Bruna aboard");
  await shot("g2-start");
  console.log("G1 done · sedan at",car.x.toFixed(1),car.z.toFixed(1),"· chasers",i.drive.chasers.map(c=>c.kind).join(","));

  // G2: drive off; the chasers keep up and the girls fire, which brings the police.
  await page.locator("#view").focus();
  await page.keyboard.down("w");await page.waitForTimeout(5000);await page.keyboard.up("w");
  i=await inspect();s=await steps();
  const after=await page.evaluate(()=>window.__campaign.ctx.car());
  console.log("drove",Math.hypot(after.x-car.x,after.z-car.z).toFixed(0),"m · hits",s.gangHits??0,"· car",s.gangCar,"· chasers",JSON.stringify(i.drive.chasers.map(c=>[c.kind,Math.round(c.health),Math.round(Math.hypot(c.x-after.x,c.z-after.z))])));
  assert.ok(Math.hypot(after.x-car.x,after.z-car.z)>10,"the sedan moves");
  assert.ok(i.drive.chasers.some(c=>c.health>0&&Math.hypot(c.x-after.x,c.z-after.z)<40),"a chaser keeps up");
  await shot("g2-chase");
  // Let them close and the girls shoot: a second at a time until someone fires.
  for(let t=0;t<20&&!((await steps()).gangHits)&&!(await page.evaluate(()=>window.__campaign.ctx.stars?.()>=2));t++)await page.waitForTimeout(1000);
  assert.ok(await page.evaluate(()=>window.__campaign.ctx.stars?.()>=2),"gunfire brings two stars");
  await shot("g2-wanted");
  // Skip corners (Enter while driving) to the boca: the heat clears and the viatura is held at the speed bump.
  for(let n=0;n<6&&(await steps()).gang===2;n++){await page.evaluate(()=>window.__campaign.skipDrive());await page.waitForTimeout(1200);}
  s=await steps();assert.equal(s.gang,3,"past the boca");
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.stars?.()??0),0,"the boca clears the heat");
  const viatura=await page.evaluate(()=>window.__campaign.ctx.roadVehicles?.some(v=>v.type==="viatura"));
  assert.ok(viatura,"the viatura held at the speed bump");
  await shot("g2-boca");
  // G3: up to the quadra.
  await page.evaluate(()=>window.__campaign.skipDrive());await page.waitForTimeout(1500);
  await page.keyboard.press("f");await page.waitForTimeout(800);
  s=await steps();
  if(s.gang!==4){await page.evaluate(()=>window.__campaign.assist());await page.waitForTimeout(500);s=await steps();}
  assert.equal(s.gang,4,"parked at the quadra");
  await page.keyboard.press("e");await page.waitForTimeout(1500);
  await shot("g3-quadra");
  i=await inspect();assert.equal(i.walkers.length,2,"the girls lead the walk");
  // Walk partway up the stairs behind them, then skip to the gate.
  await page.evaluate(async()=>{const {casaWalk}=await import("/src/campaign/gang-places.ts");const [x,z]=casaWalk[3];window.__campaign.ctx.travel({x,z,name:"Stairs"},0);});
  await page.waitForTimeout(2500);i=await inspect();
  console.log("walkers",JSON.stringify(i.walkers.map(w=>[Math.round(w.x),Math.round(w.z),w.pose])));
  await shot("g3-stairs");
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at},-Math.PI/2);});
  await page.waitForTimeout(2500);await shot("g3-casa-gate");
  await page.keyboard.press("f");
  await skipStory("5.03");
  await page.waitForTimeout(1500);
  s=await steps();assert.equal(s.gang,5,"vouched");
  assert.match(await page.evaluate(()=>window.__campaign.objective().label),/Stay close/);
  await shot("g3-stay-close");
  // A reload keeps the route at "Stay close".
  await page.reload();await play();
  s=await steps();assert.equal(s.gang,5);assert.equal(s.track,"gang");
  assert.match(await page.evaluate(()=>window.__campaign.objective().label),/Stay close/);
  console.log("reload at step",s.gang,"·",await page.evaluate(()=>document.querySelector("#place")?.textContent));
  await page.waitForTimeout(3000);await shot("g3-reload");

  // G4. Hold F at the back gate: the set-up plays now, at 15:00 on the clock.
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at},0);});
  await page.waitForTimeout(1500);
  await page.keyboard.down("f");await page.waitForTimeout(1600);await page.keyboard.up("f");
  await skipStory("5.04");
  assert.ok(await page.evaluate(()=>window.__campaign.ctx.state.minutes)>=528,"15:00");
  // Autosave: the set-up made an Auto slot before the decision, at the step before it.
  const autos=await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-test-saves")??localStorage.getItem("rio-saves")??"[]").filter(s=>s.auto));
  assert.ok(autos.some(s=>s.name==="Auto · The bucket"&&s.data.campaign.steps.gang===5),"autosave before the bucket: "+JSON.stringify(autos.map(s=>s.name)));
  let b=await openWindow();
  await shot("g4-window");
  // Kill first: Fabinho's hand is under his shirt; shoot him a second later.
  await windowAt(1);await aimAt("fabinho");await trigger();
  await page.waitForFunction(()=>window.__campaign.gangInspect().bucket?.outcome,undefined,{timeout:5000});
  b=await bucket();assert.equal(b.outcome,"kill");assert.equal(b.cast.fabinho.health,0,"Fabinho down");
  await shot("g4-kill");
  await skipStory("5.06");
  await page.waitForTimeout(1500);
  s=await steps();assert.equal(s.gang,9,"after the bucket");assert.equal(s.gangBucket,1);
  assert.ok(s.flags.gangAlly&&!s.flags.gangShoulder&&!s.flags.gangSling,"Tiziu is the ally, no wounds");
  i=await inspect();assert.ok(i.leaving,"Neblina goes down the back route");
  await page.waitForTimeout(2500);await shot("g4-leaving");
  assert.match(await page.evaluate(()=>window.__campaign.ctx.state.decisions?.["gang:bucket"]),/as he drew/);
  // A reload keeps the route past the bucket.
  await page.reload();await play();
  s=await steps();assert.equal(s.gang,9);assert.equal(s.gangBucket,1);
  assert.match(await page.evaluate(()=>window.__campaign.objective().label),/back gate.*boat/);
  console.log("G4 · kill first · reload at step",s.gang);

  // G5, on the regular save, with the intended surf signal and a driven escape.
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at},0);});
  await page.waitForTimeout(1500);await page.keyboard.press("f");
  await overboard();
  await swimToBreakers();
  await page.keyboard.press("c");
  await page.waitForFunction(()=>window.__controller.swim.underwater&&window.__controller.swim.breath<11);
  await page.evaluate(()=>window.__campaign.ctx.armory.draw("sidearm"));
  const underwaterAmmo=await page.evaluate(()=>window.__gun.ammo);
  await trigger();
  assert.equal(await page.evaluate(()=>window.__gun.ammo),underwaterAmmo,"mouse input cannot fire underwater");
  assert.match(await page.locator("#view").evaluate(view=>view.dataset.ocean),/^Coastal (swells|FFT)$/,"mission water");
  assert.equal(await page.evaluate(()=>window.__light.fallbackUnderwaterActive),true,"default water has underwater haze");
  await shot("g5-underwater");
  await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.signal>0);
  await page.keyboard.down("Space");
  try{await page.waitForFunction(()=>!window.__controller.swim.underwater);}
  finally{await page.keyboard.up("Space");}
  await shootRat();
  await shot("g5-sorriso-down");
  await swimToBoat();
  await checkGetaway();
  // G6 starts at the compound with G4's wounds and ally outcome preserved.
  assert.ok(await clock()>=648,"sundown");
  await page.evaluate(()=>{const o=window.__campaign.objective();window.__campaign.ctx.travel({...o.at},Math.PI);});
  await page.waitForTimeout(3000);await shot("g6-party-laje");
  await page.keyboard.press("f");
  await skipStory("5.21");
  await page.waitForTimeout(3000);
  s=await steps();assert.equal(s.gang,17,"the baile");assert.ok(s.flags.gangBaile);
  assert.ok(await clock()>=948,"night");
  i=await inspect();
  assert.equal(i.baile?.mode,"night");assert.ok(i.baile.crowd>0,"a crowd on the court");assert.ok(i.baile.projector,"the projector on the end wall");
  console.log("baile ·",JSON.stringify(i.baile),"· sets",i.sets.join(","));
  await shot("g6-baile");
  // Buy the skewer at the counter, then use the separate hold point on the court.
  await page.evaluate(async()=>{const {neideSkewers}=await import("/src/campaign/gang-places.ts");window.__campaign.ctx.travel({...neideSkewers},0);});
  await page.waitForTimeout(2500);await shot("g6-neide");
  await page.keyboard.press("f");await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),30,"the skewer costs R$ 10");
  await page.evaluate(async()=>{const {neideKiosk}=await import("/src/campaign/gang-places.ts");window.__campaign.ctx.travel({...neideKiosk},0);});
  await page.keyboard.press("f");
  await page.waitForTimeout(500);
  assert.equal((await steps()).gang,17,"tapping F leaves the baile running");
  await page.keyboard.down("f");
  await page.waitForTimeout(2200);
  await page.keyboard.up("f");
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.gang===18,undefined,{timeout:15000});
  assert.ok(await clock()>=1428,"dawn");
  // The batismo: the count runs to twenty, then the gun butt (step 19) and the clip.
  await page.waitForFunction(()=>window.__campaign.gangInspect().fight?.phase==="count",undefined,{timeout:60000});
  await page.waitForTimeout(6000);
  i=await inspect();console.log("batismo ·",JSON.stringify(i.fight));
  assert.ok(i.fight.count>3,"the count runs");
  assert.match(await page.evaluate(()=>document.querySelector("#batismo-count")?.textContent??""),/BATISMO/);
  await shot("g6-batismo");
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.gang===19,undefined,{timeout:60000});
  await page.waitForFunction(()=>document.querySelector(".campaign-clip video")?.currentSrc?.includes("gang-batismo"),undefined,{timeout:20000});
  await page.waitForTimeout(4000);await shot("g6-clip");
  await page.waitForFunction(()=>document.querySelector("#batismo-black")&&!document.querySelector(".campaign-clip[open]"), undefined,{timeout:30000});
  assert.equal(await page.locator("#place").isVisible(),false,"the place HUD is hidden over black");
  assert.equal(await page.locator("#run-timer").isVisible(),false,"the timer is hidden over black");
  // After the clip and the two lines over black: Hospital do Leme by the knockout rule.
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.gang===20,undefined,{timeout:60000});
  await page.waitForTimeout(2500);
  s=await steps();const woke=await clock();
  assert.ok(woke>=1908&&woke<1916,"with Tiziu as the ally, wakes at Day 2 14:00 (the clock runs on from there)");assert.ok(s.flags.gangBatismo&&s.flags.gangBandage&&!s.flags.gangBaile);
  const me=await page.evaluate(()=>window.__campaign.ctx.player);
  const {hospital}=await page.evaluate(async()=>({hospital:(await import("/src/campaign/ridge-warning.ts")).hospital}));
  assert.ok(Math.hypot(me.x-hospital.x,me.z-hospital.z)<12,"at the hospital");
  assert.equal(await page.evaluate(()=>!!document.querySelector("#batismo-black,#batismo-count")),false,"the black and the count are gone");
  await page.waitForFunction(()=>document.querySelector("#place")?.textContent?.toLowerCase().includes("hospital do leme"));
  await shot("g6-hospital");
  console.log("hospital · minutes",woke,"·",await page.evaluate(()=>window.__campaign.objective()?.label));

  await checkConvoy();
  const outcome=process.argv.includes("--kill")?"kill":"spare";
  await checkFinale(outcome);
  if(process.argv.includes("--full-route")){
    assert.deepEqual(errors,[],"page errors");
    console.log("Full gang route complete ·",outcome);
  }else{

  // G4 from the gang:bucket jump, one fresh page per outcome.
  const outcomes=[
    {name:"kill",code:1,ally:true,label:/as he drew/,act:async()=>{await windowAt(1);await aimAt("fabinho");await trigger();}},
    {name:"early",code:2,ally:true,label:/before he drew/,act:async()=>{await windowAt(-.5);await aimAt("fabinho");await trigger();}},
    {name:"bullet",code:3,ally:true,shoulder:true,label:/bullet/,act:async()=>{await windowAt(2);await page.keyboard.press("f");}},
    {name:"miss",code:4,sling:true,label:/no ally/,act:async()=>{}},
    {name:"wrong",act:async()=>{await windowAt(-.8);await aimAt("tiziu");await trigger();}},
  ];
  for(const o of outcomes){
    await page.goto(base);
    await page.evaluate(async()=>{const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");localStorage.setItem("rio-save",JSON.stringify(qaCheckpoint("gang:bucket")));sessionStorage.clear();});
    await page.reload();await play();
    await skipStory("5.04");
    await openWindow();
    // Stand before the draw only gets "Sit.": the window goes on.
    if(o.name==="bullet"){await windowAt(-.6);await page.keyboard.press("f");await page.waitForTimeout(200);b=await bucket();assert.ok(!b.outcome&&b.sat>0,"Sit.");}
    await o.act();
    if(o.name==="wrong"){
      await page.waitForFunction(()=>window.__campaign.gangInspect().bucket?.outcome==="wrong",undefined,{timeout:5000});
      assert.ok(await page.evaluate(()=>window.__campaign.ctx.health())<=1,"Tiziu puts Léo down");
      await shot("g4-wrong");
      // The window starts again from the bucket, nothing recorded.
      await page.waitForFunction(()=>{const b=window.__campaign.gangInspect().bucket;return b?.started&&!b.outcome&&b.t<2;},undefined,{timeout:60000});
      s=await steps();assert.equal(s.gang,7,"retry from the bucket");assert.equal(s.gangBucket,undefined);
      assert.ok(!s.flags.gangAlly&&!s.flags.gangShoulder&&!s.flags.gangSling);
      assert.equal(await page.evaluate(()=>window.__campaign.ctx.health()),100,"patched up for the retry");
      console.log("G4 · wrong man · retry at step",s.gang);
      continue;
    }
    // A miss waits out the walk and the windup: up to about 11 s from the window opening.
    await page.waitForFunction(()=>window.__campaign.gangInspect().bucket?.outcome,undefined,{timeout:20000});
    b=await bucket();assert.equal(b.outcome,o.name);
    const health=await page.evaluate(()=>window.__campaign.ctx.health());
    if(o.shoulder)assert.ok(health<100&&health>=60,"the bullet takes 35 · "+health);else assert.equal(health,100);
    // Léo's round, or Tiziu's a beat later.
    await page.waitForFunction(()=>window.__campaign.gangInspect().bucket?.cast.fabinho.health===0,undefined,{timeout:3000});
    await shot("g4-"+o.name);
    // The table after (5.05, its lines picked by the outcome), then the close (5.06).
    await page.waitForFunction(()=>window.__story?.scene==="5.05",undefined,{timeout:15000});
    await skipStory("5.06");await page.waitForTimeout(1000);
    s=await steps();i=await inspect();
    assert.equal(s.gang,9);assert.equal(s.gangBucket,o.code);
    assert.equal(!!s.flags.gangAlly,!!o.ally,"ally");assert.equal(!!s.flags.gangShoulder,!!o.shoulder,"shoulder");assert.equal(!!s.flags.gangSling,!!o.sling,"sling");
    assert.deepEqual(i.wounds,{shoulder:!!o.shoulder,sling:!!o.sling},"bandage and sling worn");
    assert.match(await page.evaluate(()=>window.__campaign.ctx.state.decisions?.["gang:bucket"]),o.label);
    console.log("G4 ·",o.name,"· health",health,"· flags",Object.keys(s.flags).filter(k=>/^gang(Ally|Shoulder|Sling)/.test(k)).join(",")||"none");
  }
  // Spotted with gamedev: Space surfaces without consuming a skip, then the rat runs.
  await openBoatCheckpoint("gang:boat");
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const qaCode=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await qaCode.fill("gamedev");
  await applyInPlace(page,()=>qaCode.press("Enter"));
  await overboard();await swimToBreakers();
  await page.keyboard.press("c");
  await page.waitForFunction(()=>window.__controller.swim.underwater);
  await page.keyboard.press("Space");
  await page.waitForFunction(()=>!window.__controller.swim.underwater);
  assert.equal((await steps()).gang,11,"Space with gamedev surfaces in place");
  await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.bolting);
  await shootRat();
  assert.match(await page.evaluate(()=>window.__campaign.ctx.state.decisions["gang:boat"]),/before the road/);
  await page.reload();await play();await boatPhase(12);
  await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.rat.health===0);

  // If Sorriso reaches Atlântica, the next attempt starts at the breakers.
  await openBoatCheckpoint("gang:boat");await overboard();await swimToBreakers();
  await page.waitForFunction(()=>window.__campaign.gangInspect().boat?.bolting);
  await page.waitForFunction(()=>!window.__campaign.gangInspect().boat.bolting);
  await boatPhase(11);
  assert.equal((await boatView()).rat.health,30);
  assert.equal(await page.evaluate(()=>window.__campaign.objective().radius),0,"no F prompt at the breakers");
  await page.evaluate(()=>{
    const {rat}=window.__campaign.gangInspect().boat;
    window.__campaign.ctx.armory.draw("sidearm");
    window.__gun.shoot({x:rat.x,y:rat.y+1,z:rat.z});
  });
  assert.equal((await boatView()).rat.health,30,"an early shot cannot skip the ambush");
  assert.ok(Math.abs((await helmState()).x+939)<2);
  await openBoatCheckpoint("gang:escape");await boatPhase(13);
  await page.waitForFunction(()=>window.__campaign.ctx.stars()===3&&window.__campaign.gangInspect().boat?.launches===2);
  await page.reload();await play();await boatPhase(13);
  await page.waitForFunction(()=>window.__controller.boat&&window.__campaign.ctx.stars()===3);
  assert.ok((await boatView()).hull>=95,"escape reload starts with a fresh hull");
  // The roam checkpoint stays on the hill past 15:00, and F at the back gate still starts the bucket.
  await page.goto(base);
  await page.evaluate(async()=>{
    const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
    const save=qaCheckpoint("gang:roam");
    save.campaign.minutes=540;
    localStorage.setItem("rio-save",JSON.stringify(save));
    sessionStorage.clear();
  });
  await page.reload();await play();
  await page.evaluate(()=>{const {ctx}=window.__campaign;ctx.travel(window.__campaign.objective().at);});
  await page.waitForTimeout(2500);
  assert.equal((await steps()).gang,5,"roam stays playable after 15:00");
  await page.keyboard.down("f");await page.waitForTimeout(2200);await page.keyboard.up("f");
  await skipStory("5.04");
  await openWindow();
  assert.deepEqual(errors,[],"page errors");
  console.log("gang campaign check ok · screenshots in",out);
  }
  }
}finally{await browser.close();}
