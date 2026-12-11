import assert from "node:assert/strict";
import {createServer} from "vite";

const server=await createServer({configLoader:"runner",server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {isBeach,beachWaterline}=await server.ssrLoadModule("/src/world/beach-ground.ts");
  if(process.argv.includes("--survey")){
    for(const z of [7040,7050,7480,7950,7990]){
      console.log(z,Array.from({length:26},(_,i)=>-1100+i*10).map(x=>[x,
        region.isOcean(x,z)?"water":isBeach(x,z)?"sand":"land",region.groundHeight(x,z).toFixed(1)]));
    }
  }else{
    const {stepBoat,steerBoat}=await server.ssrLoadModule("/src/world/boat-motion.ts");
    const {approach,departure,sand,surf,offshore,colony,landing,patrolFlank,patrolGrace,patrolSpawns,patrolVolleyDamage,patrolVolleyInterval,surfaceExposure}=await server.ssrLoadModule("/src/campaign/gang-boat-places.ts");
    assert(isBeach(sand.x,sand.z));
    assert(isBeach(colony.x,colony.z));
    for(const p of [surf,offshore]){
      assert(region.isOcean(p.x,p.z));
      assert(region.canMove(p.x,p.z));
      assert(region.groundHeight(p.x,p.z)<-1.25);
    }
    const coast={water:(x,z)=>region.isOcean(x,z), sand:isBeach, ground:(x,z)=>region.groundHeight(x,z)};
    const boat={...offshore,yaw:0,y:0,speed:0,pitch:0,roll:0};
    for(let i=0;i<300;i++)stepBoat(boat,{throttle:1,steer:1},1/60,coast,.1);
    assert(Math.abs(boat.y-.1)<.2);
    assert(Math.abs(boat.roll)<.3);
    const shoreBoat={...landing,yaw:-Math.PI/2,y:0,speed:0,pitch:0,roll:0};
    for(let i=0;i<900;i++)stepBoat(shoreBoat,{throttle:1,steer:0},1/60,coast,0);
    assert(isBeach(shoreBoat.x,shoreBoat.z));
    assert(shoreBoat.y>=coast.ground(shoreBoat.x,shoreBoat.z));
    assert(Math.abs(shoreBoat.speed)<.1);
    const poseAt=(start,to)=>({...start,yaw:Math.atan2(to.x-start.x,start.z-to.z),y:0,speed:0,pitch:0,roll:0});
    const dt=1/60;
    let exposed=0;
    for(let x=offshore.x-3;x>surf.x+4;x-=3.85*.5*dt){
      const z=surf.z;
      exposed+=dt*surfaceExposure(Math.abs(x-surf.x),Math.hypot(x-sand.x,z-sand.z),beachWaterline(x,z));
    }
    assert(exposed<.5,`surface approach should leave time to dive, filled ${exposed}`);
    assert(surfaceExposure(0,43,30)>0,"lingering on the surface at the breakers can expose Léo");
    function runCourse(start,points,topSpeed,withPatrol=false,delay=0){
      let elapsed=0,hull=100,nextVolley=patrolGrace,minSeparation=Infinity;
      const boat=poseAt(start,points[0].at);
      const patrols=withPatrol?patrolSpawns.map(at=>poseAt(at,start)):[];
      function advance(input){
        stepBoat(boat,input,dt,coast,0,topSpeed,patrols);
        elapsed+=dt;
        for(const [i,patrol] of patrols.entries()){
          const flank=patrolFlank(patrol,boat,i);
          stepBoat(patrol,steerBoat(patrol,flank.at),dt,coast,0,flank.speed,[boat,patrols[1-i]]);
          const separation=Math.hypot(boat.x-patrol.x,boat.z-patrol.z);
          minSeparation=Math.min(minSeparation,separation);
          const damage=patrolVolleyDamage(separation);
          if(damage&&elapsed>nextVolley){
            hull-=damage;
            nextVolley=elapsed+patrolVolleyInterval;
          }
        }
      }
      while(elapsed<delay)advance({throttle:0,steer:0});
      for(const {at,radius} of points){
        while(Math.hypot(boat.x-at.x,boat.z-at.z)>=radius&&elapsed<60)advance(steerBoat(boat,at));
        assert(elapsed<60,`boat course blocked before ${at.x},${at.z} (stopped at ${boat.x.toFixed(1)},${boat.z.toFixed(1)})`);
      }
      if(withPatrol){
        assert(minSeparation>=10,"launches never cross the skiff’s hull");
        assert(hull>=35,`escape should leave a usable hull, got ${hull}`);
        assert(hull<100,"launches can damage the skiff during a driven escape");
      }
      return {elapsed,hull,minSeparation};
    }
    for(const spawn of patrolSpawns)assert(region.isOcean(spawn.x,spawn.z),"patrol launches spawn afloat");
    const ride=runCourse(departure,approach.map(at=>({at,radius:8})),18);
    const course=[{at:{x:-970,z:7360},radius:14},{at:{x:-995,z:7480},radius:6},{at:{...colony,x:-1043},radius:9}];
    const escape=runCourse(offshore,course,24,true);
    const delayed=runCourse(offshore,course,24,true,12);
    console.log(`Intro ${ride.elapsed.toFixed(1)} s. Escape ${escape.elapsed.toFixed(1)} s at ${escape.hull}% hull. After 12 s at idle: ${delayed.hull}% hull at landing.`);
    console.log(`Closest launch pass ${Math.min(escape.minSeparation,delayed.minSeparation).toFixed(1)} m`);
    console.log("Boat floats, turns, beaches, and stops before the promenade");
  }
}finally{await server.close();}
