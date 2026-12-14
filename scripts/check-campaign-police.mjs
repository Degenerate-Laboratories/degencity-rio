// Runs the real police route and its stage code against the dev server's city.
// Usage: node scripts/check-campaign-police.mjs [http://127.0.0.1:5173] [--station]
import { chromium } from "@playwright/test";

const base = new URL(process.argv.slice(2).find(arg=>!arg.startsWith("--")) || "http://127.0.0.1:5173/");
const browser = await chromium.launch({channel:"chrome"});
try {
  const page = await browser.newPage();
  const address = new URL("police-route-check.html", base).href;
  await page.route(address, route => route.fulfill({contentType:"text/html", body:"<!doctype html><title>Police route check</title><canvas id=view></canvas>"}));
  await page.goto(address);
  const result = await page.evaluate(async stationOnly => {
    const {createPoliceRoute,Step} = await import("/src/campaign/police.ts");
    const {qaCheckpoint} = await import("/src/campaign/qa-checkpoints.ts");
    const {rivalArrival,createRivalRoute} = await import("/src/campaign/rival.ts");
    const {region} = await import("/src/world/regional.ts");
    const {freshCampaign,readCampaign} = await import("/src/campaign/save.ts");
    const {compoundGate} = await import("/src/campaign/compound.ts");
    const {muster,stationDesk,policeStation} = await import("/src/campaign/police-places.ts");
    const source = await (await fetch("/src/campaign/police-world.ts")).text();
    const threeURL = source.match(/from\s*"([^"]*three[._]webgpu[^"]*)"/)?.[1];
    if (!threeURL) throw Error("Cannot locate the dev server's Three.js module");
    const {Scene,PointLight,Vector3} = await import(threeURL);
    const {venueTaskLamp} = await import("/src/world/venue-kit.ts");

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
        cash:()=>40, earn(){}, spend:()=>true, say(){}, notice(){}, save(){}, arm(){},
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

    // Stream the station both ways. WebGPU recompiles lit city materials when the
    // number or traversal order of visible lights changes, even for a single frame.
    start();
    const poolLamp=new PointLight(0xffffff,0,8,1.3),streetLamp=new PointLight();
    poolLamp.name=venueTaskLamp;
    ctx.scene.add(poolLamp,streetLamp);
    // At speed the car can pass within 90 m without streaming the room. It still
    // loads on a close approach and stays until the player clears the wider edge.
    for(const [distance,speed,inside] of [[105,0,false],[90,130,false],[30,130,true],[105,130,true],
                                         [115,130,false],[90,0,true],[105,0,true],[115,0,false]]){
      ctx.travel({x:policeStation.x+distance,z:policeStation.z});
      Object.assign(ctx.player,{mode:speed?"drive":"foot",speedKmh:speed});
      route.update(ctx,.03);
      const visible=[];
      ctx.scene.traverseVisible(o=>{if(o.isPointLight)visible.push(o);});
      check(visible.length===2&&visible[0]===poolLamp&&visible[1]===streetLamp,"Station changed light count or order");
      const station=ctx.scene.getObjectByName("DOPA · Posto 6");
      check(!!station===inside,"Station streamed on the wrong side of the radius");
      if(inside){
        const desk=station.localToWorld(new Vector3(-3.77,2.44,-2.94));
        check(poolLamp.position.distanceTo(desk)<.001&&poolLamp.intensity===11&&poolLamp.distance===4.8&&poolLamp.decay===2,"Station lost its warm desk lamp");
      }else check(!poolLamp.userData.borrowed&&poolLamp.intensity===0&&poolLamp.decay===1.3,"Station kept an indoor lamp on departure");
    }
    if(stationOnly){route.dispose();return {station:true};}
    start();route.fired(ctx,{x:0,y:1.6,z:0});
    check(!ctx.state.flags.policeClosed,"Distant gunfire leaves the station open");
    route.fired(ctx,{...stationDesk,y:ctx.ground(stationDesk.x,stationDesk.z)+1.6});
    check(stars===3&&ctx.state.flags.policeClosed,"Firing inside the station closes the route with three stars");
    start();take();take(true);
    check(stars===3&&ctx.state.flags.policeClosed,"Leaving the desk closes the route with three stars");
    start();take();take();
    check(ctx.state.minutes===360&&ctx.state.flags.policeDetained,"Six hours in the cell");
    take();take();take(true);
    check(ctx.state.minutes===720&&ctx.state.flags.policeClosed&&!ctx.state.flags.policeDetained,"Refuse the deal and leave the cell");
    start();for(let i=0;i<8;i++)take();
    take(true);take(true);take();
    check(ctx.state.steps.policeTrust===2&&ctx.state.flags.policeClosed,"Refusing both requests leaves other routes open");

    start();ctx.state.flags.goldSold=true;
    for(let i=0;i<8;i++)take();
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
    check(ctx.state.flags.convoyRiding&&ctx.state.flags.ridgeCommitted,"Boarding commits Léo to the door seat");
    // check-raid-run.mjs covers the interactive climb. Staying idle for the whole
    // trip loses the convoy, so use the real gate checkpoint after testing departure.
    occupy(2);
    check(ctx.state.steps.policeConvoyDistance>0&&!ctx.state.flags.gateCrushed,"Convoy departs before reaching the gate");
    ctx.state.flags.raidGateStart=true;
    occupy(12);
    check(ctx.state.flags.airRaid&&ctx.state.flags.gateCrushed&&ctx.raidTargets,"Tank enters before the orbit starts");
    check(!route.objective(ctx),"The on-foot assault waits for the yard");
    ctx.state.flags.airYardClear=true;occupy(7);
    check(!ctx.state.flags.convoyRiding&&ctx.state.steps.policeStep===Step.Assault,"Landing returns control on foot");
    take();check(ctx.state.steps.raidCheckpoint===4,"Escort reaches the bedroom stair");
    ctx.state.flags.tomeYielded=true;take();
    check(ctx.state.clues.includes("C11"),"Found the framed photo before the bedroom confrontation");take();
    check(ctx.state.ending==="police","Leaving with Pinho starts the police ending");
    start();ctx.state=qaCheckpoint("police:raid").campaign;
    check(ctx.state.minutes===2088&&ctx.state.steps.policeTrust>=5&&ctx.state.flags.raidGateStart,"Raid jump approaches the gate from the air");
    const yacht=qaCheckpoint("ending:yacht");
    check(yacht.campaign.minutes===2088&&yacht.campaign.flags.gondolaDone&&yacht.campaign.steps.policeStep===Step.Party,"Yacht replay retains its legacy epilogue save");
    const rivals=createRivalRoute(),assault=qaCheckpoint("assault"),arrival=assault.campaign.lastPlace;
    check(assault.cash===5040&&assault.campaign.minutes===2268&&["x","z","yaw"].every(key=>arrival[key]===rivalArrival[key]),"Rival jump uses Day 2 van drop with earned cash and approach heading");
    const chair=qaCheckpoint("ending:chair");
    ctx.state=chair.campaign;rivals.update(ctx,0);
    check(ctx.state.minutes===2268&&chair.cash===245040&&rivals.objective(ctx)?.label==="Face Tomé and Luana in the bedroom","Chair jump still returns to the rival route");
    rivals.dispose();
    start();ctx.state=yacht.campaign;delete ctx.state.flags.gondolaDone;delete ctx.state.flags.gondolaChase;
    ctx.state.steps.policeStep=Step.Betrayal;occupy(1);
    check(ctx.state.ending==="police","Legacy terrace saves start the police ending");
    route.dispose();
    const way=region.route(muster,compoundGate);
    return {ending:ctx.state.ending,convoyRoadPoints:way.length,
      roadEndToGate:Math.round(Math.hypot(way.at(-1)[0]-compoundGate.x,way.at(-1)[1]-compoundGate.z))};
  },process.argv.includes("--station"));
  console.log(result.station?"Posto 6 station lighting passed.":"Police route branches, saved trust, timed convoy and finale passed.",result);
} finally {await browser.close();}
