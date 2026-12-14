// Vite only. Actual map and F input first, then advance the timed legs with
// controlled positions so timeouts, missed beats and repeat pay stay testable.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.argv[2]||"http://127.0.0.1:4635";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:"en-US"});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(()=>{
    if(localStorage.getItem("rio-save"))return;
    localStorage.setItem("rio-quality","low");
    localStorage.setItem("rio-save",JSON.stringify({cash:510,campaign:{runId:"side-test",opening:"routes",
      flags:{nandoRang:true,ransomHeard:true},steps:{rideBeat:5},minutes:10,clues:["C2"],
      lastPlace:{x:522,z:5521,yaw:0,name:"Farol do Lido"}}}));
  });
  const boot=async()=>{
    await page.locator("#view[data-ready=true]").waitFor();
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__sideQuests&&window.__campaign?.ctx.state.opening==="routes");
  };
  await page.goto(new URL("/?campaign=1&renderer=webgl2",base).href,{waitUntil:"domcontentloaded"});
  await boot();
  const key=k=>page.keyboard.press(k);
  await key("p");
  const maps=page.locator("#phone.up");
  await maps.getByRole("button",{name:"Maps",exact:true}).click();
  const quest=maps.locator('[data-stop="side-tuneis"]');
  await quest.waitFor();
  assert.equal(await maps.locator("[data-stop]").count(),8);
  await quest.click();
  await page.waitForFunction(()=>window.__campaign.ctx.state.phone?.waypoint?.name.includes("Posto Onda"));
  await key("Escape");await key("m");
  const full=page.locator('#map[open] [data-stop="side-tuneis"]');
  await full.click();
  assert.equal(await page.evaluate(()=>!!window.__campaign.ctx.state.phone?.waypoint),false);
  await key("Escape");
  await page.evaluate(async()=>{
    const {sideJobs}=await import("/src/client/side-quests.ts");
    window.sideJobs=sideJobs;
    const j=sideJobs.find(x=>x.id==="side-tuneis");
    const pos={...j.meet,z:j.meet.z+2.2,name:j.title};
    window.__campaign.ctx.travel(pos,0);
  });
  await page.waitForFunction(()=>document.getElementById("hint")?.textContent.includes("Dito"),null,{timeout:12000});
  await page.waitForFunction(()=>!document.querySelector("#arrival-loading:not([hidden])"));
  if(process.env.SIDE_SHOTS){
    await page.waitForTimeout(900);
    await page.screenshot({path:process.env.SIDE_SHOTS+"/contact.jpg"});
  }
  await key("f");await page.waitForFunction(()=>window.__sideQuests.prompt(window.__controller.state)?.includes("Accept"));
  await key("f");await page.waitForFunction(()=>window.__sideQuests.active);
  // Start at the real physical branch and use the actual keyboard prompt,
  // including the three timed cues, before trying the phone cancellation.
  await page.evaluate(async()=>{
    const {raceStarts}=await import("/src/world/circuits.ts");
    const r=raceStarts.find(r=>r.id==="atlantica"),goal=window.__sideQuests.target().at;
    window.__campaign.ctx.travel({...goal,x:goal.x-2.1*r.fx,z:goal.z-2.1*r.fz,name:"Banco Arara"},r.yaw);
  });
  await page.waitForFunction(()=>document.getElementById("hint")?.textContent.includes("Start bank job")&&!document.querySelector("#arrival-loading:not([hidden])"),null,{timeout:20000});
  if(process.env.SIDE_SHOTS){
    await page.waitForTimeout(850);
    await page.screenshot({path:process.env.SIDE_SHOTS+"/branch.jpg"});
  }
  await key("f");
  for(let hit=0;hit<3;hit++){
    await page.waitForFunction(n=>{
      const hint=document.getElementById("hint").textContent;
      return hint.includes("F NOW")&&hint.includes(n+"/3");
    },hit,{timeout:8000});
    await key("f");
  }
  await page.waitForFunction(()=>window.__heat.stars>=2&&window.__sideQuests.target().text.includes("ride"),null,{timeout:8000});
  await page.evaluate(()=>window.__campaign.ctx.clearHeat());
  console.log("Physical branch, keyboard beats and timed getaway started");
  await key("p");await maps.getByRole("button",{name:"Maps",exact:true}).click();
  await maps.getByRole("button",{name:"Abandon side quest"}).click();
  await page.waitForFunction(()=>!window.__sideQuests.active);
  if(process.env.SIDE_SHOTS)await page.screenshot({path:process.env.SIDE_SHOTS+"/map.jpg"});
  await key("Escape");
  const results=await page.evaluate(async()=>{
    const {createSideQuests}=await import("/src/client/side-quests.ts");
    const {wallet,save}=await import("/src/client/money.ts");
    const Scene=window.__scene.constructor;
    const scene=new Scene();
    let driving=false,alarm=0,visible=true;
    const q=createSideQuests(scene,{available:()=>visible,driving:()=>driving,ground:()=>1,
      say(){},notice(){},store(){},cash(){},alarm(){alarm++},unpin(){}});
    const assert=(v,label)=>{if(!v)throw Error(label);};
    const report=[];
    for(const j of window.sideJobs){
      const p={mode:"foot",...j.meet};
      const start=()=>{driving=false;q.update(0,p);assert(q.use(p)&&!q.active,"pitch "+j.id);assert(q.use(p)&&q.active,"accept "+j.id);};
      const before=wallet.cash;
      start();visible=false;q.update(0,p);visible=true;assert(!q.active,"locked");
      start();
      if(j.bank){
        const bank={mode:"foot",...j.bank};
        assert(q.use(bank),"start bank");q.use(bank);
        assert(q.target().text.includes("0/3"),"missed beat");
        for(let n=0;n<3;n++){q.update(.9,bank);assert(q.use(bank),"beat "+n);}
        assert(q.target().text.includes("ride"),"escape");
        driving=true;
      }else{
        driving=true;q.update(.1,j.venue);q.update(2000,j.venue);assert(!q.active&&wallet.cash===before,"timeout");
        start();driving=true;q.update(.1,j.venue);
      }
      let gates=0;
      while(q.active&&gates++<99){
        const goal=q.target().at;
        assert(Number.isFinite(goal.x)&&Number.isFinite(goal.z),"gate");
        q.update(.1,{...goal,mode:"drive"});
      }
      assert(gates>1&&wallet.cash===before+j.prize,"payout "+j.id);
      driving=false;q.update(.1,p);assert(!q.use(p)&&wallet.cash===before+j.prize,"repeat");
      report.push({id:j.id,gates,pay:j.prize,meetBlocked:window.__raceVenues.blocks(p.x,p.z,.38),bankBlocked:j.bank&&window.__raceVenues.blocks(j.bank.x,j.bank.z,.38)});
    }
    q.dispose();return {report,alarm,total:wallet.cash};
  });
  console.log(results);
  assert.equal(results.alarm,2);assert.equal(results.total,200510);
  assert.ok(results.report.every(j=>!j.meetBlocked&&!j.bankBlocked));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem("rio-save")).cash===200510);
  await page.reload({waitUntil:"domcontentloaded"});await boot();
  const done=await page.evaluate(()=>window.__sideQuests.panel().items.every(j=>j.paid&&j.found));
  assert.equal(done,true);assert.deepEqual(errors,[]);
  console.log("Side quests, navigation, cancellation, timing, one-off payouts and reload passed");
}finally{await browser.close();}
