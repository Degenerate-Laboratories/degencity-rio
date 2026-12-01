// Bakes the road grade (src/world/road-grade.ts) into src/world/data/road-grade.b64, so the game reads it at boot.
// --check fails when the bake does not match the map data (then run without it, or make bake-road-grade).
import {writeFileSync,readFileSync,existsSync} from "node:fs";
import {createServer} from "vite";
const out=new URL("../../src/world/data/road-grade.b64",import.meta.url),check=process.argv.includes("--check");
if(!existsSync(out))writeFileSync(out,"");
globalThis.__solveRoadGrade=true;
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  await server.ssrLoadModule("/src/world/regional.ts");
  const {RoadGrade}=await server.ssrLoadModule("/src/world/road-grade.ts");
  const {encodeGrade}=await server.ssrLoadModule("/src/world/road-grade-bake.ts");
  const s=RoadGrade.solved;if(!s)throw new Error("No road grade was solved");
  const bytes=encodeGrade(s.print,s.h,s.level);
  if(check){
    const had=Buffer.from(readFileSync(out,"utf8").trim(),"base64"),view=new DataView(had.buffer,had.byteOffset,had.byteLength);
    if(had.length<12||view.getUint32(0,true)!==s.print||had.length!==bytes.length){console.error("road-grade.b64 is stale: run make bake-road-grade");process.exitCode=1;}
    else console.log("road-grade.b64 matches the map data");
  }else{writeFileSync(out,Buffer.from(bytes).toString("base64")+"\n");console.log(`road-grade.b64: ${s.h.length} heights, ${s.level.length} edges, ${bytes.length} bytes`);}
}finally{await server.close();}
