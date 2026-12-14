// Drive the real lane graph and classic traffic through every countdown in
// Node. Stand in for the renderer only, recording what it was asked to draw.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "vite";

const server=await createServer({
  configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",logLevel:"error",
  plugins:[{name:"record-traffic",enforce:"pre",load(id){
    if(id.endsWith("/world/traffic-art.ts"))return `
      export function createTrafficArt(){
        const group={userData:{}};
        return {group,update(cars){group.drawn=cars},dispose(){}};
      }`;
  }}],
});
try{
  const load=path=>server.ssrLoadModule("/src/world/"+path+".ts");
  const {region}=await load("regional");
  const {streetRaceCourse,raceStarts}=await load("circuits");
  const {createTraffic}=await load("traffic");
  const {createRaceStartClosure}=await load("traffic/race-start");
  const {bootDone}=await load("booted");
  const {dimensions}=await load("traffic-fleet");
  // A bus nose reaching into a cross street and an abandoned car are both
  // obstacles. Keep through traffic, responders and the bridge above moving.
  const gate={x:0,y:0,z:0,fx:0,fz:-1,half:4};
  const sedan={x:0,y:0,z:0,yaw:0,type:"sedan",done:false};
  const bus={...sedan,x:11,yaw:-Math.PI/2,type:"bus"};
  const wreck={...sedan,z:34,seized:true};
  const above={...sedan,y:6},chase={...sedan,chase:gate},parallel={...sedan,x:10};
  const approach={...sedan,z:50},leaving={...sedan,z:-72};
  const closure=createRaceStartClosure([bus,wreck,above,chase,parallel,approach,leaving]);
  const race={gates:[gate],state:"countdown",clock:3};
  const removed=[];
  closure.sync(race,c=>removed.push(c));
  assert.deepEqual(removed,[bus,wreck]);
  assert.ok(Math.abs(closure.gap(approach)-(15-dimensions.sedan.length/2))<1e-6);
  assert.equal(closure.gap(leaving),Infinity);
  assert.equal(closure.gap(parallel),Infinity);
  closure.sync(undefined);
  assert.equal(closure.gap(approach),Infinity,"cancelling reopens immediately");
  closure.sync(race);
  assert.ok(Number.isFinite(closure.gap(approach)),"restart closes again");
  const packed=readFileSync("src/world/data/lanes.bin");
  globalThis.fetch=async()=>new Response(packed);
  bootDone();
  for(const mode of ["lanes","classic"]){
    globalThis.location={search:"?traffic="+mode};
    const traffic=createTraffic(region,{canMove:()=>true,groundHeight:(x,z)=>region.groundHeight(x,z)},raceStarts[0]);
    await new Promise(resolve=>setImmediate(resolve));
    let cleared=0,braking=0,resumed=0;
    for(const event of raceStarts){
      const {gates,grid}=streetRaceCourse(event),g=gates[0];
      const view={...grid(1),mode:"drive",heading:Math.atan2(g.fx,-g.fz)};
      traffic.reset(view);
      const race={gates,state:"countdown",clock:3};
      function inBox(car){
        const x=car.x-g.x,z=car.z-g.z,along=x*g.fx+z*g.fz,across=z*g.fx-x*g.fz;
        return Math.abs(car.y-g.y)<3.5&&along>=-35&&along<=65&&Math.abs(across)<=g.half+dimensions[car.type].width/2;
      }
      const near=()=>traffic.vehiclesNear(g.x,g.z,100);
      const bound=new Set(near());
      const drop=car=>{if(bound.delete(car))cleared++;};
      const held=new Set();
      for(let i=0;i<210;i++){
        race.state=i<90?"countdown":"running";
        race.clock=Math.abs(i-90)/30;
        traffic.reserveStart(race,drop);
        assert.ok(![...bound].some(inBox),event.id+" pre-physics clearance");
        traffic.update(1/30,view);
        assert.ok(!near().some(inBox),event.id+" physical clearance");
        assert.ok(!traffic.group.drawn.some(inBox),event.id+" visual clearance");
        for(const car of near())if(car.why==="race"&&car.braking)held.add(car);
      }
      assert.ok(traffic.group.drawn.length>5,event.id+" city stays active");
      braking+=held.size;
      race.clock=4;
      traffic.reserveStart(race,drop);
      for(let i=0;i<240;i++)traffic.update(1/30,view);
      resumed+=near().filter(inBox).length;
      traffic.reserveStart(undefined);
    }
    assert.ok(cleared>0&&resumed>0,mode+" clears and reopens the grid");
    if(mode==="lanes")assert.ok(braking>0,"approaching traffic yields");
    console.log(mode,raceStarts.length+" grids",cleared+" released bodies",...(mode==="lanes"?[braking+" yielding"]:[]),resumed+" back on grid");
    traffic.dispose();
  }
}finally{
  await server.close();
}
