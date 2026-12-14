// make check-police-ending PORT=4510
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir, writeFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4510",out="test-results/police-ending",mode="online"]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  await page.routeWebSocket("**/*",()=>{});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  const timeline=await (await page.request.get(base+"/film/endings/timeline.json")).json();
  const cut=timeline.cuts.find(c=>c.id==="police");
  const play=async()=>{await page.locator("#view[data-ready=true]").waitFor();await page.locator("#play").click();};
  await page.addInitScript(()=>{
    const NativeAudio=window.Audio;
    window.policeQA={cues:[],dogOnDeck:false,deckFrames:0};
    window.Audio=class extends NativeAudio{
      constructor(...args){
        super(...args);
        this.addEventListener("playing",()=>{
          if(this.src.endsWith("/music/ending-police.ogg")){
            window.policeScore=this;
            const film=document.querySelector(".ending-film");
            window.policeQA.cues.push({scene:film.dataset.scene,shade:Number(film.querySelector(".ef-fade").style.opacity),clock:window.policeMix.currentTime});
          }
        });
      }
      play(){
        if(this.src.includes("/film/endings/audio/police-"))window.policeMix=this;
        return super.play();
      }
    };
    // The compound can remain streamed at the far side of the city. Count dogs in this shot's location.
    window.nearbyFarofa=()=>{
      const scene=window.__scene,camera=window.__camera;
      return scene.getObjectsByProperty("name","Farofa").find(dog=>
        dog.getWorldPosition(camera.position.clone()).distanceTo(camera.position)<35);
    };
    function sample(){
      const scene=document.querySelector(".ending-film")?.dataset.scene;
      if(["police-rail","police-yacht","police-last"].includes(scene)){
        window.policeQA.deckFrames++;
        window.policeQA.dogOnDeck ||= !!window.nearbyFarofa();
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await page.goto(base);await play();
  if(mode==="offline"){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:240000});
    await page.context().setOffline(true);await page.reload();await play();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
  }
  const code=async value=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);await field.press("Enter");
  };
  await applyInPlace(page,()=>code("playtest"));
  await page.waitForFunction(()=>window.__campaign);
  await page.screenshot({path:out+"/player.jpg"});
  await code("end1");
  const film=page.locator(".ending-film[open]");
  await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing");
  // Step to the van. Play at normal speed between stills, pausing the film for frame readback.
  for(let k=0;await film.getAttribute("data-scene")!=="police-van";k++){
    assert.ok(k<cut.scenes.length+cut.lines.length,"Space passed the van");
    await page.keyboard.press("Space");
  }
  const photos=[
    ["night","police-night",1.2],["cell-wide","police-cell",.4],["cell-close","police-cell",4.6],
    ["bars","police-bars",.4],["rail","police-rail",.5],["sunday","police-sunday",.5],["toast","police-yacht",6.8],
    ["leo-fate","police-leo-fate",1],["luana-fate","police-luana-fate",1.3],["last","police-last",2],
  ];
  const cards={
    night:"DOPA POSTO 6 · THAT NIGHT",sunday:"MARINA DA GLÓRIA · SUNDAY",
    "leo-fate":"LÉO · Held at Posto 6 with Farofa. Nobody came for him.",
    "luana-fate":"LUANA · On the hill with Tomé, and the money.",
  };
  const frames={};
  for(const [label,id,offset] of photos){
    const scene=cut.scenes.find(s=>s.id===id);
    // Pause on the qualifying browser frame. A second automation call can arrive after the cut.
    const sample=await page.waitForFunction(({id,at})=>{
      const f=document.querySelector(".ending-film");
      if(f?.dataset.scene!==id||f.dataset.state!=="playing"||!document.getElementById("shot-loading").hidden||window.policeMix.currentTime<at)return false;
      const musicVolume=window.policeScore?.volume;
      const musicPlaying=window.policeScore && !window.policeScore.paused;
      f.querySelector('[data-control="play"]').click();
      return {
        scene:f.dataset.scene,eye:window.__camera.position.toArray(),dog:!!window.nearbyFarofa(),musicVolume,musicPlaying,
        shade:Number(f.querySelector(".ef-fade").style.opacity),card:f.querySelector(".ef-card:not([hidden])")?.textContent,
        speaker:f.querySelector(".ef-caption:not([hidden]) b")?.textContent,
      };
    },{id,at:scene.start+offset});
    const state=await sample.jsonValue();
    await sample.dispose();
    assert.equal(state.scene,id);
    if(cards[label]){assert.equal(state.card,cards[label]);assert.equal(state.shade,1);}
    if(id==="police-cell")assert.ok(state.dog);
    if(["night","last"].includes(label)){
      assert.ok(state.musicPlaying&&state.musicVolume>0,"score must be audible on "+label);
    }
    if(["night","luana-fate"].includes(label))assert.equal(state.speaker,"Narrator");
    await page.screenshot({path:out+"/"+label+".jpg",quality:90});
    assert.equal(await film.getAttribute("data-scene"),id);
    frames[label]=state;
    await film.locator('[data-control="play"]').evaluate(button=>button.click());
  }
  const delta=frames["cell-close"].eye.map((v,i)=>v-frames["cell-wide"].eye[i]);
  assert.ok(Math.hypot(...delta)>1,"camera must move over a metre toward the cell");
  assert.ok(frames.night.musicVolume<frames.last.musicVolume,"score must duck under narration");
  const replay=page.getByRole("button",{name:"Replay ending"});
  const skipCredits=page.getByRole("button",{name:"Skip credits",exact:true});
  await skipCredits.click();
  await replay.waitFor();
  const qa=await page.evaluate(()=>window.policeQA);
  assert.equal(qa.cues[0]?.scene,"police-night");assert.equal(qa.cues[0].shade,1);
  assert.ok(Math.abs(qa.cues[0].clock-cut.scenes.find(s=>s.id==="police-night").start)<.8);
  assert.ok(qa.deckFrames>20);assert.equal(qa.dogOnDeck,false);
  await replay.click();await film.waitFor();
  await film.getByRole("button",{name:"Skip ending"}).click();
  await skipCredits.click();
  await page.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForFunction(()=>window.__campaign.ctx.state.opening==="bike"&&!window.__campaign.ctx.state.ending);
  assert.deepEqual(errors,[]);
  await writeFile(out+"/check.json",JSON.stringify({frames,qa,errors},null,2)+"\n");
  console.log("PASS four cards, two narrator cues, score on black, cell push",Math.hypot(...delta).toFixed(2),"m,",qa.deckFrames,"deck frames without Farofa, replay, skip and dawn restart");
}finally{await browser.close();}
