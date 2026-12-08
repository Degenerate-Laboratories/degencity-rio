// Seed the campaign on the approach, then use actual movement and the shipped clip.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4538",out="test-results/ridge-capture",mode]=process.argv.slice(2);
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
await mkdir(out,{recursive:true});
const offline=mode==="--offline",east=mode==="--east";
const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:offline?"allow":"block"});
const page=await context.newPage();
page.setDefaultTimeout(120000);
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
const movie=page.locator('dialog.campaign-clip video[src$="/coruja-capture.mp4"]');
const point=east?{x:1118,z:4996.0,yaw:Math.PI,name:"East approach"}:{x:1048,z:5031.3,yaw:0,name:"Front approach"};
const play=async()=>{
  await page.locator('#view[data-ready="true"]').waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign);
};
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")));
const frame=path=>page.screenshot({path:out+"/"+path+".jpg",type:"jpeg",quality:83});
const actors=()=>page.evaluate(()=>{
  const c=window.__campaign.ctx;
  return [...window.__castPeople].filter(p=>p.kind==="coruja"&&p.forced).map(p=>({
    id:p.id,x:p.root.position.x,z:p.root.position.z,clip:p.actor?.clip,
    distance:Math.hypot(c.player.x-p.root.position.x,c.player.z-p.root.position.z),
  }));
});
async function walk(key,until){
  await page.locator("#view").focus();
  await page.keyboard.down(key);
  try{await page.waitForFunction(until);}finally{await page.keyboard.up(key);}
}
async function finishes(){
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.ridgeWarned&&!document.querySelector("dialog.campaign-clip"));
  const at=await page.evaluate(()=>({x:window.__campaign.ctx.player.x,z:window.__campaign.ctx.player.z}));
  const save=await saved();
  assert.ok(Math.hypot(at.x-640.5,at.z-5411.5)<1,"Léo awakes at the hospital exit");
  assert.equal(save.campaign.flags.ridgeCaptured,undefined);
  assert.equal(save.campaign.flags.ridgeBandage,true);
  assert.equal(save.campaign.track,"money");
  assert.equal(save.cash,731);
  console.log("Hospital checkpoint",at,"campaign minutes",save.campaign.minutes.toFixed(1));
}
try{
  await page.addInitScript(at=>{
    const pending=sessionStorage.getItem("ridge-check-next-save");
    if(pending){
      sessionStorage.removeItem("ridge-check-next-save");
      localStorage.setItem("rio-save",pending);
    }
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({
      cash:731,campaign:{opening:"routes",track:"money",minutes:94,flags:{nandoRang:true,ransomHeard:true},
        lastPlace:at},
    }));
  },point);
  await page.goto(new URL("/?campaign=1",base).href);await play();
  if(offline)await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:240000});
  if(east){
    await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.ridgeCaptured);
    await movie.waitFor();
    await page.keyboard.press("Escape");
    await finishes();
    await frame("hospital-exit");
    console.log("The east stair approach triggers capture");
  }else{
    await walk("w",()=>window.__campaign.ctx.player.z<5030);
    await page.waitForFunction(()=>[...window.__castPeople].filter(p=>p.kind==="coruja"&&p.forced).length===2);
    const crew=await actors();
    const approach=await page.evaluate(()=>window.__campaign.ctx.player.z);
    assert.ok(crew.every(person=>person.z>approach),"both Corujas begin behind Léo");
    await walk("s",()=>window.__campaign.ctx.player.z>5036.7);
    assert.equal((await actors()).length,0,"leaving the approach clears the pursuers");
    assert.ok(!(await saved()).campaign.flags.ridgeCaptured);
    console.log("Two Corujas approach from behind and retreat clears them");

    // An authorized appointment uses the very same stretch of road.
    await page.evaluate(at=>{
      const c=window.__campaign.ctx;
      c.state.flags.paymentMeeting=true;
      c.travel({...at,z:5028.8},0);
    },point);
    await page.waitForTimeout(4600);
    assert.equal((await actors()).length,0);
    assert.equal(await movie.count(),0);
    await page.evaluate(()=>{
      const c=window.__campaign.ctx;
      delete c.state.flags.paymentMeeting;
      c.save();
    });
    await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.ridgeCaptured);

    await movie.waitFor();
    await page.waitForFunction(()=>document.querySelector("dialog.campaign-clip video")?.currentTime>1.2);
    if(offline)await context.setOffline(true);
    await page.reload();await play();
    await movie.waitFor();
    await page.waitForFunction(()=>document.querySelector("dialog.campaign-clip video")?.currentTime>0.1);
    assert.equal((await saved()).campaign.flags.ridgeCaptured,true,"reload resumes the capture");
    await page.waitForFunction(()=>document.querySelector("dialog.campaign-clip video")?.currentTime>2.8);
    await frame("gate-drag");
    await page.getByText("Léo · Well, that was a bad idea.",{exact:true}).waitFor();
    await frame("hospital-line");
    await finishes();await frame("hospital-exit");
    const stop=await saved();
    await page.reload();await play();
    assert.equal(await movie.count(),0,"hospital reload does not replay the cut");
    assert.equal((await saved()).campaign.flags.ridgeWarned,true);
    console.log("Hospital checkpoint reload returned directly to play");

    // Seed the pending checkpoint to isolate native media failure and the keyboard skip.
    for(const broken of offline?[false]:[true,false]){
      if(broken)await page.route("**/coruja-capture.mp4",route=>route.abort());
      await page.evaluate(stop=>{
        delete stop.campaign.flags.ridgeWarned;
        delete stop.campaign.flags.ridgeBandage;
        stop.campaign.flags.ridgeCaptured=true;
        sessionStorage.setItem("ridge-check-next-save",JSON.stringify(stop));
      },stop);
      await page.reload();await play();
      if(broken){
        await page.locator("dialog.campaign-clip p:not([hidden])",{hasText:"woke up at Hospital do Leme"}).waitFor({timeout:12000});
        await finishes();
        await page.unroute("**/coruja-capture.mp4");
        console.log("An interrupted video request used the caption fallback");
      }else{
        await movie.waitFor({timeout:12000});await page.keyboard.press("Escape");await finishes();
        console.log("Escape skipped the clip and saved the hospital checkpoint");
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log(offline?"Offline capture, resume, and hospital handoff passed":"Capture and hospital handoff passed");
}finally{await browser.close();}
