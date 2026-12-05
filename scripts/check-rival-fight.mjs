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
          for(const g of window.__guards)if(g.p.health>0){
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
      gate(report.rate>=.9,name+" pursuit below 90%");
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
      const seen=new Set(),sides=new Set(),entry=new Map(),samples=[],arrived=[],met=[];
      let first,quiet=since,lull=0,second=-1,peak=0,lastGrid=f.nav.version;
      const frame=()=>new Promise(requestAnimationFrame);
      const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?"keydown":"keyup",{code,bubbles:true,cancelable:true}));
      function sample(){
        const end=t.clock-since,active=[...t.live].filter(([g])=>g.p.health>0),at=c.player;
        const eye={x:at.x,y:c.ground(at.x,at.z)+1.25,z:at.z};
        if(active.some(([g])=>gap(g.p.root.position,at)<=35))quiet=t.clock;
        else if(t.left)lull=Math.max(lull,t.clock-quiet);
        for(const [g,data] of active){
          if(data.side){sides.add(data.side);entry.set(g,data.ahead);}
          if(gap(g.p.root.position,at)<=35&&!seen.has(g)&&!f.nav.hidden(eye,g.p.root.position)){
            seen.add(g);first??=end;
            met[Math.floor(end/60)]=(met[Math.floor(end/60)]??0)+1;
          }
        }
        peak=Math.max(peak,active.length);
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
      return {first,lull,peak,met,sides:[...sides],ahead:[...entry.values()].filter(Boolean).length,
        behind:[...entry.values()].filter(v=>!v).length,arrived,samples};
    },arrival.since);
    const {samples,...summary}=report;
    console.log("pacing",summary);console.table(samples);
    gate(report.first<=15,"No Coruja in sight within 15 s of opening the wicket");
    gate(report.met[0]>=8,"Met fewer than 8 Corujas in the first minute");
    gate(report.lull<=8,"Lull exceeded 8 s");
    gate(report.peak<=18&&samples.every(s=>s.left===s.bodies+s.reserve),"Live cap or ledger mismatch");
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
    gate(seconds!==null&&seconds>=8&&seconds<=14,"Passive yard time-to-down outside 8–14 s");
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
        recovery:{stage:c.state.rivalRecovery.stage,left:c.state.rivalRecovery.left}};
    });
    console.log("supply and completion",report);
    gate(report.bodies===70&&report.left===0&&report.reserve===0&&report.key,"Fight did not finish after all 70");
    gate(report.picked>=68&&report.spent===280&&report.min>0,"Carbine drops did not keep the test supplied");
    gate(report.sides.length>=3,"Relief came from fewer than three sides");
    gate(report.maxAim===3,"Expected exactly three simultaneous aim tokens at peak");
    gate(report.recovery.stage===3&&report.recovery.left===35,"Halfway recovery did not save 35 Corujas left");
  }finally{await supply.close();}

  const civilians=await boot();
  try{
    await civilians.waitForFunction(()=>__rivalFight.residents.ready);
    const report=await civilians.evaluate(async ()=>{
      const c=__campaign.ctx,f=__rivalFight,t=f.fight,rs=f.residents.people;
      const frame=()=>new Promise(requestAnimationFrame);
      const initial={count:rs.length,allies:rs.filter(r=>r.p.id.startsWith("crew-")).length,pool:rs.filter(r=>r.p.id.startsWith("bikini-")).length,
        recovery:{stage:c.state.rivalRecovery.stage,left:c.state.rivalRecovery.left,people:c.state.rivalRecovery.people.length},
        posts:Math.min(...rs.flatMap(r=>[...t.live.keys()].map(g=>Math.hypot(r.home.x-g.post.x,r.home.z-g.post.z)))),
        armed:rs.filter(r=>r.p.gesture?.startsWith("rifle")).length};
      c.travel(f.eastGate,-Math.PI/2);__campaign.objective().use(c);
      c.travel(f.kennel,-Math.PI/2);__campaign.objective().use(c);
      await frame();
      const checkpoint=structuredClone(c.state.rivalRecovery);
      c.travel(f.yard);
      const incoming=c.incoming,endpoints=[];
      c.incoming=(from,to)=>{
        endpoints.push(Math.hypot(to.x-c.player.x,to.z-c.player.z));
        incoming(from,to);
      };
      const until=t.clock+12;
      while(endpoints.length<6&&t.clock<until)await frame();
      const bystander=rs[0].p,health=bystander.health,at=bystander.root.position.clone();at.y+=.9;
      incoming({x:at.x+2,y:at.y,z:at.z},at);
      const enemyImpact={before:health,after:bystander.health,count:c.state.steps.rivalResidents??0};
      c.incoming=incoming;
      const fleeing=rs.filter(r=>r.sheltered||r.p.pose==="sprint").length;
      const lights=__scene.getObjectByName("Alto da Coruja").children.filter(o=>o.isPointLight&&o.visible).length;
      const markers=[...t.live.keys()].filter(g=>g.p.root.getObjectByName("raid-marker")?.visible).length;
      const g=[...t.live.keys()].find(g=>!g.post.height);
      g.p.health=0;
      await frame();await frame();
      const beforeFail=t.left;
      async function shoot(r,repeat=false){
        const limit=t.clock+4;
        while(t.clock<limit&&!c.state.flags.rivalAssaultFailed){
          const p=r.p,grid=f.nav.grid,at=p.root.position;
          const near=[...grid.around(at,3.5)].find(({i,r})=>{
            if(r<1.5)return false;
            const q=grid.spot(i),eye={...q,y:c.ground(q.x,q.z)+1.65};
            return f.nav.sees(eye,{x:at.x,y:at.y+.75,z:at.z});
          });
          if(!near)return false;
          const q=grid.spot(near.i);
          __controller.carryPassenger({...q,y:c.ground(q.x,q.z)},0);
          await frame();
          const eye=__camera.position,root=p.root.position;
          for(const y of [.7,1.14,.45,1.45,.92]){
            const target=root.clone();target.y+=y;
            const d=target.clone().sub(eye).normalize(),hit=__injuries.trace(eye,d,8);
            if(hit?.person!==p||hit.scale>=2.9)continue;
            const before=p.health;
            __gun.shoot(target);
            if(p.health<before)return true;
            if(repeat&&p.health<=0)return false;
          }
          await frame();
        }
        return false;
      }
      const first=rs.find(r=>r.p.id==="crew-boteco");
      if(!await shoot(first))throw Error("Could not land the first scripted resident hit");
      const firstCount=c.state.steps.rivalResidents,caption=document.querySelector("#subtitles").textContent;
      const duplicate=await shoot(first,true),afterDuplicate=c.state.steps.rivalResidents;
      const hits=[];
      for(const resident of [...rs.filter(r=>r.p.id.startsWith("bikini-")),...rs]){
        if(resident===first||!resident.p.health||(c.state.steps.rivalResidentHits&(1<<resident.id)))continue;
        if(await shoot(resident))hits.push(resident.p.id);
        if(c.state.flags.rivalAssaultFailed)break;
      }
      return {initial,endpoints,enemyImpact,fleeing,lights,markers,checkpoint,beforeFail,firstCount,caption,duplicate,afterDuplicate,hits,
        count:c.state.steps.rivalResidents,failed:!!c.state.flags.rivalAssaultFailed};
    });
    const {checkpoint,...detail}=report;
    console.log("residents",detail);
    gate(report.initial.count===19&&report.initial.allies===3&&report.initial.pool===3&&report.initial.armed===0&&report.initial.posts>=4,"Resident roster, spacing or gear mismatch");
    gate(report.initial.recovery.stage===1&&report.initial.recovery.left===70&&report.initial.recovery.people===19,"The arrival recovery was incomplete");
    gate(report.lights>0&&report.markers===0&&report.fleeing>0,"Expected lights and civilian flight without floating markers");
    gate(report.endpoints.length>=6&&report.endpoints.every(d=>d<.02||Math.abs(d-3.5)<.02),"A Coruja aimed at a target other than Léo or his miss offset");
    gate(report.enemyImpact.before===report.enemyImpact.after&&report.enemyImpact.count===0,"An incoming round affected a civilian");
    gate(report.firstCount===1&&report.caption.includes("That was a neighbour, Léo! Corujas only!"),"Missing first-hit count or Aurélio caption");
    gate(report.duplicate&&report.afterDuplicate===1,"A repeat hit on the same resident counted twice");
    gate(report.hits.length===2&&report.count===3&&report.failed,"Three distinct hits did not fail the mission");
    await civilians.getByRole("dialog",{name:"ASSAULT FAILED · Too many residents hit"}).waitFor({timeout:7000});
    await civilians.waitForFunction(()=>__rivalFight?.residents.ready&&!__campaign.ctx.state.flags.rivalAssaultFailed);
    const restarted=await civilians.evaluate(()=>{
      const c=__campaign.ctx,f=__rivalFight;
      return {at:{x:c.player.x,z:c.player.z},left:f.fight.left,hits:c.state.steps.rivalResidents,mask:c.state.steps.rivalResidentHits,
        injured:f.residents.people.filter(r=>r.p.health<100).length,stage:c.state.rivalRecovery.stage,
        east:c.state.flags.ridgeEast,dog:c.state.flags.farofaFree,kit:__gun.kit()};
    });
    console.log("recovery",restarted);
    gate(checkpoint.stage===2&&report.beforeFail<checkpoint.left&&restarted.left===checkpoint.left&&restarted.hits===0&&restarted.mask===0&&restarted.injured===0&&
      restarted.stage===2&&restarted.east&&restarted.dog&&Math.hypot(restarted.at.x-checkpoint.at.x,restarted.at.z-checkpoint.at.z)<.5&&
      JSON.stringify(restarted.kit)===JSON.stringify(checkpoint.kit),"The wicket-and-Farofa recovery differed from its checkpoint");
    await civilians.evaluate(()=>__campaign.ctx.travel(__rivalFight.yard));
    for(let i=0;i<20&&await civilians.evaluate(()=>__rivalFight.fight.left);i++){
      await civilians.keyboard.press("Space");
      await civilians.waitForTimeout(140);
    }
    const skips=await civilians.evaluate(async ()=>{
      const {qaCheckpoint}=await import("/src/campaign/qa-checkpoints.ts");
      return {left:__rivalFight.fight.left,reserve:__rivalFight.fight.reserve,alive:__rivalFight.fight.live.size,key:__campaign.ctx.state.flags.tomeKey,
        starts:["rival:boss","rival:annex","rival:face","rival:decision","ending:chair"].map(id=>[id,qaCheckpoint(id).campaign.steps.rivalCorujas])};
    });
    console.log("Space and QA starts",skips);
    gate(skips.left===0&&skips.reserve===0&&skips.alive===0&&skips.key&&skips.starts.every(([,left])=>left===0),"Space or a post-yard QA start left Corujas in the ledger");
  }finally{await civilians.close();}

  assert.deepEqual([...errors,...failures],[]);
  console.log("rival fight check ok");
}finally{await browser.close();}
