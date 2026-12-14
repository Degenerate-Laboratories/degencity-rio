// Local Vite only. Exercise a departure through the flare supply, final hit and clinic.
// Chrome runs muted. Check Web Audio source starts and waveform data, not speaker loudness.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const url=new URL(process.argv.find(a=>a.startsWith("http"))??"http://127.0.0.1:4199/");
assert(["localhost","127.0.0.1"].includes(url.hostname));
const gl=process.argv.includes("--gl"),out=process.env.AIR_CAPTURES;
url.searchParams.set("campaign","1");
if(gl)url.searchParams.set("renderer","webgl2");
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"}),errors=[];
await page.routeWebSocket("**/*",()=>{});
page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(30000);
const capture=async name=>{if(out)await page.screenshot({path:out+"/"+name+".jpg",quality:92});};
try{
  await page.addInitScript(gl=>{
    localStorage.setItem("rio-quality",gl?"low":"high");
    localStorage.setItem("rio-save",JSON.stringify({cash:150,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true},steps:{},minutes:334,clues:["C2"],
      lastPlace:{x:693.58,z:1932.69,name:"Hangar",yaw:0}
    }}));
    window.tones=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      start.apply(this,args);
      const b=this.buffer;
      if(!b||b.sampleRate!==24000||![3600,3840].includes(b.length)||!document.querySelector("#jet-job"))return;
      // Count positive zero crossings in the first 100 ms of each warning tone.
      const samples=b.getChannelData(0);
      let cycles=0,peak=0;
      for(let i=1;i<2400;i++){
        if(samples[i]>0&&samples[i-1]<=0)cycles++;
        peak=Math.max(peak,Math.abs(samples[i]));
      }
      if(peak>.05&&this.context.state==="running")tones.push(cycles*10);
    };
  },gl);
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("#view[data-ready=true]").waitFor({timeout:120000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign&&window.__airfields);
  const renderer=await page.locator("#view").getAttribute("data-renderer");
  console.log(renderer);assert.equal(renderer,gl?"WebGL 2":"WebGPU");
  await page.evaluate(async()=>{
    const {airfieldStops}=await import("/src/world/aircraft-stands.ts");
    __campaign.ctx.clearHeat();__campaign.ctx.travel(airfieldStops()[0],0);
  });
  await page.locator("#hint").filter({hasText:/Steal jet/}).waitFor();
  await page.keyboard.press("f");
  await page.locator("#aircraft-hud").waitFor();
  await page.keyboard.down("w");
  await page.waitForFunction(()=>parseInt(document.querySelector("#aircraft-hud [data-alt]")?.textContent)>12);
  await page.keyboard.down("d");await page.keyboard.down("e");
  const incoming=page.locator(".jet-alarm[data-phase=incoming]");
  await page.locator(".jet-alarm[data-phase=locking]").waitFor();
  await capture("lock");await page.keyboard.up("e");
  for(let i=0;i<3;i++){
    await incoming.waitFor();
    assert(await page.evaluate(()=>__scene.getObjectByName("Arara · incoming missile").visible));
    if(!i){await page.waitForTimeout(570);await capture("projectile");}
    await page.keyboard.press("x");
    const safe=page.locator(".jet-alarm[data-phase=safe]");
    await safe.waitFor();
    await page.waitForTimeout(200);await capture("deflect"+i);
    assert((await safe.innerText()).includes(i<2?"FLARES "+(2-i):"NO FLARES"));
  }
  await incoming.waitFor();await page.keyboard.press("x");
  assert.match(await incoming.innerText(),/NO FLARES/);
  await capture("empty");
  await page.locator('#aircraft-hud[data-crashed="true"]').waitFor();
  await capture("loss");
  await page.keyboard.up("d");await page.keyboard.up("w");
  const beeps=await page.evaluate(()=>window.tones);
  console.log("Web Audio warning tones in Hz",beeps);
  let next=0;
  for(const hz of beeps)if(Math.abs(hz-[515,690,930][next%3])<=10)next++;
  assert.equal(next,12,"four locks with all three rising warning tones");
  await page.keyboard.press("Escape");
  await page.locator("#clinic-note").waitFor();
  await page.waitForTimeout(1800);await capture("clinic");
  await page.locator("#clinic-note").waitFor({state:"detached"});
  assert(await page.evaluate(()=>!__scene.getObjectByName("Arara · tracers")&&!__scene.getObjectByName("Arara · incoming missile")&&
    __heat.health===100&&__controller.state.mode==="foot"));
  assert.deepEqual(errors,[]);
  console.log("PASS three flare stops, fourth loss, audio starts and clinic recovery");
}catch(e){
  await capture("failure");throw e;
}finally{await browser.close();}
