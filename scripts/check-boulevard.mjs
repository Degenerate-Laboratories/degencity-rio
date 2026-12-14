// Keep planting off the exact street triangles used by both rendering and tyre contact.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {readStreetPlan,StreetHeights}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {boulevardBeds,blocksBoulevardBed}=await server.ssrLoadModule("/src/world/boulevard-plan.ts");
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const raw=await readFile("src/world/data/street-deck.bin");
  const deck=readStreetPlan(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),tiles=new Map();
  const sample=(x,z)=>{
    const key=Math.floor(x/deck.cell)+"_"+Math.floor(z/deck.cell),t=deck.tiles.get(key);
    if(!t)return undefined;
    let tile=tiles.get(key);
    if(!tile){tile=new StreetHeights(t,deck.scale,deck.cell,new Float32Array(t.xy.length/2));tiles.set(key,tile);}
    return tile.at(x,z);
  };
  assert.ok(boulevardBeds.length>=12);
  let checks=0;
  for(const b of boulevardBeds){
    assert.ok(Math.abs(b.dx*b.dx+b.dz*b.dz-1)<.00001);
    assert.ok(b.radius>=1.5 && b.radius<=2.5 && b.half<8);
    for(const r of [.34,1.15])assert.equal(region.canMove(b.x,b.z,r,r>1),false);
    for(let u=-b.half-b.radius-.95;u<=b.half+b.radius+.95;u+=.45){
      for(let v=-b.radius-.95;v<=b.radius+.95;v+=.45){
        const d=Math.hypot(Math.max(Math.abs(u)-b.half,0),v);
        if(d>b.radius+.95)continue;
        const x=b.x+b.dx*u-b.dz*v,z=b.z+b.dz*u+b.dx*v;
        assert.ok(sample(x,z)===undefined,"Plant bed or clearance ring overlaps paved street");
        if(d<b.radius+.3)assert.ok(blocksBoulevardBed(x,z,.34),"Missing plant bed collision");
        checks++;
      }
    }
    for(const sign of [-1,1]){
      let paved=false;
      for(let step=1;step<=24;step++){
        const x=b.x-sign*b.dz*step,z=b.z+sign*b.dx*step;
        if(sample(x,z)!==undefined && region.canMove(x,z,.95,true)){paved=true;break;}
      }
      assert.ok(paved,"No driveable lane alongside median");
    }
  }
  console.log(boulevardBeds.length+" raised medians, "+checks+" samples of curb, planting and lane clearance passed");

  // The promenade has authored concessions. Its mapped lots must not grow apartment
  // shells in streamed blocks, the distant skyline, or the central Copa district.
  const {isPromenadeFacility,promenadeLevel}=await server.ssrLoadModule("/src/world/beach-ground.ts");
  const lot=(x,z)=>[[x-2,z-2],[x+2,z-2],[x+2,z+2],[x-2,z+2]];
  for(const [x,z] of [[-549.9,6293.5],[-603.6,6352.1],[1253.3,5267.9]]){
    assert.ok(isPromenadeFacility(lot(x,z)));
    assert.ok(isPromenadeFacility(lot(Math.round(x),Math.round(z))));
  }
  assert.ok(!isPromenadeFacility(lot(-564,6281)),"Inland frontage removed");
  for(const [x,z] of [[-781.6,6599.9],[-867.2,6740.9]]){
    assert.ok(region.canMove(x,z,.34),"Phantom district building collision");
    assert.equal(region.flightFloor(x,z),-Infinity,"Phantom district roof");
  }
  const x=-555.9,z=6289;
  assert.equal(region.groundHeight(x,z),region.terrainHeight(x,z)+promenadeLevel);
  assert.ok(promenadeLevel>sample(x,z),"Ordinary sidewalk covers the mosaic");
  console.log("Copa and Leme promenade lots, roofs, collision and paving passed");
} finally {await server.close();}
