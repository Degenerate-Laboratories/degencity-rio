import assert from "node:assert/strict";
import {createServer} from "vite";

const server=await createServer({configLoader:"runner",server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {isBeach}=await server.ssrLoadModule("/src/world/beach-ground.ts");
  if(process.argv.includes("--survey")){
    for(const z of [7040,7050,7480,7950,7990]){
      console.log(z,Array.from({length:26},(_,i)=>-1100+i*10).map(x=>[x,
        region.isOcean(x,z)?"water":isBeach(x,z)?"sand":"land",region.groundHeight(x,z).toFixed(1)]));
    }
  }else{
    const {stepBoat,steerBoat}=await server.ssrLoadModule("/src/world/boat-motion.ts");
    const {approach,departure,sand,surf,offshore,colony,landing}=await server.ssrLoadModule("/src/campaign/gang-boat-places.ts");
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
    function runCourse(start,points){
      let elapsed=0;
      const first=points[0].at;
      const boat={...start,yaw:Math.atan2(first.x-start.x,start.z-first.z),y:0,speed:0,pitch:0,roll:0};
      for(const {at,radius} of points){
        while(Math.hypot(boat.x-at.x,boat.z-at.z)>=radius&&elapsed<60){
          stepBoat(boat,steerBoat(boat,at),1/60,coast,0);
          elapsed+=1/60;
        }
        assert(elapsed<60,`boat course blocked before ${at.x},${at.z} (stopped at ${boat.x.toFixed(1)},${boat.z.toFixed(1)})`);
      }
      return elapsed;
    }
    const ride=runCourse(departure,approach.map(at=>({at,radius:8})));
    const escape=runCourse(offshore,[{at:{x:-970,z:7360},radius:14},{at:{x:-995,z:7480},radius:6},{at:{...colony,x:-1043},radius:9}]);
    console.log(`Intro ${ride.toFixed(1)} s and escape ${escape.toFixed(1)} s in the boat simulation`);
    console.log("Boat floats, turns, beaches, and stops before the promenade");
  }
}finally{await server.close();}
