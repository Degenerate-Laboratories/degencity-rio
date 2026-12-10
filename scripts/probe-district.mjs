// Which district owns each point: node scripts/probe-district.mjs "x,z;x,z"
import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  for(const p of process.argv[2].split(";")){const [x,z]=p.split(",").map(Number);console.log(p,region.districtAt(x,z));}}finally{await server.close();}
