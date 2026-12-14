import assert from "node:assert/strict";
import {createServer} from "vite";
import {Scene} from "three/webgpu";

const documentBefore=globalThis.document;
const context={beginPath(){},moveTo(){},lineTo(){},stroke(){},ellipse(){},fill(){},fillRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})};
globalThis.document={
  createElement:()=>({getContext:()=>context}),
  createElementNS:()=>new EventTarget(),
};

const server=await createServer({configLoader:"runner",server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true},appType:"custom",logLevel:"error"});
try{
  const [{region},{isBeach,beachWaterline},{getDistrict,opened},{harbourDeck,createHarbour},{garagePoint,garageLocal,marinaGarage},motion,places,{createMarinaGarage},{createGangBoat,G5,gangBaileArrival}]=await Promise.all([
    "/src/world/regional.ts","/src/world/beach-ground.ts","/src/world/geography.ts","/src/world/marina-harbour.ts",
    "/src/world/marina-garage-plan.ts","/src/world/boat-motion.ts","/src/campaign/gang-boat-places.ts",
    "/src/world/marina-garage.ts","/src/campaign/gang-boat.ts",
  ].map(path=>server.ssrLoadModule(path)));
  const {stepBoat,steerBoat,hullClearance}=motion;
  const {approach,departure,sand,surf,offshore,gap,heading,fishingBoats,seaCourse,signalSide,pointMasks,patrolInput,
    patrolGrace,patrolSpawns,patrolVolleyDamage,patrolVolleyInterval,surfaceExposure,speedboatTop,boostTop,
    harbourStart,harbourChannel,charterBlocksBoat,marinaMoor,marinaFoot,marinaBike,streetCourse,garageMouth,garageInside,TRANSFER}=places;
  const dt=1/60,allowWater=(x,z)=>region.isOcean(x,z);
  const coast={water:allowWater,sand:isBeach,ground:(x,z)=>region.groundHeight(x,z)};
  const basin={...coast,water:(x,z)=>allowWater(x,z)&&harbourDeck(x,z)===undefined&&!charterBlocksBoat(x,z)};
  const poseAt=(start,to,hull="speedboat")=>({...start,yaw:heading(start,to),y:0,speed:0,pitch:0,roll:0,hull});

  assert(isBeach(sand.x,sand.z));
  for(const p of [surf,offshore]){
    assert(region.isOcean(p.x,p.z));
    assert(region.canMove(p.x,p.z));
    assert(region.groundHeight(p.x,p.z)<-1.25);
  }
  let exposed=0;
  for(let x=offshore.x-3;x>surf.x+4;x-=3.85*.5*dt){
    const z=surf.z;
    exposed+=dt*surfaceExposure(Math.abs(x-surf.x),Math.hypot(x-sand.x,z-sand.z),beachWaterline(x,z));
  }
  assert(exposed<.5,`surface approach should leave time to dive, filled ${exposed}`);
  assert(surfaceExposure(0,43,30)>0,"lingering on the surface at the breakers can expose Léo");

  // Captured WebGPU approach to the port yacht after landing at a slight angle.
  const graze={...poseAt({x:-725.638,z:7665.797},seaCourse[4]),yaw:-4.39087,speed:26};
  const obstacle=places.flotilla[9];
  let fender=0;
  for(let frame=0;frame<180;frame++){
    fender=Math.max(fender,stepBoat(graze,{throttle:1,steer:0},dt,coast,0,speedboatTop,[obstacle]));
    assert(hullClearance(graze,obstacle)>.15,"Fender keeps hulls apart");
  }
  assert(fender>0&&graze.x> -709,"Throttle clears a glancing collision");
  const pilot=poseAt(offshore,seaCourse[0]);
  const open={water:()=>true,sand:()=>false,ground:()=>-5};
  for(let i=0;i<240;i++)stepBoat(pilot,{throttle:1,steer:0},dt,open,.15,speedboatTop);
  assert(pilot.speed>35&&pilot.y>.34&&pilot.pitch>.16,"speedboat climbs onto the plane");
  for(let i=0;i<120;i++)stepBoat(pilot,{throttle:1,steer:1},dt,open,.15,boostTop);
  assert(pilot.speed>46&&Math.abs(pilot.roll)<.32,"boost works while cornering");

  const rockCoast={water:(x,z)=>z>0,sand:()=>false,ground:()=>3};
  const rock=poseAt({x:0,z:20},{x:0,z:0});
  let impact=0;
  for(let i=0;i<240;i++)impact=Math.max(impact,stepBoat(rock,{throttle:1,steer:0},dt,rockCoast,0));
  assert(rock.z>3.7&&impact>10,"the bow hits the rock before the centre");
  for(let i=0;i<180;i++)stepBoat(rock,{throttle:-1,steer:0},dt,rockCoast,0);
  assert(rock.z>15,"the boat can back off the rock");
  const beach=poseAt({x:0,z:20},{x:0,z:0});
  const sandbar={water:rockCoast.water,sand:()=>true,ground:(x,z)=>Math.max(-1,-z*.12)};
  for(let i=0;i<240;i++)stepBoat(beach,{throttle:1,steer:0},dt,sandbar,0);
  assert(beach.z<0&&beach.z>-7&&Math.abs(beach.speed)<.1,"a speedboat beaches and stops before crossing dry sand");
  const pass=poseAt({x:0,z:35},{x:0,z:0}),launch=poseAt({x:0,z:0},{x:0,z:35},"launch");
  for(let i=0;i<240;i++)stepBoat(pass,{throttle:1,steer:0},dt,open,0,speedboatTop,[launch]);
  assert(hullClearance(pass,launch)>=.17,"boat and launch hulls stay apart");

  function runCourse(start,points,topSpeed,{delay=0,ocean=coast,pursuit=false,moored=[]}={}){
    let elapsed=0,hull=100,nextVolley=patrolGrace,closest=Infinity,maskTime=0;
    const boat=poseAt(start,points[0]);
    const patrols=pursuit?patrolSpawns.map(at=>poseAt(at,start,"launch")):[];
    const obstacles=pursuit?[...patrols,...fishingBoats,...places.flotilla]:moored;
    function advance(input,leg){
      stepBoat(boat,input,dt,ocean,0,topSpeed,obstacles);
      elapsed+=dt;
      const masked=leg>=places.roundingLeg&&pointMasks(signalSide,boat,allowWater);
      for(const [i,patrol] of patrols.entries()){
        const drive=patrolInput(patrol,boat,i,leg>=places.roundingLeg,allowWater);
        stepBoat(patrol,drive.input,dt,ocean,0,drive.speed,[boat,patrols[1-i],...fishingBoats,...places.flotilla]);
        closest=Math.min(closest,hullClearance(patrol,boat));
        const damage=patrolVolleyDamage(gap(patrol,boat));
        if(!masked&&damage&&elapsed>nextVolley){
          hull-=damage;
          nextVolley=elapsed+patrolVolleyInterval;
        }
      }
      maskTime=masked?maskTime+dt:0;
    }
    while(elapsed<delay)advance({throttle:0,steer:0},0);
    for(const [leg,at] of points.entries()){
      while(gap(boat,at)>=(at.radius??8)&&elapsed<125)advance(steerBoat(boat,at),leg);
      assert(elapsed<125,`boat stopped at ${boat.x.toFixed(1)},${boat.z.toFixed(1)} before ${at.name??JSON.stringify(at)}`);
    }
    if(pursuit){
      while(maskTime<2.3&&elapsed<128)advance({throttle:0,steer:0},points.length);
      assert(maskTime>=2.3,"the mapped Forte point hides the boat");
      assert(hull>=25&&hull<100,`patrol pressure leaves a usable hull, got ${hull}`);
      assert(closest>=.17,"launches stay outside the speedboat’s hull");
    }
    return {elapsed,hull};
  }
  for(const boat of places.flotilla){
    for(const side of [-3.6,3.6])for(const ahead of [-10,0,10]){
      const {x,z}=motion.boatPoint(boat,side,ahead);
      assert(allowWater(x,z),"Anchorage crosses land");
    }
  }
  for(const at of [...patrolSpawns,...fishingBoats,...seaCourse])assert(allowWater(at.x,at.z),`afloat: ${at.name??JSON.stringify(at)}`);
  assert(!pointMasks(signalSide,seaCourse[places.roundingLeg-1],allowWater),"approach stays in view");
  assert(pointMasks(signalSide,seaCourse.at(-1),allowWater),"Forte occludes the west side");
  const ride=runCourse(departure,approach,21);
  const escape=runCourse(offshore,seaCourse,speedboatTop,{pursuit:true});
  const delayed=runCourse(offshore,seaCourse,speedboatTop,{pursuit:true,delay:12});
  const harbour=createHarbour();
  const marina=runCourse(harbourStart,[...harbourChannel,{...marinaMoor,radius:9}],19,{ocean:basin,moored:harbour.obstacles});
  harbour.dispose();

  assert(region.isOcean(marinaMoor.x,marinaMoor.z)&&!region.isOcean(marinaFoot.x,marinaFoot.z),"mooring transfers from water to the bank");
  assert(gap(marinaMoor,marinaFoot)<8,"the boat ties up beside the quay");
  const building=getDistrict("marina").map.buildings.find(b=>b.id===marinaGarage.id);
  assert(building&&opened.has(building.id),"the garage replaces the mapped building");
  const offset=region.offset("marina");
  for(const [x,z] of building.rings[0]){
    const local=garageLocal(x+offset.x,z+offset.z);
    assert(Math.abs(Math.abs(local.x)-marinaGarage.w/2)<.3);
    assert(Math.abs(Math.abs(local.z)-marinaGarage.d/2)<.3);
  }
  assert.equal(garageLocal(garageInside.x,garageInside.z).z.toFixed(1),"1.2");
  const route=[marinaFoot,marinaBike,...streetCourse,garageMouth,garageInside];
  for(const [i,to] of route.entries()){
    const from=route[Math.max(0,i-1)],samples=Math.ceil(gap(from,to))||1;
    for(let j=0;j<=samples;j++){
      const t=j/samples,x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
      assert(region.canMove(x,z,.8,false,false),`bike approach blocked near ${x.toFixed(1)},${z.toFixed(1)} toward ${to.name}`);
    }
  }
  const garage=createMarinaGarage(offset);
  const shutter=garagePoint(0,-marinaGarage.d/2+.14),doorX=shutter.x-offset.x,doorZ=shutter.z-offset.z;
  assert(garage.blocks(doorX,doorZ,.5),"closed shutter stops the bike");
  garage.update(1.2,true);
  assert(!garage.blocks(doorX,doorZ,.5),"raised shutter leaves the drive-through clear");
  garage.update(1.2,false);
  assert(garage.blocks(doorX,doorZ,.5),"shutter closes against the same geometry");
  garage.dispose();

  const scene=new Scene(),state={steps:{gang:G5.escape},flags:{gangAlly:true,gangShoulder:true},minutes:555};
  let helm,stars=0,screened=false,onBike=false,story;
  const player={...offshore,mode:"foot",heading:0,speedKmh:0};
  const ctx={
    scene,state,player,ground:coast.ground,save(){},notice(){},roadVehicles:[],
    travel(at,yaw,bike){Object.assign(player,at,{mode:"foot",heading:yaw});state.bikePlace=bike;onBike=false;},
    helm(next){helm=next;player.mode=helm?"drive":"foot";},
    wanted(n){stars=n;},clearHeat(){stars=0;},marinePursuit(active,screen){screened=active&&!!screen;},
    ridingBike:()=>onBike,boatObstacles:()=>harbour.obstacles,shot(){},
    story(from,through,done){story={from,through,done};},
  };
  const swim=createGangBoat();
  state.steps.gang=G5.surf;
  swim.update(ctx,dt);
  const marked=()=>scene.getObjectByName("Rio campaign · faisca")?.getObjectByName("raid-marker");
  assert(!marked(),"waiting in the surf does not reveal the target");
  ctx.swim={underwater:true};
  for(let i=0;i<240;i++)swim.update(ctx,dt);
  assert(marked()?.visible&&marked().position.y>2,"Sorriso gets the arrow on the signal");
  ctx.swim.underwater=false;
  for(let i=0;i<400;i++)swim.update(ctx,dt);
  assert(marked()?.visible&&swim.objective(ctx).at.x<sand.x,"the marker follows Sorriso off the towel");
  swim.restart(ctx);
  assert(!marked(),"retry clears the old marker");
  for(let i=0;i<570;i++)swim.update(ctx,dt);
  assert(swim.inspect().boat.bolting&&marked()?.visible,"spotted branch also shows the arrow");
  swim.dispose();delete ctx.swim;
  state.steps.gang=G5.escape;
  let mission=createGangBoat();
  mission.update(ctx,dt);
  assert.equal(stars,3);
  assert.equal(mission.inspect().boat.launches,2);
  mission.actions(ctx)[0].use();
  mission.update(ctx,dt);
  assert(screened&&mission.actions(ctx).length===0,"one flare breaks the tracked lock");
  assert(mission.restart(ctx)&&mission.inspect().boat.hull===100,"restart gives a fresh chase");
  function driveMission(at,radius){
    for(let i=0;helm&&gap(helm.pose,at)>radius&&i<4800;i++){
      const before=helm;
      helm.drive(steerBoat(helm.pose,at),dt);
      Object.assign(player,{x:helm.pose.x,z:helm.pose.z,heading:helm.pose.yaw});
      mission.update(ctx,dt);
      if(helm!==before)break;
    }
    assert(gap(player,at)<=radius||state.steps.gang===G5.transfer,`mission reached ${at.name}`);
  }
  for(const at of seaCourse)driveMission(at,at===places.ramp?10:at.radius-.5);
  const intercepts=mission.inspect().boat.blockade;
  console.log("Forte crossings",intercepts,"hull",mission.inspect().boat.hull);
  assert.equal(intercepts.waves,5);
  assert.ok(intercepts.dodged+intercepts.impacts<=intercepts.waves,"Each crossing counts once");
  assert.ok(intercepts.wrecks>=1);
  const fleet=mission.inspect().boat.flotilla;
  assert.equal(fleet.parties,14);
  assert(fleet.crashes>0&&fleet.crashes<=2,"A disabled launch stays out of the chase");
  assert(fleet.passes>0&&fleet.cheering>0&&fleet.jeering>0,"Reward near passes and hear both crowd reactions");
  assert(mission.inspect().boat.jumped,"the floating ramp launches the speedboat");
  for(let i=0;state.steps.gang===G5.escape&&i<240;i++)mission.update(ctx,dt);
  assert.equal(state.steps.gangEscape,TRANSFER.harbour);
  assert.equal(stars,0);
  for(const at of harbourChannel)driveMission(at,at.radius-.5);
  driveMission(marinaMoor,8);
  for(let i=0;i<60;i++){
    helm.drive({throttle:0,steer:0},dt);
    Object.assign(player,{x:helm.pose.x,z:helm.pose.z});
    mission.update(ctx,dt);
  }
  const tie=mission.objective(ctx);
  assert.equal(tie.label,"Tie up at the quay");
  tie.use();
  assert.equal(state.steps.gangEscape,TRANSFER.quay);
  assert(!helm&&gap(state.bikePlace,marinaBike)<.1);
  mission.dispose();mission=createGangBoat();
  mission.update(ctx,dt);
  assert(!helm&&gap(player,marinaFoot)<.1,"quay reload restores the transfer");
  onBike=true;mission.update(ctx,dt);
  assert.equal(state.steps.gangEscape,TRANSFER.street);
  assert.equal(stars,2);
  Object.assign(player,garageInside);mission.update(ctx,dt);
  assert.equal(state.steps.gangEscape,TRANSFER.garage);
  assert.equal(stars,0);
  mission.dispose();mission=createGangBoat();
  mission.update(ctx,dt);mission.update(ctx,1.3);
  assert.deepEqual([story.from,story.through],["5.10","5.10"]);
  story.done();
  assert.equal(state.steps.gang,15);
  assert(gap(player,gangBaileArrival)<.1);
  assert(state.flags.gangAlly&&state.flags.gangShoulder,"G6 keeps the bucket outcome and wounds");
  assert.equal(scene.children.length,0,"mission resources are removed after G5");
  state.steps={gang:G5.transfer};
  mission.update(ctx,dt);
  assert.equal(state.steps.gangEscape,TRANSFER.harbour,"a legacy step 14 save enters the harbour");
  assert(helm&&gap(helm.pose,harbourStart)<.1);
  mission.dispose();
  console.log(`Intro ${ride.elapsed.toFixed(1)} s. Forte chase ${escape.elapsed.toFixed(1)} s at ${escape.hull}% hull. After 12 s at idle: ${delayed.hull}% hull. Harbour ${marina.elapsed.toFixed(1)} s.`);
  console.log("Planing, boost, collisions, Forte cover, surveyed berth, shutter collision and G5 recovery/handoff passed");
}finally{globalThis.document=documentBefore;await server.close();}
