// make check-campaign-gang BASE=http://127.0.0.1:4440. The gang lead's S1 (docs/GANG-ROUTE.md): the lead picked at
// breakfast, the Pluma Dourada sit-down (5.01–5.02), the drive with Thaís and Bruna and the chasers, the police held at
// the boca, the quadra, the walk up to Casa do Neblina, the vouch (5.03) and a reload at "Stay close". The page plays a
// regular campaign save (no ?story=, ?review= or QA session); scenes are skipped with N, travel with the gang skip.
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4440",out="artifacts/gang-check"]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>{errors.push(e.message);console.error("pageerror",e.message);});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();await page.waitForFunction(()=>!!window.__campaign);};
  const shot=name=>page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:84});
  const steps=()=>page.evaluate(()=>({...window.__campaign.ctx.state.steps,flags:window.__campaign.ctx.state.flags,track:window.__campaign.ctx.state.track}));
  const inspect=()=>page.evaluate(()=>{const i=window.__campaign.gangInspect();return JSON.parse(JSON.stringify({...i,drive:i.drive&&{...i.drive,hit:undefined}}));});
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

  // A regular campaign at breakfast: leads open, no QA session.
  await page.goto(base);
  await page.evaluate(async()=>{
    const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
    const save=qaCheckpoint("leads");localStorage.setItem("rio-save",JSON.stringify(save));sessionStorage.clear();
  });
  await page.reload();await play();
  const pick=await page.evaluate(()=>{const c=window.__campaign.leadChoices().find(c=>c.label==="Find Neblina");c?.pick();return c?.note;});
  assert.match(pick??"",/Pluma Dourada/);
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
  assert.deepEqual(errors,[],"page errors");
  console.log("gang campaign check ok · screenshots in",out);
}finally{await browser.close();}
