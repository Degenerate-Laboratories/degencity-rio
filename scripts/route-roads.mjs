import {createServer} from "vite";
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {courseThrough}=await server.ssrLoadModule("/src/world/circuits.ts");
  const via=process.argv[2].split(";").map(p=>p.split(",").map(Number));
  const pts=courseThrough(via);let s=0,prev,lastName,from=0;
  for(const p of pts){
    if(prev)s+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;
    const r=region.nearbyRoad(p.x,p.z,true)?.s?.road;const name=(r?.name||r?.kind||"?")+(r?.tunnel?" [tunnel]":r?.bridge?" [bridge]":"");
    if(name!==lastName){console.log(`${Math.round(s)} m  (${Math.round(p.x)}, ${Math.round(p.z)}) y=${p.y.toFixed(1)}  ${name}`);lastName=name;}
  }
}finally{await server.close();}
