// Run against the dev server with system Chrome. Every stand starts a fresh assault.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const [base="http://127.0.0.1:5173"]=process.argv.slice(2),fallback=process.argv.includes("--fallback");
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
const errors=[],failures=[];
const gate=(ok,message)=>{if(!ok)failures.push(message);};
async function boot(immortal=true){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  page.on("pageerror",e=>errors.push(e.message));
  const url=new URL("?review=assault",base);
  if(fallback)url.searchParams.set("renderer","webgl2");
  await page.goto(url.href);
  await page.waitForURL(u=>!u.searchParams.has("review"));
  await page.locator('#view[data-ready="true"]').waitFor();
  await page.locator("#play").click();
  await page.waitForFunction(()=>window.__rivalFight?.nav.grid);
  if(fallback)assert.equal(await page.locator("#view").getAttribute("data-renderer"),"WebGL 2");
  await page.evaluate(on=>{window.__heat.immortal=on;},immortal);
  return page;
}
async function openWicket(page){
  return page.evaluate(()=>{
    const c=__campaign.ctx,f=__rivalFight;
    c.travel(f.eastGate,-Math.PI/2);
    __campaign.objective().use(c);
    if(!c.state.flags.ridgeEast)throw Error("The east wicket did not open");
    return {since:f.fight.clock,label:document.querySelector("#weapon")?.textContent,
      rounds:__gun.kit().filter(k=>k.id==="sidearm").map(k=>k.ammo+k.reserve)[0],drawn:__gun.weapons()[__gun.held].id};
  });
}
try{
  const pursuit=[];
  for(const name of ["yard","front","kennel","office","poolDoor","landing"]){
    const page=await boot();
    try{
      const report=await page.evaluate(async name=>{
        const c=window.__campaign.ctx,f=window.__rivalFight;
        const spot=name==="kennel"?{...f.kennel,x:f.ridge.x+25}:f[name];
        Object.assign(c.state.flags,{ridgeEast:true,farofaFree:true,ridgeCommitted:true});
        c.travel(spot,spot.yaw??0);
        const hunt=new Set(),all=new Set();
        let seconds=0,perchDrift=0,last=performance.now();
        const end=last+40000;
        while(performance.now()<end){
          await new Promise(requestAnimationFrame);
          const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
          for(const g of window.__guards)if(g.p.health>0&&g.p.root.visible){
            if(g.post.height)perchDrift=Math.max(perchDrift,Math.hypot(g.p.root.position.x-g.post.x,g.p.root.position.z-g.post.z));
            else{all.add(g);seconds+=dt;if(g.post.hunt)hunt.add(g);}
          }
        }
        const living=[...hunt].filter(g=>g.p.health>0),fired=living.filter(g=>g.shots>0).length;
        return {name,living:living.length,fired,rate:fired/(living.length||1),
          stalls:[...all].reduce((n,g)=>n+g.stalls,0)/(seconds/60||1),
          relocations:[...all].reduce((n,g)=>n+g.relocations,0),perchDrift};
      },name);
      pursuit.push(report);
      gate(!report.living||report.fired>0,name+" enemies never fired");
      gate(report.stalls<.1,name+" exceeded 0.1 stalls per gunman-minute");
      gate(report.perchDrift<.1,name+" roof lookouts left their perches");
    }finally{await page.close();}
  }
  console.table(pursuit);

  const pace=await boot();
  try{
    const arrival=await openWicket(pace);
    gate(arrival.drawn==="pistol"&&arrival.rounds===95,"Arrival needs the drawn sidearm and 95 rounds");
    console.log("arrival",arrival);
    const report=await pace.evaluate(async since=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
      const seen=new Set(),sides=new Set(),entries=new Map(),samples=[],arrived=[],met=[];
      let minEntry=Infinity,maxOpeningAim=0;
      let first,quiet=since,lull=0,second=-1,peak=0,lastGrid=f.nav.version;
      const frame=()=>new Promise(requestAnimationFrame);
      const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?"keydown":"keyup",{code,bubbles:true,cancelable:true}));
      function sample(){
        const end=t.clock-since,active=[...t.live].filter(([g])=>g.p.health>0),at=c.player;
        const eye={x:at.x,y:c.ground(at.x,at.z)+1.25,z:at.z};
        if(active.some(([g])=>gap(g.p.root.position,at)<=35))quiet=t.clock;
        else if(t.left)lull=Math.max(lull,t.clock-quiet);
        for(const [g,data] of active){
          if(data.side)sides.add(data.side);
          entries.set(g,g.p.root.userData.raidEntryDistance);
          if(gap(g.p.root.position,at)<=35&&!seen.has(g)&&!f.nav.hidden(eye,g.p.root.position)){
            seen.add(g);first??=end;
            met[Math.floor(end/60)]=(met[Math.floor(end/60)]??0)+1;
          }
        }
        peak=Math.max(peak,active.length);
        minEntry=Math.min(minEntry,...entries.values());
        if(t.fightTime<60)maxOpeningAim=Math.max(maxOpeningAim,active.filter(([g])=>g.aimToken>0).length);
        if(Math.floor(end)>second){second=Math.floor(end);samples.push({second,left:t.left,bodies:active.length,reserve:t.reserve});}
      }
      while(f.nav.version===lastGrid){await frame();sample();}
      for(const name of ["kennel","yard","office","poolDoor"]){
        const g=f.nav.grid,at=c.player,from=g.nearest(at),to=g.nearest(f[name],i=>g.part[i]===g.part[from]);
        const route=g.path(at,from,to);
        if(!route)throw Error("No walking path to "+name);
        try{
          for(const p of route){
            const start=t.clock;
            while(gap(p,c.player)>.45){
              if(t.clock-start>8)throw Error(name+" walking stalled at "+JSON.stringify({x:c.player.x,z:c.player.z,p}));
              const yaw=Math.atan2(p.x-c.player.x,c.player.z-p.z)-c.player.heading;
              const turn=Math.atan2(Math.sin(yaw),Math.cos(yaw));
              key("ArrowLeft",turn<-.12);key("ArrowRight",turn>.12);key("KeyW",Math.abs(turn)<.38);
              await frame();sample();
            }
          }
        }finally{for(const code of ["ArrowLeft","ArrowRight","KeyW"])key(code,false);}
        arrived.push({name,distance:gap(c.player,f[name]),at:t.clock-since});
        if(name==="kennel"&&!c.state.flags.farofaFree)__campaign.objective().use(c);
      }
      while(t.clock-since<60){await frame();sample();}
      return {first,lull,peak,met,sides:[...sides],minEntry,maxOpeningAim,arrived,samples};
    },arrival.since);
    const {samples,...summary}=report;
    console.log("pacing",summary);console.table(samples);
    gate(report.first<=15,"No Coruja in sight within 15 s of opening the wicket");
    gate(report.minEntry>=25&&Number.isFinite(report.minEntry),"A yard actor entered closer than 25 m");
    gate(report.maxOpeningAim<=2,"More than two yard riflemen aimed during the opening");
    gate(report.peak<=12&&samples.every(s=>s.left===s.bodies+s.reserve),"Live cap or ledger mismatch");
    gate(report.arrived.every(p=>p.distance<2),"Walking route missed a standpoint");
  }finally{await pace.close();}

  const passive=await boot(false);
  try{
    const seconds=await passive.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight;
      Object.assign(c.state.flags,{ridgeEast:true,ridgeCommitted:true,farofaFree:true});
      c.travel(f.yard);
      const since=f.fight.clock;
      while(__heat.health>0&&f.fight.clock-since<20)await new Promise(requestAnimationFrame);
      return __heat.health<=0?f.fight.clock-since:null;
    });
    console.log("passive yard time-to-down",seconds);
    gate(seconds===null||seconds>=14,"Passive yard dropped Léo before 14 seconds");
  }finally{await passive.close();}

  const cover=await boot(false);
  try{
    const report=await cover.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,g=f.nav.grid;
      const men=[...t.live.keys()],range=p=>Math.min(...men.filter(m=>!m.post.height).map(m=>Math.hypot(m.p.root.position.x-p.x,m.p.root.position.z-p.z)));
      const see=m=>m.canFire&&m.p.health>0;
      const pick=[...g.around(f.office,8)].map(({i})=>({i,...g.spot(i)})).find(p=>{
        const y=c.ground(p.x,p.z);
        return range(p)>3&&range(p)<16&&men.every(m=>!f.nav.sees({...m.p.root.position,y:m.p.root.position.y+1.37},{...p,y:y+1.25}));
      });
      if(!pick)throw Error("No covered office standby found");
      c.travel({...pick,name:"Office cover"});
      Object.assign(c.state.flags,{ridgeEast:true,ridgeCommitted:true,farofaFree:true});
      const start=t.clock,health=__heat.health;
      let lost=0;
      while(t.clock-start<20&&![...t.live.keys()].some(see)){
        await new Promise(requestAnimationFrame);
        lost=Math.max(lost,health-__heat.health);
      }
      return {cover:[pick.x,pick.z],lost,seconds:[...t.live.keys()].some(see)?t.clock-start:null};
    });
    console.log("solid cover",report);
    gate(report.lost===0&&report.seconds!==null&&report.seconds<=20,"A gunman hit through cover or failed to reach a clear line");
  }finally{await cover.close();}

  const supply=await boot();
  try{
    await openWicket(supply);
    const report=await supply.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,gun=__gun;
      const total=()=>gun.kit().reduce((n,k)=>n+k.ammo+k.reserve,0),frame=()=>new Promise(requestAnimationFrame);
      const sides=new Set();let picked=0,spent=0,bodies=0,min=total(),maxAim=0;
      const until=t.clock+210;
      c.state.flags.farofaFree=true;
      c.travel(f.yard);
      while(t.left&&t.clock<until){
        const held=[...t.live];
        maxAim=Math.max(maxAim,held.filter(([g])=>g.aimToken>0).length);
        for(const [,data] of held)if(data.side)sides.add(data.side);
        const [g]=held.sort(([a],[b])=>Number(!!a.post.height)-Number(!!b.post.height))[0]??[];
        if(!g){await frame();continue;}
        const at=g.p.root.position.clone();
        c.travel({...at,name:"Collect test"},0);
        await frame();
        // Spend a torso-shot allowance, then script the defeat so this measures the pickup economy.
        for(let i=0;i<4;i++){
          if(!gun.ammo){
            window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyR",bubbles:true}));
            const reload=t.clock+4;
            while(!gun.ammo&&t.clock<reload)await frame();
            if(!gun.ammo)throw Error("Ran out of rounds after "+bodies+" Corujas");
          }
          const before=total();
          gun.shoot({x:c.player.x,y:__camera.position.y+150,z:c.player.z});
          if(total()!==before-1)throw Error("Scripted shot did not spend a round");
          spent++;
        }
        min=Math.min(min,total());
        const before=total();
        g.p.health=0;bodies++;
        await frame();await frame();
        if(total()>before)picked++;
        c.travel(f.yard);
        await frame();
      }
      return {left:t.left,reserve:t.reserve,bodies,picked,spent,min,maxAim,sides:[...sides],key:!!c.state.flags.tomeKey,
        recovery:c.state.rivalRecovery.last.campaign.steps};
    });
    console.log("supply and completion",report);
    gate(report.left===0&&report.reserve===0&&report.key,"Fight did not finish after all 70");
    gate(report.picked>=report.bodies-2&&report.spent===report.bodies*4&&report.min>0,"Carbine drops did not keep the test supplied");
    gate(report.sides.length>=3,"Relief came from fewer than three sides");
    gate(report.maxAim<=3,"Exceeded three simultaneous aim tokens");
    gate(report.recovery.rivalCompoundStop===2&&report.recovery.rivalCorujas===35,"Halfway recovery did not save 35 Corujas left");
  }finally{await supply.close();}

  const civilians=await boot();
  try{
    await civilians.waitForFunction(()=>__rivalFight.residents.ready);
    await civilians.getByText("Residents killed 0 / 5",{exact:false}).waitFor();
    await civilians.getByText("Corujas left: 70",{exact:true}).waitFor();
    await openWicket(civilians);
    const report=await civilians.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,rs=f.residents.people;
      const frame=()=>new Promise(requestAnimationFrame);
      const strike=(p,amount)=>{
        const at=p.root.position.clone().add({x:0,y:1,z:0});
        __campaign.castHit(p,at,__injuries.hit(p,at,{x:1,y:0,z:0},amount));
      };
      const initial={count:rs.length,allies:rs.filter(r=>r.p.id.startsWith("crew-")).length,pool:rs.filter(r=>r.p.id.startsWith("bikini-")).length,
        posts:Math.min(...rs.flatMap(r=>[...t.live.keys()].map(g=>Math.hypot(r.home.x-g.post.x,r.home.z-g.post.z)))),
        armed:rs.filter(r=>r.p.gesture?.startsWith("rifle")).length};
      const injured=rs[0].p,post=[...t.live.keys()].find(g=>g.post.height).p;
      strike(injured,8);strike(post,16);
      c.travel(f.kennel,-Math.PI/2);__campaign.objective().use(c);
      const kennelDeadline=performance.now()+3000;
      while(c.state.steps.rivalCompoundStop!==1&&performance.now()<kennelDeadline)await frame();
      if(c.state.steps.rivalCompoundStop!==1)throw Error("The kennel checkpoint was not saved");
      const checkpoint=structuredClone(c.state.rivalRecovery.last);
      c.travel(f.yard);
      const incoming=c.incoming,endpoints=[];
      c.incoming=(from,to)=>{
        if([...t.live.keys()].some(g=>Math.hypot(from.x-g.p.position.x,from.z-g.p.position.z)<.8)){
          const targets=[c.player,...[...window.__castPeople].filter(p=>p.raidSide==="ally"&&p.visible).map(p=>p.position)];
          endpoints.push(targets.some(p=>{
            const d=Math.hypot(to.x-p.x,to.z-p.z);
            return d<.02||Math.abs(d-3.5)<.02;
          }));
        }
        incoming(from,to);
      };
      const until=t.clock+35;
      while(endpoints.length<6&&t.clock<until)await frame();
      const health=injured.health,at=injured.root.position.clone();at.y+=.9;
      incoming({x:at.x+2,y:at.y,z:at.z},at);
      const enemyImpact={before:health,after:injured.health,count:c.state.steps.rivalResidents??0};
      c.incoming=incoming;
      const fleeing=rs.filter(r=>r.sheltered||r.p.pose==="sprint").length;
      const lights=__scene.getObjectByName("Alto da Coruja").children.filter(o=>o.isPointLight&&o.visible).length;
      const markers=[...t.live.keys()].filter(g=>g.p.root.getObjectByName("raid-marker")?.visible).length;
      strike(post,200);strike(injured,12);
      const beforeDown={left:t.left,posts:c.state.steps.rivalPosts,guards:structuredClone(c.state.rivalGuards)};
      __gun.strip();c.earn(4000);__heat.immortal=false;__heat.hurt(200);__heat.immortal=true;
      return {initial,endpoints,enemyImpact,fleeing,lights,markers,checkpoint,beforeDown};
    });
    const {checkpoint,...detail}=report;
    console.log("residents and knockdown",detail);
    gate(report.initial.count===19&&report.initial.allies===3&&report.initial.pool===3&&report.initial.armed===0&&report.initial.posts>=4,"Resident roster, spacing or gear mismatch");
    gate(report.markers>0&&report.fleeing>0,"Expected engaged markers and civilian flight");
    gate(report.endpoints.length>0&&report.endpoints.every(Boolean),"A Coruja aimed outside the player and allied crew");
    gate(report.enemyImpact.before===report.enemyImpact.after&&report.enemyImpact.count===0,"An incoming round affected a civilian");
    gate(report.beforeDown.left<checkpoint.campaign.steps.rivalCorujas,"Knockdown setup did not change the ledger");
    await civilians.getByRole("dialog",{name:"Knocked down · back to the last recovery point"}).waitFor();
    await civilians.keyboard.press("Space");
    await civilians.waitForFunction(()=>__rivalFight?.residents.ready&&__heat.health===100);
    const restored=await civilians.evaluate(()=>{
      const c=__campaign.ctx,f=__rivalFight;
      return {x:c.player.x,z:c.player.z,cash:c.cash(),kit:__gun.kit(),left:f.fight.left,posts:c.state.steps.rivalPosts,
        guards:[...f.fight.live.keys()].map(g=>({key:g.post.key,health:g.p.health})),people:f.residents.people.map(r=>r.p.health),
        east:c.state.flags.ridgeEast,dog:c.state.flags.farofaFree,count:c.state.steps.rivalResidents??0};
    });
    const saved=checkpoint.campaign;
    assert.ok(await civilians.locator("#down").isHidden(),"Compound knockdown showed the hospital");
    assert.ok(restored.east&&restored.dog&&Math.hypot(restored.x-saved.lastPlace.x,restored.z-saved.lastPlace.z)<.5);
    assert.equal(restored.cash,checkpoint.cash);
    assert.deepEqual(restored.kit,checkpoint.kit);
    assert.equal(restored.left,report.beforeDown.left);
    assert.equal(restored.posts,report.beforeDown.posts);
    assert.equal(restored.count,saved.steps.rivalResidents??0);
    assert.deepEqual(restored.people,saved.rivalPeople.map(p=>p.health));
    assert.ok(restored.guards.every(g=>report.beforeDown.guards.some(r=>r.key===g.key&&r.health===g.health)));

    const failure=await civilians.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,rs=f.residents.people;
      const ally=rs.find(r=>r.p.id==="crew-boteco").p,frame=()=>new Promise(requestAnimationFrame);
      const until=t.clock+5,before=ally.health;
      while(ally.health===before&&t.clock<until){
        const at=ally.root.position;
        const near=[...f.nav.grid.around(at,3.5)].find(({i,r})=>{
          const q=f.nav.grid.spot(i),eye={...q,y:c.ground(q.x,q.z)+1.65};
          return r>=1.5&&f.nav.sees(eye,{x:at.x,y:at.y+.75,z:at.z});
        });
        if(!near){await frame();continue;}
        const q=f.nav.grid.spot(near.i);
        __controller.carryPassenger({...q,y:c.ground(q.x,q.z)},0);
        await frame();
        for(const y of [.7,1.14,.45,1.45,.92]){
          const target=at.clone();target.y+=y;
          const eye=__camera.position,d=target.clone().sub(eye).normalize(),hit=__injuries.trace(eye,d,8);
          if(hit?.person!==ally||hit.scale>=2.9)continue;
          __gun.shoot(target);
          if(ally.health<before)break;
        }
      }
      const wound={health:ally.health,before,count:c.state.steps.rivalResidents??0,stars:__heat.stars};
      const killed=[];
      const people=[ally,...rs.filter(r=>r.p.id.startsWith("bikini-")).map(r=>r.p),rs[15].p];
      for(const p of people){
        const at=p.root.position.clone().add({x:0,y:1,z:0});
        const kill=()=>__injuries.hit(p,at,{x:1,y:0,z:0},200);
        __campaign.castHit(p,at,kill());__campaign.castHit(p,at,kill());
        killed.push([p.id,c.state.steps.rivalResidents]);
      }
      return {wound,killed,left:t.left,foot:c.state.rivalRecovery.foot};
    });
    console.log("resident kill count",failure.wound,failure.killed);
    assert.ok(failure.wound.health>0&&failure.wound.health<failure.wound.before);
    assert.equal(failure.wound.count,0);
    assert.equal(failure.wound.stars,0);
    assert.deepEqual(failure.killed.map(([,count])=>count),[1,2,3,4,5]);
    await civilians.getByRole("dialog",{name:"Aurélio calls it off"}).waitFor();
    await civilians.keyboard.press("Space");
    await civilians.waitForFunction(()=>__campaign.ctx.state.flags.rivalClimbing);
    const restarted=await civilians.evaluate(()=>{
      const c=__campaign.ctx,s=c.state;
      return {x:c.player.x,z:c.player.z,left:s.steps.rivalCorujas,count:s.steps.rivalResidents,east:s.flags.ridgeEast,
        dog:s.flags.farofaFree,people:s.rivalPeople,kit:__gun.kit(),cash:c.cash()};
    });
    const foot=failure.foot;
    assert.ok(Math.hypot(restarted.x-foot.campaign.lastPlace.x,restarted.z-foot.campaign.lastPlace.z)<.5);
    assert.equal(restarted.left,failure.left);
    assert.equal(restarted.count,0);
    assert.ok(!restarted.east&&!restarted.dog&&!restarted.people);
    assert.deepEqual(restarted.kit,foot.kit);
    assert.equal(restarted.cash,foot.cash);
    await civilians.getByText("Residents killed 0 / 5",{exact:false}).waitFor();
  }finally{await civilians.close();}

  const assisted=await boot();
  try{
    await openWicket(assisted);
    await assisted.evaluate(()=>{
      const c=__campaign.ctx,f=__rivalFight;
      c.travel(f.kennel);__campaign.objective().use(c);c.travel(f.yard);
    });
    for(let i=0;i<20&&await assisted.evaluate(()=>__rivalFight.fight.left);i++){
      await assisted.keyboard.press("Space");
      await assisted.waitForTimeout(140);
    }
    await assisted.getByText("Corujas · 0 left",{exact:true}).waitFor();
    const skips=await assisted.evaluate(async ()=>{
      const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
      return {left:__rivalFight.fight.left,reserve:__rivalFight.fight.reserve,alive:__rivalFight.fight.live.size,key:__campaign.ctx.state.flags.tomeKey,
        starts:["rival:boss","rival:annex","rival:face","rival:decision","ending:chair"].map(id=>[id,qaCheckpoint(id).campaign.steps.rivalCorujas])};
    });
    console.log("Space and QA starts",skips);
    gate(skips.left===0&&skips.reserve===0&&skips.alive===0&&skips.key&&skips.starts.every(([,left])=>left===0),"Space or a post-yard QA start left Corujas in the ledger");
  }finally{await assisted.close();}

  assert.deepEqual([...errors,...failures],[]);
  console.log("rival fight check ok");
}finally{await browser.close();}
