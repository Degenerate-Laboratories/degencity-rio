import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try {
  const {aqueductBlocks,archesView}=await server.ssrLoadModule("/src/world/lapa-aqueduct.ts");
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {getDistrict}=await server.ssrLoadModule("/src/world/geography.ts");
  const mapped=JSON.parse(await readFile("src/world/data/arcos.json","utf8"));
  const [a,b]=mapped.centerline, length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
  const pos=(s,n=0)=>[a[0]+tx*s-tz*n,a[1]+tz*s+tx*n];
  const pier=mapped.parts.filter(p=>p.role==="pilastras nível inferior").map(part=>{
    const ds=part.ring.map(([x,z])=>(x-a[0])*tx+(z-a[1])*tz);
    return [Math.min(...ds),Math.max(...ds)];
  }).sort((a,b)=>a[0]-b[0]);
  assert.equal(pier.length,40);
  let crossings=0;
  for(let i=0;i<pier.length-1;i++){
    const [lo,hi]=pier[i];
    assert.ok(aqueductBlocks(...pos((lo+hi)/2),.29),"A mapped pier must stop the player");
    const s=(hi+pier[i+1][0])/2;
    for(let n=-2.4;n<=2.4;n+=.3){
      const [x,z]=pos(s,n);
      assert.equal(aqueductBlocks(x,z,.29),false,"Open vault contains a solid");
      assert.ok(region.canMove(x,z,.29,false),"Terrain or building blocks a vaulted passage at "+[x,z]);
      assert.ok(Math.abs(region.groundHeight(x,z)-10.5)<.75,"Pier ground misses its mapped footing");
    }
    crossings++;
  }
  assert.ok(region.canMove(archesView.x,archesView.z,.29,false),"Plaza arrival is obstructed");
  assert.ok(!getDistrict("lapa").map.buildings.some(b=>b.id.split("/").includes("154966398")));
  console.log(crossings+" mapped inter-pier passages are open from both sides; solid piers, plaza arrival and ground datum verified.");
}finally{await server.close();}
