// node scripts/check-sound-mix.mjs http://127.0.0.1:4440/  (Vite dev server)
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=process.argv[2]??"http://127.0.0.1:4440/";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({locale:"en-US",viewport:{width:1280,height:720}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  await page.addInitScript(()=>{
    // Collect the post-compressor faders in the two dedicated effects contexts.
    const connect=AudioNode.prototype.connect;
    window.independent=[];
    AudioNode.prototype.connect=function(node,...args){
      if(this instanceof DynamicsCompressorNode&&node instanceof GainNode)window.independent.push(node);
      return connect.call(this,node,...args);
    };
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-quality","low");
    localStorage.setItem("rio-save",JSON.stringify({cash:540,campaign:{
      opening:"routes",track:"money",flags:{nandoRang:true},steps:{rideBeat:5},clues:["C2","C10"],
      minutes:5,lastPlace:{x:-580,z:6262,yaw:0,name:"Posto 6"}
    }}));
    // Upgrade a music-only save. Invalid values must never make it to Web Audio.
    localStorage.setItem("rio-graphics",JSON.stringify({music:37,effects:"oops",ambience:200}));
  });
  const panel=page.locator("#graphics"),slider=id=>panel.locator("#settings-"+id);
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor({timeout:90000});
    await page.locator("#play").click();
    await page.waitForFunction(()=>!!window.__campaign,undefined,{timeout:90000});
    await page.keyboard.press("g");
    await panel.waitFor();
    await page.evaluate(async()=>{
      // Follow Vite's timestamped URL to inspect the actual live nodes.
      const url=performance.getEntriesByType("resource").find(r=>r.name.includes("/src/client/audio-context.ts")).name;
      const {cityOutput}=await import(url);
      window.outputs=["master","effects","dialogue","music","ambience"].map(channel=>cityOutput(channel));
      // Chrome can stop processing a bus with no source (e.g. club music at the beach).
      // Supply an extremely quiet live signal to exercise automation on every idle bus.
      for(const node of [...window.outputs,...window.independent]){
        const source=node.context.createOscillator(),level=node.context.createGain();
        level.gain.value=.00001;source.connect(level).connect(node);source.start();
      }
    });
  };
  const levels=async expected=>{
    try{
      await page.waitForFunction(values=>window.outputs.every((node,i)=>Math.abs(node.gain.value-values[i])<.001),expected,{timeout:15000});
    }catch(error){
      console.error({expected,actual:await page.evaluate(()=>window.outputs.map(n=>n.gain.value)),sliders:await sliders(),errors});
      throw error;
    }
  };
  const sliders=()=>panel.locator(".sound-mix input").evaluateAll(rows=>rows.map(row=>row.valueAsNumber));
  const toggleSound=()=>page.locator("#sound").evaluate(el=>el.click());
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await play();
  assert.deepEqual(await sliders(),[100,100,100,37,100]);
  await levels([1,1,1,37/45,1]);
  await panel.getByRole("slider",{name:"Sound effects"}).press("Home");
  await levels([1,0,1,37/45,1]);
  await page.waitForFunction(()=>window.independent.some(n=>n.gain.value<.001)&&window.independent.some(n=>n.gain.value>.99),undefined,{timeout:10000});
  await slider("dialogue").press("ArrowLeft");
  await slider("music").press("Home");
  await slider("ambience").press("Home");
  await levels([1,0,.99,0,0]);
  await page.waitForFunction(()=>window.independent.every(n=>n.gain.value<.001),undefined,{timeout:5000});
  await slider("master").press("Home");
  await levels([0,0,0,0,0]);
  await slider("master").press("PageUp");
  await levels([.1,0,.099,0,0]);
  await toggleSound();
  await slider("ambience").press("End");
  await levels([0,0,0,0,0]);
  await toggleSound();
  await levels([.1,0,.099,0,.1]);
  await page.evaluate(()=>localStorage.setItem("rio-locale","pt-BR"));
  await page.reload({waitUntil:"domcontentloaded"});
  await play();
  assert.deepEqual(await sliders(),[10,0,99,0,100]);
  await levels([.1,0,.099,0,.1]);
  await panel.getByRole("slider",{name:"Efeitos sonoros"}).press("End");
  await levels([.1,.1,.099,0,.1]);
  await panel.locator("[data-act=reset]").click();
  assert.deepEqual(await sliders(),[100,100,100,45,100]);
  await levels([1,1,1,1,1]);
  await panel.screenshot({path:"test-results/sound-mix/pt-BR.png"});
  await page.keyboard.press("Escape");
  await panel.waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("PASS live volume, keyboard, mute, legacy save, reload, PT-BR and defaults");
}finally{await browser.close();}
