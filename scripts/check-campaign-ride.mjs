// Drive from the ordinary dawn checkpoint. Fast-forward the inter-call timer only.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  const captures=process.env.RIO_CAPTURES;
  if(captures)await mkdir(captures,{recursive:true});
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.dogSounds=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(document.querySelector("#subtitles")?.textContent.includes("FAROFA · [A scuffle.")&&this.buffer)window.dogSounds.push(this.buffer.duration);
      return start.apply(this,args);
    };
    window.phoneTones=0;
    const tone=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args){
      if(this.frequency.value===880)window.phoneTones++;
      return tone.apply(this,args);
    };
    if(!localStorage.getItem("rio-save"))localStorage.setItem("rio-save",JSON.stringify({
      cash:40,campaign:{opening:"bike",flags:{nandoRang:true},steps:{rideSeconds:8.5}}
    }));
  });
  await page.goto(process.argv[2]??"http://127.0.0.1:4202/");
  await page.waitForFunction(()=>document.querySelector("canvas")?.dataset.ready==="true",null,{timeout:90000});
  await page.locator("#play").click();
  await page.waitForFunction(()=>__controller.state.canEnter);
  await page.keyboard.press("e");
  await page.getByRole("button",{name:/^I’ll drive/}).click();
  await page.waitForFunction(()=>__controller.state.mode==="drive");
  await page.waitForTimeout(800); // no key repeats here: a W pressed while the menu closes is cleared with it
  await page.keyboard.down("w");
  await page.waitForFunction(()=>__controller.state.speedKmh>=8);
  await page.keyboard.up("w");await page.keyboard.down("Space");
  await page.waitForFunction(()=>__controller.state.speedKmh<3);
  await page.keyboard.up("Space");
  await page.waitForFunction(()=>__campaign.ctx.state.steps.rideBeat===1,null,{timeout:35000});
  const badge=page.locator('.campaign-call');
  await badge.locator('strong',{hasText:'Tomé'}).waitFor();
  assert.equal(await badge.getAttribute('data-phase'),'ringing');
  if(captures)await page.screenshot({path:join(captures,'tome-ringing.jpg'),quality:85});
  await page.waitForFunction(()=>window.phoneTones>=2,null,{timeout:25000});
  assert.doesNotMatch(await page.locator('#subtitles').textContent(),/Can you hear me|hundred thousand/i);
  await page.keyboard.press('j');
  assert.equal(await badge.isVisible(),false);
  await page.keyboard.press('p');
  const phone=page.locator('#phone.up');
  await phone.getByRole('button',{name:/^Tomé/}).click();
  await phone.getByText(/^Missed call · Tomé/).waitFor();
  await phone.getByRole('button',{name:'Return call',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("One hundred thousand reais"),null,{timeout:45000});
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  if(captures)await page.screenshot({path:join(captures,'tome-connected.jpg'),quality:85});
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("Leave his collar alone"),null,{timeout:65000});
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("barks, then whimpers"),null,{timeout:65000});
  await page.waitForFunction(()=>window.dogSounds.some(duration=>duration>=2.55&&duration<=2.72),null,{timeout:12000});
  await page.waitForFunction(()=>document.querySelector("#subtitles")?.textContent.includes("take good care of her"),null,{timeout:65000});
  assert.equal(await page.evaluate(()=>__controller.state.mode),"drive");
  assert.deepEqual(errors,[]);
  console.log("Motorcycle movement triggered Tomé’s recorded call, stressed Luana, the dog cue and the full promise without leaving the bike.");
}finally{await browser.close();}
