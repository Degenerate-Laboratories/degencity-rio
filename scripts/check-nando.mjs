// Exercise the live face, narration cues and Maps handoff on a local Vite server.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {readFile} from "node:fs/promises";

const base=process.argv[2]??"http://127.0.0.1:4469/";
const act=JSON.parse(await readFile(new URL("../src/story/acts/act-5.json",import.meta.url)));
const lines=act.scenes.find(s=>s.id==="5.32").rows.filter(r=>r.kind==="line"&&!["5.32.06","5.32.08"].includes(r.id));
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US",serviceWorkers:"block"});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
page.setDefaultTimeout(120000);
await page.routeWebSocket("**/*",()=>{});
const still=name=>page.screenshot({path:"test-results/nando/"+name+".jpg",quality:92});
try{
  await page.addInitScript(()=>localStorage.setItem("rio-quality","high"));
  await page.goto(new URL("?review=lunch",base).href,{waitUntil:"commit"});
  await page.waitForFunction(()=>!location.search&&sessionStorage.getItem("rio-qa-on")==="1"&&document.querySelector("#view[data-ready=true]"));
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.copaTableOnly);
  await page.evaluate(lines=>{
    const phone=document.querySelector("#phone"),caption=document.querySelector("#subtitles");
    const results=window.tableProbe={mouth:{},cues:[],failures:[]};
    let prior="",mesh;
    function sample(){
      const nando=[...window.__castPeople].find(p=>p.id==="nando"&&p.chair?.clip==="dining"&&p.actor);
      const line=lines.find(l=>caption.textContent.includes(l.text));
      if(nando&&!mesh)nando.actor.root.traverse(m=>{
        if(m.isSkinnedMesh&&m.morphTargetInfluences?.length>=5)mesh=m;
      });
      if(line&&mesh){
        const row=results.mouth[line.id]??={min:1,max:0,changes:0,at:0};
        const value=nando.actor.vrm?.expressionManager?.getValue("aa")??0;
        row.min=Math.min(row.min,value);row.max=Math.max(row.max,value);
        if(Math.abs(value-row.at)>.04)row.changes++;
        row.at=value;
      }
      const guide=phone.dataset.guide;
      if(guide&&guide!==prior){
        prior=guide;
        const active=phone.querySelector("[data-highlight]")?.dataset.path;
        results.cues.push([guide,active??""]);
        const s=window.__campaign.ctx.state;
        if(s.track||s.phone?.waypoint||s.decisions?.leads||!phone.inert||getComputedStyle(phone).visibility!=="visible")results.failures.push(guide);
        if(guide==="radar"&&getComputedStyle(document.querySelector("#radar")).visibility!=="visible")results.failures.push("radar hidden");
      }
      if(window.__campaign.ctx.state.flags.copaTableOnly)requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  },lines);
  await page.waitForFunction(()=>window.tableProbe?.mouth["5.32.01"]?.at>.28||window.tableProbe?.mouth["5.32.02"]||document.querySelector("#phone[data-guide]"));
  await still("talking");
  for(const name of ["tap","route","radar"]){
    await page.waitForFunction(name=>window.tableProbe.cues.some(([stage])=>stage===name)||document.querySelector(".campaign-phone[open]"),name);
    await page.waitForTimeout(170);await still(name);
  }
  const leads=page.getByRole("dialog",{name:"Choose a lead"});
  await leads.waitFor();
  await still("handoff");
  const result=await page.evaluate(()=>window.tableProbe);
  console.log(JSON.stringify(result));
  assert.deepEqual(result.failures,[]);
  for(const l of lines){
    const sample=result.mouth[l.id];
    assert.ok(sample,l.id+" must have a speaking rig");
    if(l.speaker==="NANDO")assert.ok(sample.max>.2&&sample.changes>6,l.id+" must visibly articulate");
    else assert.ok(sample.max<.1,"Nando must listen while Léo speaks");
  }
  assert.deepEqual(result.cues,[["tap","rival"],["route","rival"],["radar","rival"]]);
  assert.equal(await page.locator("#phone.up,#phone[data-guide]").count(),0);
  assert.equal(await leads.locator("button[aria-keyshortcuts]").count(),4);
  await leads.getByRole("button",{name:/Find Neblina/i}).click();
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.track),"gang");
  assert.deepEqual(errors,[]);
  console.log("Nando spoke, listened to Léo, previewed Maps and handed off to the four-way choice.");
}catch(e){await still("failed").catch(()=>{});console.error(errors);throw e;}
finally{await browser.close();}
