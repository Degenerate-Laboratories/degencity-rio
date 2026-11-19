import assert from "node:assert/strict";
import {createServer} from "vite";

const server = await createServer({server:{middlewareMode:true,hmr:false},appType:"custom",logLevel:"error"});
try {
  const {buildStreetWalks,walkPosition} = await server.ssrLoadModule("/src/world/pedestrian-routes.ts");
  const {getDistrict} = await server.ssrLoadModule("/src/world/geography.ts");
  const {region} = await server.ssrLoadModule("/src/world/regional.ts");
  const pathRoad = (id,points) => ({id,points,width:2,kind:"footway",name:""});
  const flat = {canMove:()=>true,groundHeight:()=>0};
  const corner = [pathRoad("west",[[0,0],[20,0]]),pathRoad("north",[[20,0],[20,35]])];
  const route = buildStreetWalks(corner,flat,{x:0,z:0})[0];
  assert.equal(route.length,55);
  assert.deepEqual(walkPosition(route,12),{x:12,z:0,yaw:Math.PI/2});
  assert.deepEqual(walkPosition(route,30),{x:20,z:10,yaw:0});
  assert.deepEqual(buildStreetWalks(corner,flat,{x:0,z:0})[0],route);

  const obstructed = {canMove: x => x<13 || x>18,groundHeight:x=>x>36 ? 5 : 0};
  const pieces = buildStreetWalks([pathRoad("quay",[[0,0],[60,0]])],obstructed,{x:0,z:0});
  assert.equal(pieces.length,3);
  for(const path of pieces){
    const start=walkPosition(path,0);
    for(let s=0;s<path.length;s+=.2){
      const pos=walkPosition(path,s);
      assert.ok(obstructed.canMove(pos.x));
      assert.equal(obstructed.groundHeight(pos.x),obstructed.groundHeight(start.x));
    }
  }
  for(const id of region.detailIds){
    const district=getDistrict(id);
    const paths=buildStreetWalks(district.roads,district,district.spawn);
    assert.ok(paths.some(path=>path.length>30),id+" has no continuous public walking route");
    console.log(id,paths.length+" walking routes; longest",Math.round(Math.max(...paths.map(p=>p.length)))+" m");
  }
}finally{await server.close();}
