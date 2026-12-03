// Runs the real police route and its stage code against the dev server's city.
// Usage: node scripts/check-campaign-police.mjs [http://127.0.0.1:5173]
import { chromium } from "@playwright/test";

const base = new URL(process.argv[2] || "http://127.0.0.1:5173/");
const browser = await chromium.launch({channel:"chrome"});
try {
  const page = await browser.newPage();
  const address = new URL("police-route-check.html", base).href;
  await page.route(address, route => route.fulfill({contentType:"text/html", body:"<!doctype html><title>Police route check</title>"}));
  await page.goto(address);
  const result = await page.evaluate(async () => {
    const {createPoliceRoute,Step} = await import("/src/campaign/police.ts");
    const {qaCheckpoint} = await import("/src/campaign/qa-checkpoints.ts");
    const {rivalArrival,createRivalRoute} = await import("/src/campaign/rival.ts");
    const {region} = await import("/src/world/regional.ts");
    const {freshCampaign,readCampaign} = await import("/src/campaign/save.ts");
    const {compoundGate} = await import("/src/campaign/compound.ts");
    const {muster,stationDesk} = await import("/src/campaign/police-places.ts");
    const source = await (await fetch("/src/campaign/police-world.ts")).text();
    const threeURL = source.match(/from\s*"([^"]*three_webgpu[^"]*)"/)?.[1];
    if (!threeURL) throw Error("Cannot locate the dev server's Three.js module");
    const {Scene} = await import(threeURL);

    const check = (ok, message) => {if (!ok) throw Error(message);};
    let route, ctx, stars, shots;
    function start() {
      route?.dispose();
      route = createPoliceRoute();
      stars=0; shots=[];
      ctx={
        state:{...freshCampaign(),opening:"routes",track:"police"},
        player:{x:0,z:0,mode:"foot",heading:0,speedKmh:0},scene:new Scene(),
        ground:(x,z)=>region.streetHeight(x,z)??region.terrainHeight(x,z),
        cash:()=>40, earn(){}, spend:()=>true, say(){}, save(){}, arm(){},
        clue(id){if(!this.state.clues.includes(id))this.state.clues.push(id);},
        wanted(s){stars=s;}, shot(...shot){shots.push(shot);},
        travel(p,yaw=0){Object.assign(this.player,{x:p.x,z:p.z,heading:yaw});},
        finish(e){this.state.ending=e;},
      };
    }
    function take(alternative=false) {
      const a = alternative ? route.actions(ctx)[0] : route.objective(ctx);
      check(a, "Missing interaction at step "+ctx.state.steps.policeStep);
      ctx.travel(a.at);route.update(ctx,.03);a.use(ctx);
    }
    function occupy(seconds) {
      for(let t=0;t<seconds;t+=.1) route.update(ctx,.1);
    }

    start();route.fired(ctx,{x:0,y:1.6,z:0});
    check(!ctx.state.flags.policeClosed,"Distant gunfire leaves the station open");
    route.fired(ctx,{...stationDesk,y:ctx.ground(stationDesk.x,stationDesk.z)+1.6});
    check(stars===3&&ctx.state.flags.policeClosed,"Firing inside the station closes the route with three stars");
    start();take();take(true);
    check(stars===3&&ctx.state.flags.policeClosed,"Leaving the desk closes the route with three stars");
    start();take();take();
    check(ctx.state.minutes===180&&ctx.state.flags.policeDetained,"Three hours in the cell");
    take();take(true);
    check(ctx.state.minutes===360&&ctx.state.flags.policeClosed&&!ctx.state.flags.policeDetained,"Refuse the deal and leave the cell");
    start();for(let i=0;i<7;i++)take();
    take(true);take(true);take();
    check(ctx.state.steps.policeTrust===2&&ctx.state.flags.policeClosed,"Refusing both requests leaves other routes open");

    start();ctx.state.flags.goldSold=true;
    for(let i=0;i<7;i++)take();
    check(!ctx.state.flags.goldGiven,"Sold gold cannot be given away again");
    const phone=route.objective(ctx), forward={x:Math.sin(phone.at.yaw),z:Math.cos(phone.at.yaw)};
    ctx.travel({x:phone.at.x+forward.x,z:phone.at.z+forward.z});phone.use(ctx);
    check(ctx.state.steps.policeStep===7,"The organiser sees a player in front");
    ctx.travel({x:phone.at.x-6*forward.x,z:phone.at.z-6*forward.z});phone.use(ctx);
    check(ctx.state.steps.policeStep===7,"A moving organiser out of reach cannot be searched");
    ctx.travel({x:phone.at.x-forward.x,z:phone.at.z-forward.z});phone.use(ctx);
    check(ctx.state.steps.policeTrust===5,"Two listening posts and the folder earn five trust");
    take();take();
    check(ctx.state.steps.policeTrust===10&&ctx.state.flags.policeFramed,"Framing at the van");
    const saved=JSON.stringify(ctx.state);
    ctx.state.minutes=2089;route.update(ctx,.1);
    check(ctx.state.flags.policeClosed,"The convoy leaves without the player");
    start();ctx.state=readCampaign(JSON.parse(saved));
    check(ctx.state.clues.includes("C7"),"Cell clue persisted across a reload");
    take();check(ctx.state.minutes===2088,"Wait for the 17:00 Day 2 convoy");
    ctx.travel(compoundGate);route.update(ctx,.1);
    route.objective(ctx).use(ctx);
    check(!ctx.state.flags.ridgeCommitted,"The gate waits for the convoy");
    occupy(12);take();
    check(ctx.state.flags.ridgeCommitted&&ctx.state.flags.policeAssault,"Reach the road end and join the raid");
    ctx.state.flags.tomeYielded=true;take();occupy(26);
    check(ctx.state.flags.gondolaChase&&!route.objective(ctx)&&!ctx.state.ending&&!shots.length,"Terrace hands control to the gondola");
    ctx.state=readCampaign(JSON.parse(JSON.stringify(ctx.state)));
    ctx.state.flags.gondolaDone=true;occupy(12);
    check(shots.length===1&&ctx.state.ending==="The Yacht","Completed gondola leads directly to the yacht");
    start();ctx.state=qaCheckpoint("police:raid").campaign;
    check(ctx.state.minutes===2088&&ctx.state.steps.policeTrust>=5&&route.objective(ctx).label==="Open the ridge gate","Police raid jump starts Day 2 at the front gate");
    const yacht=qaCheckpoint("ending:yacht");
    check(yacht.campaign.minutes===2088&&yacht.campaign.flags.gondolaDone&&yacht.campaign.steps.policeStep===Step.Party,"Yacht jump starts at the post-flight epilogue");
    for(const track of ["police","rival","money"]){
      const checkpoint=qaCheckpoint("gondola:"+track);
      check(checkpoint.campaign.track===track&&checkpoint.campaign.flags.gondolaChase&&!checkpoint.campaign.flags.gondolaDone,"Cable jump starts "+track);
    }
    const rivals=createRivalRoute(),assault=qaCheckpoint("assault"),arrival=assault.campaign.lastPlace;
    check(assault.cash===5040&&assault.campaign.minutes===2268&&["x","z","yaw"].every(key=>arrival[key]===rivalArrival[key]),"Rival jump uses Day 2 van drop with earned cash and approach heading");
    const chair=qaCheckpoint("ending:chair");
    ctx.state=chair.campaign;
    check(ctx.state.minutes===2268&&chair.cash===245040&&rivals.objective(ctx).label.includes("Sit down"),"Chair jump starts after the gondola");
    rivals.dispose();
    start();ctx.state=yacht.campaign;delete ctx.state.flags.gondolaDone;delete ctx.state.flags.gondolaChase;
    ctx.state.steps.policeStep=Step.Betrayal;occupy(26);
    check(shots.length===3&&ctx.state.ending==="The Yacht","Legacy terrace saves finish their existing cinematics");
    route.dispose();
    const way=region.route(muster,compoundGate);
    return {ending:ctx.state.ending,convoyRoadPoints:way.length,
      roadEndToGate:Math.round(Math.hypot(way.at(-1)[0]-compoundGate.x,way.at(-1)[1]-compoundGate.z))};
  });
  console.log("Police route branches, saved trust, timed convoy and finale passed.",result);
} finally {await browser.close();}
