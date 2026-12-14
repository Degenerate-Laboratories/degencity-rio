// make check-dopa-search PORT=4525 [OUT=test-results/dopa-search]
// Plays the DOPA station scenes (counter, interview room and plant clip, cell) at their own pace, with a still per line.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {dirname} from "node:path";
import {chromium} from "@playwright/test";
const [base,out]=process.argv.slice(2);
await mkdir(dirname(out),{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.setDefaultTimeout(120000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.log("PAGE ERROR",e.message);});page.on("framenavigated",f=>{if(f===page.mainFrame())console.log("NAVIGATED",f.url());});page.on("console",m=>{if(m.type()==="error")console.log("console.error",m.text().slice(0,200));});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.goto(base);await play();
  await page.keyboard.press("Slash");await page.keyboard.press("x");
  const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
  await field.fill("cop1");await applyInPlace(page,()=>field.press("Enter"));
  await page.waitForFunction(()=>window.__campaign?.objective());
  await page.evaluate(()=>document.addEventListener("ended",event=>{
    const video=event.target;
    if(video instanceof HTMLVideoElement&&video.currentSrc.endsWith("/dopa-plant.mp4")){
      window.searchPlayback={duration:video.duration,from:video.played.start(0),through:video.played.end(0)};
    }
  },true));
  let n=0;
  for(const label of ["Show Ferraz","Give your statement","Read the evidence","Go to the bars","Take the chief"]){
    await page.evaluate(()=>{const c=window.__campaign,o=c.objective();c.ctx.travel({...o.at,name:"x"},0);});
    await page.waitForTimeout(2500);
    const got=await page.evaluate(()=>window.__campaign.objective().label);
    assert.ok(got.startsWith(label),got);
    if(label==="Take the chief"){
      await page.locator("#view").focus();
      await page.keyboard.press("f");
      const take=page.getByRole("button",{name:got});
      await take.waitFor();
      assert.ok(await page.getByRole("button",{name:/Refuse the chief’s deal/}).isVisible());
      await page.screenshot({path:out+"-choice.jpg"});
      await take.click();
    }else await page.evaluate(()=>{const c=window.__campaign;c.objective().use(c.ctx);});
    const lines=[];
    console.log("USE",got);
    let last="",t0=Date.now(),packetStill=false;
    while(Date.now()-t0<120000){
      const s=await page.evaluate(()=>({sub:document.getElementById("subtitles").textContent,cin:"cinematic" in document.getElementById("hud").dataset,
        clip:document.querySelector("dialog.campaign-clip")?(document.querySelector("dialog.campaign-clip p:not([hidden])")?.textContent||"video"):"",talking:window.__campaign.talking,
        packetReveal:[...document.querySelectorAll('dialog.campaign-clip video[src$="/dopa-plant.mp4"]')]
          .some(video=>video.currentTime>=video.duration-.9&&!video.paused)}));
      if(!packetStill&&s.packetReveal){
        await page.screenshot({path:out+"-packet.jpg",quality:92});
        packetStill=true;
      }
      const key=s.sub+"|"+s.clip;
      if(key!==last){last=key;if(s.sub)lines.push(s.sub);await page.waitForTimeout(400);await page.screenshot({path:`${out}-${String(++n).padStart(2,"0")}.jpg`,type:"jpeg",quality:60});console.log(n,s.cin?"CIN":"   ",s.clip,s.sub.slice(0,90));}
      if(!s.cin&&!s.clip&&!s.talking&&Date.now()-t0>3000)break;
      await page.waitForTimeout(300);
    }
    if(label==="Give your statement"){
      const take=await page.evaluate(()=>window.searchPlayback);
      assert.ok(packetStill&&take?.duration>=8&&take.from<.1&&take.through>=take.duration-.1,"packet reveal and natural end");
      assert.match(lines.join("\n"),/forty grams/);
      console.log("Packet playback",take);
    }
    if(label==="Go to the bars"){
      assert.match(lines.join("\n"),/CORONEL BASTOS.*I run the raid[\s\S]*CORONEL BASTOS.*Tomorrow the kiosk owners march[\s\S]*CORONEL BASTOS.*Wear the shirt[\s\S]*Think it over/i);
    }
    if(label==="Take the chief")assert.match(lines.join("\n"),/LÉO.*Give me the shirt/i);
  }
  assert.deepEqual(errors,[]);
  console.log("DOPA station passed · Bastos pitches at the bars, both choices appear, Léo takes the shirt");
}finally{await browser.close();}
