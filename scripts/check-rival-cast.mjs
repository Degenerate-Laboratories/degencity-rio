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
  for(const [id,step,name,old] of [["rival:envelope",1,"luz","beach-grandma"],["rival:radio",2,"sabia","city-boteco"],["rival:tickets",4,"dona-bete","bia"]]){
    await enter(id,step);
    const yaw=await page.evaluate(()=>window.__campaign.objective().at.yaw);
    await travel(2.25*Math.sin(yaw),2.25*Math.cos(yaw),-yaw);
    await visible([before?old:name]);await still(name);
    if(!before){
      await travel(Math.sin(yaw)*.85,Math.cos(yaw)*.85,-yaw);
      await page.evaluate(()=>{const c=window.__campaign;c.objective().use(c.ctx);});
      if(name!=="luz")await page.getByRole("button",{name:name==="sabia"?"Tune to 92":"Stamp the ochre 13",exact:true}).click();
      await page.waitForFunction(id=>[...window.__castPeople].some(p=>p.id===id&&p.actor?.vrm?.expressionManager?.getValue("aa")>.16),name);
      await still(name+"-speaking");
    }
  }
  await code("gang2",5);await travel(.65,-6.8,3.04);await visible([leader]);await still("tunnel");
  if(!before){
    await visible(["crew-boteco","crew-flanelinha"]);
    await travel(-3.4,5.7,1.1);await still("tunnel-allies");
    const riders=await page.evaluate(()=>[...window.__castPeople].filter(p=>p.id==="coruja-rider"&&p.kind==="coruja").length);
    assert.equal(riders,0,"the ambush starts on reaching the SUV");
  }
  await enter("rival:vans",8);await travel(5,-2.2,-1.63);
  await visible(before?["city-boteco","city-motoboy","local-flanelinha"]:["crew-boteco","crew-motoboy","crew-flanelinha"]);
  await still("vans");
  if(!before){
    await travel(-2.1,-5.1,-2.53);await still("vans-front");
    await travel(85,0,0);
    await page.waitForFunction(()=>![...window.__castPeople].some(p=>p.kind==="rival ally"&&p.id==="crew-boteco"));
    await page.evaluate(()=>{window.__campaign.ctx.state.flags.rivalSix=true;});
    await travel(-2.1,-5.1,-2.53);
    await visible(["crew-boteco","crew-motoboy","crew-flanelinha","sabia","luz","dona-bete",leader]);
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
