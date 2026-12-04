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
    await page.waitForFunction(()=>!window.__campaign.ctx.scenePending);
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
  const ridge=await page.evaluate(async()=>(await import("/src/campaign/coruja-set.ts")).ridge);
  await page.evaluate(r=>window.__campaign.ctx.travel({x:r.x+39,z:r.z+6,name:"East wicket"},-Math.PI/2),ridge);
  await page.locator("#view").focus();
  for(let i=0;i<10;i++){
    await page.keyboard.down("KeyW");await page.waitForTimeout(450);await page.keyboard.up("KeyW");
    if(await page.evaluate(r=>window.__controller.state.x<r.x+35,ridge))break;
  }
  assert.ok(await page.evaluate(r=>window.__controller.state.x<r.x+35,ridge),"W crossed the east gate plane");
  await go();await use();
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.farofaFree);
  const hull=await page.evaluate(r=>{
    const solid=window.__carBlocked;
    return {wall:solid(r.x-36,r.z-1,.3),gate:solid(r.x+36,r.z+6,.25),front:solid(r.x-29.5,r.z+28,.28)};
  },ridge);
  assert.deepEqual(hull,{wall:true,gate:false,front:true});
  await go();await photo("yard");
  await measure("Alto da Coruja courtyard");
  await page.evaluate(()=>{
    for(const p of window.__castPeople)if(p.kind==="coruja" && p.id!=="tome" && p.health>0)window.__injuries.hit(p,p.root.position,{x:0,y:0,z:1},180);
  });
  await page.waitForTimeout(450);
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.tomeKey&&!window.__campaign.ctx.scenePending);
  await page.evaluate(async()=>{
    const {vault}=await import("/src/campaign/coruja-set.ts");
    window.__campaign.ctx.travel(vault);
  });
  await page.keyboard.press("f");
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.ridgeSafe);
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),245040);
  await go();await photo("terrace");await measure("Alto da Coruja terrace");
  const choice=page.getByRole("button",{name:/Shove Luana and fire/});
  const deadline=Date.now()+90000;
  while(!await choice.isVisible()){
    assert.ok(Date.now()<deadline,"the standoff reached Luana’s choice");
    await page.keyboard.press("Space");await page.waitForTimeout(200);
  }
  assert.equal(await page.evaluate(()=>[...window.__guards].filter(g=>g.post.boss).length),0);
  await choice.click();
  while(!await page.evaluate(()=>window.__campaign.ctx.state.ending)){
    assert.ok(Date.now()<deadline,"the chosen outcome completed");
    await page.keyboard.press("Space");await page.waitForTimeout(200);
  }
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.ending),"rival-kill");
  await photo("inheritance");assert.deepEqual(errors,[]);
  console.log("Rival route · three paid jobs, riders, ledger, gate, kennel, office safe, pool choice and inheritance");
}finally{await browser.close();}
