// System Chrome against the worktree's dev server. Scripted aim for damage probes, keyboard and mouse-look for the run.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";

const base=process.argv[2]??"http://127.0.0.1:5173/";
const browser=await chromium.launch({
  channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"],
});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const open=async id=>{
    const url=new URL(base);url.searchParams.set("review",id);
    await page.goto(url.href);await page.waitForURL(u=>!u.searchParams.has("review"));
    await page.locator("#view[data-ready=true]").waitFor();await page.locator("#play").click();
    await page.waitForFunction(()=>!!window.__campaign?.objective());
  };
  const state=()=>page.evaluate(()=>{
    const c=__campaign.ctx,s=c.state;
    return {pos:{x:c.player.x,z:c.player.z,mode:c.player.mode},steps:s.steps,flags:s.flags,
      kit:__gun.kit(),cash:c.cash(),health:__heat.health,stars:__heat.stars,recovery:s.rivalRecovery};
  });
  const live=()=>page.evaluate(()=>__campaign.rivalClimb()?.inspect());
  const card=async label=>{
    await page.getByRole("dialog",{name:label}).waitFor();
    await page.keyboard.press("Space");
    await page.locator(".campaign-clip[open]").waitFor({state:"detached"});
  };
  function restored(current,snap){
    assert.ok(Math.hypot(current.pos.x-snap.campaign.lastPlace.x,current.pos.z-snap.campaign.lastPlace.z)<.6);
    assert.equal(current.pos.mode,"foot");
    assert.deepEqual(current.kit,snap.kit);
    assert.equal(current.cash,snap.cash);
    assert.equal(current.health,100);
  }

  await open("rival:vans");
  const opening=await state();
  if(await page.evaluate(()=>Math.hypot(__campaign.ctx.player.x-__campaign.objective().at.x,__campaign.ctx.player.z-__campaign.objective().at.z)>2.8))
    await page.keyboard.press("Space");
  await page.keyboard.press("f");
  await page.getByRole("heading",{name:"Valmir’s van"}).waitFor();
  await page.getByRole("button",{name:/^Rocket Launcher · R\$ 12/}).click();
  await page.getByText(/Bar tab R\$ 13\.000 left/).waitFor();
  assert.equal((await state()).cash,opening.cash);
  assert.ok((await state()).kit.some(k=>k.id==="launcher"&&k.ammo>0&&k.reserve>0));
  await page.getByRole("button",{name:/^Patrol Rifle · R\$ 3/}).click();
  await page.getByRole("button",{name:"Join Aurélio · depart at 20:00"}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.flags.rivalClimbing);
  const foot=(await state()).recovery.foot;
  restored(await state(),foot);
  await page.evaluate(()=>{__heat.immortal=true;});
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().gunmen.length>=4);
  const map=await live();
  assert.equal(map.roadPoints,41);
  assert.ok(Math.abs(map.top-418)<2&&Math.abs(map.length-map.top-110)<7,JSON.stringify(map));
  assert.ok(map.sites.length>=20&&map.sites.length<=27);
  assert.ok(map.plannedGunmen>=75&&map.plannedResidents>=90);
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().launched>0,null,{timeout:25000});
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().blasts>0,null,{timeout:8000});
  const damage=await page.evaluate(()=>{
    const c=__campaign.ctx,r=__campaign.rivalClimb(),p=c.player,y=c.ground(p.x,p.z)+.7;
    __heat.immortal=false;__heat.clear();
    const before=__heat.health;
    r.blast({x:p.x+9,y,z:p.z},false);const far=before-__heat.health;
    r.blast({x:p.x+3,y,z:p.z},false);const near=before-__heat.health-far;
    __heat.clear();__heat.immortal=true;
    return {near,far};
  });
  assert.ok(damage.near>0&&damage.near<100&&damage.far===0,JSON.stringify(damage));

  // Use the injury system to isolate attribution from stray rockets. A real foot round must register the first kill.
  await page.evaluate(()=>{
    const c=__campaign.ctx;
    const p=[...__castPeople].find(p=>p.root.userData.rivalClimb&&p.kind==="resident"&&p.health>0&&p.visible);
    const at=p.root.position.clone().add({x:0,y:1,z:0});
    const killed=__injuries.hit(p,at,{x:1,y:0,z:0},3);
    __campaign.castHit(p,at,killed);
  });
  assert.equal((await state()).steps.rivalResidents??0,0,"grazing a resident counted");
  await page.getByText("Residents killed 0 / 5",{exact:false}).waitFor();
  await page.evaluate(()=>{
    const c=__campaign.ctx;
    for(const p of __castPeople){
      if(!p.root.userData.rivalClimb||p.kind!=="resident"||p.health<=0||!p.visible)continue;
      const at=p.actor?.bone("head")?.getWorldPosition(p.position.clone())??p.root.position.clone().add({x:0,y:1.25,z:0});
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,x=at.x+Math.sin(a)*2.4,z=at.z+Math.cos(a)*2.4;
        if(__carBlocked(x,z,.36))continue;
        c.travel({x,z,name:"Resident trace test"},Math.PI-a);__gun.grant("carbine");
        for(let j=0;j<5&&p.health>0;j++)__gun.shoot(at);
        if(c.state.steps.rivalResidents)return;
      }
    }
  });
  assert.ok((await state()).steps.rivalResidents>0,"The on-foot gun failed to record a resident kill");
  assert.equal((await state()).stars,0);
  await page.evaluate(()=>{
    const c=__campaign.ctx;
    for(const p of __castPeople){
      if(c.state.steps.rivalResidents>=5)break;
      if(!p.root.userData.rivalClimb||p.kind!=="resident"||p.health<=0)continue;
      const at=p.root.position.clone().add({x:0,y:1,z:0});
      const killed=__injuries.hit(p,at,{x:1,y:0,z:0},200);
      __campaign.castHit(p,at,killed);
      __campaign.castHit(p,at,__injuries.hit(p,at,{x:1,y:0,z:0},200));
    }
  });
  await page.getByRole("dialog",{name:"Aurélio calls it off"}).waitFor();
  assert.equal((await state()).steps.rivalResidents,5);
  await card("Aurélio calls it off");
  const retry=await state();
  restored(retry,foot);
  assert.equal(retry.steps.rivalResidents,0);
  assert.ok(!Object.keys(retry.steps).some(key=>key.startsWith("morro:")),"climb casualties or wrecks survived the foot rollback");
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().gunmen.length>=4);
  assert.deepEqual((await live()).sites,map.sites);
  assert.equal((await live()).plannedGunmen,map.plannedGunmen);
  await page.keyboard.press("Space");
  await page.waitForFunction(()=>__campaign.ctx.state.steps.rivalClimbStop===1);
  const half=(await state()).recovery.last;
  await page.evaluate(()=>{__gun.strip();__campaign.ctx.earn(4000);__heat.immortal=false;__heat.hurt(200);});
  await card("Knocked down · back to the last recovery point");
  restored(await state(),half);
  assert.equal((await state()).steps.rivalClimbStop,1);
  assert.ok(await page.locator("#down").isHidden(),"rival knockdown showed the hospital notice");

  await open("rival:climb-half");
  assert.equal((await state()).steps.rivalClimbStop,1);
  await open("rival:climb-top");
  assert.equal((await state()).steps.rivalClimbStop,2);
  await page.keyboard.press("Space");
  await page.waitForFunction(()=>__campaign.ctx.state.flags.rivalAssault);
  assert.match(await page.evaluate(()=>__campaign.objective().label),/east wicket/i);
  await open("assault");
  assert.ok((await state()).flags.rivalAssault);
  await page.getByText("Corujas · 70 left",{exact:true}).waitFor();

  await open("rival:climb");
  await page.evaluate(()=>{__heat.immortal=true;});
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().residents.length>=4);
  const joinedFoot=(await state()).recovery.foot;
  await page.evaluate(()=>{
    const nearby=[...__castPeople].filter(p=>p.root.userData.rivalClimb&&p.kind==="resident"&&p.health>0);
    for(const p of nearby.slice(0,4)){
      const at=p.root.position.clone().add({x:0,y:1,z:0});
      __campaign.castHit(p,at,__injuries.hit(p,at,{x:1,y:0,z:0},200));
    }
  });
  await page.getByText("Residents killed 4 / 5",{exact:false}).waitFor();
  for(let i=0;i<24&&!(await state()).flags.rivalAssault;i++){
    await page.keyboard.press("Space");
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(()=>__rivalFight?.residents.ready);
  assert.equal((await state()).steps.rivalResidents,4);
  await page.getByText("Residents killed 4 / 5",{exact:false}).waitFor();
  await page.getByText("Corujas · 70 left",{exact:true}).waitFor();
  await page.evaluate(()=>{
    const c=__campaign.ctx,f=__rivalFight,p=f.residents.people.find(r=>r.p.id.startsWith("bikini-")).p;
    c.travel(f.eastGate,-Math.PI/2);
    __campaign.objective().use(c);
    const at=p.root.position.clone().add({x:0,y:1,z:0});
    __campaign.castHit(p,at,__injuries.hit(p,at,{x:1,y:0,z:0},200));
  });
  await card("Aurélio calls it off");
  const joinedRetry=await state();
  restored(joinedRetry,joinedFoot);
  assert.equal(joinedRetry.steps.rivalResidents,0);
  assert.equal(joinedRetry.steps.rivalCorujas,70);
  assert.equal(joinedRetry.steps.rivalPosts,0);
  assert.ok(joinedRetry.flags.rivalClimbing&&!joinedRetry.flags.rivalAssault&&!joinedRetry.flags.ridgeEast);
  await page.getByText("Residents killed 0 / 5",{exact:false}).waitFor();
  await page.getByText(/Corujas · .* left/).waitFor({state:"hidden"});

  await open("rival:climb");
  await page.evaluate(()=>{__heat.immortal=true;});
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().cars.length>0);
  const carKey=await page.evaluate(()=>{
    const c=__campaign.ctx,r=__campaign.rivalClimb();
    for(const car of r.inspect().cars.filter(p=>!p.blown&&!p.fuse)){
      for(let i=0;i<8;i++){
        const yaw=i*Math.PI/4,x=car.x+Math.sin(yaw)*3.5,z=car.z+Math.cos(yaw)*3.5;
        if(__carBlocked(x,z,.42)||Math.abs(c.ground(x,z)-car.y)>1.5)continue;
        c.travel({x,z,name:"Car test position"},Math.PI-yaw);
        __gun.grant("carbine");
        for(let j=0;j<16;j++)__gun.shoot({x:car.x,y:car.y+.65,z:car.z});
        if(r.inspect().cars.find(p=>p.key===car.key)?.fuse>0)return car.key;
      }
    }
  });
  assert.ok(carKey,"The foot gun did not start a car fuse");
  await page.waitForFunction(key=>__campaign.rivalClimb()?.inspect().cars.some(p=>p.key===key&&p.blown),carKey);

  await open("rival:climb");
  await page.waitForFunction(()=>__campaign.rivalClimb()?.inspect().gunmen.length>=4);
  await page.evaluate(()=>{__heat.immortal=true;__campaign.ctx.state.minutes=2388;});
  await page.locator("#view").click({position:{x:640,y:360}});
  await page.waitForFunction(()=>document.pointerLockElement?.id==="view");
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("w");
  let run;
  try{
    run=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const c=__campaign.ctx,r=__campaign.rivalClimb(),length=r.inspect().length,met=new Set();
      let m=1.5,last=performance.now(),start=last,noGunAt=last,noGunM=0,inGap=true,gapMs=0,gapM=0,maxCast=0,worst=0;
      function step(now){
        if(!c.state.flags.rivalClimbing){
          resolve({gunmenMet:met.size,seconds:(now-start)/1e3,gunmenPerMinute:met.size*60000/(now-start),
            longestGapMetres:gapM,longestGapSeconds:gapMs/1e3,mostCastAlive:maxCast,worstFrameMs:worst,ending:c.state.ending});return;
        }
        if(now-start>190000){reject(new Error("Run stalled at "+JSON.stringify({m,pos:c.player,climb:r.inspect().m})));return;}
        const dt=now-last;last=now;worst=Math.max(worst,dt);
        const p=c.player,s=r.inspect();
        maxCast=Math.max(maxCast,s.alive);
        const near=s.gunmen.filter(g=>Math.hypot(p.x-g.at.x,p.z-g.at.z)<35);
        if(!near.length){
          if(!inGap){noGunAt=now;noGunM=m;inGap=true;}
          gapMs=Math.max(gapMs,now-noGunAt);gapM=Math.max(gapM,m-noGunM);
        }else{inGap=false;for(const g of near)met.add(g.key);}
        let target=r.at(m);
        if(Math.hypot(p.x-target.x,p.z-target.z)<1.2){m=Math.min(length,m+1.5);target=r.at(m);}
        const yaw=Math.atan2(target.x-p.x,p.z-target.z),d=yaw-p.heading;
        const dx=Math.round(Math.atan2(Math.sin(d),Math.cos(d))/.00225);
        document.dispatchEvent(new MouseEvent("mousemove",{movementX:dx}));
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }));
  }finally{await page.keyboard.up("w");await page.keyboard.up("ShiftLeft");}
  assert.equal(run.ending,undefined);
  assert.ok(run.gunmenMet>=60,"Too few gunmen in the running path");
  assert.ok(run.mostCastAlive<=40,"Climb exceeded the cast cap");
  assert.ok(run.longestGapMetres<35,"An empty stretch longer than 35 m");
  assert.equal((await state()).flags.rivalAssault,true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({road:map.top,lane:map.length-map.top,sites:map.sites.length,damage,run},null,2));
  console.log("rival climb browser check ok");
}finally{await browser.close();}
