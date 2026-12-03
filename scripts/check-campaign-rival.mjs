// node scripts/check-campaign-rival.mjs [dev server URL] [screenshot directory]
// Starts a fresh browser campaign at Aurélio’s bar, moves between the real locations,
// uses the player’s F/E interactions, and delivers controlled hits through CityInjuries.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const base=process.argv[2]??"http://127.0.0.1:5173/";
const capture=process.argv[3];
if(capture)await mkdir(capture,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try {
  const page=await browser.newPage({viewport:{width:1080,height:650}});
  page.setDefaultTimeout(120000);
  const errors=[];
  page.on("pageerror",e=>{if(!errors.includes(e.message))console.error(e.stack);errors.push(e.message);});
  await page.addInitScript(()=>{
    const schedule=window.requestAnimationFrame.bind(window);
    const timing=window.rivalTiming={on:false,last:0,cpu:[],gaps:[]};
    window.requestAnimationFrame=fn=>schedule(t=>{
      const before=performance.now();fn(t);
      if(timing.on){timing.cpu.push(performance.now()-before);if(timing.last&&t!==timing.last)timing.gaps.push(t-timing.last);timing.last=t;}
    });
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-save",JSON.stringify({key:"rival-test",cash:40,campaign:{
      opening:"routes",track:"rival",steps:{},flags:{},clues:["C6"],minutes:160,
      lastPlace:{x:-1172.9,z:5190.79,yaw:0,name:"Bar do Aurélio"},
      // The fixture travels between stops on foot. Park its own motorcycle at the radio delivery bay.
      bikePlace:{x:-1173.7,z:5186.25,yaw:0}
    }}));
  });
  const url=new URL(base);url.searchParams.set("campaign","1");url.searchParams.set("profile","1");
  // Concurrent asset edits must not reload the page during the multi-scene playthrough.
  await page.routeWebSocket(u=>u.host===url.host,()=>{});
  await page.goto(url.href);
  await page.waitForFunction(()=>document.querySelector("canvas")?.dataset.ready==="true");
  await page.click("#play");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="rival");

  async function photo(name){
    if(capture)await page.screenshot({path:join(capture,name+".jpg"),quality:86});
  }
  async function measure(name){
    await page.waitForTimeout(1000);
    await page.evaluate(()=>Object.assign(window.rivalTiming,{on:true,last:0,cpu:[],gaps:[]}));
    await page.waitForFunction(()=>window.rivalTiming.gaps.length>=120);
    const result=await page.evaluate(()=>{
      const p=window.rivalTiming;p.on=false;
      const q=a=>a.sort((a,b)=>a-b)[Math.floor(.95*a.length)];
      return {frames:p.gaps.length,cpuP95:q(p.cpu),intervalP95:q(p.gaps),draws:JSON.parse(document.querySelector("#view").dataset.profile).draws};
    });
    console.log(name,result);
  }
  async function go(){
    // A subsequent F action is available when the current shot has returned control.
    await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));
    await page.evaluate(()=>{
      const m=window.__campaign,objective=m.objective();
      if(!objective)throw new Error("No objective to travel to");
      m.ctx.travel(objective.at);
    });
    await page.waitForTimeout(450);
  }
  async function use(){
    const label=await page.evaluate(()=>window.__campaign.objective()?.label);
    assert.ok(label,"the player has an objective");
    await page.keyboard.press("f");
    await page.waitForTimeout(180);
    const choice=page.locator("dialog[open]").getByRole("button",{name:label,exact:true});
    if(await choice.count())await choice.click();
    await page.waitForTimeout(220);
  }
  const stage=()=>page.evaluate(()=>window.__campaign.ctx.state.steps.rival??0);
  for(let i=0;i<6;i++){
    assert.equal(await stage(),i);
    await go();
    if(i===0)await photo("aurelio-bar");
    if(i===3){
      await page.waitForFunction(()=>window.__controller.state.canEnter);
      await page.keyboard.press("e");
      await page.waitForFunction(()=>window.__controller.state.mode==="drive");
      assert.equal(await page.evaluate(()=>window.__fleet.current.personal),true,"the radio travels on Léo’s motorcycle");
    }
    await use();
  }
  assert.equal(await stage(),6);
  await page.waitForTimeout(500);
  await photo("ambush");

  // Fire the player's weapon at a living rider from the pavement and verify the injury,
  // rather than reducing every guard through a campaign-only counter.
  await page.evaluate(()=>{
    const rider=[...window.__castPeople].find(p=>p.kind==="coruja"&&p.health>0&&Math.abs(p.root.position.x+1199)<18);
    if(!rider)throw new Error("No living rider");
    window.__campaign.ctx.travel({x:rider.root.position.x-.3,z:rider.root.position.z+2.3,name:"Beside the SUV"},Math.PI/2);
  });
  await page.waitForFunction(()=>{
    const riders=[...window.__castPeople].filter(p=>p.kind==="coruja"&&p.health>0&&Math.abs(p.root.position.x+1199)<18);
    return riders.length && riders.every(p=>p.actor?.root.visible);
  });
  const hit=await page.evaluate(()=>{
    const riders=[...window.__castPeople].filter(p=>p.kind==="coruja"&&p.health>0&&Math.abs(p.root.position.x+1199)<18);
    for(const p of riders){
      const head=p.actor?.bone("head");
      const aim=head?head.getWorldPosition(head.position.clone()):p.root.position.clone().add({x:0,y:1.4,z:0});
      const before=p.health,stars=window.__heat.stars;
      const result=window.__gun.shoot(aim);
      if(p.health<before)return {result,stars,after:window.__heat.stars};
    }
  });
  assert.match(hit?.result??"",/^body at /,"sidearm hit the rival faction");
  assert.equal(hit.after,hit.stars,"one crew injury is not an assault on police");
  await page.evaluate(()=>{
    for(const p of window.__castPeople)if(p.kind==="coruja"&&p.health>0&&Math.abs(p.root.position.x+1199)<18){
      window.__injuries.hit(p,p.root.position,{x:0,y:0,z:1},180);
    }
  });
  await page.waitForTimeout(400);
  await go();await use();
  assert.equal(await stage(),7);
  await go();await use();
  assert.ok(await page.evaluate(()=>window.__campaign.ctx.state.clues.includes("C8")));
  await go();await use();
  assert.equal(await stage(),9);
  await go();await use(); // east wicket
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.ridgeEast);
  // Walk from the approach, through the open wicket and across the wall plane.
  await page.evaluate(()=>window.__campaign.ctx.travel({x:-1791,z:3341,name:"East wicket"},-Math.PI/2));
  await page.waitForTimeout(550);
  await page.bringToFront();
  await page.locator("#view").focus();
  // A browser blur or a closing dialogue can clear held keys. Reapply a walking input
  // over several game frames, always checking the controller's physical position.
  for(let i=0;i<10;i++){
    await page.keyboard.down("KeyW");await page.waitForTimeout(450);await page.keyboard.up("KeyW");
    if(await page.evaluate(()=>window.__controller.state.x<-1795))break;
  }
  const walked=await page.evaluate(()=>window.__controller.state.x);
  assert.ok(walked<-1795,"W crossed the gate plane, x="+walked);
  await go();await use(); // kennel latch
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.farofaFree);
  const hull=await page.evaluate(()=>{
    const height=window.__groundHeight,solid=window.__carBlocked;
    return {wall:solid(-1866,3334,.3),height:height(-1830,3335),gate:solid(-1794,3341,.25),front:solid(-1859.5,3363,.28),
      guards:[...window.__castPeople].filter(g=>g.kind==="coruja").length,free:window.__campaign.ctx.state.flags.farofaFree};
  });
  console.log("Ridge collider",hull);
  assert.ok(hull.wall&&hull.front&&!hull.gate&&hull.free&&hull.guards>=9,JSON.stringify(hull));
  assert.ok(Math.abs(hull.height-335.8)<.2);
  await go();await photo("yard");
  await measure("Alto da Coruja courtyard");
  await page.evaluate(()=>{
    for(const p of window.__castPeople)if(p.kind==="coruja" && p.id!=="tome" && p.health>0)window.__injuries.hit(p,p.root.position,{x:0,y:0,z:1},180);
  });
  await page.waitForTimeout(450);
  await go();await photo("terrace");
  await measure("Alto da Coruja terrace");
  const bossHP=await page.evaluate(()=>{
    const p=[...window.__castPeople].find(g=>g.kind==="coruja"&&g.id==="tome");
    const hp=p?.health;
    if(p)window.__injuries.hit(p,p.root.position,{x:0,y:0,z:1},610);
    return hp;
  });
  assert.equal(bossHP,600);
  async function verifyTerrace(label,condition){
    try{
      await page.waitForFunction(condition,undefined,{timeout:60000});
    }catch(cause){
      const status=await page.evaluate(()=>{
        const campaign=window.__campaign,player=campaign.ctx.player;
        return {objective:campaign.objective()?.label,step:campaign.ctx.state.steps.rival,flags:campaign.ctx.state.flags,
          player:{x:player.x,z:player.z,mode:player.mode,health:window.__heat.health},cinematic:!!document.querySelector("#hud[data-cinematic]"),
          dialog:document.querySelector("dialog[open]")?.textContent};
      });
      throw new Error(label+" timed out: "+JSON.stringify(status),{cause});
    }
    console.log(label);
  }
  await verifyTerrace("Received Tomé’s key",()=>window.__campaign.ctx.state.flags.tomeKey);
  for(const [label,complete,travel] of [
    ["Unlock Luana’s door with Tomé’s key",()=>window.__campaign.ctx.state.flags.luanaFree,true],
    ["Open the office safe",()=>window.__campaign.ctx.state.flags.ridgeSafe,true],
    ["Sit down with Aurélio and Luana",()=>window.__campaign.ctx.state.steps.rival===10,true],
    ["Take the chair at the head of the table",()=>window.__campaign.ctx.state.steps.rival===11,false],
    ["Watch Farofa leave the terrace",()=>window.__campaign.ctx.state.flags.dogLeftChair&&window.__campaign.ctx.state.steps.rival===12,false],
  ]){
    assert.equal(await page.evaluate(()=>window.__campaign.objective()?.label),label);
    if(travel)await go();
    await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]")&&!window.__campaign.busy);
    await use();
    await verifyTerrace(label,complete);
    if(label==="Open the office safe"){
      await verifyTerrace("Tomé escaped to the cable line",()=>window.__campaign.ctx.state.flags.gondolaChase);
      for(const action of ["Call out to Tomé","Board the gondola to Pão de Açúcar","Continue to Mirante do Sol","Confront Tomé","Take Aurélio’s launcher","Stop the getaway helicopter"]){
        try{await page.waitForFunction(label=>window.__campaign.objective()?.label===label,action,{timeout:60000});}
        catch(cause){
          const status=await page.evaluate(()=>({objective:__campaign.objective()?.label,prompt:__campaign.prompt(),
            beat:__campaign.ctx.state.steps.gondolaBeat,t:__campaign.ctx.state.steps.gondolaTime,
            shot:document.querySelector("#hud").hasAttribute("data-cinematic"),cover:document.querySelector("#shot-loading")?.innerText}));
          throw new Error("Waiting for "+action+" at "+JSON.stringify(status),{cause});
        }
        await go();await use();
        console.log(action);
      }
      await verifyTerrace("Back on the terrace",()=>window.__campaign.ctx.state.flags.gondolaDone);
    }
  }
  await verifyTerrace("The Chair",()=>window.__campaign.ctx.state.ending==="The Chair");
  const cash=await page.evaluate(()=>window.__campaign.ctx.cash());
  assert.equal(cash,245040);
  await photo("chair");
  assert.deepEqual(errors,[]);
  console.log("The Chair · 3 jobs paid R$5,000 · radio delivered on wheels · sidearm hit · C8 ledger · east gate and kennel · Luana freed · R$240,000 safe · gondola pursuit · launcher handoff");
}finally{await browser.close();}
