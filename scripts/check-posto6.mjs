// Run with node scripts/check-posto6.mjs. The in-game shots run separately via dopa-scenes.mjs.
import assert from "node:assert/strict";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {dopaPoint,dopaLocal,dopaSite,dopaRoof,dopaBlock}=await server.ssrLoadModule("/src/world/dopa-site.ts");
  const {readCampaign}=await server.ssrLoadModule("/src/campaign/save.ts");
  const {readPhone}=await server.ssrLoadModule("/src/client/phone/inbox.ts");
  const {arrivalParking}=await server.ssrLoadModule("/src/campaign/motorcycle-parking.ts");
  const {lunchQueue,lidoKerb}=await server.ssrLoadModule("/src/world/copa-workplaces.ts");

  const clear=(x,z)=>{const p=dopaPoint(x,z);return region.canMove(p.x,p.z,.38);};
  for(let x=dopaBlock.left;x<=dopaBlock.right;x+=.2)assert.ok(clear(x,9),"Sidewalk blocked");
  for(let z=1;z<25;z+=.2)assert.ok(clear(0,z),"Lobby entrance blocked");
  for(const p of [[-7,1],[14,1],[0,-8],[-3.5,4.7],[3.5,4.7]])assert.ok(!clear(...p),"Solid block missing");
  assert.equal(region.flightFloor(dopaSite.x,dopaSite.z),region.terrainHeight(dopaSite.x,dopaSite.z)+dopaRoof);
  const old={opening:"routes",track:"police",flags:{policeDetained:true},steps:{policeStep:2},
    lastPlace:{x:-736.2,z:6410,name:"Holding cell",yaw:0},bikePlace:{...dopaPoint(10,-1),yaw:1}};
  const save=readCampaign(old),local=dopaLocal(save.lastPlace.x,save.lastPlace.z);
  assert.ok(Math.hypot(local.x-2.8,local.z+2)<.001,"Old detainee lost the cell");
  assert.ok(region.canMove(save.bikePlace.x,save.bikePlace.z),"Old bike stranded inside block");
  assert.deepEqual(readCampaign(save).lastPlace,save.lastPlace,"Moved a current save");
  const name="DOPA · entrance";
  assert.deepEqual(readPhone({waypoint:{name,x:-739,z:6418.4}}).waypoint,{name,...dopaPoint(0,6.4)});
  for(const stop of [dopaSite,lunchQueue,lidoKerb]){
    const car=arrivalParking(stop);
    assert.ok(car&&Math.hypot(car.x-stop.x,car.z-stop.z)>=15,"No street parking clear of foot destination");
    const road=region.nearbyRoad(car.x,car.z,true);
    assert.ok(road.distance<road.s.road.width/2&&!region.isOcean(car.x,car.z));
  }
  console.log("Posto 6 facade access, solid wings, roof, legacy relocation and street parking passed.");
}finally{await server.close();}
