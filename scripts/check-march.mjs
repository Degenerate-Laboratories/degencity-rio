// Campaign regression. Real E and F inputs, with repositioning between the
// stops so a test doesn't depend on walking the entire promenade.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const url=new URL(process.argv[2]??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
url.searchParams.set("campaign","1");
if(process.argv.includes("--gl"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
page.setDefaultTimeout(15000);
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",e=>{console.error(e.message);errors.push(e.message);});
const capture=async name=>{if(process.env.MARCH_FRAMES)await page.screenshot({path:process.env.MARCH_FRAMES+"/"+name+".jpg",quality:88});};
const hint=hasText=>page.locator("#hint").filter({hasText}).waitFor();
const waitStep=n=>page.waitForFunction(n=>__campaign.ctx.state.steps.policeStep===n,n);
const at=async(distance=0)=>{
  await page.evaluate(d=>{
    const a=__campaign.objective().at,yaw=a.yaw??0;
    __campaign.ctx.travel({...a,x:a.x+d*Math.sin(yaw),z:a.z+d*Math.cos(yaw)},Math.PI-yaw);
  },distance);
};
const press=key=>page.keyboard.press(key);
const hold=async n=>{
  await page.keyboard.down("f");
  try{
    await hint(/Hold F.*\d+%/);
    if(n===8)await capture("folder");
    await waitStep(n);
  }finally{await page.keyboard.up("f");}
};
try{
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"medium");
    localStorage.setItem("rio-save",JSON.stringify({cash:151,campaign:{
      opening:"routes",track:"police",flags:{nandoRang:true,policeRadio:true},clues:["C2","C7"],steps:{policeStep:4},minutes:122,
      lastPlace:{name:"Posto 4",x:-844.6,z:6651.8,yaw:2.08},bikePlace:{x:-844.4,z:6653.1,yaw:2.08}
    }}));
  },process.argv.includes("--gl"));
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const canvas=page.locator('#view[data-ready="true"]');
  await canvas.waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__fleet?.bike&&__controller.state.canEnter,null,{timeout:60000});
  console.log("Renderer",await canvas.getAttribute("data-renderer"));
  await press("e");
  await page.waitForFunction(()=>__controller.state.mode==="drive");
  const stops=await page.evaluate(()=>{
    const s=__campaign.ctx.state;
    const result=[4,5,6,7,8,9].map(step=>{
      s.steps.policeStep=step;
      const a=__campaign.objective(),p=a.at,road=__region.nearbyRoad(p.x,p.z,true);
      return {step,x:p.x,z:p.z,label:a.label,road:road.s?.road.name,distance:road.distance,width:road.s?.road.width,blocked:__carBlocked(p.x,p.z,.45)};
    });
    s.steps.policeStep=4;
    return result;
  });
  console.table(stops);
  for(const s of stops){
    assert.match(s.label,/Park on Atlântica/);
    assert.match(s.road,/Atlântica/);
    assert(s.distance<=s.width/2&&!s.blocked);
  }
  await hint(/E · Join the march/);
  await capture("curb");
  await press("f");await waitStep(4);
  await page.keyboard.down("w");
  let stop;
  try{
    await page.waitForFunction(()=>__controller.state.speedKmh>3);
    stop=await page.evaluate(async()=>{
      let gap=Infinity;
      const start=performance.now();
      while(performance.now()-start<3600){
        await new Promise(requestAnimationFrame);
        const {x,z}=__controller.state;
        for(const p of __castPeople)if(p.protectedFromTraffic)gap=Math.min(gap,Math.hypot(p.position.x-x,p.position.z-z));
      }
      const {speedKmh,x,z}=__controller.state;
      const hurt=[...__castPeople].filter(p=>p.health<100&&Math.hypot(p.position.x-x,p.position.z-z)<16);
      return {speedKmh,hurt:hurt.length,x,z,gap};
    });
  }finally{await page.keyboard.up("w");}
  console.log("Under throttle at pedestrian boundary",stop);
  assert(stop.speedKmh<3&&stop.hurt===0);
  assert(stop.gap>2&&stop.gap<8);
  await hint(/E · Join the march/);
  await capture("edge");
  await page.waitForFunction(()=>__controller.state.canExit);
  await press("e");await page.waitForFunction(()=>__controller.state.mode==="foot");
  const location=await page.evaluate(()=>__campaign.objective().at);
  assert(Math.hypot(location.x-stops[0].x,location.z-stops[0].z)>8);
  await at();await hint("Blend into");
  const crowd=await page.evaluate(()=>[...__castPeople].filter(p=>p.protectedFromTraffic&&p.health===100).length);
  assert(crowd>=46);
  await page.waitForTimeout(450);
  assert(await page.evaluate(()=>__scene.getObjectByName("Marcha Maré Cheia · pedestrian zone")?.visible));
  await capture("join");await press("f");await waitStep(5);
  for(const step of [5,6]){
    await at();
    await hint(/^Hold F/);
    await page.keyboard.down("f");await hint(/\d+%/);await page.keyboard.up("f");
    await page.waitForTimeout(300);await waitStep(step);
    assert.doesNotMatch(await page.locator("#hint").textContent(),/%/);
    await hold(step+1);
  }
  await at(1.6);await hint("Walk behind");await press("f");await waitStep(7);
  await at(-1.6);await hint(/Hold F.*Ícaro/);
  await page.keyboard.down("f");await hint(/\d+%/);await at(-8);await page.keyboard.up("f");
  await waitStep(7);await at(-1.6);await hint(/Hold F.*Ícaro/);await hold(8);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.steps.policeTrust),5);
  assert.equal(await page.evaluate(()=>[...__castPeople].filter(p=>p.protectedFromTraffic&&p.health!==100).length),0);
  await at();await hint("Talk / inspect");await press("f");
  await page.getByRole("button",{name:"Warn Ícaro about the parcel",exact:true}).click();
  await waitStep(9);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.flags.policeWarned),true);
  await at();await hint("Speak to Pinho");await press("f");await waitStep(10);
  await page.waitForFunction(()=>!__scene.getObjectByName("Marcha Maré Cheia · pedestrian zone"));
  assert.match(await page.evaluate(()=>__campaign.objective().label),/helicopter/);
  assert.deepEqual(errors,[]);
  console.log("PASS parked, joined, recorded both stops, copied from behind, warned Ícaro and reached the next objective with no phone app");
}catch(e){
  console.log(await page.evaluate(()=>({state:window.__controller?.state,step:window.__campaign?.ctx.state.steps,action:window.__campaign?.objective()?.label,hint:document.querySelector("#hint")?.innerText})));
  await capture("march-failure");throw e;
}finally{await browser.close();}
