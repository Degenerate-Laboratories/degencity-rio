// Exercises the actual money route and clue actions, including save restoration and the two one-use payments.
// Run with the dev server up: node scripts/check-campaign-money.mjs [base URL].
import {chromium} from "@playwright/test";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:5173/");
const browser = await chromium.launch({channel:"chrome"});
try {
  const page = await browser.newPage();
  const url = new URL("money-route-check.html",base).href;
  await page.route(url,r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Money route check</title>"}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
    const {Scene}=await import("/node_modules/.vite/deps/three_webgpu.js");
    const {createMoneyRoute,moneyPhoneActions}=await import("/src/campaign/money-route.ts");
    // Use the same Vite module as the route, including its revision on a hot dev server.
    const achievementUrl=performance.getEntriesByType("resource").find(entry=>new URL(entry.name).pathname==="/src/client/good-boy.ts").name;
    const {watchGoodBoy}=await import(achievementUrl);
    watchGoodBoy();
    const {createClues,inspectCrash}=await import("/src/campaign/clues.ts");
    const {freshCampaign,readCampaign}=await import("/src/campaign/save.ts");
    const assert=(condition,message)=>{if(!condition)throw new Error(message);};
    const ctx={
      state:{...freshCampaign(),opening:"routes",track:"money"},
      player:{x:0,z:0,heading:0,mode:"foot",speedKmh:0},scene:new Scene(),stars:0,balance:40,
      ground:()=>2,cash(){return this.balance;},earn(n){this.balance+=n;},
      spend(n){if(this.balance<n)return false;this.balance-=n;return true;},
      save(){},say(){},notices:[],notice(text){this.notices.push(text);},clue(id){if(!this.state.clues.includes(id))this.state.clues.push(id);},
      wanted(n){this.stars=n;},shot(){},travel(at){Object.assign(this.player,at);},finish(end){this.state.ending=end;}
    };
    const money=createMoneyRoute(), clues=createClues();
    const phone=label=>{
      const button=moneyPhoneActions(ctx).find(o=>o.label.includes(label));
      assert(button,"Missing phone action "+label);button.use(ctx);
    };
    const use=action=>{
      assert(action,"Missing street action");Object.assign(ctx.player,action.at);action.use(ctx);
    };
    const task=()=>use(money.objective(ctx));
    const reset=()=>{ctx.state={...freshCampaign(),opening:"routes",track:"money"};ctx.balance=40;};
    const tick=(frames=90)=>{for(let i=0;i<frames;i++)money.update(ctx,.1);};

    // One short explicit clue chain, then its payoff from a different lead.
    const findClue=s=>clues.actions(ctx).find(a=>a.label.includes(s));
    use(findClue("Ask Dani"));assert(!ctx.state.clues.includes("C4"),"Dani spoke without proof");
    inspectCrash(ctx);use(findClue("Ask Dani"));use(findClue("blue tank"));
    ctx.balance=50_000;ctx.state.track="rival";ctx.state.steps.trackedClue=6;phone("both packages");
    assert(ctx.state.track==="money"&&!ctx.state.steps.trackedClue,"Payment did not replace the clue pin");
    task();assert(ctx.balance===50_000&&!ctx.state.flags.kilosSpent,"Spent before confirmation");
    task();assert(!ctx.balance&&ctx.state.flags.kilosSpent&&ctx.state.flags.ransomPaid,"Package buyback failed");

    reset();for(let i=0;i<4;i++){
      task();const delivered=money.objective(ctx);use(delivered);use(delivered);
      assert(ctx.balance===40+(i+1)*25_000,"Parcel paid twice or a run was lost");
    }
    assert(ctx.state.clues.join(",")==="C10","A clue was required for the cash route");
    phone("100,000 in cash");phone("Meet Tomé’s driver");
    task();tick(32);assert(ctx.state.flags.escortArrived&&ctx.state.minutes===20,"Gate pickup failed");
    task();const yes=money.objective(ctx);use(yes);use(yes);
    assert(ctx.balance===40&&ctx.state.flags.ransomPaid,"Cash buyback/debit guard failed");
    ctx.state=readCampaign(JSON.parse(JSON.stringify(ctx.state)));tick();
    assert(ctx.state.steps.fetchPhase===4&&ctx.state.flags.gondolaChase,"Payment handoff did not open the station dialogue");
    ctx.state=readCampaign(JSON.parse(JSON.stringify(ctx.state)));tick();
    assert(!money.objective(ctx)&&!ctx.state.ending&&ctx.balance===40,"Gondola save replayed the payment or skipped the goodbye");
    ctx.state.flags.gondolaDone=true;ctx.state.flags.gondolaChase=false;tick(1);
    assert(ctx.state.steps.fetchPhase===2&&!ctx.state.flags.gondolaChase,"Completing the ride did not release the home objective");
    // Pre-gondola saves already on the trip home continue from their original phase.
    delete ctx.state.flags.gondolaDone;ctx.state=readCampaign(JSON.parse(JSON.stringify(ctx.state)));
    task();tick();assert(ctx.state.ending==="Fetch","Throwing the ball did not end the route");
    assert(localStorage.getItem("rio-good-boy:local")==="earned","Farofa’s first ball throw did not earn Good Boy");

    reset();phone("the collector");task();task();assert(ctx.balance===20_040,"Wrong collector payout");
    phone("armoured");task();assert(!ctx.state.flags.vanPaid,"Van outside its window");
    ctx.state.minutes=228;task();assert(ctx.balance===45_040&&ctx.stars===3,"Van payout or heat missing");
    ctx.balance=100_000;phone("100,000 in cash");task();ctx.balance--;task();
    assert(!ctx.state.flags.paymentMeeting&&!ctx.state.flags.ransomPaid,"Paid with missing money");
    for(const lock of ["policeDetained","policeCinematic","courierRide","ridgeCommitted"]){
      ctx.state.flags[lock]=true;assert(!moneyPhoneActions(ctx).length,"Ransom offered during "+lock);ctx.state.flags[lock]=false;
    }
    ctx.state.steps.runsDone=-.5;assert(money.objective(ctx),"Malformed saved dispatch index failed");
    money.dispose();clues.dispose();
    return "Four dispatches, both payment methods, escort, gondola handoff, cash guards, save restoration, and Fetch passed.";
  });
  console.log(result);
} finally {await browser.close();}
