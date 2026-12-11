// node scripts/check-raid-run.mjs <dev URL> <still prefix> [--from <metres>] [--passive] [--human] [--stills]
// Flies the column's run from the helicopter door. By default the real mouse tracks the marked Corujas (launchers
// first) and fires aimed bursts: the column must reach the gate. --passive never fires: the tank must be lost and the
// run must start again if the tank is lost. --human plays at a person's pace: it notices a mark 0.7 s after it shows, turns at most
// 55 degrees a second and only fires on target, and may lose. No health edits or injected rounds.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const args=process.argv.slice(2),flag=n=>args.includes("--"+n),value=n=>args.includes("--"+n)?args[args.indexOf("--"+n)+1]:undefined;
const [base="http://127.0.0.1:4410/",out="test-results/raid-run/run"]=args.filter((a,i)=>!a.startsWith("--")&&!args[i-1]?.startsWith("--from"));
const from=Number(value("from")??0),passive=flag("passive"),human=flag("human");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const mouse=await page.context().newCDPSession(page);
  page.setDefaultTimeout(180000);
  const errors=[];page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  const shot=id=>page.screenshot({path:out+"-"+id+".jpg",type:"jpeg",quality:86});
  await page.goto(new URL("?review=police:follow",base).href);
  await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>window.__campaign?.objective()?.label.includes("helicopter"));
  await page.keyboard.press("f");
  await page.waitForFunction(()=>window.__campaign?.ctx.state.flags.convoyRiding);
  if(from)await page.evaluate(m=>{const s=window.__campaign.ctx.state;s.steps.policeConvoyDistance=m;s.flags.raidGunFree=true;},from);
  await page.waitForFunction(()=>window.__raidRun&&window.__campaign.ctx.state.flags.raidGunFree,null,{timeout:240000});
  await page.mouse.move(640,360);
  let x=640,y=360,next=0,last="",frames=[],held=false,target;
  const noticed=new Map();
  const started=Date.now();
  while(true){
    const s=await page.evaluate(()=>{
      const c=window.__campaign.ctx,run=window.__raidRun,cam=window.__camera,st=c.state;
      const forward=cam.getWorldDirection(cam.position.clone()),angles=v=>[Math.atan2(v.z,v.x),Math.asin(v.y)],[az,el]=angles(forward);
      const marks=[];
      const residents=[...window.__castPeople].filter(p=>p.visible&&p.health>0&&["street","promenade","resident","district"].includes(p.kind));
      const cars=run.sites.flatMap(site=>site.cars).filter(car=>!car.blown);
      for(const site of run.sites)for(const g of site.gang)if(!g.dead&&g.marker.visible){
        const at=g.p.root.position.clone();at.y+=1.1;
        const ray=at.clone().sub(cam.position),range=ray.length();
        ray.divideScalar(range);
        const clear=direction=>residents.every(p=>{
          const delta=p.position.clone().sub(cam.position);delta.y+=.9;
          const along=delta.dot(direction);
          return along<0||along>range+7||delta.addScaledVector(direction,-along).length()>2.1;
        })&&cars.every(car=>{
          const delta=car.at.clone().sub(cam.position);delta.y+=.8;
          const along=delta.dot(direction);
          return along<0||along>range+3||delta.addScaledVector(direction,-along).length()>2.9;
        });
        if(!clear(ray))continue;
        const [a,e]=angles(ray),d=a-az,mx=Math.atan2(Math.sin(d),Math.cos(d))/.002,my=(el-e)/.002;
        marks.push({clear:clear(forward),id:site.index+":"+site.gang.indexOf(g),x:mx,y:my,score:mx*mx+my*my-(g.rpg?4e5:0)-(g.aiming>0?8e5:0)});
      }
      marks.sort((a,b)=>a.score-b.score);
      return {m:Math.round(st.steps.policeConvoyDistance),tank:st.steps.raidTank??100,residents:st.steps.raidResidents??0,gate:!!st.flags.gateCrushed,
        failing:run.failing,lost:run.lost,live:run.live,kills:run.kills,shooters:run.firingRifles,entries:run.sites.flatMap(site=>site.gang.flatMap(g=>g.p.root.userData.raidEntryDistance??[])),all:marks,hud:document.querySelector(".raid-run")?.textContent};
    });
    const line=`m ${s.m} tank ${s.tank} residents ${s.residents} live ${s.live} kills ${s.kills}`;
    if(Date.now()>next){next=Date.now()+4000;if(line!==last)console.log(line);last=line;if(flag("stills"))await shot("m"+s.m);}
    frames.push(s);
    assert.ok(s.entries.every(d=>d>=25),"column crews enter at least 25 m away");
    assert.ok(s.shooters<=3,"column rifle cap");
    if(s.gate)break;
    if(s.failing){if(held){await page.mouse.up();held=false;}await page.waitForTimeout(1200);await shot("lost");
      await page.waitForFunction(()=>!window.__raidRun?.failing,null,{timeout:60000});
      const again=await page.evaluate(()=>({m:window.__campaign.ctx.state.steps.policeConvoyDistance,tank:window.__campaign.ctx.state.steps.raidTank??100}));
      console.log("lost at m",s.m,"· restarted at m",Math.round(again.m),"tank",again.tank);
      assert.ok(passive||human,"the column was lost ("+s.residents+" residents hit, "+s.tank+" armour left)");
      assert.equal(again.tank,100);assert.ok(again.m<s.m);
      break;
    }
    assert.ok(Date.now()-started<600000,"the run did not finish: "+line);
    const now=Date.now();
    for(const mark of s.all)if(!noticed.has(mark.id))noticed.set(mark.id,now);
    const aim=s.all.find(mark=>mark.id===target&&mark.clear&&Math.hypot(mark.x,mark.y)<24)||s.all.find(mark=>!human||now-noticed.get(mark.id)>700);
    target=aim?.id;
    if(!passive&&aim){
      const far=Math.hypot(aim.x,aim.y),reach=human?Math.min(1,43/Math.max(far,1)):.8; // 43 px a tick is 55 degrees a second
      const on=aim.clear&&far<(human?26:19);
      if(held&&!on){await page.mouse.up();held=false;}
      x+=Math.round(aim.x*reach);y+=Math.round(aim.y*reach);
      await mouse.send("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,buttons:held?1:0});
      if(on&&!held){await page.mouse.down();held=true;}
    }else if(held){await page.mouse.up();held=false;}
    await page.waitForTimeout(90);
  }
  if(!passive&&frames.at(-1).gate){await page.mouse.up();await shot("gate");assert.ok(frames.at(-1).tank>0);}
  assert.deepEqual(errors,[]);
  console.log("raid run ok ·",passive?(frames.at(-1).gate?"passive run survived to the gate":"passive run lost the tank and restarted"):!frames.at(-1).gate?"human-paced run was lost at m "+frames.at(-1).m:"reached the gate with tank "+frames.at(-1).tank+", residents hit "+frames.at(-1).residents+", kills "+frames.at(-1).kills);
}finally{await browser.close();}
