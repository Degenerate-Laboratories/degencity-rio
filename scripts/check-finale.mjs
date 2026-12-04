import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4510",out="/tmp/rio-finale",mode="check"]=process.argv.slice(2);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  await page.routeWebSocket("**/*",()=>{}); // Keep the test on the version it booted.
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>console.error("PAGE ERROR",e));
  await page.goto(base+"/?review=police:convoy");
  await page.waitForURL(u=>!u.search.includes("review="));
  await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.objective());
  await page.evaluate(()=>{
    window.finaleLines=[];
    const el=document.querySelector("#subtitles");
    new MutationObserver(()=>{if(el.textContent&&window.finaleLines.at(-1)!==el.textContent)window.finaleLines.push(el.textContent);}).observe(el,{subtree:true,characterData:true,childList:true});
  });
  const resumed=new Set();
  let previous="",lastShot="";
  const until=Date.now()+360000;
  while(Date.now()<until){
    const s=await page.evaluate(()=>{
      const c=window.__campaign,{steps,flags,ending}=c.ctx.state;
      return {checkpoint:steps.raidCheckpoint,step:steps.policeStep,gate:!!flags.gateCrushed,air:!!flags.airRaid,clear:!!flags.airYardClear,yielded:!!flags.tomeYielded,ending,line:document.querySelector("#subtitles").textContent,objective:c.objective()?.label};
    });
    const key=[s.step,s.gate,s.air,s.clear,s.yielded,s.ending].join("-");
    if(JSON.stringify(s)!==previous){console.log(JSON.stringify(s));previous=JSON.stringify(s);}
    if(key!==lastShot){await page.screenshot({path:out+"/"+key+".jpg",quality:80});lastShot=key;}
    if(mode==="reload"&&s.checkpoint&&!resumed.has(s.checkpoint)){
      await page.reload();await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
      await page.waitForFunction(()=>window.__campaign?.ctx.state.steps.raidCheckpoint);
      assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.raidCheckpoint),s.checkpoint);
      resumed.add(s.checkpoint);console.log("reloaded stage",s.checkpoint);
    }
    if(s.ending){assert.equal(s.ending,"police");break;}
    await page.keyboard.press("Space");await page.waitForTimeout(65);
  }
  if(mode==="reload"){assert.deepEqual([...resumed],[1,2,3,4,5]);}else{
  const lines=await page.evaluate(()=>window.finaleLines);
  console.log(lines);
  const expected=["Feet on the step","I can see your shoes","scanner fits","blue pickup","Hold fire","window seat","Both vans","away from the gate","Gate down","Gate’s open","I’ll circle","Fire from the yard","My windscreen","Yard’s clear","Boots down","Call your captain"];
  let cursor=-1;
  for(const phrase of expected){
    const at=lines.findIndex((line,i)=>i>cursor&&line.includes(phrase));
    assert.ok(at>cursor,"Missing or out of order: "+phrase);
    cursor=at;
  }
  }
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.ending),"police");
}finally{await browser.close();}
