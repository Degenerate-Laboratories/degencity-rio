// make check-ransom-ending PORT=4517 [OUT=test-results/ransom/after] [RENDERER=webgl2]
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base,out,renderer]=process.argv.slice(2);
const blockClips=process.env.BLOCK_CLIPS==="1",offline=process.env.OFFLINE==="1";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-unsafe-webgpu","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:blockClips?"block":"allow"});
  page.setDefaultTimeout(150000);
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  if(blockClips)await page.route("**/film/endings/clips/ransom-*.mp4",route=>route.abort("failed"));
  const errors=[];page.on("pageerror",err=>{errors.push(err.message);console.error(err);});
  const dogClips=new Set();page.on("request",r=>{const m=r.url().match(/farofa-(\w+)\.ogg/);if(m)dogClips.add(m[1]);});
  await page.addInitScript(()=>{
    window.filmAudio=[];window.scoreProof=[];
    window.Audio=class extends Audio {
      constructor(...args){
        super(...args);window.filmAudio.push(this);
        for(const event of ["playing","timeupdate"])this.addEventListener(event,()=>{
          if(this.paused || !this.currentSrc.includes("/music/ending-ransom.ogg"))return;
          const scene=document.querySelector(".ending-film")?.dataset.scene;
          window.scoreProof.push({scene,event,time:this.currentTime,volume:this.volume});
        });
      }
    };
    window.videoCues=[];
    window.visibleSeconds={};
    document.addEventListener("playing",({target})=>{
      if(!(target instanceof HTMLVideoElement)||!target.closest(".ending-film"))return;
      const cue={scene:target.closest("dialog").dataset.scene,src:target.currentSrc,muted:target.muted,duration:target.duration,frames:0};
      window.videoCues.push(cue);
      const sample=(_,frame)=>{
        if(target.currentSrc!==cue.src || !target.isConnected || target.paused)return;
        cue.frames=frame.presentedFrames;
        cue.time=frame.mediaTime;
        if(!target.hidden && target.closest("dialog").dataset.scene===cue.scene){
          const seen = window.visibleSeconds[cue.scene] ??= [];
          seen[Math.floor(frame.mediaTime)]=true;
        }
        target.requestVideoFrameCallback(sample);
      };
      target.requestVideoFrameCallback(sample);
    },true);
  });
  const url=new URL(base);if(renderer==="webgl2")url.searchParams.set("renderer",renderer);
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(url.href);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("pay3");
  await applyInPlace(page,()=>field.press("Enter"));
  const useObjective=async (fragment,dz=1.7)=>{
    await page.waitForFunction(s=>window.__campaign?.objective()?.label.includes(s),fragment);
    const label=await page.evaluate(dz=>{
      const {ctx,objective}=window.__campaign;const a=objective();
      ctx.travel({...a.at,z:a.at.z+dz},0);return a.label;
    },dz);
    await page.waitForTimeout(300);await page.keyboard.press("f");
    const menu=page.locator(".campaign-phone[open]");
    if(await menu.count())await menu.getByRole("button",{name:label,exact:true}).click();
  };
  await page.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true}).click();
  await page.evaluate(()=>{const {ctx,objective}=window.__campaign;const at=objective().at;ctx.travel({...at,z:at.z+6},0);});
  await page.waitForTimeout(1200);
  await page.screenshot({path:out+"/00-player-gate.jpg"});
  const cut=await (await page.request.get(base+"/film/endings/timeline.json")).json().then(t=>t.cuts.find(c=>c.id==="ransom"));
  const mix=await page.request.head(base+"/film/endings/"+cut.audio);
  assert.ok(mix.ok() && mix.headers()["content-type"]?.includes("ogg"),"The packaged Fetch mix must be served as Ogg audio");
  const clipScenes=cut.scenes.filter(s=>s.clip).map(s=>s.id);
  assert.deepEqual(clipScenes,["ransom-handover","ransom-release","ransom-embrace"],"All action inserts have packaged cues");
  const gate=cut.lines.filter(l=>l.start>=cut.scenes.find(s=>s.id==="ransom-offer").start && l.end<=cut.scenes.find(s=>s.id==="ransom-goodbye").end);
  assert.deepEqual(gate.map(l=>[l.who,l.text]),[
    ["Léo","Come on, Lu. I parked down the hill."],["Luana","I'm not coming, Léo."],
    ["Léo","He took you."],["Luana","He didn't take me. I opened the door."],
    ["Luana","He makes me laugh, Léo. And nobody here is afraid."],["Luana","Take Farofa home."],
  ]);
  const narration=cut.lines.filter(line=>line.who==="Narrator");
  assert.deepEqual(narration.map(line=>line.text),[
    "Léo paid the ransom and got Farofa back. Luana chose to stay with Tomé.",
    "He paid a hundred thousand for a dog. He'd have paid it twice. Luana never came back down the hill.",
  ]);
  const narratorScenes=["ransom-later","ransom-home"];
  for(const [index,line] of narration.entries()){
    const scene=cut.scenes.find(s=>s.id===narratorScenes[index]);
    assert.ok(scene.start<line.start && line.end<scene.end,"Narration fits inside "+scene.id);
  }
  assert.ok(cut.duration-narration.at(-1).end>1,"Hold the balcony after the final words");
  for(const s of cut.scenes.filter(s=>s.clip)){
    assert.equal(s.clip.length,10);
    assert.ok(Math.abs(s.end-s.start-10)<.001);
    assert.ok(s.fadeIn>0 && s.fadeOut>0);
  }
  if(offline){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:180000});
    await page.context().setOffline(true);
  }
  // The shutter lives in the page so a busy GPU or a slow screenshot cannot
  // let the short shot after it pass during a Playwright round trip.
  await page.evaluate(({cut,blockClips})=>{
    let next=0;
    const timer=setInterval(()=>{
      const s=cut.scenes[next];
      if(!s){clearInterval(timer);return;}
      const d=document.querySelector(".ending-film");
      if(d?.dataset.state!=="playing" || d.dataset.scene!==s.id)return;
      const audio=window.filmAudio.find(a=>a.currentSrc.includes("/endings/audio/ransom"));
      const line=cut.lines.find(l=>l.start>=s.start && l.start<s.end);
      const stillAt={"ransom-speech":1.35,"ransom-handover":8.45,"ransom-release":7.65,"ransom-embrace":7.4};
      const at=s.id in stillAt?s.start+stillAt[s.id]:line?line.start+.5:s.start+.8;
      if(audio?.paused!==false || audio.currentTime<at)return;
      if(s.cards && d.querySelector(".ef-card").hidden)return;
      if(line && d.querySelector(".ef-caption").hidden)return;
      if(!s.black&&Number(d.querySelector(".ef-fade").style.opacity)>0)return;
      if(s.clip&&!blockClips&&!(d.dataset.medium==="clip"&&window.videoCues.some(c=>c.scene===s.id&&c.frames>1)))return;
      d.querySelector('[data-control="play"]').click();
      next++;
    },32);
  },{cut,blockClips});
  const enterAndPay=async()=>{
    await useObjective("Ring the bell");
    await useObjective("Inspect the framed photo",.5);
    await page.waitForFunction(()=>window.__campaign.ctx.state.clues.includes("C11") && !document.querySelector("#hud[data-cinematic]"));
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),100040);
    await useObjective("Pay Tomé");
  };
  await enterAndPay();
  const film=page.locator('.ending-film[data-ending="ransom"]');
  await film.waitFor();
  const cash=await page.evaluate(()=>window.__campaign.ctx.cash());assert.equal(cash,40);
  // Let the actual film clock drive every shot. Pause for the still so screenshot latency cannot capture its neighbour.
  for(const [i,s] of cut.scenes.entries()){
    try{
      await page.waitForFunction(id=>{
        const d=document.querySelector(".ending-film");
        return d?.dataset.state==="paused"&&d.dataset.scene===id;
      },s.id,{timeout:90000});
    }catch(error){
      console.error("Waiting for",s.id,await page.evaluate(()=>({
        dialog:document.querySelector("dialog[open]")?.textContent,
        scene:document.querySelector(".ending-film")?.dataset.scene,
        audio:window.filmAudio.filter(a=>a.currentSrc.includes("/endings/audio/")).map(a=>[a.currentTime,a.paused,a.readyState]),cues:window.videoCues
      })));throw error;
    }
    assert.equal(await film.getAttribute("data-scene"),s.id);
    const medium=await film.getAttribute("data-medium");
    assert.equal(medium,s.clip&&!blockClips?"clip":"world");
    if(s.black)assert.equal(await film.locator(".ef-fade").evaluate(el=>getComputedStyle(el).opacity),"1");
    else assert.equal(await film.locator(".ef-fade").evaluate(el=>Number(getComputedStyle(el).opacity)),0);
    if(s.cards){
      // A scene's visible card is one of its own (time cards on black, fate cards over the balcony).
      const shown=await film.locator(".ef-card:visible").count()?await film.locator(".ef-card:visible").innerText():"";
      assert.ok(s.cards.some(c=>c.text===shown)||(!s.black&&shown===""),`${s.id} card: ${shown}`);
    }
    if(narratorScenes.includes(s.id)){
      assert.equal(await film.locator(".ef-caption:visible b").innerText(),"Narrator");
      assert.equal(await film.locator(".ef-caption:visible span").innerText(),narration[narratorScenes.indexOf(s.id)].text);
    }
    await page.screenshot({path:out+"/"+String(i+1).padStart(2,"0")+"-"+s.id+".jpg"});
    console.log(s.id,medium);
    await film.locator('[data-control="play"]').evaluate(b=>b.click());
  }
  const results=page.getByRole("button",{name:"Replay ending"});
  await page.getByRole("dialog",{name:"End credits"}).waitFor();
  await page.getByRole("dialog",{name:"Story artwork"}).getByRole("button",{name:"Skip slideshow"}).click();
  await results.waitFor();
  const videos=await page.evaluate(()=>window.videoCues);
  const score=await page.evaluate(()=>window.scoreProof);
  const visibleSeconds=await page.evaluate(()=>window.visibleSeconds);
  assert.ok(score.some(e=>e.event==="playing"&&e.scene==="ransom-release"),"Score enters as Farofa runs free");
  assert.ok(score.some(e=>e.event==="playing"&&e.scene==="ransom-kitchen"),"Score returns on the second black");
  assert.ok(score.some(e=>e.scene==="ransom-home"&&e.time>cut.music.reprise.offset+3&&e.volume>0),"The score carries onto the balcony");
  assert.ok(dogClips.size>=4,"Farofa is heard through the handoff and the film: "+[...dogClips]);
  if(blockClips)assert.equal(videos.length,0,"Missing media must fall back to the matching world shot");
  else for(const s of cut.scenes.filter(s=>s.clip)){
    assert.ok(visibleSeconds[s.id]?.[9],s.id+" presented the last second");
    assert.ok(visibleSeconds[s.id].filter(Boolean).length>=8,s.id+" presented action across the take");
    assert.ok(videos.some(c=>c.scene===s.id&&c.muted&&c.time>0&&c.frames>=2&&Math.abs(c.duration-s.clip.length)<.01));
  }
  if(renderer==="webgl2")assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
  await page.reload();await play();await results.waitFor();
  await results.click();await film.waitFor();
  await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing");
  // From the beginning, Space visits each line or shot in order even when pressed during a loading hold.
  // Observe the rendered cues in the page. A line can appear between a
  // Playwright DOM read and the keypress on a busy WebGL renderer.
  await film.evaluate(d=>{
    const scenes=new Set(),lines=new Set();
    const sample=()=>{
      scenes.add(d.dataset.scene);
      const words=d.querySelector(".ef-caption:not([hidden]) span")?.textContent;
      if(words)lines.add(words);
    };
    const observer=new MutationObserver(sample);
    observer.observe(d,{subtree:true,childList:true,attributes:true,characterData:true});
    sample();
    window.replayCues=()=>{observer.disconnect();return {scenes:[...scenes],lines:[...lines]};};
  });
  for(let i=0;i<cut.lines.length+cut.scenes.length+3 && await film.count();i++)await page.keyboard.press("Space");
  const replay=await page.evaluate(()=>window.replayCues());
  assert.deepEqual(replay.scenes,cut.scenes.map(s=>s.id));
  assert.deepEqual(replay.lines,cut.lines.map(l=>l.text));
  await page.getByRole("button",{name:"Skip credits"}).click();
  await results.waitFor();
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),cash);
  await page.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForFunction(()=>!window.__campaign.ctx.state.ending&&!!window.__campaign.objective()&&!document.querySelector("#hud[data-cinematic]"));
  const checkpoints=[];
  for(const code of ["pay4","pay5","end3"]){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(code);await field.press("Enter");
    if(code==="pay4")await enterAndPay();
    await film.waitFor();await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.scene==="ransom-earn");
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),40);
    await film.getByRole("button",{name:"Skip ending"}).click();
    await page.getByRole("button",{name:"Skip credits"}).click();
    await page.getByRole("button",{name:"Start again at dawn"}).click();
    await page.waitForFunction(()=>!window.__campaign.ctx.state.ending&&!!window.__campaign.objective());
    checkpoints.push(code);
  }
  assert.deepEqual(errors,[]);
  const report={renderer:await page.locator("#view").getAttribute("data-renderer"),shots:cut.scenes.length,lines:replay.lines.length,checkpoints,videos,visibleSeconds,score,cash,offline,blockClips,errors};
  await writeFile(out+"/playback.json",JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,score:score.filter(e=>e.event==="playing").map(e=>e.scene)}));
}finally{await browser.close();}
