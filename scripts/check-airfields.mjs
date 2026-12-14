// Exercise street access, boarding, takeoff, exit and reboarding.
// Run against local Vite. Set AIR_CAPTURES to an existing folder to keep screenshots.
import assert from "node:assert/strict";
import {createServer} from "vite";
import {chromium} from "@playwright/test";
const host=process.argv.find(arg=>arg.startsWith("http"));
const preview=host?undefined:await createServer({server:{host:"127.0.0.1",port:0,hmr:false,watch:null},logLevel:"error"});
await preview?.listen();
const base=new URL(host??preview.resolvedUrls.local[0]);
assert(["127.0.0.1","localhost"].includes(base.hostname));
base.searchParams.set("campaign","1");
const low=process.argv.includes("--gl");
if(low)base.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
page.on("pageerror",e=>{errors.push(e.message);console.log("error",e.message.slice(0,180));});
page.setDefaultTimeout(30000);
const capture=async file=>{
  if(process.env.AIR_CAPTURES)await page.screenshot({path:process.env.AIR_CAPTURES+"/"+file+".jpg",quality:90});
};
const play=async()=>{
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__airfields&&!document.querySelector("#entry:not([hidden]),#arrival-loading:not([hidden]),dialog[open]"));
};
const fly=page.locator("#aircraft-hud");
const hint=page.locator("#hint").filter({hasText:/Steal (jet|airliner)/});
const approach=async (at,d)=>{
  await page.evaluate(({at,d})=>{
    __campaign.ctx.clearHeat();__campaign.ctx.travel({...at,x:at.x-d},Math.PI/2);
  },{at,d});
  await page.waitForFunction(({at,d})=>Math.hypot(__controller.state.x-at.x+d,__controller.state.z-at.z)<1&&!document.querySelector('#arrival-loading:not([hidden])'),{at,d});
  await page.waitForTimeout(600);
};
try{
  await page.addInitScript(low=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-save",JSON.stringify({cash:112,campaign:{
      opening:"routes",flags:{nandoRang:true},steps:{runsDone:1},minutes:334,clues:["C2"],
      lastPlace:{x:670,z:1932.69,name:"Flamengo",yaw:Math.PI/2}
    }}));
    localStorage.setItem("rio-quality",low?"low":"high");
  },low);
  await page.goto(base.href,{waitUntil:"domcontentloaded"});await play();
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log("Renderer",renderer);
  if(process.argv.includes("--webgpu"))assert.equal(renderer,"WebGPU","Auto fell back to WebGL 2");
  const stops=await page.evaluate(async()=> (await import("/src/client/airfields.ts")).airfieldStops());
  assert.equal(stops.length,3);
  await page.keyboard.press("KeyM");
  const pins=page.locator('#map[open] #landmark-list [data-id^="air-"]');
  await pins.first().waitFor({timeout:5000});
  assert.equal(await pins.count(),3);
  for(const [i,at] of stops.entries()){
    await pins.nth(i).click();
    assert.equal(await pins.nth(i).getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator("#district-name").innerText().then(n=>n.toUpperCase()),at.name.toUpperCase());
  }

  await page.keyboard.press("Escape");
  console.log("All three aircraft landmarks select boarding points");
  for(const [i,at] of stops.entries()){
    if(process.argv.includes("--liner")&&i!==2)continue;
    const offset=i===2?28:19;
    await approach(at,offset);
    const metrics=await page.evaluate(async({at,i})=>{
      const {brisa,bay}=await import("/src/world/runways.ts");
      const count=name=>{
        let meshes=0,faces=0;
        __scene.getObjectByName(name).traverse(o=>{
          if(o.isMesh){meshes++;faces+=(o.isInstancedMesh?o.count:1)*(o.geometry.index?.count??o.geometry.getAttribute("position").count)/3;}
        });
        return {meshes,faces};
      };
      return {renderer:document.querySelector("#view").dataset.renderer,...count(at.name),
        runway:count("Runway · "+(i===0?brisa:bay).title),
        plateau:__groundHeight(at.x,at.z),road:__groundHeight(__controller.state.x,__controller.state.z)};
    },{at,i});
    console.log(at,metrics);
    assert(metrics.meshes<24&&metrics.faces<24000);
    assert(metrics.runway.meshes<32&&metrics.runway.faces<48000);
    await capture("approach-"+i);
    await page.keyboard.down("KeyW");
    try{await page.waitForFunction(at=>__controller.state.x>at.x-1.8,at,{timeout:16000});}
    finally{await page.keyboard.up("KeyW");}
    await hint.waitFor({timeout:5000});
    await capture("gate-"+i);
    await page.keyboard.press("KeyF");await fly.waitFor({timeout:5000});
    await page.waitForTimeout(300);
    await capture("wing-"+i);
    await page.keyboard.down("KeyW");
    try{await page.waitForFunction(()=>parseInt(document.querySelector("#aircraft-hud [data-alt]").textContent)>18);}
    finally{await page.keyboard.up("KeyW");}
    await page.keyboard.press("KeyF");await fly.waitFor({timeout:1000});
    await page.keyboard.down("KeyD");await page.waitForTimeout(610);await page.keyboard.up("KeyD");
    await capture("flight-"+i);
    console.log("Airborne",await fly.innerText());
    await page.keyboard.press("Escape");await fly.waitFor({state:"detached"});
    await hint.waitFor({timeout:5000});
    await page.keyboard.press("KeyF");await fly.waitFor({timeout:5000});
    await page.keyboard.press("KeyF");await fly.waitFor({state:"detached",timeout:5000});
    assert(await page.evaluate(()=>!document.querySelector("#hud").hidden&&__controller.state.mode==="foot"));
  }
  assert.deepEqual(errors,[]);
  console.log("Airfields passed");
}catch(e){
  console.error(await page.evaluate(()=>({state:window.__controller?.state,flags:window.__campaign?.ctx.state.flags,hint:document.querySelector("#hint")?.textContent,hud:document.querySelector("#aircraft-hud")?.innerText})).catch(()=>undefined));
  await capture("failure");
  throw e;
}finally{await browser.close();await preview?.close();}
