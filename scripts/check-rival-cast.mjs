// make check-rival-cast PORT=4511 OUT=<new directory> [ARGS=--before]
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const [base,out]=process.argv.slice(2),before=process.argv.includes("--before");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.routeWebSocket(u=>u.host===new URL(base).host,()=>{});
  async function enter(id,step){
    await page.goto(base+"?review="+id);
    await page.waitForURL(url=>!url.searchParams.has("review"));
    await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
    await page.waitForFunction(step=>window.__campaign?.ctx.state.steps.rival===step,step);
  }
  async function travel(dx,dz,yaw){
    await page.evaluate(([dx,dz,yaw])=>{const c=window.__campaign,p=c.objective().at;
      c.ctx.travel({...p,x:p.x+dx,z:p.z+dz},yaw);
    },[dx,dz,yaw]);
  }
  const still=async name=>{
    await page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:90});
    console.log(name);
  };
  async function visible(ids){
    await page.waitForFunction(ids=>ids.every(id=>[...window.__castPeople].some(p=>p.id===id&&p.actor?.root.visible&&p.visible)),ids);
  }
  async function code(id,step){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(id);await field.press("Enter");await field.waitFor({state:"hidden"});
    await page.waitForFunction(n=>window.__campaign.ctx.state.steps.rival===n,step);
  }
  const leader=before?"local-arpoador-uncle":"aurelio";
  await enter("rival",0);await travel(0,-.45,Math.PI);await visible([leader]);await still("bar-counter");
  let faceAttempts=0;
  if(!before)await page.route(/\/aurelio\.face\.rioped(?:\?t=\d+)?$/,route=>++faceAttempts===1?route.abort("failed"):route.continue());
  await page.keyboard.press("f");
  const ask=page.getByRole("button",{name:"Ask Aurélio about Tomé",exact:true});
  if(await ask.count())await ask.click();
  for(const [i,line] of ["Pull up","Tomé took","See the gap"].entries()){
    await page.waitForFunction(line=>document.querySelector("#subtitles").textContent.includes(line)&&document.querySelector("#shot-loading").hidden,line);
    if(i===2&&!before)await page.waitForFunction(()=>[...window.__castPeople].some(p=>p.id==="aurelio"&&p.actor?.vrm?.expressionManager?.getValue("aa")>.18));
    await still(["bar-wide","leo-reverse","aurelio-close"][i]);
    await page.evaluate(()=>window.__campaign.skipLine(false));
  }
  if(!before)assert.ok(faceAttempts>=2,"speaking rig retried after an interrupted fetch");
  async function stand(site,x,z,lookX,lookZ){
    await page.evaluate(async([site,x,z,lookX,lookZ])=>{
      const sites=await import("/src/world/copa-workplaces.ts");
      const mark=(x,z)=>sites.workplaceMark(sites[site],x,z,site);
      const at=mark(x,z),to=mark(lookX,lookZ);
      window.__campaign.ctx.travel(at,Math.atan2(to.x-at.x,at.z-to.z));
    },[site,x,z,lookX,lookZ]);
    // The cast renderer and player camera update on the frame after travel.
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }
  async function speak(role,skin,speaker,choice){
    await page.waitForFunction(([role,skin])=>{
      const p=window.__venues.rooms.who(role);
      return p?.id===skin&&p.visible&&p.actor?.root.visible&&p.face;
    },[role,skin]);
    const label=await page.evaluate(()=>window.__campaign.objective().label);
    await page.keyboard.press("f");
    const action=page.locator("dialog[open]").getByRole("button",{name:label,exact:true});
    if(await action.count())await action.click();
    if(choice)await page.getByRole("button",{name:choice,exact:true}).click();
    await page.waitForFunction(([role,speaker])=>
      document.querySelector("#subtitles").textContent.startsWith(speaker.toUpperCase()+" · ")&&
      window.__venues.rooms.who(role)?.actor?.vrm?.expressionManager?.getValue("aa")>.16,[role,speaker]);
    await still(skin+"-speaking");
  }
  for(const shop of [
    {id:"rival:envelope",step:1,role:"luz",skin:"luz",speaker:"Luz",old:"beach-grandma",site:"lidoSite",
      street:[8,18,1,3],counter:[6.6,-3.45,6.6,-5.99]},
    {id:"rival:radio",step:2,role:"sabia",skin:"sabia",speaker:"Sabiá",old:"city-boteco",site:"sabiaSite",
      street:[2.65,15,0,0],counter:[.42,.55,.45,-1.78],choice:"Tune to 92"},
    {id:"rival:tickets",step:4,role:"bete",skin:"dona-bete",speaker:"Dona Bete",old:"bia",site:"beteSite",
      street:[-.35,14,-3,0],counter:[-2.55,.55,-2.55,-1.78],choice:"Stamp the ochre 13"},
  ]){
    await enter(shop.id,shop.step);
    if(before){
      const yaw=await page.evaluate(()=>window.__campaign.objective().at.yaw);
      await travel(2.25*Math.sin(yaw),2.25*Math.cos(yaw),-yaw);
      await visible([shop.old]);await still(shop.skin);continue;
    }
    await stand(shop.site,...shop.street);
    await page.waitForFunction(role=>window.__venues.rooms.who(role)?.visible,shop.role);
    await still(shop.skin+"-street");
    await stand(shop.site,...shop.counter);await visible([shop.skin]);
    assert.ok(await page.evaluate(()=>{
      const p=window.__campaign.ctx.player;return window.__venues.rooms.inside(p.x,p.z);
    }),shop.skin+" inside the workplace");
    await still(shop.skin+"-inside");
    await speak(shop.role,shop.skin,shop.speaker,shop.choice);
    if(shop.role==="luz"||shop.role==="sabia"){
      await page.evaluate(()=>window.__campaign.skipLine(false));
      await page.waitForFunction(()=>!window.__campaign.talking);
      if(shop.role==="luz"){
        await stand("lunchKiosk",.69,.82,1.66,-.45);
        await speak("courier","crew-motoboy","Courier");
      }else{
        await stand("lidoSite",-5.4,14.25,-4.85,12.42);
        await speak("farolRunner","crew-boteco","Gil do Farol");
      }
    }
  }
  await code("gang2",5);await travel(.65,-6.8,3.04);await visible([leader]);await still("tunnel");
  if(!before){
    await visible(["crew-boteco","crew-flanelinha"]);
    await travel(-3.4,5.7,1.1);await still("tunnel-allies");
    const riders=await page.evaluate(()=>[...window.__castPeople].filter(p=>p.id==="coruja-rider"&&p.kind==="coruja").length);
    assert.equal(riders,0,"the ambush starts on reaching the SUV");
  }
  await enter("rival:vans",8);
  if(before)await travel(5,-2.2,-1.63);
  else await stand("beteSite",9.5,15,1.2,1);
  await visible(before?["city-boteco","city-motoboy","local-flanelinha"]:["crew-boteco","crew-motoboy","crew-flanelinha"]);
  await still("vans");
  if(!before){
    const regulars=["crew-boteco","crew-motoboy","crew-flanelinha","sabia","luz",leader];
    const muster=()=>page.evaluate(()=>[...window.__castPeople].filter(p=>p.visible&&p.kind==="rival ally").map(p=>p.id).sort());
    await visible(regulars);
    assert.deepEqual(await muster(),regulars.sort(),"five crew and Aurélio at the loading door");
    await stand("beteSite",1.9,10.15,3,4.65);await still("vans-front");
    await travel(85,0,0);
    await page.waitForFunction(()=>![...window.__castPeople].some(p=>p.kind==="rival ally"&&p.id==="crew-boteco"));
    await page.evaluate(()=>{window.__campaign.ctx.state.flags.rivalSix=true;});
    await stand("beteSite",1.9,10.15,3,4.65);
    await visible(["crew-boteco","crew-motoboy","crew-flanelinha","sabia","luz","dona-bete",leader]);
    assert.deepEqual(await muster(),[...regulars,"dona-bete"].sort(),"six crew and Aurélio at the loading door");
    assert.ok(await page.evaluate(()=>!window.__venues.rooms.who("bete")),"Bete leaves her press for the sixth place at the van");
    await still("vans-six");
  }
  await enter("assault",9);
  if(!before)await visible(["crew-boteco","crew-motoboy","crew-flanelinha"]);
  await still("assault");
  if(!before){
    await travel(.3,.3,1.5);await page.keyboard.press("f");
    const latch=page.getByRole("button",{name:"Unhook the east wicket",exact:true});
    if(await latch.count())await latch.click();
    await page.waitForFunction(()=>window.__campaign.ctx.state.flags.ridgeEast);
    await page.evaluate(async()=>{
      const {eastGate}=await import("/src/campaign/coruja-set.ts");
      window.__campaign.ctx.travel({...eastGate,x:eastGate.x-3.6,z:eastGate.z+.4},1.39);
    });
    await page.waitForTimeout(350);await still("assault-crew");
  }
  if(!before){
    const faces=await page.evaluate(async()=>{
      const {loadStreetActor}=await import("/src/client/street-actor.ts");
      const results=[];
      for(const id of ["aurelio","crew-boteco","crew-flanelinha","crew-motoboy","luz","sabia","dona-bete"]){
        const actor=await loadStreetActor(id,new AbortController().signal,true);
        try{
          const expressions=actor.vrm.expressionManager.expressions;
          if(expressions.length!==13||!["aa","ih","ou","ee","oh","blinkLeft","blinkRight"].every(k=>actor.vrm.expressionManager.getExpression(k)?.binds.length))
            throw Error(id+" incomplete face");
          if(!["idle","walk","jog"].every(k=>actor.has(k)))throw Error(id+" incomplete gait");
          actor.poseAt("walk",.1);const knee=actor.bone("leftLowerLeg"),start=knee.quaternion.clone();
          actor.poseAt("walk",.6);if(start.angleTo(knee.quaternion)<.01)throw Error(id+" static leg");
          results.push(id);
        }finally{actor.dispose();}
      }
      return results;
    });
    console.log(faces.length+" speaking rigs with bound vowels, blinks and moving walk clips");
  }
  assert.deepEqual(errors,[]);
  console.log("Rival cast cameras passed, 0 page errors");
}finally{await browser.close();}
