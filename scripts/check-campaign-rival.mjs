// make check-rival-scenes PORT=4507. QA codes enter each chapter in an isolated tab save.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "@playwright/test";

const whole=process.argv.includes("--whole-route");
const [base="http://127.0.0.1:4507",out="artifacts/rival-check/after"]=process.argv.slice(2).filter(a=>!a.startsWith("--"));
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
async function run(){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  await page.routeWebSocket(url=>url.host===new URL(base).host,()=>{});
  const url=new URL(base);url.searchParams.set("profile","1");if(process.argv.includes("--gl"))url.searchParams.set("renderer","webgl2");await page.goto(url.href);await play();
  async function code(name,step){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(name);
    await applyInPlace(page,()=>field.press("Enter"));
    await page.waitForFunction(n=>window.__campaign?.ctx.state.steps.rival===n,step);
    await page.locator("#view").focus();
    console.log(name,"step",step);
  }
  async function still(name){
    if(/-inside$/.test(name))console.log(name,await page.evaluate(()=>JSON.parse(document.querySelector("#view").dataset.profile).draws),"draws");
    await page.screenshot({path:join(out,name+".jpg"),type:"jpeg",quality:86});
  }
  async function arrive(dx=0,dz=0,yaw=Math.PI){
    await page.evaluate(([dx,dz,yaw])=>{
      const m=window.__campaign,o=m.objective().at;m.ctx.travel({...o,x:o.x+dx,z:o.z+dz},yaw);
    },[dx,dz,yaw]);await page.waitForTimeout(500);
  }
  async function walk(key,axis,target,increasing){
    try{
      for(let i=0;i<110;i++){
        await page.keyboard.down(key); // a focus change while the QA dialog closes can clear held keys
        const value=await page.evaluate(axis=>window.__controller.state[axis],axis);
        if(increasing?value>=target:value<=target)return;
        await page.waitForTimeout(100);
      }
      const at=await page.evaluate(()=>window.__controller.state);
      throw new Error("Walk "+key+" stopped before "+axis+"="+target+" at "+JSON.stringify(at));
    }finally{await page.keyboard.up(key);}
  }
  async function clearDialogue(){
    for(let n=0;n<24&&await page.evaluate(()=>window.__campaign.talking);n++){
      await page.evaluate(()=>window.__campaign.skipLine(true));await page.waitForTimeout(130);
    }
  }
  async function stand(frame,x,z,lookX=x,lookZ=z-1){
    await page.evaluate(async([frame,x,z,lookX,lookZ])=>{
      const sites=await import("/src/world/copa-workplaces.ts"),site=sites[frame],mark=(x,z)=>sites.workplaceMark(site,x,z,frame);
      const p=mark(x,z),to=mark(lookX,lookZ);
      window.__campaign.ctx.travel(p,Math.atan2(to.x-p.x,p.z-to.z));
    },[frame,x,z,lookX,lookZ]);await page.waitForTimeout(600);
  }
  async function cross(frame,key,axis,target,sign){
    const site=await page.evaluate(async frame=>(await import("/src/world/copa-workplaces.ts"))[frame],frame);
    await page.keyboard.down(key);
    try{
      await page.waitForFunction(([site,axis,target,sign])=>{
        const p=window.__campaign.ctx.player;
        const dx=p.x-site.x,dz=p.z-site.z,c=Math.cos(site.yaw),s=Math.sin(site.yaw);
        return (axis==="x"?dx*c-dz*s:dx*s+dz*c)*sign>=target*sign;
      },[site,axis,target,sign],{timeout:20000,polling:50});
    }finally{await page.keyboard.up(key);}
  }
  async function see(role){
    await page.waitForFunction(role=>[...window.__castPeople].some(p=>p.root.userData.role===role&&p.actor?.root.visible),role);
  }
  async function enterWorkroom(frame,door,front,role,prefix){
    await stand(frame,door+(prefix==="courier"?1:2.65),front+2,door,0);await see(role);await still(prefix+"-street");
    await stand(frame,door,front);
    const inside=frame==="sabiaSite"?4.5:frame==="beteSite"?3.5:1.4;
    await cross(frame,"KeyW","z",inside,-1);await still(prefix+"-inside");
    if(inside>1.4){await cross(frame,"KeyW","z",1.4,-1);await still(prefix+"-bench");}
    assert.ok(await page.evaluate(()=>{const p=window.__campaign.ctx.player;return window.__venues.rooms.inside(p.x,p.z);}));
  }
  async function use(){
    await page.waitForFunction(()=>!window.__campaign.ctx.scenePending);
    const label=await page.evaluate(()=>window.__campaign.objective().label);
    await page.keyboard.press("f");await page.waitForTimeout(150);
    const button=page.locator("dialog[open]").getByRole("button",{name:label,exact:true});
    if(await button.count())await button.click();
    console.log(label);
  }
  async function dialogue(prefix,lines){
    for(let i=0;i<lines.length;i++){
      await page.waitForFunction(line=>document.querySelector("#subtitles").textContent.includes(line)&&
        document.querySelector("#hud[data-cinematic]")&&document.querySelector("#shot-loading").hidden,lines[i]);
      await still(prefix+"-"+(i+1));
      await page.evaluate(()=>window.__campaign.skipLine(false));
    }
    await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));
  }
  if(process.argv.includes("--offline-errands")){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:180000});
    await code("gang1",0);
    await page.keyboard.press("m");await page.locator("#saves-tab").click();await page.locator("#load-game").click();
    await page.locator("details.test-starts summary").click();
    await page.getByRole("button",{name:"Rival · Bete’s print shop on Aires Saldanha",exact:true}).click();
    await page.waitForFunction(()=>window.__campaign.ctx.state.steps.rival===4);
    await arrive(0,0,-1.3354);await see("bete");
    await page.waitForFunction(()=>{const c=window.__campaign,p=c.ctx.state.lastPlace,at=c.objective().at;return Math.hypot(p.x-at.x,p.z-at.z)<.8;});
    await page.context().setOffline(true);await page.reload();await play();await see("bete");
    assert.ok(await page.evaluate(()=>{const c=window.__campaign,p=c.ctx.player;
      return !navigator.onLine&&c.ctx.state.steps.rival===4&&window.__venues.rooms.inside(p.x,p.z);}));
    await still("offline-printer");await use();await page.getByRole("button",{name:"Stamp the ochre 13",exact:true}).click();
    await page.waitForFunction(()=>window.__campaign.ctx.state.steps.rival===5&&window.__campaign.ctx.cash()===5040);
    assert.deepEqual(errors,[]);console.log("Disconnected static build resumed inside Bete’s, loaded Bete and paid the raffle errand · 0 page errors");return;
  }
  if(process.argv.includes("--offline-ledger")){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await code("gang1",0);await code("gang3",7);await arrive();
    await page.waitForFunction(()=>{const m=window.__campaign,p=m.objective().at,s=m.ctx.state.lastPlace;return Math.hypot(s.x-p.x,s.z-p.z)<1;});
    await page.context().setOffline(true);await page.reload();await play();
    await page.waitForFunction(()=>window.__campaign?.ctx.state.steps.rival===7);
    await use();await dialogue("offline-ledger",["Blue cover","six chairs","signed","never tips","out first","eight on"]);
    assert.ok(await page.evaluate(()=>!navigator.onLine&&window.__campaign.ctx.state.clues.includes("C8")));
    assert.deepEqual(errors,[]);console.log("Installed build reloaded at the desk and awarded C8 offline · 0 page errors");
    return;
  }
  if(process.argv.includes("--site")){
    await code("gang1",0);
    await arrive(-11,-14.9,2.48);await still("bar-frontage");
    const renderer=await page.locator("#view").getAttribute("data-renderer");
    assert.equal(renderer,process.argv.includes("--gl")?"WebGL 2":"WebGPU");
    const invalid=[];
    for(const id of ["rival","rival:envelope","rival:radio","rival:return","rival:tickets","rival:suv","rival:rescue","rival:ledger","rival:vans","assault","rival:kennel","rival:yard","rival:boss","rival:annex","rival:face","rival:decision"]){
      await page.evaluate(async id=>{
        const module=performance.getEntriesByType("resource").find(e=>new URL(e.name).pathname==="/src/client/qa-console.ts");
        (await import(module.name)).startAt(id);
      },id);
      await page.waitForTimeout(250);
      const sample=await page.evaluate(()=>{
        const c=window.__campaign.ctx,p=c.player,b=window.__fleet.bike;
        const blocked=(at,r)=>window.__carBlocked(at.x,at.z,r,c.ground(at.x,at.z)+.85);
        return {blocked:blocked(p,.28),bikeBlocked:blocked(b,.28),distance:Math.hypot(p.x-b.x,p.z-b.z),x:p.x,z:p.z,bx:b.x,bz:b.z};
      });
      console.log(id,"bike",sample.distance.toFixed(1)+" m away",sample.blocked||sample.bikeBlocked?JSON.stringify(sample):"both clear");
      if(sample.blocked||sample.bikeBlocked||sample.distance>100||sample.distance<(id==="rival:return"?1.5:2.5))invalid.push(id);
      if(id==="rival:suv"){await arrive(15.12,-88.73,-Math.PI+.31);await still("tunnel-street");}
      if(id==="rival:radio"){
        await code("ultra fast travel",2);
        await page.waitForFunction(()=>document.getElementById("hint").textContent.includes("Skip travel"));
        await page.keyboard.press("Space");
        await page.waitForFunction(()=>{const m=window.__campaign,p=m.ctx.player,at=m.objective().at;
          return Math.hypot(p.x-at.x,p.z-at.z)<.8&&Math.cos(p.heading-at.arrivalHeading)>.999&&window.__venues.rooms.inside(p.x,p.z);});
      }
    }
    assert.deepEqual(invalid,[],"walkable checkpoint and clear parked bike");
    await code("gang3",7);
    const returned=await page.evaluate(async()=>{
      const {aurelioBar,barParking}=await import("/src/campaign/rival-places.ts");
      const m=window.__campaign,ok=m.fastTravel(aurelioBar),b=window.__fleet.bike;
      return ok&&Math.hypot(b.x-barParking.x,b.z-barParking.z)<.01;
    });
    assert.ok(returned,"map return parks at Rua Jupira");
    await code("ultra fast travel",7);
    await page.waitForFunction(()=>document.getElementById("hint").textContent.includes("Skip travel"));
    await page.keyboard.press("Space");
    await page.waitForFunction(()=>{const m=window.__campaign,d=m.objective().at;return Math.hypot(m.ctx.player.x-d.x,m.ctx.player.z-d.z)<1;});
    assert.ok(await page.evaluate(()=>{const m=window.__campaign,b=window.__fleet.bike;return Math.hypot(b.x-m.ctx.player.x,b.z-m.ctx.player.z)>8;}));
    await page.evaluate(()=>{window.__campaign.ctx.state.minutes=17*60;});
    await arrive(5,-10);await still("night-lane");
    await arrive(0,-.5);await still("night-office");
    console.log("Checkpoint feet and motorcycle clearance, map return, Space arrival and night rooms passed",await page.locator("#view").getAttribute("data-renderer"));
    assert.deepEqual(errors,[]);return;
  }
  await code("gang1",0);
  await arrive(-11,-14.9,2.48);await still("bar-frontage");
  await arrive(0,-9);await still("bar-street");
  await walk("KeyW","z",await page.evaluate(()=>window.__campaign.objective().at.z-.75),true);
  await still("bar-counter");
  console.log("Boteco",await page.evaluate(()=>{const v=document.querySelector("#view");return [v.dataset.renderer,JSON.parse(v.dataset.profile).draws+" draws"];}));
  await use();
  await dialogue("meeting",["Pull up","Tomé took","See the gap","What happened","receipt","kitchen open"]);
  await page.keyboard.press("q");
  await stand("lidoSite",8,18,1,3);await see("luz");await still("kitchen-street");
  await stand("lidoSite",1.05,13.4);await cross("lidoSite","KeyW","z",4.8,-1);await still("kitchen-room");
  await cross("lidoSite","KeyW","z",.25,-1);await cross("lidoSite","KeyD","x",6.2,1);
  await cross("lidoSite","KeyW","z",-2.95,-1);await still("kitchen-inside");await use();
  assert.ok(await page.evaluate(()=>window.__campaign.ctx.state.flags.luzEnvelope));
  await enterWorkroom("lunchKiosk",.65,6,"courier","courier");
  await stand("lunchKiosk",.69,.82,1.67,-.45);await still("courier-handoff");await use();await clearDialogue();
  async function pick(label){await page.getByRole("button",{name:label,exact:true}).click();}
  await enterWorkroom("sabiaSite",0,13,"sabia","radio");await use();await pick("Tune to 108");
  await use();await pick("Tune to 92");await clearDialogue();
  // The return needs wheels. Park at the kerb that QA and Space use, then mount with the normal control.
  await page.evaluate(async()=>{const {lidoKerb}=await import("/src/world/copa-workplaces.ts");
    window.__campaign.ctx.travel({...lidoKerb,x:lidoKerb.x+1.7},-.43,{...lidoKerb,yaw:-2});});
  await page.waitForTimeout(450);await use();
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.rival),3);
  await page.keyboard.press("e");await page.waitForFunction(()=>window.__controller.state.mode==="drive");
  await still("radio-delivery");await use();await clearDialogue();
  await enterWorkroom("beteSite",-3,12,"bete","printer");await use();await pick("Stamp the blue 31");
  await use();await pick("Stamp the ochre 13");
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),5040);await clearDialogue();
  await code("gang2",5);
  await arrive(15.12,-88.73,-Math.PI+.31);await still("tunnel-street");
  await arrive(.65,-6.8,3.04);await still("stalled-suv");await arrive(-.43,-.23,-2.79);await use();
  await page.waitForFunction(()=>[...window.__guards].filter(g=>g.post.key.startsWith("ambush")).length===2);
  await page.evaluate(()=>{
    const gun=window.__gun;gun.equip(gun.weapons().findIndex(w=>w.id==="pistol"));
    window.riderSample={shots:0,poses:new Set(),moved:new Map()};
    const c=window.__campaign.ctx,previous=c.incoming;
    c.incoming=(...args)=>{window.riderSample.shots++;previous?.(...args);};
  });
  const stats=()=>page.evaluate(()=>{
    const s=window.riderSample;
    for(const {p,post} of window.__guards)if(post.key.startsWith("ambush")){
      s.poses.add(p.pose);s.moved.set(post.key,Math.max(s.moved.get(post.key)??0,Math.hypot(p.root.position.x-post.x,p.root.position.z-post.z)));
    }
    return {shots:s.shots,poses:[...s.poses],moved:[...s.moved.values()]};
  });
  let report;
  for(let i=0;i<120;i++){
    report=await stats();
    if(report.moved.length===2&&report.shots>=2&&report.poses.includes("duck")&&report.moved.every(d=>d>1))break;
    await page.waitForTimeout(150);
  }
  console.log("Riders",report);
  assert.ok(report.moved.length===2&&report.shots>=2&&report.poses.includes("duck")&&report.moved.every(d=>d>1));
  await still("fight");
  for(const key of ["ambush-left","ambush-right"]){
    const fired=await page.evaluate(async key=>{
      const {p}=Array.from(window.__guards).find(g=>g.post.key===key);
      const gun=window.__gun;let hits=0;
      for(let attempt=0;p.health>0&&attempt<90;attempt++){
        const a=p.root.position;
        await new Promise(r=>setTimeout(r,100));
        const bone=p.actor?.bone("head");
        if(!bone)continue;
        if(["aim","fire"].includes(p.pose)){
          const hp=p.health;gun.shoot(bone.getWorldPosition(a.clone()));if(p.health<hp)hits++;
        }
      }
      return {hits,hp:p.health};
    },key);
    assert.ok(fired.hits>0&&fired.hp===0,key+" "+JSON.stringify(fired));
    await page.waitForFunction(k=>window.__campaign.ctx.state.steps[k]===0,key);
  }
  const drops=await page.evaluate(()=>window.__weaponDrops.count);assert.equal(drops,2);
  await still("drops");
  await page.evaluate(()=>{const {p}=[...window.__guards].find(g=>g.post.key==="ambush-right");window.__campaign.ctx.travel({...p.root.position,name:"Dropped carbine"},0);});
  await page.waitForFunction(()=>window.__gun.owns("carbine")&&window.__weaponDrops.count===1);
  await arrive(-.4,.3,Math.PI/2);await use();
  await dialogue("rescue",["Give me your hand","You came back","blue book"]);
  console.log("Two carbines dropped, one collected. Rescue reached step",await page.evaluate(()=>window.__campaign.ctx.state.steps.rival));
  await code("gang3",7);
  const desk=await page.evaluate(()=>window.__campaign.objective().at);
  // Walk through the front door and the office opening, then reload the checkpoint at the desk.
  await arrive(5,-10);await page.bringToFront();await page.locator("#view").focus();
  await walk("KeyW","z",desk.z-1.3,true);
  await walk("KeyD","x",desk.x+.2,false);
  await walk("KeyW","z",desk.z-.22,true);await still("back-office");
  await page.waitForFunction(()=>{const m=window.__campaign,at=m.ctx.state.lastPlace,p=m.objective().at;return Math.hypot(at.x-p.x,at.z-p.z)<.8;});
  await page.reload();await play();
  await page.waitForFunction(()=>window.__campaign?.ctx.state.steps.rival===7);
  assert.ok(await page.evaluate(()=>{const m=window.__campaign,p=m.ctx.player,o=m.objective().at;return Math.hypot(p.x-o.x,p.z-o.z)<1;}));
  await use();
  await dialogue("ledger",["Blue cover","six chairs","signed","never tips","out first","eight on"]);
  await page.waitForFunction(()=>document.querySelector("#subtitles").textContent.includes("bar’s tab"));
  await clearDialogue();
  assert.ok(await page.evaluate(()=>window.__campaign.ctx.state.clues.includes("C8")));
  const choice=page.locator(".campaign-phone[open]").filter({has:page.getByRole("heading",{name:"Choose how to reach Tomé"})});
  await choice.waitFor();
  assert.match(await choice.textContent(),/Race prizes are marked on the map/);
  assert.deepEqual(await page.evaluate(()=>{
    const {data}=JSON.parse(localStorage.getItem("rio-test-checkpoints"))[0];
    return [data.cash,data.campaign.track,data.campaign.steps.rival,data.campaign.flags.legitLedgerChosen];
  }),[5040,"rival",8,undefined],"Autosave follows the ledger scene and precedes the choice");
  await choice.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true}).click();
  await page.waitForFunction(()=>window.__campaign.ctx.state.track==="money");
  await clearDialogue();
  assert.equal(await page.evaluate(()=>__campaign.objective()),undefined,"Independent earnings has no mandatory destination");
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),5040);
  assert.ok(await page.evaluate(()=>{
    const option=window.__campaign.phoneActions().find(a=>a.label==="Choose how to reach Tomé");
    if(!option)return false;
    option.pick();
    return true;
  }),"The phone can reopen the choice while raising the ransom independently");
  await choice.getByRole("button",{name:"Take the vans and go in",exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__campaign.ctx.state.steps.rival),8);
  await code("gang2",5);await use();
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.rival===6);
  await page.evaluate(()=>{const s=window.__campaign.ctx.state;s.minutes=s.steps.rescueUntil+1;});
  await page.waitForFunction(()=>window.__campaign.ctx.state.flags.rivalClosed&&!window.__campaign.ctx.state.track);
  await clearDialogue();
  assert.ok(await page.evaluate(()=>{
    const m=window.__campaign;
    m.leadChoices().find(item=>item.track==="money").pick();
    m.ctx.earn(100000);
    return m.objective()?.label.includes("Call Tomé")&&!m.phoneActions().some(item=>item.label==="Choose how to reach Tomé");
  }),"An expired rescue still permits the ransom and keeps Aurélio’s raid closed");
  await code("gang4",8);await stand("beteSite",9.5,15,1.2,1);await page.waitForFunction(()=>[...window.__castPeople].filter(p=>p.kind==="rival ally"&&p.actor?.root.visible).length>=5);await still("vans-street");await stand("beteSite",2.3,7);await cross("beteSite","KeyW","z",3.7,-1);await stand("beteSite",1.6,3.8,4.1,1.5);await still("vans-inside");await use();
  await pick("Start the raid");
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.rival===9&&window.__campaign.ctx.state.flags.rivalClimbing);
  await still("morro-arrival");
  if(whole){
    await clearDialogue();
    for(const stop of [1,2,3]){
      assert.ok(await page.evaluate(()=>window.__campaign.assist()),"Advance one climb recovery point");
      await page.waitForFunction(i=>window.__campaign.ctx.state.steps.rivalClimbStop===i,stop);
    }
    await still("east-arrival");
    await arrive();await use();await page.waitForFunction(()=>window.__campaign.ctx.state.flags.ridgeEast);
    await arrive();await use();await page.waitForFunction(()=>window.__campaign.ctx.state.flags.farofaFree);
    await arrive();await still("courtyard");
    await page.waitForFunction(()=>[...window.__guards].some(g=>g.post.key==="ridge-yard"));
    await page.waitForFunction(()=>{
      const c=window.__campaign;
      if(c.ctx.scenePending){c.skipLine(false);return false;}
      if(c.objective()?.label.includes("out of the yard")){c.assist();return false;}
      return c.ctx.state.flags.tomeKey&&c.objective()?.label.includes("framed photo");
    },null,{polling:250});
    await arrive();await use();await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));
    // C6 is the optional safe code from the other lead. Exercise the safe with the same clue as the old route fixture.
    const safe=await page.evaluate(async()=>{
      const {vault}=await import("/src/campaign/coruja-set.ts"),c=window.__campaign.ctx;
      c.clue("C6","Safe combination");c.travel(vault);return c.cash();
    });
    await page.waitForTimeout(500);await page.keyboard.press("f");
    const safeButton=page.getByRole("button",{name:"Open the office safe",exact:true});
    if(await safeButton.count())await safeButton.click();
    await page.waitForFunction(()=>window.__campaign.ctx.state.flags.ridgeSafe);
    assert.equal(await page.evaluate(()=>window.__campaign.ctx.cash()),safe+240000);
    await arrive();await still("pool");
    const choice=page.getByRole("button",{name:/Shove Luana and fire/});
    const deadline=Date.now()+90000;
    while(!await choice.isVisible()){
      assert.ok(Date.now()<deadline,"the standoff reached Luana’s choice");
      await page.keyboard.press("Space");await page.waitForTimeout(200);
    }
    assert.equal(await page.evaluate(()=>[...window.__guards].filter(g=>g.post.boss).length),0);
    await choice.click();
    while(!await page.evaluate(()=>window.__campaign.ctx.state.ending)){
      assert.ok(Date.now()<deadline,"the chosen outcome completed");
      await page.keyboard.press("Space");await page.waitForTimeout(200);
    }
    await page.waitForFunction(()=>window.__campaign.ctx.state.ending==="rival-kill");
    console.log("East wicket, kennel, courtyard, Tomé’s key, staged pool exchange and the pool choice passed");
  }
  console.log("R$5,000 paid, C8 recorded, vans reached the foot of Babilônia, expired rescue closed the lead");
  assert.deepEqual(errors,[]);console.log("rival scenes passed · 0 page errors");
}
try{await run();}finally{await browser.close();}
