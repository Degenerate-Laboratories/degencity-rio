// make check-ransom-ending PORT=4517 [OUT=test-results/ransom/after] [RENDERER=webgl2]
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base,out,renderer]=process.argv.slice(2);
const blockClips=process.env.BLOCK_CLIPS==="1",offline=process.env.OFFLINE==="1";
assert.equal(new URL(base).port,"4517");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-unsafe-webgpu","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:blockClips?"block":"allow"});
  page.setDefaultTimeout(150000);
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  if(blockClips)await page.route("**/film/endings/clips/ransom-*.mp4",route=>route.abort("failed"));
  const errors=[];page.on("pageerror",err=>{errors.push(err.message);console.error(err);});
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
    document.addEventListener("playing",({target})=>{
      if(!(target instanceof HTMLVideoElement)||!target.closest(".ending-film"))return;
      const cue={scene:target.closest("dialog").dataset.scene,src:target.currentSrc,muted:target.muted,duration:target.duration,frames:0};
      window.videoCues.push(cue);
      target.requestVideoFrameCallback(()=>target.requestVideoFrameCallback((_,frame)=>{cue.frames=frame.presentedFrames;cue.time=frame.mediaTime;}));
    },true);
  });
  const url=new URL(base);if(renderer==="webgl2")url.searchParams.set("renderer",renderer);
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(url.href);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("pay3");
  await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);await play();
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
  await useObjective("Call Tomé");
  await page.evaluate(()=>{const {ctx,objective}=window.__campaign;const at=objective().at;ctx.travel({...at,z:at.z+6},0);});
  await page.waitForTimeout(1200);
  await page.screenshot({path:out+"/00-player-gate.jpg"});
  const cut=await (await page.request.get(base+"/film/endings/timeline.json")).json().then(t=>t.cuts.find(c=>c.id==="ransom"));
  const clipScenes=cut.scenes.filter(s=>s.clip).map(s=>s.id);
  assert.deepEqual(clipScenes,["ransom-handover","ransom-release","ransom-embrace"],"All action inserts have packaged cues");
  const gate=cut.lines.filter(l=>l.start>=cut.scenes.find(s=>s.id==="ransom-offer").start && l.end<=cut.scenes.find(s=>s.id==="ransom-goodbye").end);
  assert.deepEqual(gate.map(l=>[l.who,l.text]),[
    ["Léo","Come on, Lu. I parked down the hill."],["Luana","I'm not coming, Léo."],
    ["Léo","He took you."],["Luana","He didn't take me. I opened the door."],
    ["Luana","He makes me laugh, Léo. And nobody here is afraid."],["Luana","Take Farofa home."],
  ]);
  assert.equal(cut.lines.at(-1).who,"Narrator");
  assert.ok(cut.lines.at(-1).start>cut.scenes.at(-1).start && cut.lines.at(-1).end<cut.duration-1);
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
      const stillAt={"ransom-speech":1.35,"ransom-handover":2.5,"ransom-release":3.2};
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
    await useObjective("Pick up the framed photo",.5);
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
      const expected=s.id==="ransom-kitchen"?"Santa Marta · that night":"Later that night…";
      assert.equal(await film.locator(".ef-card:visible").innerText(),expected);
    }
    if(s.id==="ransom-home")assert.equal(await film.locator(".ef-caption:visible span").innerText(),cut.lines.at(-1).text);
    await page.screenshot({path:out+"/"+String(i+1).padStart(2,"0")+"-"+s.id+".jpg"});
    console.log(s.id,medium);
    await film.locator('[data-control="play"]').evaluate(b=>b.click());
  }
  const results=page.getByRole("button",{name:"Replay ending"});
  await results.waitFor();
  const videos=await page.evaluate(()=>window.videoCues);
  const score=await page.evaluate(()=>window.scoreProof);
  assert.ok(score.some(e=>e.event==="playing"&&e.scene==="ransom-kitchen"),"Score enters on the second black");
  assert.ok(score.some(e=>e.scene==="ransom-home"&&e.time>cut.music.offset+3&&e.volume>0),"The score carries onto the balcony");
  if(blockClips)assert.equal(videos.length,0,"Missing media must fall back to the matching world shot");
  else for(const s of cut.scenes.filter(s=>s.clip)){
    assert.ok(videos.some(c=>c.scene===s.id&&c.muted&&c.time>0&&c.frames>=2&&Math.abs(c.duration-s.clip.length)<.01));
  }
  if(renderer==="webgl2")assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
  await page.reload();await play();await results.waitFor();
  await results.click();await film.waitFor();
  await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing");
  // From the beginning, Space visits each line or shot in order even when pressed during a loading hold.
  const observed=new Set(),spoken=new Set();
  for(let i=0;i<cut.lines.length+cut.scenes.length+3 && await film.count();i++){
    const {scene,line}=await film.evaluate(d=>({scene:d.dataset.scene,line:d.querySelector(".ef-caption:not([hidden]) span")?.textContent}));
    observed.add(scene);if(line)spoken.add(line);await page.keyboard.press("Space");
  }
  assert.deepEqual([...observed],cut.scenes.map(s=>s.id));
  assert.deepEqual([...spoken],cut.lines.map(line=>line.text));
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
    await page.getByRole("button",{name:"Start again at dawn"}).click();
    await page.waitForFunction(()=>!window.__campaign.ctx.state.ending&&!!window.__campaign.objective());
    checkpoints.push(code);
  }
  assert.deepEqual(errors,[]);
  const report={renderer:await page.locator("#view").getAttribute("data-renderer"),shots:cut.scenes.length,lines:spoken.size,checkpoints,videos,score,cash,offline,blockClips,errors};
  await writeFile(out+"/playback.json",JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,score:score.filter(e=>e.event==="playing").map(e=>e.scene)}));
}finally{await browser.close();}
