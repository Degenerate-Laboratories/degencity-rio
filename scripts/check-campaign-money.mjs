// make check-campaign-money PORT=4508 [OUT=artifacts/duda/after] [RENDERER=webgl2]
// Real Play, QA console, F interactions, campaign phone and police. Skip long road legs using campaign travel.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "@playwright/test";

const [base="http://127.0.0.1:4508",out="artifacts/duda/after",renderer]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(120000);
  await page.routeWebSocket(/ws:.*[?]token=/,()=>{});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const play=async()=>{await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();};
  async function code(value,reload=false){
    await page.keyboard.press("Slash");await page.keyboard.press("x");
    const field=page.getByRole("dialog",{name:"QA console"}).getByLabel("Test code");
    await field.fill(value);
    if(reload){await Promise.all([page.waitForEvent("domcontentloaded"),field.press("Enter")]);await play();}
    else await field.press("Enter");
    await page.waitForFunction(()=>window.__campaign?.objective());
  }
  const snapshot=()=>page.evaluate(()=>{const c=window.__campaign.ctx;
    return {cash:c.cash(),steps:c.state.steps,stars:c.stars(),ending:c.state.ending,clues:c.state.clues};
  });
  async function expectJob(fragment){
    await page.waitForFunction(t=>window.__campaign?.objective()?.label.includes(t),fragment,{timeout:10000});
  }
  const legitChoice=page.locator(".campaign-phone[open]").filter({has:page.getByRole("heading",{name:"Choose how to reach Tomé"})});
  const pay=legitChoice.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true});
  const vans=legitChoice.getByRole("button",{name:"Take the vans and go in",exact:true});
  // Approach with the player's actual street camera, a step back so the person/counter is visible.
  async function approach(dx=1,dz=2){
    await page.evaluate(([dx,dz])=>{
      const c=window.__campaign,at=c.objective().at;
      c.ctx.travel({...at,x:at.x+dx,z:at.z+dz},Math.atan2(-dx,dz));
    },[dx,dz]);
    await page.waitForTimeout(300);
  }
  async function use(){
    const label=await page.evaluate(()=>window.__campaign.objective().label);
    await page.keyboard.press("f");
    const menu=page.locator(".campaign-phone[open]");
    if(await menu.count())await menu.getByRole("button",{name:label,exact:true}).click();
  }
  const go=async(fragment)=>{await expectJob(fragment);await approach();await use();};
  const still=async(name)=>{
    await page.screenshot({path:out+"/"+name+".jpg",type:"jpeg",quality:84});
    console.log("still",name);
  };
  const paid=async(n)=>{
    const s=await snapshot();assert.equal(s.cash,40+n*25000);assert.equal(s.steps.runsDone,n);
    assert.equal(await page.locator('.campaign-call[data-phase="connected"] strong').textContent(),"Duda");
    console.log("paid",n,s.cash);
  };
  const url=new URL(base);if(renderer==="webgl2")url.searchParams.set("renderer","webgl2");
  await page.goto(url.href);await play();await code("pay1",true);
  const backend=await page.locator("#view").getAttribute("data-renderer");console.log("renderer",backend);
  if(renderer==="webgl2")assert.equal(backend,"WebGL 2");
  await approach(2,5);await page.waitForTimeout(900);await still("00-farol-counter");
  await go("Closing bell");await expectJob("Deliver the bells");
  assert.ok((await snapshot()).clues.includes("C10"));
  // Exercise the failed run, then retry from the Farol. The campaign clock is the only injected timeout.
  await page.evaluate(()=>{const s=window.__campaign.ctx.state;s.minutes=s.steps.bellCloses;});
  await expectJob("Closing bell");assert.equal((await snapshot()).cash,40);
  await go("Closing bell");
  await page.evaluate(()=>{const c=window.__campaign.ctx,b=window.__fleet.bike;
    c.travel({x:b.x+1,z:b.z,name:"Motorcycle"},b.yaw);
  });
  await page.keyboard.press("e");await page.waitForFunction(()=>window.__campaign.ctx.player.mode==="drive");
  await page.keyboard.down("w");await page.waitForFunction(()=>Math.abs(window.__campaign.ctx.player.speedKmh)>8,null,{timeout:15000});
  await still("01-bells-bike");await page.keyboard.up("w");await approach(1,4.8);await page.waitForTimeout(1100);await still("01-bolivar");await go("Deliver the bells");await paid(1);
  await go("Short count");await go("Count Beto");await expectJob("Catch Beto");
  await page.waitForFunction(()=>window.__campaign.ctx.state.steps.courierMetres>10);
  await still("02-beto-runs");
  const here=await snapshot();await page.evaluate(()=>window.__campaign.ctx.save());await page.reload();await play();
  assert.ok((await snapshot()).steps.courierMetres>=here.steps.courierMetres);
  // Move alongside him (F still requires a stopped, on-foot player within reach).
  await approach(-.6,-.9);await use();await go("Deliver all twelve");await paid(2);
  await go("Stage door");await expectJob("Pick up the drum case");await approach(-5.2,-3.5);
  await page.waitForTimeout(1300);await still("03-drum-pickup");await approach();await use();await expectJob("Lose the stars");
  await approach(1.35,3.5);await use();assert.equal((await snapshot()).cash,50040);
  await page.waitForTimeout(900);
  await still("03-stage-door-closed");
  // Cross town to break sight. The actual search timer must clear both stars before the door opens.
  await page.evaluate(()=>{const c=window.__campaign.ctx;c.travel({x:-1450,z:3430,name:"Oswaldo Seabra"},.5);window.__heat.hide();});
  await page.waitForFunction(()=>window.__campaign.ctx.stars()===0,null,{timeout:110000});
  await expectJob("Deliver the drum case");await approach();
  await page.context().setOffline(true);
  try{await use();await paid(3);}finally{await page.context().setOffline(false);}
  await go("Last takings");await expectJob("Collect the takings");await approach(-4.3,3.1);
  await page.waitForTimeout(900);await still("04-ticket-window");await approach();await use();
  const hunters=()=>page.evaluate(()=>[...window.__guards].filter(g=>g.post.hunt&&g.post.key.startsWith("duda-"))
    .map(g=>({key:g.post.key,x:g.p.root.position.x,z:g.p.root.position.z,health:g.p.health})));
  await page.waitForFunction(()=>[...window.__guards].filter(g=>g.post.key.startsWith("duda-")).length===2);
  // Face a collector with the game camera. Let the live AI actually pursue before resolving the fight.
  await page.evaluate(()=>{const c=window.__campaign.ctx,g=[...window.__guards].find(g=>g.post.key==="duda-window");
    const {x,z}=c.player;c.travel({x,z,name:"Ticket window"},Math.atan2(g.post.x-x,z-g.post.z));});
  const start=await hunters();
  await page.waitForFunction(old=>[...window.__guards].some(g=>old.some(p=>p.key===g.post.key&&Math.hypot(g.p.root.position.x-p.x,g.p.root.position.z-p.z)>.8)),start);
  await still("04-collectors");
  for(const {key} of start){
    let hit=false;
    for(const offset of [2.6,-2.6]){
      await page.evaluate(([key,dz])=>{
        const p=[...window.__guards].find(g=>g.post.key===key).p.root.position;
        window.__campaign.ctx.travel({x:p.x+.3,z:p.z+dz,name:"At the ticket window"},Math.atan2(-.3,dz));
      },[key,offset]);
      await page.waitForFunction(key=>[...window.__guards].some(g=>g.post.key===key&&g.p.actor?.root.visible),key);
      hit=await page.evaluate(key=>{
        const p=[...window.__guards].find(g=>g.post.key===key).p,head=p.actor.bone("head"),before=p.health;
        window.__gun.shoot(head.getWorldPosition(head.position.clone()));
        return p.health<before;
      },key);
      if(hit)break;
    }
    assert.ok(hit,"The drawer sidearm hit "+key);
    // Finish the encounter with the game's injury system, as in the rival-route check.
    await page.evaluate(key=>{
      const p=[...window.__guards].find(g=>g.post.key===key).p;
      if(p.health>0)window.__injuries.hit(p,p.root.position,{x:0,y:0,z:1},180);
    },key);
  }
  await expectJob("Return the till");assert.ok(await page.evaluate(()=>window.__weaponDrops.count>=1));
  await go("Return the till");await paid(4);
  await legitChoice.waitFor();
  assert.match(await legitChoice.textContent(),/Fetch.*Luana stays.*spare or kill/);
  assert.deepEqual(await page.evaluate(()=>{
    const {data}=JSON.parse(localStorage.getItem("rio-test-saves"))[0];
    return [data.cash,data.campaign.track,data.campaign.flags.legitCashChosen,data.campaign.flags.paymentMeeting];
  }),[100040,"money",undefined,undefined],"Autosave precedes the funded choice");
  await page.reload();await play();
  await vans.click();
  await expectJob("Arm up at Valmir’s van");
  assert.deepEqual(await page.evaluate(()=>{
    const {ctx}=window.__campaign;
    return [ctx.cash(),ctx.state.track,ctx.state.steps.rival,ctx.state.clues.includes("C8"),!!ctx.state.flags.ridgeCommitted];
  }),[100040,"rival",8,false,false],"Funded Duda work leads straight to the vans without paying the ransom or granting C8");
  // pay2 is still the fourth job. Take the getaway this time, with its save restored in the middle.
  await code("pay2");assert.equal((await snapshot()).cash,75040);
  await go("Last takings");await go("Collect the takings");await expectJob("Escape the two");
  await page.evaluate(()=>window.__campaign.ctx.save());await page.reload();await play();await expectJob("Escape the two");
  await approach();await expectJob("Return the till");await use();await paid(4);
  await code("pay2");await go("Last takings");await go("Collect the takings");
  await page.evaluate(()=>window.__campaign.ctx.hurt(120));await expectJob("Collect the takings");
  await page.waitForFunction(()=>window.__heat.health===100);
  assert.equal((await snapshot()).steps.runsDone,3);
  await go("Collect the takings");await expectJob("Escape the two");
  await code("pay3");await pay.click();assert.equal((await snapshot()).cash,100040);
  await go("Ring the bell");await expectJob("Inspect the framed photo");await approach(0,.5);await use();
  await page.waitForFunction(()=>!document.querySelector("#hud[data-cinematic]"));await expectJob("Pay Tomé");await approach(-4.8,6);await page.waitForTimeout(1300);await still("05-ransom-gate");await approach();
  await use();await page.waitForFunction(()=>window.__campaign.ctx.state.ending==="ransom");
  assert.equal((await snapshot()).cash,40);assert.deepEqual(errors,[]);
  // Retain the original isolated checks for old saves, one-use earners and alternate gate travel.
  const sideChecks=await page.evaluate(async()=>{
    const {createMoneyRoute,moneyPhoneActions}=await import("/src/campaign/money-route.ts");
    const {freshCampaign,readCampaign}=await import("/src/campaign/save.ts");
    const {originalDrops}=await import("/src/campaign/duda-dispatch.ts");
    const {createClues,inspectCrash}=await import("/src/campaign/clues.ts");
    const route=createMoneyRoute(),clues=createClues();
    let balance=40,stars=0;
    const c={...window.__campaign.ctx,player:{x:0,z:0,mode:"foot",speedKmh:0},
      state:{...freshCampaign(),opening:"routes",track:"money"},cash:()=>balance,earn:n=>{balance+=n;},
      spend:n=>{if(balance<n)return false;balance-=n;return true;},stars:()=>stars,wanted:n=>{stars=n;},
      save(){},say(){},notice(){},makeCall:(_,speak)=>speak(),offerCall(){},shot(){},travel(){},
      clue:id=>{if(!c.state.clues.includes(id))c.state.clues.push(id);},finish:e=>{c.state.ending=e;}};
    const check=(ok,why)=>{if(!ok)throw Error(why);};
    const use=a=>{Object.assign(c.player,a.at);a.use(c);};
    const task=()=>use(route.objective(c));
    const phone=text=>moneyPhoneActions(c).find(a=>a.label.includes(text)).use(c);
    try{
      const find=text=>clues.actions(c).find(a=>a.label.includes(text));
      use(find("Ask Dani"));check(!c.state.clues.includes("C4"),"Dani spoke without evidence");
      inspectCrash(c);use(find("Ask Dani"));use(find("blue tank"));check(c.state.clues.includes("C5"),"Missing optional evidence");
      for(let i=0;i<originalDrops.length;i++){
        c.state=readCampaign({...freshCampaign(),opening:"routes",track:"money",steps:{moneyJob:1,runsDone:i}});
        balance=40;const parcel=route.objective(c);check(parcel.at.x===originalDrops[i].x&&parcel.at.z===originalDrops[i].z,"Original address changed");
        use(parcel);use(parcel);check(balance===25040&&c.state.steps.runsDone===i+1,"Original parcel paid twice");
      }
      balance=40;phone("the collector");task();task();check(balance===20040,"Collector payout");
      phone("armoured");task();check(!c.state.flags.vanPaid,"Pickup outside its window");
      c.state.minutes=228;task();check(balance===45040&&stars===3,"Payroll payout or wanted level");
      phone("appraise");task();check(!c.state.flags.goldSold,"Gold sold before confirmation");task();check(balance===49040,"Gold payout");
      balance=100000;phone("100,000 in cash");balance--;task();check(!c.state.flags.paymentMeeting,"Short payment accepted");
      balance=100040;phone("100,000 in cash");
      check(!moneyPhoneActions(c).some(a=>/driver/i.test(a.label))&&!c.state.flags.escortRiding&&c.state.minutes===228,"Tomé’s driver must not offer a lift");
      task();task();const gate=route.objective(c);use(gate);use(gate);check(balance===40&&c.state.ending==="ransom","Gate debit");
    }finally{route.dispose();clues.dispose();}
    return "Legacy deliveries, double-payment guards, optional evidence, collector, payroll, gold sale and the gate payment passed";
  });
  console.log(sideChecks);
  console.log("pay1–pay3 passed · four payouts, timed retry, chase reload, wanted refusal and clearance, hunters and gun drops, getaway reload, offline hand-in, ransom paid · no page errors");
}finally{await browser.close();}
