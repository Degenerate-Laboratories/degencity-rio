// node scripts/convoy-check.mjs <dev URL> <still prefix> [--fast] [--fallback]
// --fast accelerates only the drive. The yard and every relief wave take real mouse fire.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:4505/",out="/tmp/rio-heli"]=process.argv.slice(2).filter(a=>!a.startsWith("--"));
const fast=process.argv.includes("--fast"), fallback=process.argv.includes("--fallback");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.routeWebSocket("**/*",()=>{});
  const mouse=await page.context().newCDPSession(page);
  page.setDefaultTimeout(120000);
  const errors=[], channels=new Set();
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  let blockedModels=0;
  if(fallback)await page.route("**/batuque-door.glb*",route=>{
    if(route.request().resourceType()!=="fetch")return route.continue();
    blockedModels++;return route.abort();
  });
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const code=async value=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await field.press("Enter");
  };
  const shot=id=>page.screenshot({path:out+"-"+id+".jpg",type:"jpeg",quality:88});
  const line=()=>page.locator("#subtitles").innerText();
  await page.goto(base);await play();
  console.log("Chrome",browser.version(),await page.locator("#view").getAttribute("data-renderer"));
  await applyInPlace(page,()=>code("playtest"));
  await code("cop2");
  await page.waitForFunction(()=>window.__campaign?.objective()?.label.includes("evidence hook"));
  await page.keyboard.press("f");await page.keyboard.press("f");
  await page.waitForFunction(()=>document.querySelector("#subtitles").textContent.includes("CORONEL BASTOS"));
  await page.waitForFunction(()=>document.getElementById("shot-loading").hidden);
  await shot("bastos");await page.keyboard.press("Space");
  await page.waitForFunction(()=>document.querySelector("#subtitles").textContent.includes("Forty grams"));
  await code("cop5");await page.waitForFunction(()=>window.__campaign?.objective()?.label.includes("helicopter"));
  await page.waitForTimeout(1200);await shot("muster");
  await page.evaluate(()=>window.__gun.grant("minigun"));
  await page.waitForFunction(()=>{
    const receiver=window.__camera.getObjectByName("receiver");
    return receiver && receiver.parent.getObjectByName("rotor") && window.__gun.weapons()[window.__gun.held].id==="minigun";
  });
  await shot("hand");
  const rounds=await page.evaluate(()=>{
    const g=window.__gun,eye=window.__camera.position,before=g.ammo;
    g.shoot({x:eye.x,y:eye.y+100,z:eye.z});
    return [before,g.ammo];
  });
  assert.equal(rounds[1],rounds[0]-1,"the carried Batuque fired a round");
  console.log("Carried Batuque loaded and fired",rounds.join(" → "));
  await page.keyboard.press("f");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.convoyRiding);
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.policeConvoyDistance>115);
  await shot("column");if(fast)await page.keyboard.press("Space");
  await page.waitForFunction(()=>document.querySelector("#subtitles").textContent.includes("[CORUJAS]"));
  channels.add(await line());await shot("scanner");
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.gateCrushed,null,{timeout:300000});await shot("gate");
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.airRaid&&window.__campaign.ctx.raidTargets);
  await page.mouse.move(640,360);await page.mouse.down();
  await page.waitForFunction(()=>document.querySelector(".raid-sight output")?.textContent.includes("Firing"));
  await shot("firing");
  await page.waitForFunction(()=>document.querySelector(".raid-sight")?.dataset.state==="hot");
  await shot("overheat");await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector(".raid-sight meter")?.value<.18);
  await page.mouse.down();
  // Read the direction to a marked defender, then move the physical sight via Chrome input.
  // No mission assists, injected rounds, health edits or warps during the flight.
  const started=Date.now();
  let mouseX=640,mouseY=360,lastReport=-1;
  while(true){
    const target=await page.evaluate(()=>{
      const ctx=window.__campaign.ctx,cam=window.__camera;
      if(ctx.state.flags.airYardClear)return {clear:true};
      const forward=cam.getWorldDirection(cam.position.clone());
      const angles=v=>[Math.atan2(v.z,v.x),Math.asin(v.y)];
      const [az,el]=angles(forward);
      const visible=[...window.__guards].filter(g=>g.p.health>0&&g.p.root.getObjectByName("raid-marker")?.visible);
      const choices=visible.map(g=>{
        const at=g.p.root.position.clone();at.y+=1.1;
        const [a,e]=angles(at.sub(cam.position).normalize()),delta=a-az;
        const x=Math.atan2(Math.sin(delta),Math.cos(delta))/.002,y=(el-e)/.002;
        return {x,y,score:x*x+y*y,key:g.post.key};
      });
      choices.sort((a,b)=>a.score-b.score);
      return {aim:choices[0],left:choices.length,waves:ctx.state.steps.raidWaves};
    });
    if(target.clear)break;
    assert.ok(Date.now()-started<210000,"door gun could not clear "+JSON.stringify(target));
    if(target.aim){
      mouseX+=Math.round(target.aim.x);mouseY+=Math.round(target.aim.y);
      await mouse.send("Input.dispatchMouseEvent",{type:"mouseMoved",x:mouseX,y:mouseY,buttons:1});
    }
    if(lastReport!==target.left){lastReport=target.left;console.log("wave",target.waves,"marked defenders",target.left);}
    channels.add(await line());await page.waitForTimeout(95);
  }
  await page.mouse.up();await shot("descent");
  await page.waitForFunction(()=>document.querySelector("#subtitles").textContent.includes("Yard’s clear") && window.__campaign.ctx.state.flags.convoyRiding);
  await page.waitForFunction(()=>!window.__campaign.ctx.state.flags.convoyRiding);
  const result=await page.evaluate(()=>{
    const c=window.__campaign,{steps,flags}=c.ctx.state;
    return {waves:steps.raidWaves,huntersDown:Object.entries(steps).filter(([k,v])=>k.startsWith("ridge-relief-")&&v===0).length,
      gate:flags.gateCrushed,vanHit:flags.raidVanHit,clear:flags.airYardClear,assault:flags.policeAssault,
      objective:c.objective()?.label,x:c.ctx.player.x,z:c.ctx.player.z,onFoot:c.ctx.player.mode==="foot"&&!document.querySelector(".raid-sight")};
  });
  console.log(JSON.stringify(result));assert.equal(result.waves,1);assert.equal(result.huntersDown,4);
  assert.ok(result.gate&&result.vanHit&&result.clear&&result.assault&&result.onFoot);
  assert.equal(result.objective,"Follow Pinho to the bedroom stair");assert.ok(Math.hypot(result.x-1105,result.z-4984)<4,"landed at the helipad");
  await shot("landing");
  const endBy=Date.now()+90000;
  while(!await page.evaluate(()=>window.__campaign.ctx.state.ending)){
    assert.ok(Date.now()<endBy,"bedroom handoff did not start the ending");
    await page.keyboard.press("Space");await page.waitForTimeout(250);
  }
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.ending),"police");
  await page.waitForFunction(()=>document.querySelector(".ending-film") && document.getElementById("shot-loading").hidden);
  await shot("ending");
  await page.goto(base);await play();
  await code("cop6");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.steps.raidWaves===1);
  await page.reload();await play();
  await page.waitForFunction(()=>window.__campaign?.ctx.raidTargets&&document.querySelector(".raid-sight")?.dataset.state==="live");
  await page.waitForFunction(()=>[...window.__guards].filter(g=>g.post.hunt&&g.p.health>0).length===4);
  const relief=await page.evaluate(()=>[...window.__guards].filter(g=>g.post.hunt&&g.p.root.visible).map(g=>g.p.root.userData.raidEntryDistance));
  assert.ok(relief.every(d=>d>=25),"resumed relief enters at least 25 m away");
  await shot("resumed");assert.deepEqual(errors,[]);
  if(fallback)assert.ok(blockedModels>0,"exercised the procedural door-gun fallback");
  console.log([...channels].filter(Boolean).join("\n"));
  console.log("convoy check ok · cop5 to landing by mouse, cop6 relief crew restored");
}finally{await browser.close();}
