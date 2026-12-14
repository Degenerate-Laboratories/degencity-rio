// node scripts/check-gang-convoy-feedback.mjs [base URL] [--gl]
// Observe return fire and check that both kinds of civilian actually fall from
// the moving pickup's point of view, even with the street simulation paused.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const args=process.argv.slice(2),low=args.includes("--gl");
const url=new URL("?gang=convoy",args.find(a=>!a.startsWith("--"))??"http://127.0.0.1:4440/");
if(low)url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(60000);
  await page.addInitScript(preset=>localStorage.setItem("rio-quality",preset),low?"low":"high");
  await page.goto(url.href);
  await page.locator('#view[data-ready="true"]').waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__raidRun&&window.__campaign.gangInspect().convoy);
  await page.evaluate(()=>{
    const ctx=window.__campaign.ctx,old=ctx.incoming;
    window.activity={events:0,frames:0,first:0,next:0,falls:{}};
    ctx.incoming=(...args)=>{
      const a=window.activity;
      if(!a.events)a.first=window.__campaign.gangInspect().convoy.distance;
      a.events++;
      old(...args);
    };
  });
  await page.waitForFunction(()=>{
    const a=window.activity,run=window.__raidRun,c=window.__campaign;
    const camera=window.__camera,eye=camera.position,now=performance.now();
    if(run.sites.some(site=>site.gang.some(g=>g.p.root.visible&&g.p.pose==="fire")))a.frames++;
    const distance=c.gangInspect().convoy.distance;
    // Select an actor actually drawn in the viewport. Roadside scenery may
    // obscure that actor, so let the game resolve the first contact normally.
    if(now>a.next&&(!a.falls.roadside||!a.falls.city)){
      for(const p of window.__castPeople){
        if(!p.visible||!p.inView||p.health<=0||(!p.actor?.root.visible&&!p.raidDetail))continue;
        const kind=p.kind==="resident"&&p.raidDetail?"roadside":"city";
        if(a.falls[kind]||!["street","resident","promenade","district","plaza"].includes(p.kind))continue;
        const d=eye.distanceTo(p.position);
        if(d<12||d>39)continue;
        const at=p.actor?.bone("chest")?.getWorldPosition(eye.clone())??p.position.clone().add({x:0,y:1,z:0});
        const projected=at.clone().project(camera);
        if(Math.abs(projected.x)>.8||Math.abs(projected.y)>.65)continue;
        a.next=now+350;
        const before=p.health,contact=c.ctx.mountedRound(eye,at.sub(eye).normalize(),eye);
        if(contact)run.impact(contact);
        if(p.health===0)a.falls[kind]={p,before,registered:contact?.bystanders,at:Math.round(distance),rig:!!p.actor};
        break;
      }
    }
    for(const sample of Object.values(a.falls)){
      const p=sample.p;
      if(sample.done)continue;
      if(p.health>0||p.ragdoll||!p.visible||!window.__castPeople.has(p))throw Error("Civilian revived or vanished during fall");
      if(p.fall===1){
        // KO clips lower the head. Far meshes instead rotate the entire root.
        if(p.inView){
          const head=p.actor?.has("ko")&&p.actor.bone("head");
          const height=head?head.getWorldPosition(eye.clone()).y-p.position.y:Math.abs(p.worldMatrix.elements[5]);
          if(height>.55)throw Error("Zero HP civilian still upright "+p.id+" at "+height);
          sample.low=true;
        }
        sample.settled??=now;
        if(now-sample.settled>900)sample.done=true;
      }
    }
    return distance>252&&a.falls.roadside?.done&&a.falls.city?.done;
  },undefined,{timeout:90000});
  const result=await page.evaluate(()=>{
    const {events,frames,first,falls}=window.activity;
    return {events,frames,first,falls:Object.entries(falls).map(([kind,{before,registered,at,rig,low}])=>({kind,before,registered,at,rig,low})),
      fronts:window.__raidRun.fronts.fronts,failed:!!window.__raidRun.failing,penalty:window.__campaign.ctx.state.steps.raidResidents??0};
  });
  console.log("Convoy",result);
  assert.ok(result.first<126&&result.events>=5&&result.frames>result.events);
  assert.equal(result.falls.length,2);
  for(const fall of result.falls){
    assert.ok(fall.registered>=1&&fall.before>0);
    assert.ok(fall.low,fall.kind+" civilian fell in view");
  }
  assert.equal(result.penalty,0);
  assert.equal(result.failed,false);
  assert.ok(result.fronts>0);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
