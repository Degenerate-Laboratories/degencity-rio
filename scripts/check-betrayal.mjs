// make check-betrayal PORT=4510 [ARGS=offline] against dev or the installed static build.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {copyFileSync,mkdirSync,writeFileSync} from "node:fs";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4510",out="test-results/betrayal",mode="online"]=process.argv.slice(2);
const photoAt={
  "raid-gate":6.7,"raid-yard":7.7,
  "police-cuffs":8.9,"police-payment":7.6,"police-boarding":9.1,"police-kiss":6.7,"police-away":9.4,
};
const expected=["raid-gate","raid-yard","police-cuffs","police-payment","police-boarding","police-kiss","police-away"];
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:mode==="fallback"?"block":"allow"});
  await page.routeWebSocket("**/*",()=>{});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(120000);
  // Track presented frames from the players the game creates, including the ending's reused video.
  await page.addInitScript(({photoAt,walkthrough})=>{
    window.takes={};window.movieStills={};
    if(walkthrough)window.addEventListener("keydown",e=>{
      // A QA travel key already in transit must not dismiss a newly opened movie.
      if(e.code==="Space"&&document.querySelector(".campaign-clip,.ending-film")){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    document.addEventListener("ended",e=>{
      const v=e.target;
      if(!(v instanceof HTMLVideoElement)||!v.currentSrc)return;
      const name=new URL(v.currentSrc).pathname.split("/").pop().replace(/\.mp4$/,"");
      const record=window.takes[name];
      if(record){
        record.ended=true;
        record.played=Array.from({length:v.played.length},(_,i)=>[v.played.start(i),v.played.end(i)]);
      }
    },true);
    const observed=new WeakMap();
    document.addEventListener("playing",e=>{
      const v=e.target;
      if(!(v instanceof HTMLVideoElement))return;
      const name=new URL(v.currentSrc).pathname.split("/").pop().replace(/\.mp4$/,"");
      if(observed.get(v)===name)return;
      observed.set(v,name);
      const record=window.takes[name]??={scene:v.closest("dialog")?.dataset.scene??"campaign",playing:true,frames:0,lastTime:0};
      function frame(_now,info){
        if(!v.isConnected||!v.currentSrc.endsWith("/"+name+".mp4"))return;
        if(v.checkVisibility()&&info.mediaTime>0){
          record.frames++;record.firstTime??=info.mediaTime;record.lastTime=info.mediaTime;record.width=v.videoWidth;record.duration=v.duration;
          if(!window.movieStills[name]&&info.mediaTime>=(photoAt[name]??.75)){
            const canvas=document.createElement("canvas"),g=canvas.getContext("2d");
            canvas.width=innerWidth;canvas.height=innerHeight;
            const scale=Math.min(canvas.width/v.videoWidth,canvas.height/v.videoHeight);
            const w=scale*v.videoWidth,h=scale*v.videoHeight;
            g.drawImage(v,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
            window.movieStills[name]=canvas.toDataURL("image/jpeg",.9).split(",")[1];
          }
        }
        if(!v.ended)v.requestVideoFrameCallback(frame);
      }
      v.requestVideoFrameCallback(frame);
    },true);
  },{photoAt,walkthrough:mode==="online"||mode==="offline"});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  const code=async id=>{
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(id);await field.press("Enter");
  };
  if(mode==="controls"||mode==="fallback"){
    const timeline=await (await page.request.get(base+"/film/endings/timeline.json")).json();
    const cut=timeline.cuts.find(c=>c.id==="police");
    const ids=cut.scenes.map(s=>s.id);
    if(mode==="fallback")await page.route("**/film/endings/clips/police-kiss.mp4",route=>route.abort());
    await page.goto(base+"/?ending=police");await play();
    const film=page.locator(".ending-film");
    await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.state==="playing"&&document.querySelector("#shot-loading").hidden);
    const seen=[];
    for(let i=0;i<cut.lines.length+ids.length+2&&await film.count();i++){
      const id=await film.getAttribute("data-scene");
      if(seen.at(-1)!==id)seen.push(id);
      if(mode==="fallback"&&id==="police-kiss"){
        await film.locator(".ef-action:visible").waitFor();
        assert.match(await film.locator(".ef-action").textContent(),/kisses him back/);
        await page.screenshot({path:out+"/failed-kiss.jpg",quality:90});
        await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.scene==="police-reply");
        continue;
      }
      await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent("keydown",{key:" ",code:"Space",repeat:true,cancelable:true})));
      assert.equal(await film.getAttribute("data-scene"),id);
      await page.keyboard.press("Space");await page.waitForTimeout(140);
    }
    assert.deepEqual(seen,ids);assert.equal(await film.count(),0);
    assert.deepEqual(errors,[]);console.log("PASS",mode,seen);
  }else{
    await page.goto(base);await play();
    if(mode==="offline"){
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:240000});
      await page.context().setOffline(true);await page.reload();await play();
    }
    await applyInPlace(page,()=>code("playtest"));
    await code("cop5");await page.waitForFunction(()=>window.__campaign?.objective()?.label.includes("helicopter"));
    const takes=new Set(),cameras=new Set(),bedroom=[],deadline=Date.now()+480000;
    let reachedYacht=false,lastStage,column,sceneSince=0,previousScene;
    while(Date.now()<deadline){
      const s=await page.evaluate(()=>{
        const film=document.querySelector("dialog.ending-film"),campaign=window.__campaign;
        const video=document.querySelector("dialog.campaign-clip video, dialog.ending-film video:not([hidden])");
        const room=window.__scene.getObjectByName("Bedroom confrontation")?.userData;
        return {bedroom:room?.shot,elapsed:room?.elapsed,name:video?.currentSrc?.split("/").pop()?.replace(/\.mp4$/,""),media:video?.currentTime,
          pending:campaign.ctx.scenePending,distance:campaign.ctx.state.steps.policeConvoyDistance,stage:campaign.ctx.state.steps.raidCheckpoint,ending:campaign.ctx.state.ending,complete:campaign.ctx.state.flags.endingWatched,
          film:film?.dataset.scene,loading:!document.querySelector("#shot-loading").hidden,
          dialog:!!document.querySelector("dialog.campaign-clip"),line:document.querySelector("#subtitles").textContent,
          target:campaign.objective()?.label};
      });
      if(!column&&!s.pending&&s.stage===1&&s.distance>115){
        column=await page.evaluate(async()=>{
          const vehicles=window.__campaign.ctx.scene.children.filter(o=>o.name.startsWith("DOPA column "));
          const start=vehicles.map(o=>o.position.clone());
          const yaw=vehicles.map(o=>o.rotation.y);
          const samples=new Map();
          for(let frame=0;frame<180&&samples.size<vehicles.length;frame++){
            await new Promise(requestAnimationFrame);
            vehicles.forEach((o,i)=>{
              if(samples.has(o))return;
              // At a street corner the final heading and the chord across both streets differ.
              // Measure one segment of travel for each vehicle.
              if(o.rotation.y!==yaw[i]){
                yaw[i]=o.rotation.y;start[i].copy(o.position);return;
              }
              const moved=o.position.clone().sub(start[i]);moved.y=0;
              const distance=moved.length();
              if(distance<=.35)return;
              const nose=o.children[0].getWorldDirection(o.position.clone());
              samples.set(o,{name:o.name,distance,alignment:nose.dot(moved.normalize())});
            });
          }
          return vehicles.map(o=>samples.get(o)??{name:o.name,distance:0,alignment:0});
        });
        await page.screenshot({path:out+"/column.jpg",quality:90});
        assert.equal(column.length,6);assert.ok(column.every(v=>v.distance>.3&&v.alignment>.9),JSON.stringify(column));
      }
      if(s.stage!==lastStage){lastStage=s.stage;console.log("Raid checkpoint",s.stage,s.target);}
      if(s.film!==previousScene){previousScene=s.film;sceneSince=Date.now();}
      if(s.name&&s.media>(photoAt[s.name]??.75)&&!takes.has(s.name)){
        await page.screenshot({path:out+"/"+s.name+".jpg",quality:90});takes.add(s.name);
      }
      const beat={release:1.65,cuffs:1.7,custody:1}[s.bedroom];
      if(beat&&s.elapsed>=beat&&!s.loading&&!bedroom.includes(s.bedroom)){
        await page.screenshot({path:out+"/bedroom-"+s.bedroom+".jpg",quality:90});
        bedroom.push(s.bedroom);
      }
      if(s.film){
        if(!s.loading&&!cameras.has(s.film)&&Date.now()-sceneSince>550&&(!expected.includes(s.film)||takes.has(s.film))){
          const path=out+"/camera-"+s.film+".jpg";
          if(takes.has(s.film))copyFileSync(out+"/"+s.film+".jpg",path);
          else await page.screenshot({path,quality:90});
          cameras.add(s.film);
        }
        reachedYacht ||= s.film==="police-yacht";
      }else if(reachedYacht&&s.complete)break;
      else if(!beat&&!s.dialog&&!s.loading&&!s.ending){
        // Only step after checking again on the page. A key landing after a cut would skip the take.
        const safe=await page.evaluate(()=>!document.querySelector("dialog[open]")&&document.querySelector("#shot-loading").hidden);
        if(safe)await page.keyboard.press("Space");
      }
      await page.waitForTimeout(180);
    }
    const {evidence,stills}=await page.evaluate(()=>({evidence:window.takes,stills:window.movieStills}));
    for(const [name,jpg] of Object.entries(stills))if(!takes.has(name)){
      writeFileSync(out+"/"+name+".jpg",Buffer.from(jpg,"base64"));takes.add(name);
    }
    writeFileSync(out+"/playback.json",JSON.stringify({chrome:browser.version(),mode,column,evidence,bedroom,cameras:[...cameras],errors},null,2));
    assert.ok(column,"observed the moving column from the helicopter");
    assert.ok(reachedYacht,"played through the yacht");
    assert.deepEqual(bedroom,["release","cuffs","custody"]);
    assert.deepEqual(Object.keys(evidence),expected);
    for(const name of expected){
      const v=evidence[name];
      assert.ok(v.duration>=8 && v.width===960,name+" meets the insert standard");
      assert.ok(v.ended && v.played.length===1 && v.played[0][0]<.1 && v.played[0][1]>=v.duration-.10,
        name+" played continuously through its natural end: "+JSON.stringify(v));
      assert.ok(v.frames>=8 && v.firstTime<.65 && v.lastTime>=v.duration-.55,name+" presented its first and last frames: "+JSON.stringify(v));
      assert.equal(v.scene,name.startsWith("police-")?name:"campaign");
    }
    assert.deepEqual([...takes].sort(),[...expected].sort());
    assert.deepEqual(errors,[]);
    console.log("PASS",mode,Object.entries(evidence).map(([name,v])=>[name,v.frames,v.lastTime]));
  }
}finally{await browser.close();}
