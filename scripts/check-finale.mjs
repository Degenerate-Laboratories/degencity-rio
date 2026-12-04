// make check-finale PORT=4510 OUT=test-results/finale
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4510",out="test-results/finale",mode="all"]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[];
async function run(start,{ending="police",reload=false,brokenClip=false}={}){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.routeWebSocket("**/*",()=>{});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>errors.push(e.message));
  if(brokenClip)await page.route("**/film/cutscenes/pool-*.mp4",route=>route.abort());
  const tag=start.replace(":","-")+"-"+(reload?"reload":ending);
  const still=name=>page.screenshot({path:out+"/"+tag+"-"+name+".jpg",quality:82});
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
    await page.waitForFunction(()=>window.__campaign);
    await page.evaluate(()=>{
      window.finaleLines=[];
      const watch=document.querySelector("#subtitles");
      new MutationObserver(()=>{const line=watch.textContent;if(line&&window.finaleLines.at(-1)!==line)window.finaleLines.push(line);})
        .observe(watch,{subtree:true,characterData:true,childList:true});
    });
  };
  await page.goto(base+"/?review="+encodeURIComponent(start),{waitUntil:"commit"});await page.waitForURL(u=>!u.search.includes("review="));await play();
  const seen=new Set(),resumed=[],stages=[],lines=[],clips=[];
  let died=false,last="";
  const until=Date.now()+360000;
  while(Date.now()<until){
    const s=await page.evaluate(()=>{
      const c=window.__campaign,{steps,flags,ending}=c.ctx.state;
      const clip=document.querySelector("dialog.campaign-clip"),film=document.querySelector("dialog.ending-film"),video=clip?.querySelector("video");
      return {stage:steps.raidCheckpoint??0,step:steps.policeStep,line:document.querySelector("#subtitles").textContent,ending,
        pool:!!flags.poolScene,yielded:!!flags.tomeYielded,gate:!!flags.gateCrushed,air:!!flags.airRaid,landed:!!flags.airYardClear&&!flags.convoyRiding,
        point:[c.ctx.player.x,c.ctx.player.z],guards:[...window.__guards].filter(g=>g.post.boss).length,
        clip:video?.getAttribute("src")?.split("/").pop(),card:clip?.querySelector("p:not([hidden])")?.textContent,videoReady:video?.readyState,
        film:film?.dataset.scene,medium:film?.dataset.medium,waiting:!document.getElementById("shot-loading").hidden,
        decision:!!document.querySelector("dialog[open] button")&&!!document.querySelector("dialog[open]")?.textContent.includes("Don’t kill Tomé")};
    });
    const summary=JSON.stringify([s.stage,s.step,s.line,s.clip,s.decision,s.ending]);
    if(summary!==last){console.log(tag,summary);last=summary;}
    if(stages.at(-1)!==s.stage)stages.push(s.stage);
    if(s.pool&&!s.ending){assert.equal(s.guards,0,"Tomé must never be a combatant in the standoff");}
    if(s.clip&&!clips.includes(s.clip)){
      clips.push(s.clip);
      if(brokenClip)await page.locator(".campaign-clip p:not([hidden])").waitFor();
      else await page.waitForFunction(()=>document.querySelector(".campaign-clip video")?.readyState>=2);
      await still(s.clip);
    }
    if(s.decision){
      await still("choice");
      await page.getByRole("button",{name:ending==="rival-kill"?/Shove Luana/:/Don’t kill Tomé/}).click();continue;
    }
    if(s.ending){
      assert.equal(s.ending,ending);
      await page.waitForFunction(()=>document.querySelector(".ending-film")?.dataset.medium==="world"&&document.querySelector(".ending-film")?.dataset.state==="playing"&&document.getElementById("shot-loading").hidden);
      await still("epilogue");break;
    }
    const photo=s.line.includes("You climbed")?"tome":s.line.includes("right here")?"luana":s.line.includes("Boots down")?"landing":
      s.air?"orbit":s.stage===1?"boarded":!s.stage?"approach":undefined;
    if(photo&&!seen.has(photo)&&!s.waiting){seen.add(photo);await still(photo);}
    if(reload&&s.stage&&!resumed.includes(s.stage)){
      lines.push(...await page.evaluate(()=>window.finaleLines));await page.reload();await play();
      const restored=await page.evaluate(()=>window.__campaign.ctx.state.steps.raidCheckpoint);
      assert.equal(restored,s.stage);resumed.push(s.stage);console.log(tag,"reloaded",s.stage);
      if(s.stage===3&&!died){
        await page.evaluate(()=>window.__heat.hurt(999));await page.locator("#down:not([hidden])").waitFor();
        await page.locator("#down").waitFor({state:"hidden"});died=true;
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
      for(const phrase of ["Feet on the step","I can see your shoes","scanner fits","blue pickup","Hold fire","window seat","Both vans","away from the gate","Gate down","Gate’s open","I’ll circle","Fire from the yard","My windscreen","Yard’s clear","Boots down","You climbed","Easy, menino","right here","Call your captain"]){
        const next=lines.findIndex((line,i)=>i>cursor&&line.includes(phrase));assert.ok(next>cursor,"Missing/out of order: "+phrase);cursor=next;
      }
    }
  }
  if(!reload)assert.deepEqual(clips,ending==="police"?["pool-release.mp4","pool-cuffs.mp4"]:[ending==="rival-kill"?"pool-fall.mp4":"pool-lower.mp4"]);
  writeFileSync(out+"/"+tag+".json",JSON.stringify({stages,resumed,died,lines,clips,ending},null,2));
  console.log("PASS",tag,{stages,resumed,died,clips,ending});await page.context().close();
}
try{
  if(mode==="all"||mode==="order")await run("police:convoy");
  if(mode==="all"||mode==="reload")await run("police:convoy",{reload:true});
  if(mode==="all"||mode==="rival"){
    await run("rival:boss",{ending:"rival-kill"});
    await run("rival:decision",{ending:"rival-spare",brokenClip:true});
  }
  if(mode==="fallback")await run("police:boss",{brokenClip:true});
  assert.deepEqual(errors,[]);console.log("PASS · no browser errors");
}finally{await browser.close();}
