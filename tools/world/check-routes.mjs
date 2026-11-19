// Exercise the same directed graph and three contact circles as the player's car.
import fs from "node:fs";
import assert from "node:assert/strict";
import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {readStreetPlan,StreetHeights,isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const packed=fs.readFileSync("src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  const decks=new Map();
  for(const [key,tile] of tiles){
    const heights=new Float32Array(tile.xy.length/2);
    for(let i=0;i<heights.length;i++){
      const x=tile.ix*cell+tile.xy[2*i]/scale,z=tile.iz*cell+tile.xy[2*i+1]/scale;
      heights[i]=region.terrainHeight(x,z);
    }
    const surface=new StreetHeights(tile,scale,cell,heights);
    decks.set(key,surface);region.setStreetHeights(key,surface);
  }
  const arcos=await server.ssrLoadModule("/src/world/lapa-aqueduct.ts");
  const read=path=>JSON.parse(fs.readFileSync(path,"utf8"));
  const reserved=new Set([154966398,59994150,...read("src/world/data/arcos.json").parts.map(p=>Number(p.id))]);
  for(const d of Object.values(read("src/world/data/districts.json"))){
    for(const b of d.buildings)assert.ok(!reserved.has(Number(b.id.split("/")[1])),"Landmark leaked into a detailed generic footprint");
  }
  for(const file of fs.readdirSync("src/world/data/blocks"))for(const [id] of read("src/world/data/blocks/"+file)){
    assert.ok(!reserved.has(id),"Landmark leaked into a regional generic footprint");
  }
  let samples=0,asphaltSamples=0;
  const failures=[];
  for(const from of region.detailIds)for(const to of region.detailIds){
    if(from===to)continue;
    const car=region.car(from),dest=region.car(to),path=region.route(car,dest);
    assert.ok(path.length>1,from+" to "+to+" should be connected");
    let meters=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
      if(!l)continue;
      for(let j=0;j<=Math.ceil(l/2);j++){
        const t=j/Math.ceil(l/2),x=a[0]+dx*t,z=a[1]+dz*t;samples++;
        const near=region.nearbyRoad(x,z,true);
        if(near.s && isSurfaceStreet(near.s.road)){
          const key=Math.floor(x/cell)+"_"+Math.floor(z/cell);
          assert.notEqual(decks.get(key)?.at(x,z,"road"),undefined,`Missing rendered road on ${from}–${to} at ${x},${z}`);
          asphaltSamples++;
        }
        for(const axle of [-1.03,0,1.03]){
          const xx=x+axle*dx/l,zz=z+axle*dz/l;
          if(!region.canMove(xx,zz,.87,true)||arcos.aqueductBlocks(xx,zz,.87)){
            if(failures.length<16)failures.push([from,to,Math.round(x*10)/10,Math.round(z*10)/10,region.districtAt(x,z)]);
            break;
          }
        }
      }
      meters+=l;
    }
    if(from==="lapa")console.log(to,Math.round(meters)+" m",path.length+" source vertices");
  }
  assert.deepEqual(failures,[], "Traffic-lane centreline obstruction");
  console.log("30 directed trips,",samples,"positions with three chassis contact points each,",asphaltSamples,"samples on rendered at-grade asphalt");
}finally{await server.close();}
