// Height along a road: node scripts/road-profile.mjs <road id> [step m]. Ground height under the centre line and grade.
import {createServer} from "vite";
const [id,stepArg]=process.argv.slice(2),step=Number(stepArg??40);
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const road=region.roads.find(r=>r.id===id);if(!road)throw new Error("no road "+id);
  let along=0,next=0,prev;
  for(let i=1;i<road.points.length;i++){
    const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],len=Math.hypot(bx-ax,bz-az);
    for(;next<=along+len;next+=step){
      const t=(next-along)/len,x=ax+(bx-ax)*t,z=az+(bz-az)*t,y=region.terrainHeight(x,z);
      console.log(`${String(next).padStart(5)} m  (${Math.round(x)}, ${Math.round(z)})  y ${y.toFixed(1)}${prev!==undefined?`  grade ${((y-prev)/step*100).toFixed(0)}%`:""}`);prev=y;
    }
    along+=len;
  }
}finally{await server.close();}
