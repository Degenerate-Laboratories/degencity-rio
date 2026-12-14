// make check-finale PORT=4510 OUT=test-results/finale
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {chromium} from "@playwright/test";
import {bedroomFrame} from "./bedroom-evidence.mjs";

const [base="http://127.0.0.1:4510",out="test-results/finale",mode="all"]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
async function run(start,{ending="police",reload=false,brokenClip=false}={}){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.routeWebSocket("**/*",()=>{});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>errors.push(e.message));
  if(brokenClip)await page.route(/\/film\/cutscenes\/(pool|raid)-[^/]+\.mp4$/,route=>route.abort());
  await page.addInitScript(()=>{
    window.addEventListener("keydown",e=>{
      const clip=document.querySelector(".campaign-clip");
      // Prevent a queued travel key from dismissing the next insert before it is sampled.
      if(e.isTrusted&&e.code==="Space"&&clip&&!clip.dataset.observed){e.preventDefault();e.stopImmediatePropagation();}
    },true);
  });
  const tag=start.replace(":","-")+"-"+(reload?"reload":ending);
  const still=name=>page.screenshot({path:out+"/"+tag+"-"+name+".jpg",quality:82});
  const enterGame=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  };
  const play=async(enter=true)=>{
    if(enter)await enterGame();
    await page.waitForFunction(()=>window.__campaign);
    await page.evaluate(()=>{
      window.finaleLines=[];window.finaleClips=[];window.finaleShots=[];window.finalePlayed=[];
      document.addEventListener("playing",e=>{
        if(e.target.matches?.(".campaign-clip video"))window.finalePlayed.push(e.target.currentSrc.split("/").pop());
      },true);
      new MutationObserver(records=>{
        for(const r of records){
          const id=r.target.dataset.scene;
          if(id&&r.target.matches(".ending-film")&&id!==window.finaleShots.at(-1))window.finaleShots.push(id);
        }
      }).observe(document.body,{subtree:true,attributes:true,attributeFilter:["data-scene"]});
      new MutationObserver(records=>{
        for(const r of records)for(const node of r.addedNodes){
          if(node.nodeType===1&&node.matches("dialog.campaign-clip")){
            const name=node.querySelector("video").getAttribute("src")?.split("/").pop();
            if(name)window.finaleClips.push(name);
          }
        }
      }).observe(document.body,{childList:true});
      const watch=document.querySelector("#subtitles");
      new MutationObserver(()=>{const line=watch.textContent;if(line&&window.finaleLines.at(-1)!==line)window.finaleLines.push(line);})
        .observe(watch,{subtree:true,characterData:true,childList:true});
    });
  };
  const replay=start.startsWith("rival:");
  if(replay){
    // The static game exposes both rival checkpoints through quest replay.
    await page.goto(base,{waitUntil:"commit"});await enterGame();
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("textbox",{name:"Test code"});
    await field.fill("playtest");
    await applyInPlace(page,()=>field.press("Enter"));
    await page.waitForFunction(()=>window.__campaign);
    await page.keyboard.press("m");await page.getByRole("tab",{name:"Quest progression"}).click();
    const section=page.locator("#quests-panel details").filter({has:page.locator("summary",{hasText:"Aurélio"})});
    if(!await section.evaluate(el=>el.open))await section.locator("summary").click();
    const title=start==="rival:boss"?/^Replay Face Tomé/: "Replay Luana steps between you";
    await applyInPlace(page,()=>section.getByRole("button",{name:title}).click());
  }else{
    await page.goto(base+"/?review="+encodeURIComponent(start),{waitUntil:"commit"});await page.waitForURL(u=>!u.search.includes("review="));
  }
  await play(!replay);
  const seen=new Set(),resumed=[],stages=[],lines=[],clips=[],opened=[];
  const bedroom=[];
  let died=false,checkedDamage=false,last="";
  const until=Date.now()+360000;
  while(Date.now()<until){
    const s=await page.evaluate(()=>{
      const c=window.__campaign,{steps,flags,ending}=c.ctx.state;
      const clip=document.querySelector("dialog.campaign-clip"),film=document.querySelector("dialog.ending-film"),video=clip?.querySelector("video");
      return {bedroom:window.__scene.getObjectByName("Bedroom confrontation")?.userData.shot,stage:steps.raidCheckpoint??0,step:steps.policeStep,line:document.querySelector("#subtitles").textContent,ending,
        pool:!!flags.poolScene,yielded:!!flags.tomeYielded,gate:!!flags.gateCrushed,air:!!flags.airRaid,landed:!!flags.airYardClear&&!flags.convoyRiding,
        point:[c.ctx.player.x,c.ctx.player.z],guards:[...window.__castPeople].filter(p=>p.kind==="coruja"&&p.id==="tome").length,
        clip:video?.getAttribute("src")?.split("/").pop(),card:clip?.querySelector("p:not([hidden])")?.textContent,videoReady:video?.readyState,
        film:film?.dataset.scene,medium:film?.dataset.medium,waiting:!document.getElementById("shot-loading").hidden,
        decision:!!document.querySelector("dialog[open] button")&&!!document.querySelector("dialog[open]")?.textContent.includes("Spare Tomé")};
    });
    const summary=JSON.stringify([s.stage,s.step,s.line,s.clip,s.decision,s.ending]);
    if(summary!==last){console.log(tag,summary);last=summary;}
    if(stages.at(-1)!==s.stage)stages.push(s.stage);
    if(s.bedroom&&!s.waiting){
      assert.equal(s.guards,0,"Tomé must never be a combatant in the standoff");
      if(bedroom.at(-1)!==s.bedroom)bedroom.push(s.bedroom);
      if(!seen.has("bedroom-"+s.bedroom)){
        await bedroomFrame(page,s.bedroom);
        seen.add("bedroom-"+s.bedroom);await still("bedroom-"+s.bedroom);
      }
    }
    if(s.pool&&!s.waiting&&s.line.includes("You climbed")&&!checkedDamage){
      checkedDamage=true;seen.add("tome");await still("tome");
      const health=await page.evaluate(()=>{
        const p=[...window.__castPeople].find(a=>a.kind==="finale"&&a.id==="tome");
        const before=p.health,at=p.root.position.clone();at.y+=1;
        window.__injuries.hit(p,at,{x:0,y:0,z:1},610);
        window.__injuries.blast(at);
        return [before,p.health];
      });
      assert.deepEqual(health,[100,100],"a direct hit and blast cannot resolve the scene");
    }
    if(s.clip&&!clips.includes(s.clip)){
      clips.push(s.clip);
      if(brokenClip)await page.locator(".campaign-clip p:not([hidden])").waitFor();
      else await page.waitForFunction(()=>document.querySelector(".campaign-clip video")?.currentTime>.07);
      const held=await page.evaluate(()=>{
        const c=window.__campaign,s=c.ctx.state,at=[c.ctx.player.x,c.ctx.player.z,s.steps.raidCheckpoint,s.steps.rival];
        document.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",repeat:true,bubbles:true,cancelable:true}));
        return !!document.querySelector(".campaign-clip[open]")&&JSON.stringify(at)===JSON.stringify([c.ctx.player.x,c.ctx.player.z,s.steps.raidCheckpoint,s.steps.rival]);
      });
      assert.ok(held,"holding Space must leave the clip and checkpoint in place");
      await still(s.clip);
      await page.evaluate(()=>{const clip=document.querySelector(".campaign-clip");if(clip)clip.dataset.observed="true";});
    }
    if(await page.getByRole("button",{name:"Raise the gun",exact:true}).isVisible()){
      await page.getByRole("button",{name:ending==="rival-kill"?"Raise the gun":"Go home with Farofa",exact:true}).click();continue;
    }
    if(s.decision){
      await page.keyboard.press("Space");await page.keyboard.press("Escape");
      assert.ok(await page.getByRole("button",{name:/Spare Tomé/}).isVisible(),"the two outcomes await an explicit choice");
      await still("choice");
      await page.getByRole("button",{name:ending==="rival-kill"?/Shove Luana/:/Spare Tomé/}).click();continue;
    }
    if(s.ending){
      assert.equal(s.ending,ending);
      await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.medium==="world"&&document.querySelector(".ending-film")?.dataset.state==="playing"&&document.getElementById("shot-loading").hidden);
      await still("epilogue");
      if(ending.startsWith("rival")){
        const scenes=new Set();
        while(await page.locator(".ending-film").count()){
          assert.ok(Date.now()<until,"epilogue did not finish");
          const id=await page.locator(".ending-film").getAttribute("data-scene");
          if(id&&!scenes.has(id)){
            await page.waitForFunction(()=>document.getElementById("shot-loading").hidden);
            await still(id);scenes.add(id);
          }
          await page.keyboard.press("Space");await page.waitForTimeout(250);
        }
        const cut=JSON.parse(readFileSync("public/film/endings/timeline.json","utf8")).cuts.find(c=>c.id===ending);
        assert.deepEqual([...scenes],cut.scenes.filter(s=>!s.id.startsWith("rival-pool-")).map(s=>s.id));
      }
      break;
    }
    const photo=s.line.includes("You climbed")?"tome":s.line.includes("right here")?"luana":s.line.includes("closer look on foot")?"door":s.line.includes("Boots down")?"landing":
      s.air?"orbit":s.stage===1?"boarded":!s.stage?"approach":undefined;
    if(photo&&!seen.has(photo)&&!s.waiting){seen.add(photo);await still(photo);}
    if(reload&&s.stage&&!resumed.includes(s.stage)){
      lines.push(...await page.evaluate(()=>window.finaleLines));opened.push(...await page.evaluate(()=>window.finaleClips));await page.reload();await play();
      const restored=await page.evaluate(()=>window.__campaign.ctx.state.steps.raidCheckpoint);
      assert.equal(restored,s.stage);
      if(s.stage<=2)await page.locator(".raid-sight").waitFor();
      else{
        const [x,z]=await page.evaluate(()=>[window.__campaign.ctx.player.x,window.__campaign.ctx.player.z]);
        const point=s.stage===3?[1103,4984]:s.stage===4?[1055.25,4992.45]:[1055.25,4981.85];
        assert.ok(Math.hypot(x-point[0],z-point[1])<2,"restored to stage "+s.stage+" at "+[x,z]);
      }
      resumed.push(s.stage);console.log(tag,"reloaded",s.stage);
      if(s.stage===3&&!died){
        await page.evaluate(()=>window.__heat.hurt(999));await page.waitForFunction(()=>!document.getElementById("down").hidden);
        await page.waitForFunction(()=>document.getElementById("down").hidden&&window.__heat.health>0);died=true;
        assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.raidCheckpoint),3);
      }
      continue;
    }
    await page.keyboard.press("Space");await page.waitForTimeout(65);
  }
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.ending),ending);
  lines.push(...await page.evaluate(()=>window.finaleLines));
  if(start==="police:convoy"){
    assert.deepEqual(stages,[0,1,2,3,4,5]);
    if(reload){assert.deepEqual(resumed,[1,2,3,4,5]);assert.ok(died);}
    else{
      let cursor=-1;
      for(const phrase of ["Feet on the step","I can see your shoes","scanner fits","blue pickup","Guns free","window seat","Both vans","away from the gate","Gate down","Gate’s open","I’ll circle","Fire from the yard","My windscreen","Yard’s clear","Boots down","closer look on foot","August.","yard’s gone quiet","You climbed","Easy, menino","right here","Call your captain"]){
        const next=lines.findIndex((line,i)=>i>cursor&&line.includes(phrase));assert.ok(next>cursor,"Missing/out of order: "+phrase);cursor=next;
      }
    }
  }
  opened.push(...await page.evaluate(()=>window.finaleClips));
  if(!reload)assert.deepEqual(opened,start==="police:convoy"?["raid-gate.mp4","raid-yard.mp4"]:[]);
  const beats=ending==="rival-kill"?["threat","choice","threat","fall","down"]:
    ending==="rival-spare"?["choice","lower","luana","leave"]:start==="police:terrace"?[]:["release","cuffs","custody"];
  assert.deepEqual(bedroom.filter(shot=>beats.includes(shot)),beats,"Live bedroom action beats, saw "+bedroom);
  if(start!=="police:terrace")assert.ok(bedroom.includes("arrival")||start==="rival:decision","Missed the bedroom arrival");
  const played=await page.evaluate(()=>window.finalePlayed);
  if(!brokenClip&&!reload)assert.deepEqual([...new Set(played)],opened);
  writeFileSync(out+"/"+tag+".json",JSON.stringify({stages,resumed,died,lines,clips:opened,bedroom,played,ending},null,2));
  console.log("PASS",tag,{stages,resumed,died,clips:opened,bedroom,ending});await page.context().close();
}
async function offline(){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-save",JSON.stringify({key:"offline-finale",cash:40,campaign:{
      opening:"routes",track:"police",minutes:2088,clues:["C7","C11"],flags:{poolPhotoTaken:true,nandoRang:true,policeAssault:true,ridgeFront:true,ridgeCommitted:true,gateCrushed:true,airYardClear:true},
      steps:{policeStep:12,raidCheckpoint:4,"ridge-bell":0,"ridge-cars":0,"ridge-yard":0,"ridge-hall":0}
    }}));
  });
  await page.goto(base);await page.locator('#view[data-ready="true"]').waitFor({timeout:120000});await page.locator("#play").click();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:180000});
  await page.context().setOffline(true);await page.reload();
  await page.locator('#view[data-ready="true"]').waitFor({timeout:120000});await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.poolScene);
  await page.evaluate(()=>{const sound=document.querySelector("#sound");if(sound.getAttribute("aria-pressed")==="true")sound.click();});
  await page.waitForFunction(()=>{
    const actor=[...window.__castPeople].find(p=>p.kind==="finale"&&p.id==="tome");
    return document.querySelector("#subtitles").textContent.includes("You climbed")&&actor?.actor?.vrm?.expressionManager?.getValue("aa")>.1;
  });
  const until=Date.now()+120000,bedroom=[];
  while(await page.evaluate(()=>window.__campaign.ctx.state.steps.raidCheckpoint===4)){
    assert.ok(Date.now()<until,"offline police scene finished");
    const shot=await page.evaluate(()=>window.__scene.getObjectByName("Bedroom confrontation")?.userData.shot);
    if(shot&&bedroom.at(-1)!==shot)bedroom.push(shot);
    assert.equal(await page.locator(".campaign-clip").count(),0,"Bedroom action runs offline in the room");
    if(await page.locator("#subtitles").textContent())await page.keyboard.press("Space");
    await page.waitForTimeout(150);
  }
  assert.deepEqual(bedroom.filter(shot=>["release","cuffs","custody"].includes(shot)),["release","cuffs","custody"]);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("rio-save")).campaign.steps.raidCheckpoint),5);
  const decoded=await page.evaluate(async()=>{
    const info=[];
    for(const name of ["release","cuffs","lower","fall"]){
      const video=document.createElement("video");video.muted=true;video.preload="auto";
      await new Promise((ok,fail)=>{video.onloadeddata=ok;video.onerror=fail;video.src="./film/cutscenes/pool-"+name+".mp4";});
      info.push({name,width:video.videoWidth,duration:video.duration});
      video.removeAttribute("src");video.load();
    }
    return info;
  });
  assert.ok(decoded.every(v=>v.width===960&&v.duration>=(["release","cuffs"].includes(v.name)?8:1)));console.log("PASS offline reload, muted mouth playback and normal controls",decoded);
  await page.context().close();
}
try{
  if(mode==="all"||mode==="order"||mode==="order-fallback")await run("police:convoy",{brokenClip:mode==="order-fallback"});
  if(mode==="all"||mode==="reload")await run("police:convoy",{reload:true,brokenClip:true});
  if(mode==="all"||mode==="rival"||mode==="rival-fallback"){
    await run("rival:boss",{ending:"rival-kill",brokenClip:mode==="rival-fallback"});
    await run("rival:decision",{ending:"rival-spare",brokenClip:mode==="rival-fallback"});
  }
  if(mode==="offline")await offline();
  if(mode==="terrace")await run("police:terrace");
  if(mode==="fallback")await run("police:boss",{brokenClip:true});
  assert.deepEqual(errors,[]);console.log("PASS · no browser errors");
}finally{await browser.close();}
