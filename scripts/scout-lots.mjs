// Open, flat lots beside a road: node scripts/scout-lots.mjs <road id> [lot size m]. Lists candidates by flatness.
import fs from "node:fs";
import {createServer} from "vite";
const [id,sizeArg]=process.argv.slice(2),size=Number(sizeArg??22),half=size/2;
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const road=region.roads.find(r=>r.id===id);if(!road)throw new Error("no road "+id);
  const cs=region.cellSize,houses=new Map();
  const near=(x,z)=>{const k=Math.floor(x/cs)+"_"+Math.floor(z/cs);
    if(!houses.has(k)){const f=`src/world/data/blocks/${k}.json`,[i,j]=k.split("_").map(Number);
      houses.set(k,fs.existsSync(f)?JSON.parse(fs.readFileSync(f)).map(([,, ...rings])=>{const r=rings[0],p=[];for(let n=0;n+1<r.length;n+=2)p.push([i*cs+r[n]/2,j*cs+r[n+1]/2]);return p;}):[]);}
    return houses.get(k);};
  const inside=(p,x,z)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c;};
  const out=[];let along=0;
  for(let i=1;i<road.points.length;i++){
    const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],len=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/len,uz=(bz-az)/len;
    for(let d=0;d<len;d+=8)for(const side of [1,-1])for(const off of [road.width/2+half+2,road.width/2+half+8]){
      const x=ax+ux*d-uz*off*side,z=az+uz*d+ux*off*side,hs=[];let blocked=false;
      for(let gx=-half;gx<=half&&!blocked;gx+=2)for(let gz=-half;gz<=half;gz+=2){
        const px=x+gx,pz=z+gz;hs.push(region.terrainHeight(px,pz));
        if(near(px,pz).some(p=>inside(p,px,pz))||region.segmentsAt(px,pz).some(s=>{const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=Math.max(0,Math.min(1,((px-s.a[0])*dx+(pz-s.a[1])*dz)/(dx*dx+dz*dz)));return Math.hypot(px-s.a[0]-dx*t,pz-s.a[1]-dz*t)<s.road.width/2+1;})){blocked=true;break;}
      }
      if(!blocked)out.push({x:Math.round(x),z:Math.round(z),along:Math.round(along+d),side,rise:+(Math.max(...hs)-Math.min(...hs)).toFixed(1),y:+region.terrainHeight(x,z).toFixed(1)});
    }
    along+=len;
  }
  out.sort((a,b)=>a.rise-b.rise);
  const picked=[];for(const c of out)if(picked.length<12&&!picked.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<40))picked.push(c);
  console.log(`${out.length} open ${size} m lots beside ${road.name}; flattest, 40 m apart:`);
  for(const c of picked)console.log(`  (${c.x}, ${c.z})  ${c.along} m along, side ${c.side}, ground ${c.y} m, rise across lot ${c.rise} m`);
}finally{await server.close();}
