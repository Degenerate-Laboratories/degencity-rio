// High preset, 1280×720 at 1×. Run against the game dev server with system Chrome.
// node scripts/check-yard-frame.mjs [base URL] [--webgl2]
import assert from "node:assert/strict";
import {loadavg} from "node:os";
import {chromium} from "@playwright/test";

const base=process.argv.slice(2).find(arg=>!arg.startsWith("--"))??"http://127.0.0.1:5173";
const url=new URL("?yard-profile&campaign=1",base);
if(process.argv.includes("--webgl2"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",headless:true,
  args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu"]});
const p=(samples,fraction)=>[...samples].sort((a,b)=>a-b)[Math.ceil(samples.length*fraction)-1];
const summarize=samples=>Object.fromEntries([.5,.95,.99].map(q=>["p"+q*100,+p(samples,q).toFixed(2)]));

async function sample(combat){
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:"en-US"});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  try{
    await page.goto(base);
    await page.evaluate(async combat=>{
      const [{qaCheckpoint},{gangKennel}]=await Promise.all([
        import("/src/campaign/qa-checkpoints.ts"),import("/src/campaign/compound.ts")
      ]);
      const save=qaCheckpoint("gang:assault");
      const at={...gangKennel,yaw:-Math.PI/2};
      save.campaign.lastPlace=at;
      Object.assign(save.campaign.flags,{ridgeEast:true,farofaFree:true});
      save.campaign.steps.rivalCorujas=combat?12:0;
      localStorage.setItem("rio-save",JSON.stringify(save));
      localStorage.setItem("rio-quality","high");
    },combat);
    await page.goto(url.href);
    await page.locator('#view[data-ready="true"]').waitFor({timeout:180000});
    await page.locator("#play").click();
    await page.waitForFunction(()=>window.__rivalFight?.nav.grid,null,{timeout:60000});
    if(combat){
      await page.waitForFunction(()=>{
        const {fight}=window.__rivalFight;
        return fight.fightTime>=12&&fight.live.size>=4&&fight.shooting;
      },null,{timeout:90000});
    }else await page.waitForTimeout(12000);
    const load=loadavg()[0];
    const data=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const start=window.__rivalFight,player=window.__controller.state;
      const {x,z}=player,gaps=[],cpu=[],draw=[],triangles=[];
      const before=start.nav.stats,rounds=start.fight.rounds;
      let last,live=0,hits=0;
      const timeout=setTimeout(()=>{
        delete window.__yardFrame;
        reject(new Error("Yard frame probe did not receive 360 game render calls"));
      },60000);
      window.__yardFrame=(time,ms,draws,tris)=>{
        if(last!==undefined)gaps.push(time-last);
        last=time;cpu.push(ms);draw.push(draws);triangles.push(tris);
        live=Math.max(live,start.fight.live.size);
        if(start.fight.shooting)hits++;
        if(gaps.length!==360)return;
        clearTimeout(timeout);delete window.__yardFrame;
        const after=start.nav.stats;
        const sight=before&&after&&Object.fromEntries(Object.keys(before).map(key=>[key,after[key]-before[key]]));
        resolve({gaps,cpu,draw,triangles,live,hits,sight,rounds:start.fight.rounds-rounds,
          at:[x,z],moved:Math.hypot(x-player.x,z-player.z),tier:localStorage.getItem("rio-quality"),
          renderer:document.querySelector("#view").dataset.renderer,health:window.__heat.health});
      };
    }));
    assert.deepEqual(errors,[]);
    assert.equal(data.tier,"high");
    assert.ok(data.renderer);
    assert.ok(data.moved<.5&&data.health>0,"sample stays at the yard camera mark");
    assert.ok(combat?data.live>=4&&data.hits>0:data.live===0,"the sample includes the intended combat load");
    return {frame:summarize(data.gaps),cpu:summarize(data.cpu),draws:p(data.draw,.5),triangles:p(data.triangles,.5),
      combatants:data.live,rounds:data.rounds,nav:data.sight,renderer:data.renderer,health:data.health,at:data.at,load,viewport:"1280×720 @ 1×",tier:data.tier};
  }finally{await context.close();}
}

try{
  const baseline=await sample(false),fight=await sample(true);
  console.log(JSON.stringify({baseline,fight,p95OverBaseline:+(fight.frame.p95-baseline.frame.p95).toFixed(2)},null,2));
  assert.deepEqual(fight.at,baseline.at,"baseline and fight camera marks match");
  assert.equal(fight.renderer,baseline.renderer);
  assert.ok(fight.frame.p95<=33,`High yard frame p95 ${fight.frame.p95} ms exceeds 33 ms`);
}finally{await browser.close();}
