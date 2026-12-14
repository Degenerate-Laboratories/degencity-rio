// make check-rival-endings [BASE=http://127.0.0.1:4520] ARGS="offline resume" (also run with "offline fallback" and "spare late-spare").
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [out="test-results/rival/after", ...flags]=process.argv.slice(2);
const mode=flags.join(" ")||"play";
const base=process.env.BASE || "http://127.0.0.1:4520", broken=flags.includes("fallback"),offline=flags.includes("offline");
const cuts=JSON.parse(readFileSync("public/film/endings/timeline.json","utf8")).cuts;
const titles={"rival-spare":"The long table","rival-kill":"The chair"};
const expected={
  "rival-spare":["black-hill","spare-yard","black-months","spare-party","black-summer","spare-table","black-years","spare-feast","black-fate"],
  "rival-kill":["pool-fall","yard","black-chair","inherits","black-luana","shoulder","black-months","money","supper","decision","betrayal","black-table","takeover","black-summer","mirror","chair","black-fate"],
};
const chairCounts={
  "rival-spare-yard":5,"rival-spare-table":7,"rival-spare-feast":12,
  "rival-inherits":6,"rival-shoulder":6,"rival-money":4,"rival-supper":4,"rival-decision":4,
  "rival-betrayal":3,"rival-takeover":3,"rival-mirror":2,"rival-chair":2,
};
const spareOrder=[
  "You live, Tomé. The hill is mine. From tonight you collect for me.","You’d leave me breathing?","Dead men don’t pay.",
  "Léo. Amor, listen to me.","You opened the door! Fora! Off my hill, tonight!","And where do I go?","Anywhere I’m not paying for.",
];
for(const [id,names] of Object.entries(expected)){
  const cut=cuts.find(c=>c.id===id);
  const order=names.map(name=>"rival-"+name);
  if(id==="rival-spare")order.push("gang-yacht-party","gang-bruna-date");
  assert.deepEqual(cut.scenes.map(s=>s.id),order,titles[id]+" scene order");
  assert.equal(cut.title.toLowerCase(),titles[id].toLowerCase());
  assert.deepEqual(cut.scenes.filter(s=>s.clip).map(s=>s.clip.src),id==="rival-kill"?["../cutscenes/pool-fall.mp4"]:[]);
}
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
mkdirSync(out,{recursive:true});
const errors=[];
async function run(id){
  const kill=id==="rival-kill",lateSpare=!kill&&flags.includes("late-spare");
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:broken&&!offline?"block":"allow"});
  page.setDefaultTimeout(90000);
  // Read the actual media clock so the dog close-up is captured during the whimper.
  await page.addInitScript(()=>{
    const AudioElement=window.Audio;
    window.scoreStarts=[];
    window.scorePeak=0;
    window.scoreLevels=[];
    window.Audio=class extends AudioElement {
      constructor(...args){
        super(...args);
        this.addEventListener("play",()=>{
          if(this.currentSrc.includes("/endings/audio/"))window.endingMix=this;
        });
        this.addEventListener("playing",()=>{
          if(!this.currentSrc.includes("/music/ending-rival-"))return;
          const cue={file:this.currentSrc.split("/").pop(),scene:document.querySelector(".ending-film")?.dataset.scene,
            mix:window.endingMix?.currentTime,volume:this.volume};
          window.scoreStarts.push(cue);
          if(window.scoreStarts.length===1){
            // HEAD passes through the GET-only offline worker and cannot hit an installed game file.
            void fetch("./",{method:"HEAD",cache:"no-store"}).then(()=>cue.networkReachable=true,()=>cue.networkReachable=false);
          }
        });
        this.addEventListener("timeupdate",()=>{
          if(this.currentSrc.includes("/music/ending-rival-") && !this.paused){
            window.scorePeak=Math.max(window.scorePeak,this.volume);
            window.scoreLevels.push({time:window.endingMix?.currentTime,volume:this.volume});
          }
        });
      }
    };
  });
  page.on("pageerror",error=>errors.push(error.message));
  await page.routeWebSocket("**/*",()=>{});
  if(kill&&broken&&!offline)await page.route(/\/pool-fall\.mp4$/,r=>r.abort());
  const cut=cuts.find(c=>c.id===id), seen=new Set(), scenes=new Set();
  const byId=new Map(cut.scenes.map(s=>[s.id,s]));
  const clips={},records=[];
  const cdp=await page.context().newCDPSession(page);
  const save=async key=>{
    const fn=key.normalize("NFD").replace(/\p{M}+/gu,"").replace(/[^\w-]+/g,"-").slice(0,85);
    const {data}=await cdp.send("Page.captureScreenshot",{format:"jpeg",quality:86,optimizeForSpeed:true});
    writeFileSync(join(out,id+"-"+fn+".jpg"),Buffer.from(data,"base64"));
  };
  // Enter through the game and exercise the same console and tab-local save a tester uses.
  async function play(){
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  }
  async function code(text){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("textbox",{name:"Test code"});await field.fill(text);await field.press("Enter");
  }
  await page.addInitScript(()=>{
    window.presented={};window.screenLines=[];window.screenScenes=[];window.cueStills={};
    const targets={
      "pool-fall.mp4":[["fires",4.04],["buckles",4.66],["falling",5.65],["down",7.45]]
    };
    const watch=()=>{
      const film=document.querySelector(".ending-film");
      if(film?.dataset.state==="playing"){
        if(film.dataset.scene&&!window.screenScenes.includes(film.dataset.scene))window.screenScenes.push(film.dataset.scene);
        const line=film.querySelector(".ef-caption:not([hidden]) span")?.textContent;
        if(line&&!window.screenLines.includes(line))window.screenLines.push(line);
      }
      requestAnimationFrame(watch);
    };
    watch();
    document.addEventListener("playing",e=>{
      const video=e.target;if(!(video instanceof HTMLVideoElement))return;
      const src=video.currentSrc,name=video.dataset.clip||src.split("/").pop();
      const record=window.presented[name]??={frames:0,seconds:0};
      function count(_now,info){
        if(!video.isConnected||video.currentSrc!==src)return;
        if(video.checkVisibility()&&info.mediaTime>0){
          record.frames++;record.seconds=info.mediaTime;
          for(const [label,at] of targets[name]??[]){
            const key=name+"-"+label;
            if(info.mediaTime<at||window.cueStills[key])continue;
            const canvas=document.createElement("canvas");canvas.width=video.videoWidth;canvas.height=video.videoHeight;
            canvas.getContext("2d").drawImage(video,0,0);
            window.cueStills[key]=canvas.toDataURL("image/jpeg",.9).split(",")[1];
          }
        }
        if(!video.ended)video.requestVideoFrameCallback(count);
      }
      video.requestVideoFrameCallback(count);
    },true);
  });
  await page.goto(base,{waitUntil:"commit"});await play();
  if(offline){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:240000});
    if(kill&&broken){
      // Damage the retained insert in this fresh Chrome test context.
      const damaged=await page.evaluate(async()=>{
        const files=[];
        for(const name of await caches.keys()){
          const cache=await caches.open(name);
          for(const request of await cache.keys()){
            if(!/\/pool-fall\.mp4$/.test(request.url))continue;
            await cache.put(request,new Response("invalid video",{headers:{"Content-Type":"video/mp4"}}));
            files.push(new URL(request.url).pathname);
          }
        }
        return files;
      });
      assert.equal(damaged.length,1,"Expected the retained rival clip in the installed game");
    }
    await page.context().setOffline(true);
    const reachable=()=>page.evaluate(()=>fetch("./",{method:"HEAD",cache:"no-store"}).then(()=>true,()=>false));
    assert.equal(await reachable(),false,"Chrome can still reach the preview server");
    await page.reload();await play();
    assert.equal(await reachable(),false,"Reload reconnected Chrome");
  }
  await applyInPlace(page,()=>code("playtest"));
  await page.waitForFunction(()=>window.__campaign);
  await code("end2");
  await page.waitForFunction(()=>window.__campaign.ctx.state.track==="rival");
  for(let i=0;i<8&&!await page.evaluate(()=>window.__campaign.ctx.state.flags.poolScene);i++){await page.keyboard.press("Space");await page.waitForTimeout(330);}
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.poolScene);
  let resumed=false;
  const bedroom=[];
  const deadline=Date.now()+360000;
  while(Date.now()<deadline){
    const s=await page.evaluate(()=>{
      const pool=document.querySelector(".campaign-clip"),film=document.querySelector(".ending-film"),v=(pool??film)?.querySelector("video"),ctx=window.__campaign.ctx;
      const room=window.__scene.getObjectByName("Bedroom confrontation")?.userData;
      const table=window.__scene.getObjectByName("Rival long table");
      const camera=window.__scene.getObjectByName("Rival film props")?.userData.camera;
      const dog=window.__scene.getObjectByName("Rival film Farofa");
      return {bedroom:room?.shot,elapsed:room?.elapsed,pool:!!pool,medium:film?.dataset.medium,scene:film?.dataset.scene,state:film?.dataset.state,
        chairs:table?.visible?table.children.filter(o=>o.visible&&o.name==="Rival dining chair").length:0,
        camera,dog:dog?.visible?dog.position.toArray():undefined,
        black:film?.hasAttribute("data-black"),loading:!document.querySelector("#shot-loading").hidden,
        clip:v?.dataset.clip||v?.currentSrc?.split("/").pop(),videoShown:!!v&&!v.hidden&&(!film||film.dataset.medium==="clip"),frames:v?.getVideoPlaybackQuality().totalVideoFrames??0,seconds:v?.currentTime??0,
        card:pool?.querySelector("p:not([hidden])")?.textContent??film?.querySelector(".ef-card:not([hidden])")?.textContent,
        action:film?.querySelector(".ef-action:not([hidden])")?.textContent,
        line:film?.querySelector(".ef-caption:not([hidden]) span")?.textContent??document.querySelector("#subtitles").textContent.replace(/^[^·]+ · /,""),
        mixTime:window.endingMix?.currentTime??0,ending:ctx.state.ending,watched:ctx.state.flags.endingWatched};
    });
    if(s.watched){assert.equal(s.ending,id);break;}
    if(s.loading&&!s.black&&!s.scene){await page.waitForTimeout(110);continue;}
    const add=async(key)=>{if(!seen.has(key)){seen.add(key);await save(key);records.push({key,...s});console.log(id,key);}};
    if(flags.includes("resume")&&!resumed&&s.bedroom===(kill?"fall":"lower")&&s.elapsed>.6){
      resumed=true;
      await page.reload();await play();
      await page.waitForFunction(()=>window.__campaign);
      assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.poolOutcome),kill?2:1);
      console.log("Restored the chosen bedroom outcome after reload");
      continue;
    }
    const beat={fall:1.8,lower:1.3,down:.8,shout:.45,leave:4.45}[s.bedroom];
    if(beat&&s.elapsed>=beat&&!s.loading&&!bedroom.includes(s.bedroom)){
      bedroom.push(s.bedroom);await add("bedroom-"+s.bedroom);
    }
    assert.equal(s.pool,false,"No pool insert during the bedroom confrontation");
    if(s.scene){
      if(s.clip&&s.videoShown&&s.frames>2&&s.seconds>.3){
        clips[s.clip]=Math.max(clips[s.clip]??0,s.seconds);
        if(s.seconds>1.1)await add(s.clip+"-playing");
        if(s.seconds>4.5)await add(s.clip+"-action");
        if(s.seconds>7.1)await add(s.clip+"-end");
      }
      if(s.scene&&s.state==="playing"){
        scenes.add(s.scene);
        if(s.card)await add("card-"+s.card);
        if(s.loading&& !s.black){await page.waitForTimeout(100);continue;}
        const shot=byId.get(s.scene),t=s.mixTime-shot.start;
        if(s.line)await add(s.scene+"-"+s.line);
        else if(t>.55)await add(s.scene);
        if(s.action&&broken)await add("fallback-"+s.scene);
        if(s.scene==="rival-spare-yard"&&t>=8.55&&t<10)await add("Farofa-on-the-chair");
        if(s.scene==="rival-spare-party"){
          if(t>=1.2&&t<2.6)await add("Tomé-walks-up");
          if(t>=7.8&&t<8.7)await add("envelope-handoff");
          if(t>=14.6&&t<15.8)await add("Tomé-leaves");
        }
        if(s.scene==="rival-betrayal"){
          if(t>=2.68&&t<3.32)await add("Farofa-first-flinch");
          if(t>=3.32&&t<3.97)await add("Farofa-second-flinch");
          if(t>=7.3&&t<8.85)await add("Farofa-backs-to-door");
        }
        if(s.scene==="rival-chair"&&t>=5.3&&t<6.65)await add("Farofa-sits");
        if(s.scene==="rival-chair"&&t>=10&&t<14||s.scene==="rival-spare-feast"&&t>=10&&t<shot.end-shot.start-.25)await add("held-last-shot");
      }
    }else if(await page.getByRole("button",{name:"Raise the gun",exact:true}).isVisible()){
      await page.getByRole("button",{name:"Let Tomé live",exact:true}).waitFor();
      await page.keyboard.press("Space");
      assert.ok(await page.getByRole("button",{name:"Raise the gun",exact:true}).isVisible(),"Space chose a bedroom outcome");
      await add("first-choice");await page.getByRole("button",{name:kill||lateSpare?"Raise the gun":"Let Tomé live",exact:true}).click();
    }else if(await page.getByRole("button",{name:"Shove Luana and fire",exact:true}).isVisible()){
      await page.getByRole("button",{name:"Let Tomé live",exact:true}).waitFor();
      await page.keyboard.press("Space");
      assert.ok(await page.getByRole("button",{name:"Shove Luana and fire",exact:true}).isVisible(),"Space chose the final outcome");
      await add("final-choice");await page.getByRole("button",{name:kill?"Shove Luana and fire":"Let Tomé live",exact:true}).click();
    }else if(s.line){
      if(!seen.has(s.line)){await page.waitForTimeout(180);await add(s.line);}
      if(!beat||s.elapsed>=beat)await page.keyboard.press("Space");
    }
    await page.waitForTimeout(115);
  }
  if(flags.includes("resume"))assert.ok(resumed,"bedroom checkpoint was never reloaded");
  const trace=await page.evaluate(()=>({scenes:window.screenScenes,lines:window.screenLines,presented:window.presented,scoreStarts:window.scoreStarts,scorePeak:window.scorePeak,scoreLevels:window.scoreLevels}));
  const footage=await page.evaluate(()=>window.cueStills);
  let whimper;
  if(id==="rival-kill"){
    const call=cut.lines.find(l=>l.text.startsWith("Come on, Farofa."));
    const answer=cut.lines.find(l=>l.text.startsWith("All right, boy."));
    whimper=await page.evaluate(async({file,from,to})=>{
      const audio=new AudioContext();
      try{
        const bytes=await (await fetch("./film/endings/"+file)).arrayBuffer();
        const decoded=await audio.decodeAudioData(bytes);
        const data=decoded.getChannelData(0).subarray(Math.ceil(from*decoded.sampleRate),Math.floor(to*decoded.sampleRate));
        let energy=0;for(const value of data)energy+=value*value;
        return {from,to,rms:Math.sqrt(energy/data.length)};
      }finally{await audio.close();}
    },{file:cut.audio,from:call.end+.25,to:answer.start-.6});
    assert.ok(whimper.rms>.01&&whimper.to-whimper.from>1.8,"Expected Farofa’s recorded response between Léo’s lines");
  }
  const receipt={id,mode,scenes:[...scenes],bedroom,clips,records,trace,whimper};
  writeFileSync(join(out,id+".json"),JSON.stringify(receipt,null,2));
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.flags.endingWatched),true);
  const aftermath=kill&&trace.scenes[0]==="rival-yard"?cut.scenes.slice(1):cut.scenes;
  assert.deepEqual(trace.scenes,aftermath.map(scene=>scene.id));
  for(const scene of aftermath)assert.ok(records.some(r=>r.scene===scene.id),"Missing still for "+scene.id);
  for(const l of cut.lines.filter(l=>l.start>=aftermath[0].start))assert.ok(trace.lines.includes(l.text),"Missing line: "+l.text);
  for(const phrase of ["We’re going home","roof that leaks","I opened the door","Farofa was never part"])assert.ok([...seen].some(key=>key.includes(phrase)),phrase);
  assert.equal(seen.has("final-choice"),kill||lateSpare);
  if(!kill)assert.deepEqual([...seen].filter(key=>spareOrder.includes(key)),spareOrder);
  for(const [scene,count] of Object.entries(chairCounts).filter(([id])=>byId.has(id))){
    assert.ok(records.some(r=>r.scene===scene&&r.chairs===count),scene+" chair count");
  }
  for(const key of kill?["Farofa-first-flinch","Farofa-second-flinch","Farofa-backs-to-door","Farofa-sits","held-last-shot"]:
    ["Farofa-on-the-chair","Tomé-walks-up","envelope-handoff","Tomé-leaves","held-last-shot"]){
    const frame=records.find(r=>r.key===key);
    assert.ok(frame,key+" was not captured");
    if(key.startsWith("Farofa"))assert.ok(frame.dog,key+" has no dog on stage");
    if(key==="held-last-shot")assert.equal(frame.camera,"table");
  }
  const cue=cut.scenes.find(s=>s.id===cut.music.scene),firstScore=trace.scoreStarts[0];
  assert.ok(cue?.black&&cut.lines.some(l=>l.who==="Narrator"&&l.start>=cue.start&&l.start<cue.end));
  assert.equal(firstScore?.file,"ending-"+id+".ogg");
  assert.equal(firstScore.scene,cue.id);
  assert.ok(Math.abs(firstScore.mix-cue.start-cut.music.at)<.9,"Score missed the narrator’s black");
  assert.ok(trace.scorePeak>0,"Score never reached audible volume");
  const narration=cut.lines.find(l=>l.who==="Narrator"&&l.start>=cue.start&&l.end<=cue.end);
  const maxVolume=(from,to)=>Math.max(0,...trace.scoreLevels.filter(s=>s.time>=from && s.time<to).map(s=>s.volume));
  const underVoice=maxVolume(narration.start+.4,narration.end-.2);
  const afterVoice=maxVolume(narration.end+.1,cue.end);
  assert.ok(underVoice>0 && afterVoice>2*underVoice,`Expected the score to duck and release on ${cue.id}: ${underVoice} → ${afterVoice}`);
  console.log("Score under and after narration",underVoice,afterVoice);
  if(offline)assert.equal(firstScore.networkReachable,false,"Chrome reached the server during the score cue");
  console.log("Score",firstScore);
  const fate=records.filter(r=>r.card?.startsWith("LÉO")||r.card?.startsWith("LUANA")).map(r=>r.card);
  const expectedFates=kill?["LÉO · He kept both crews. He lost his friends.","LUANA · She stayed with whoever held the chair."]:
    ["LÉO · Boss of two hills. He never eats alone.","LUANA · She left that night with the chain."];
  assert.deepEqual([...new Set(fate)],expectedFates,"Expected Léo’s fate followed by Luana’s");
  assert.deepEqual(bedroom,kill?["fall","down"]:["lower","shout","leave"]);
  if(kill)assert.equal(records.find(r=>r.key==="Farofa-first-flinch").medium,"world","The betrayal uses the film stage");
  await page.reload();await play();
  await page.getByRole("heading",{name:titles[id],exact:true}).waitFor();
  await page.getByRole("button",{name:"Replay ending"}).click();await page.locator('.ending-film[data-state="playing"]').waitFor();
  assert.equal(await page.locator(".ending-film").getAttribute("data-scene"),cut.scenes[0].id);
  if(kill&&broken){
    const action=page.locator(".ending-film .ef-action:not([hidden])");
    await action.waitFor();assert.match(await action.textContent(),/Tomé falls/);
  }else if(kill)await page.waitForFunction(()=>{
    const film=document.querySelector(".ending-film"),video=film?.querySelector("video");
    return film?.dataset.medium==="clip"&&video.currentTime>.6&&video.getVideoPlaybackQuality().totalVideoFrames>3;
  });
  await save("replay-first");
  await page.locator('.ending-film[data-scene="'+cut.scenes[1].id+'"]').waitFor();
  if(kill&&!broken){
    const rendered=await page.evaluate(()=>window.presented["pool-fall.mp4"]);
    assert.ok(rendered?.seconds>9.5&&rendered.frames>=12,"pool-fall.mp4 reached the end on replay");
    const stills=await page.evaluate(()=>window.cueStills);
    for(const [key,data] of Object.entries({...footage,...stills}))writeFileSync(join(out,"cue-"+key+".jpg"),Buffer.from(data,"base64"));
  }
  await save("replay-second");
  await page.getByRole("button",{name:"Skip ending"}).click();
  await page.getByRole("button",{name:"Skip credits",exact:true}).click();
  await page.getByRole("button",{name:"Start again at dawn"}).click();
  await page.waitForFunction(()=>window.__campaign&&!window.__campaign.ctx.state.ending);
  await page.context().close();console.log("PASS",id,scenes.size,"scenes",clips);
}
try{
  for(const id of flags.includes("spare")?["rival-spare"]:flags.includes("kill")?["rival-kill"]:["rival-kill","rival-spare"])await run(id);
  assert.deepEqual(errors,[]);console.log("PASS Chrome · saved ending after reload · replay and restart · no page errors");
}finally{await browser.close();}
