// node scripts/check-bike-rider.mjs http://127.0.0.1:4199 [screenshot-directory] [--gl]
// Independent earnings and Léo's breakfast parking spot. No camera, pose or vehicle overrides.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const gl=process.argv.includes("--gl");
const [base="http://127.0.0.1:4199",out]=process.argv.slice(2).filter(arg=>arg!=="--gl");
const url=new URL(base);
url.searchParams.set("campaign","1");
if(gl)url.searchParams.set("renderer","webgl2");
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  page.setDefaultTimeout(20000);
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  page.on("pageerror",error=>errors.push(error.message));
  const still=async name=>{if(out)await page.screenshot({path:join(out,name+".jpg"),quality:90});};
  const press=key=>page.keyboard.press(key);
  const frames=n=>page.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame);},n);
  const mount=async()=>{
    await page.waitForFunction(()=>__controller.state.canEnter);
    await press("e");
    await page.waitForFunction(()=>__controller.state.mode==="drive");
    assert.equal(await page.evaluate(()=>__fleet.current.personal&&__fleet.current.car.spec.id),"bike");
    await page.waitForFunction(()=>[...__castPeople].some(p=>p.kind==="player"&&p.actor?.clip==="motorcycle"));
    await page.waitForTimeout(300); // Let the 180 ms transition from standing settle on the saddle.
  };
  async function rider(stage){
    // A dead actor can still have a visible root and a playing motorcycle clip.
    // Check the mesh actually draws and its bones track the bike in the street camera.
    const sample=await page.evaluate(async()=>{
      const p=[...__castPeople].find(p=>p.kind==="player"),a=p.actor;
      const result={forced:p.forced,health:p.health,hud:__heat.health,ragdoll:!!p.ragdoll,clip:a?.clip};
      if(!a)return result;
      const restore=[];
      let draws=0;
      a.root.traverseVisible(mesh=>{
        if(!mesh.isSkinnedMesh)return;
        const original=mesh.onAfterRender;
        mesh.onAfterRender=function(...args){
          if(args[2]===__camera)draws++;
          original.apply(this,args);
        };
        restore.push(()=>{mesh.onAfterRender=original;});
      });
      try{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);}
      finally{for(const reset of restore)reset();}
      const bone=name=>a.bone(name).getWorldPosition(a.root.position.clone());
      const hip=bone("hips"),head=bone("head"),b=__fleet.bike;
      const saddle=hip.clone().set(b.x-.215*Math.sin(b.yaw),b.y+.968,b.z+.215*Math.cos(b.yaw));
      const inView=v=>v.project(__camera).toArray().every(t=>Math.abs(t)<1);
      return {...result,draws,gap:hip.distanceTo(saddle),inFrame:inView(hip)&&inView(head),kmh:__controller.state.speedKmh};
    });
    console.log(stage,sample);
    await still(stage);
    assert.ok(sample.hud>0&&sample.health>0&&!sample.ragdoll,stage+" · stale player injury");
    assert.equal(sample.forced,true,stage+" · keep the rider independent of the crowd budget");
    assert.equal(sample.clip,"motorcycle",stage+" · riding clip");
    assert.ok(sample.draws>0&&sample.inFrame,stage+" · rider missing from camera");
    assert.ok(sample.gap<.16,stage+" · rider detached from saddle");
  }
  await page.addInitScript(low=>{
    localStorage.setItem("rio-quality",low?"low":"high");
    localStorage.setItem("rio-save",JSON.stringify({cash:151,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true,posto6Block:true,"raceWon:atlantica":true},clues:["C2"],steps:{rideBeat:5},minutes:122,
      lastPlace:{name:"Farol do Lido",x:520.2,z:5526.9,yaw:1.17},
      bikePlace:{x:527.97,z:5523.58,yaw:-2},
    }}));
  },gl);
  await page.goto(url.href);
  await page.locator('#view[data-ready="true"]').waitFor({timeout:120000});
  console.log("Renderer",await page.locator("#view").getAttribute("data-renderer"));
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.track==="money"&&window.__fleet?.bike);
  assert.equal(await page.evaluate(()=>__campaign.objective()),undefined);
  await page.keyboard.down("w");
  await page.waitForFunction(()=>Math.hypot(__controller.state.x-__fleet.bike.x,__controller.state.z-__fleet.bike.z)<1.8);
  await page.keyboard.up("w");
  await mount();await rider("mounted");
  await press("m");await page.locator("#map[open]").waitFor();
  await press("Escape");await page.locator("#map").waitFor({state:"hidden"});
  await frames(5);await rider("resumed");
  await press("g");await page.locator("#settings-people").press("Home");
  assert.equal(await page.locator("#settings-people").inputValue(),"0");
  await press("Escape");await frames(8);await rider("no-crowd-budget");

  // Treatment leaves race progress intact and parks the bike outside the clinic.
  await page.evaluate(()=>__campaign.ctx.hurt(200));
  await page.waitForFunction(()=>__heat.health===0&&[...__castPeople].some(p=>p.kind==="player"&&p.ragdoll));
  await page.locator("#clinic-note").waitFor();
  await press("f");await page.locator("#clinic-note").waitFor({state:"detached"});
  await page.waitForFunction(()=>__heat.health===100&&__controller.state.mode==="foot");
  // The hospital leaves Léo at the door and his bike across the pavement.
  await page.keyboard.down("w");await page.keyboard.down("d");
  try{
    await page.waitForFunction(()=>Math.hypot(__controller.state.x-__fleet.bike.x,__controller.state.z-__fleet.bike.z)<1.8);
  }finally{await page.keyboard.up("w");await page.keyboard.up("d");}
  await mount();await rider("after-hospital");
  const start=await page.evaluate(()=>({x:__controller.state.x,z:__controller.state.z}));
  await page.keyboard.down("w");
  await page.waitForFunction(({x,z})=>__controller.state.speedKmh>8&&Math.hypot(__controller.state.x-x,__controller.state.z-z)>3,start);
  await page.keyboard.up("w");await rider("moving");
  await page.keyboard.down("Space");await page.waitForFunction(()=>__controller.state.canExit);await page.keyboard.up("Space");
  await press("e");await page.waitForFunction(()=>__controller.state.mode==="foot");
  await frames(3);
  assert.equal(await page.evaluate(()=>[...__castPeople].some(p=>p.kind==="player"&&p.actor?.root.visible)),false);
  await mount();await rider("remounted");
  assert.deepEqual(await page.evaluate(()=>[__campaign.ctx.state.track,__campaign.ctx.state.flags["raceWon:atlantica"]]),["money",true]);
  assert.deepEqual(errors,[]);
  console.log("Farol do Lido rider passed · race progress, mount, pause, crowd budget, hospital, motion and remount");
}finally{await browser.close();}
