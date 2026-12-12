// node scripts/check-gang-switch.mjs — changing phone leads during the Marimbondos jobs.
import assert from "node:assert/strict";
import {Scene} from "three/webgpu";
import {createServer} from "vite";

const server=await createServer({configLoader:"runner",server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true},appType:"custom",logLevel:"error"});
try{
  const load=name=>server.ssrLoadModule("/src/campaign/"+name+".ts");
  const {createGangRoute}=await load("gang"),{freshCampaign,readCampaign}=await load("save");
  const {drivePoints}=await load("gang-drive"),{quadraCentre}=await load("gang-places");
  const {rivalMission}=await load("rival-climb");
  const {people}=await server.ssrLoadModule("/src/client/cast-person.ts");
  // Inert canvas for signs and scenery. The scene, actors and mission logic run in memory.
  const brush=new Proxy({},{get:()=>()=>({addColorStop(){}})});
  globalThis.document={createElement:()=>({getContext:()=>brush}),createElementNS:()=>new EventTarget()};
  for(const [step,substep] of [[2,0],[2,1],[2,2],[3,2],[7],[10],[11],[12],[13],[14,0],[14,1],[14,2],[18]]){
    const route=createGangRoute(),state=freshCampaign(),player={x:0,z:0,mode:"foot",heading:0,speedKmh:0};
    state.opening="routes";state.track="gang";
    Object.assign(state.steps,{gang:step,rival:8,rivalVanTab:17000});
    if(step===14)state.steps.gangEscape=substep;
    if(step<=3)state.steps.gangCheckpoint=substep;
    if(step===18){state.flags.gangBaile=true;Object.assign(player,quadraCentre);}
    let car,seat,helm,marine,travels=0,stars=0;
    const c={state,player,scene:new Scene(),roadVehicles:[],save(){},notice(){},ground:()=>0,
      travel(at,yaw){travels++;Object.assign(player,{x:at.x,z:at.z,mode:"foot",heading:yaw});car=undefined;},
      spawnCar(model,at){car={...at,model,y:0};player.mode="drive";},car:()=>car,
      seat(at){seat=at;},helm(at){helm=at;},marinePursuit(on){marine=on;},
      stars:()=>stars,wanted(n){stars=n;},clearHeat(){stars=0;},
    };
    const tick=()=>{for(let i=0;i<12;i++)route.update(c,.2);};
    tick();
    if(step<=3)assert.equal(route.inspect().drive.girls.length,2);
    if(step===7){
      assert(seat&&route.inspect().bucket);
      // Outcome saved during the brief gap before 5.05.
      state.steps.gangBucket=3;state.flags.gangShoulder=state.flags.gangAlly=true;
    }
    if(step===18)assert(route.inspect().fight);
    route.suspend(c);state.track="rival";
    assert(!seat&&!helm&&!marine&&!route.inspect().fight&&!route.inspect().bucket&&!route.inspect().boat&&!route.inspect().drive);
    assert.equal(c.roadVehicles.length,0);
    assert.equal(stars,0);
    assert(!route.objective(c)&&!route.restart(c)&&!route.down(c));
    Object.assign(player,{x:0,z:0,mode:"foot"});
    const before=travels;
    tick();
    assert.equal(people.size,0,"all gang actors released outside the compound");
    c.state=readCampaign(JSON.parse(JSON.stringify(state)));
    c.state.track="gang";
    tick();
    assert.equal(travels,before,"browsing should not move Léo");
    assert(c.state.flags.gangPaused&&!rivalMission(c.state));
    const task=route.objective(c);
    task.use(c);assert(c.state.flags.gangPaused,"return requires reaching the pin");
    Object.assign(player,task.at);task.use(c);tick();
    assert(!c.state.flags.gangPaused);
    assert.equal(c.state.steps.rival,8);assert.equal(c.state.steps.rivalVanTab,17000);
    assert.equal(c.state.steps.gang,step===7?9:step);
    if(step<=3){
      assert.equal(car.x,drivePoints[step===3?3:substep].x);
      assert.equal(route.inspect().drive.girls.length,2);
      assert.equal(route.inspect().drive.chasers.length,substep===2?0:3);
    }
    if(step===7)assert(c.state.flags.gangShoulder&&c.state.flags.gangAlly&&!seat);
    if(step>=10&&step<=14)assert(route.inspect().boat);
    if(step===14)assert.equal(c.state.steps.gangEscape,substep);
    if(step===18)assert(route.inspect().fight);
    route.dispose();
    assert.equal(people.size,0,"all actors released on shutdown");
  }
  for(const gang of [17,18,19]){
    const route=createGangRoute(),state=freshCampaign();
    state.track="money";state.minutes=2100;state.flags.gangBaile=true;state.steps.gang=gang;
    route.update({state,player:{x:0,z:0},scene:new Scene(),save:assert.fail,travel:assert.fail},10);
    assert.equal(state.steps.gang,gang,"inactive baile cannot advance the mission or send Léo to hospital");
    route.dispose();
  }
  console.log("Gang lead suspension, save and resume passed for the drive, table, boat, marina and Batismo.");
}finally{await server.close();}
