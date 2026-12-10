// Ground heights at points: node scripts/probe-heights.mjs "x,z;x,z;..."
import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  for(const p of process.argv[2].split(";")){const [x,z]=p.split(",").map(Number);const r=region.nearbyRoad(x,z,true)?.s?.road;
    console.log(`(${x}, ${z})  graded ${region.terrainHeight(x,z).toFixed(2)}  natural ${region.terrainHeight(x,z,false).toFixed(2)}  ${r?r.name+" "+r.kind:""}`);}
}finally{await server.close();}
