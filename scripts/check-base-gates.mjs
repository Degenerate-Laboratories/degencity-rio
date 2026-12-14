// Local Vite only. Stage a sedan or use --bike for QA map travel to each arrival, then real driving,
// braking and dismount input. AIR_CAPTURES keeps the approach and breach views.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const url=new URL(process.argv.find(a=>a.startsWith("http"))??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
const bike=process.argv.includes("--bike");
const gl=process.argv.includes("--gl"),out=process.env.AIR_CAPTURES;
url.searchParams.set("campaign","1");
if(gl)url.searchParams.set("renderer","webgl2");
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(30000);
const capture=async name=>{
  if(out)await page.screenshot({path:out+"/"+name+".jpg",quality:92});
};
const read=()=>page.evaluate(()=>{
  const s=__controller.state,h=__heat;
  return {mode:s.mode,x:s.x,z:s.z,kmh:s.speedKmh,exit:s.canExit,
    stars:h.stars,points:h.points,health:h.health,hint:document.querySelector("#hint")?.textContent};
});
try{
  await page.addInitScript(({gl,bike})=>{
    localStorage.setItem("rio-quality",gl?"low":"high");
    localStorage.setItem("rio-save",JSON.stringify({cash:112,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:334,clues:["C2"],
      lastPlace:{x:640,z:1934.49,name:"Flamengo",yaw:Math.PI/2}
    }}));
    if(bike){
      sessionStorage.setItem("rio-qa-on","1");
      sessionStorage.setItem("rio-qa-tools",JSON.stringify({travel:true}));
      sessionStorage.setItem("rio-qa-save",localStorage.getItem("rio-save"));
    }
  },{gl,bike});
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__airfields&&window.__fleet&&window.__heat);
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log("Renderer",renderer);
  if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU","Auto fell back to WebGL 2");
  const stops=await page.evaluate(async()=>{
    const {bases,baseArrival,perimeter}=await import("/src/world/base-zones.ts");
    return bases.map(site=>({site,arrival:baseArrival(site),gate:site.x+perimeter.west,
      back:site.x+perimeter.east,z:site.z+perimeter.entry}));
  });
  for(const [i,stop] of stops.entries()){
    const {site,gate,back,z}=stop;
    await page.evaluate(()=>__campaign.ctx.clearHeat());
    if(bike){
      await page.keyboard.press("KeyM");
      await page.locator('#map[open] [data-travel="air-'+i+'"]').click();
    }else await page.evaluate(({arrival,site})=>{
      __campaign.ctx.travel({...arrival,name:site.name},arrival.yaw);
    },stop);
    await page.waitForFunction(({site,arrival})=>
      Math.hypot(__controller.state.x-arrival.x,__controller.state.z-arrival.z)<1&&
      __scene.getObjectByName(site.name+" · perimeter")?.visible&&
      !document.querySelector("#entry:not([hidden]),#arrival-loading:not([hidden]),dialog[open]"),stop);
    assert(await page.evaluate(({gate,z})=>__airfields.blocks(gate,z,.42),stop),"Intact gate blocks a pedestrian");
    if(bike){
      await page.waitForFunction(({arrival})=>Math.hypot(__fleet.bike.x-arrival.bike.x,__fleet.bike.z-arrival.bike.z)<.5,stop);
      await page.keyboard.press("KeyE");
    }else await page.evaluate(({arrival})=>{
      const car=arrival.bike;
      if(!__fleet.spawn("sedan",{...car,y:__groundHeight(car.x,car.z)}))throw Error("Sedan missing");
      __controller.reset(arrival,car);
      __controller.ride();
    },stop);
    await page.waitForFunction(bike=>__controller.state.mode==="drive"&&(bike?__fleet.current.personal:__fleet.current.car.spec.id==="sedan"),bike);
    await page.waitForTimeout(450);
    const start=await read();
    assert.equal(start.stars,0,"no alert before entry");
    console.log(site.name,"at public arrival",start);
    await capture(site.kind+"-arrival");
    await page.keyboard.down("KeyW");
    try{
      await page.waitForFunction(()=>__controller.state.speedKmh>=20,null,{timeout:10000});
      await page.waitForFunction(x=>__controller.state.x>x+3.5,gate,{timeout:10000});
    }finally{await page.keyboard.up("KeyW");}
    await page.keyboard.down("Space");
    try{
      await page.waitForFunction(()=>__controller.state.canExit,null,{timeout:11000});
    }finally{await page.keyboard.up("Space");}
    await page.keyboard.press("KeyE");
    await page.waitForFunction(()=>__controller.state.mode==="foot",null,{timeout:5000});
    await page.waitForFunction(()=>!document.querySelector("#hint")?.textContent.includes("Get out"),null,{timeout:2500});
    const inside=await read();
    console.log(site.name,"inside on foot",inside);
    await capture(site.kind+"-inside");
    assert(inside.x>gate&&inside.x<back&&Math.abs(inside.z-z)<10,"dismounted in the yard");
    assert(inside.stars>=3,"entry raised an alert");
    const people=await page.evaluate(async kind=>{
      const {baseAt}=await import("/src/world/base-zones.ts");
      return [...__castPeople].filter(p=>p.visible&&p.kind!=="player"&&baseAt(p.worldMatrix.elements[12],p.worldMatrix.elements[14])?.kind===kind).map(p=>p.kind);
    },site.kind);
    console.log("Yard occupants",people);
    assert(people.length>=12&&people.every(k=>k==="officer"),"only officers in the yard");
    const blocked=await page.evaluate(({gate,z})=>[
      __airfields.blocks(gate,z,.42),__airfields.blocks(gate,z-6.7,.42),__airfields.blocks(gate,z+13,.42)
    ],stop);
    assert.deepEqual(blocked,[false,true,true],"only the hit panel opened");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS both jet gates, collision, alert, braking and dismount");
}catch(e){
  console.error(await read().catch(()=>null));await capture("failure");throw e;
}finally{await browser.close();}
