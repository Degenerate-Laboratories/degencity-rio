// Run a script against the game's region: node cityscan/probe.mjs <script.mjs>. The script default-exports async ({region,load,decks,fs,root})=>{}.
import fs from "node:fs";
import {createServer} from "vite";
const root=new URL("../",import.meta.url).pathname;
const server=await createServer({root,server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const load=p=>server.ssrLoadModule(p);
  const t0=performance.now();
  const {region}=await load("/src/world/regional.ts");
  console.error("region ready in",Math.round(performance.now()-t0),"ms");
  const {readStreetPlan,StreetHeights}=await load("/src/world/street-plan.ts");
  const decks=()=>{
    const packed=fs.readFileSync(root+"src/world/data/street-deck.bin");
    const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
    for(const [key,tile] of tiles){
      const heights=new Float32Array(tile.xy.length/2);
      for(let i=0;i<heights.length;i++)heights[i]=region.terrainHeight(tile.ix*cell+tile.xy[2*i]/scale,tile.iz*cell+tile.xy[2*i+1]/scale);
      region.setStreetHeights(key,new StreetHeights(tile,scale,cell,heights));
    }
  };
  await (await import(new URL(process.argv[2],"file://"+process.cwd()+"/").href)).default({region,load,decks,fs,root});
}finally{await server.close();}
