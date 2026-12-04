// Set DEADLINE_PORT to match make dev PORT (default 4516). --missing-clips exercises the failed fetches.
// After make build, --offline serves dist on the same port (stop the dev server first).
import assert from "node:assert/strict";
import {mkdir, writeFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const port=Number(process.env.DEADLINE_PORT??4516);
const base=`http://127.0.0.1:${port}/`;
const output=process.env.DEADLINE_STILLS ?? "/tmp/rio-deadline-check";
await mkdir(output,{recursive:true});
const offline=process.argv.includes("--offline");
const server=offline?await (await import("vite")).preview({preview:{host:"127.0.0.1",port,strictPort:true}}):undefined;
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(150000);
  await page.routeWebSocket(url=>url.origin===`ws://127.0.0.1:${port}`&&url.searchParams.has("token"),()=>{});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  const fallback=process.argv.includes("--missing-clips");
  const blocked=new Set();
  if(fallback)await page.route("**/clips/deadline-*.mp4",route=>{
    blocked.add(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.addInitScript(()=>{
    window.presentations={};window.scoreStarts=[];
    document.addEventListener("playing",event=>{
      if(!(event.target instanceof HTMLVideoElement))return;
      const video=event.target,src=new URL(video.currentSrc).pathname;
      const dialog=video.closest(".ending-film");
      if(!dialog)return;
      const frames=window.presentations[src]??={scene:dialog.dataset.scene,cueTime:window.soundtrack?.currentTime,playing:0,frames:0,visibleFrames:0,lastTime:0};
      frames.playing++;
      const count=(_,frame)=>{
        if(!video.currentSrc.endsWith(src)||video.paused||video.ended)return;
        frames.frames++;frames.lastTime=frame.mediaTime;
        if(!video.hidden && dialog.dataset.medium==="clip")frames.visibleFrames++;
        video.requestVideoFrameCallback(count);
      };
      video.requestVideoFrameCallback(count);
    },true);
    // Observe the actual soundtrack clock. No game timers are replaced.
    const AudioElement=window.Audio;
    window.Audio=class extends AudioElement{
      constructor(...args){
        super(...args);
        this.addEventListener("playing",()=>{
          if(this.src.endsWith("/music/ending-deadline.ogg"))window.scoreStarts.push({
            scene:document.querySelector(".ending-film")?.dataset.scene,cueTime:window.soundtrack.currentTime,
            shade:Number(getComputedStyle(document.querySelector(".ending-film .ef-fade")).opacity),
          });
        });
      }
      play(){
        if(this.src.includes("/audio/deadline-")){
          window.soundtrack=this;
          if(window.holdSoundtrack)return Promise.resolve();
        }
        return super.play();
      }
    };
  });
  if(offline){
    await page.goto(base+"?ending=deadline");
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:360000});
    await page.context().setOffline(true);
  }
  await page.goto(base+(offline?"?ending=deadline":""),{waitUntil:"commit"});
  if(!offline){
    await page.locator("#view[data-ready=true]").waitFor();
    await page.locator("#play").click();
    await page.keyboard.press("Slash");
    await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill("clock1");
    await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);
  }
  await page.locator("#view[data-ready=true]").waitFor();
  if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false,"Chrome must be disconnected");
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign);
  const clues=await page.evaluate(()=>[...window.__campaign.ctx.state.clues]);
  await page.screenshot({path:output+"/player.jpg"});
  const film=page.locator(".ending-film[open]");
  await film.waitFor();
  const result=page.getByRole("button",{name:"Replay ending"});
  await result.waitFor();
  const playback=await page.evaluate(()=>window.presentations);
  console.log(offline?"Offline completion":"Natural expiry and completion",JSON.stringify(playback));
  const scoreStarts=await page.evaluate(()=>window.scoreStarts);
  assert.equal(scoreStarts[0]?.scene,"deadline-later");
  assert.equal(scoreStarts[0].shade,1,"The first score frame must be black");
  console.log("Score",JSON.stringify(scoreStarts[0]));
  const timeline=await page.evaluate(async()=> (await (await fetch("/film/endings/timeline.json")).json()).cuts.find(c=>c.id==="deadline"));
  const inserts=timeline.scenes.filter(scene=>scene.clip);
  assert.equal(inserts.length,2,"The cut must include the memory and blast");
  const cue=timeline.scenes.find(s=>s.id===timeline.music.scene);
  assert.ok(Math.abs(scoreStarts[0].cueTime-cue.start-timeline.music.at)<.8,"Score started late");
  for(const scene of inserts){
    const src="/film/endings/"+scene.clip.src;
    if(fallback){
      assert.ok(blocked.has(src),"Fallback did not request "+src);
      assert.equal(playback[src],undefined,"Blocked film unexpectedly played");
    }else{
      const take=playback[src];
      assert.equal(take?.scene,scene.id);
      assert.ok(Math.abs(take.cueTime-scene.start-scene.clip.at)<.65,src+" started late");
      assert.ok(take.playing>0 && take.visibleFrames>3 && take.lastTime>scene.clip.length-.55,src+" did not present its action");
    }
  }
  await result.click();
  await page.waitForFunction(()=>window.soundtrack?.currentTime>.1 && document.querySelector(".ending-film")?.dataset.state==="playing");
  const times=[
    ["clock",1,"kiosk"],["clock",5.8,"leo-on-phone"],["clock",9.6,"nando-waits"],["ten",.6,"ten"],
    ["arrival",.55,"crew"],["arrival",2,"ask"],["arrival",4.85,"answer"],["look",.4,"recognition"],["notice",.4,"signal"],
    ["memory",.48,"ball"],["memory",1.68,"laugh"],["memory",2.8,"balcony"],["return",.16,"back-to-bike"],
    ["flash",1.65,"blast"],["wreck",2.1,"wreck"],["later",1.35,"later"],["party",1.2,"pool-tome"],
    ["party",3.12,"pool-luana"],["kennel",1,"farofa"],["fate",1,"luana-fate"],["last",2,"last"],
  ];
  const stills=[];
  const captures=offline||fallback?times.filter(([scene])=>["look","memory","flash","fate","last"].includes(scene)):times;
  for(const [name,at,label] of captures){
    const scene=timeline.scenes.find(s=>s.id==="deadline-"+name);
    // Freeze the observed recording time during this second pass. Chrome can take
    // longer to read back a loaded WebGPU frame than the cut back to the bike lasts.
    await page.evaluate(t=>{
      window.holdSoundtrack=true; window.soundtrack.pause(); window.soundtrack.currentTime=t;
    },scene.start+at);
    await page.waitForFunction(id=>document.querySelector(".ending-film")?.dataset.scene===id,scene.id);
    if(scene.clip&&!fallback){
      await page.waitForFunction(()=>document.querySelector(".ending-film").dataset.medium==="clip");
    }
    if(scene.clip&&fallback){
      await film.locator(".ef-action").waitFor();
      assert.equal(await film.locator(".ef-action").textContent(),scene.action);
    }
    await page.waitForFunction(()=>document.querySelector("#shot-loading").hidden);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await film.locator('[data-control="play"]').click();
    if(scene.clip&&!fallback){
      await page.evaluate(t=>{document.querySelector(".ending-film video").currentTime=t;},at);
      await page.waitForFunction(()=>!document.querySelector(".ending-film video").seeking);
    }
    stills.push(await film.evaluate((element,label)=>({
      still:label+".jpg",scene:element.dataset.scene,medium:element.dataset.medium,
      audioTime:window.soundtrack.currentTime,videoTime:element.dataset.medium==="clip"?element.querySelector("video").currentTime:null,
      shade:Number(getComputedStyle(element.querySelector(".ef-fade")).opacity),
      speaker:element.querySelector(".ef-caption b").textContent,caption:element.querySelector(".ef-caption span").textContent,
    }),label));
    await page.screenshot({path:output+"/"+label+".jpg"});
    assert.equal(await film.getAttribute("data-scene"),scene.id);
    await film.locator('[data-control="play"]').click();
    console.log(label);
  }
  const fate=stills.find(s=>s.still==="luana-fate.jpg");
  assert.equal(fate.speaker,"Narrator");
  assert.equal(fate.caption,"Luana stayed on the hill. She never asked what happened at the kiosk.");
  assert.equal(fate.shade,1);
  if(!offline&&!fallback){
    assert.equal(stills.find(s=>s.still==="leo-on-phone.jpg").caption,"It's not enough, Nando. I counted it three times.");
    assert.equal(stills.find(s=>s.still==="later.jpg").caption,"After they buried Léo, Nando hung his key by the door. It’s still there.");
  }
  await page.keyboard.press("Space");await result.waitFor();await result.click();
  await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing");
  await film.waitFor();
  const ordered=[],turns=[];
  for(let i=0;i<36&&await film.count();i++){
    ordered.push(await film.getAttribute("data-scene"));
    turns.push(await page.evaluate(()=>window.soundtrack.currentTime));
    await page.keyboard.press("Space");
  }
  console.log("Space",ordered.join(" "),turns.join(" "));
  assert.deepEqual([...new Set(ordered)],timeline.scenes.map(s=>s.id));
  for(const line of timeline.lines)assert.ok(turns.some(t=>Math.abs(t-line.start)<.05),"Space missed "+line.text);
  await page.evaluate(()=>{window.holdSoundtrack=false;});
  await page.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForFunction(()=>window.__campaign.ctx.state.opening==="bike"&&!window.__campaign.ctx.state.ending);
  assert.deepEqual(await page.evaluate(()=>window.__campaign.ctx.state.clues),clues);
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),40);
  assert.deepEqual(errors,[]);
  await writeFile(output+"/check.json",JSON.stringify({fallback,offline,playback,scoreStarts,stills,ordered,turns,errors},null,2)+"\n");
  console.log("PASS replay, ordered Space, dawn restart, zero page errors");
}finally{await browser.close();await server?.close();}
