// Scan both wheel tracks as well as the centre of every ordinary street.
// RIO_REPORT=/tmp/road-issues.json node tools/world/audit-roads.mjs
// Raised and underground stretches have separate meshes, checked in check-road-layers.
import assert from "node:assert/strict";
import {createServer} from "vite";
import {loadRoadSurfaces} from "./road-surfaces.mjs";
import {writeFileSync} from "node:fs";
const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",optimizeDeps:{noDiscovery:true},logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {getDistrict}=await server.ssrLoadModule("/src/world/geography.ts");
  const tiles=await loadRoadSurfaces(server,region);
  console.log("tiles",tiles);
  const problems={},stats={},samples=[];
  let length=0,count=0,ways=0;
  for(const road of region.roads){
    if(!isSurfaceStreet(road))continue;
    ways++;
    let along=0,next=0,prev,foot;
    for(let i=1;i<road.points.length;i++){
      const [ax,az]=road.points[i-1],[bx,bz]=road.points[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(!len)continue;
      for(;next<along+len;next++){
        const t=(next-along)/len,x=ax+t*dx,z=az+t*dz;
        if(!region.inside(x,z)||region.grade.piece(road,next).kind){prev=foot=undefined;continue;}
        const area=region.districtAt(x,z)??"regional";
        count++;
        const category=stats[area]??={samples:0};category.samples++;
        const y=region.streetHeight(x,z,"road"),w=Math.min(.8,road.width*.35);
        const lx=x+w*dz/len,lz=z-w*dx/len,rx=x-w*dz/len,rz=z+w*dx/len;
        const left=region.streetHeight(lx,lz,"road"),right=region.streetHeight(rx,rz,"road");
        const flag=(type,n=1)=>{
          category[type]=(category[type]??0)+1;
          const p=problems[type]??={total:0,worst:0,roads:{}};
          p.total++;p.worst=Math.max(p.worst,n);
          const r=p.roads[road.id]??={name:road.name,kind:road.kind,hits:0,max:0};
          r.hits++;
          if(n>r.max)Object.assign(r,{max:n,x,z,y,station:next});
          if(process.env.RIO_REPORT)samples.push({type,id:road.id,name:road.name,kind:road.kind,x,z,y,prev,n,left,right,station:next,area});
        };
        if(y===undefined)flag("uncovered");
        else {
          if(left===undefined||right===undefined){
            // A terminal or a plaza can intentionally reserve the edge of an approach.
            const reserved=(a,b)=>{
              const id=region.districtAt(a,b);
              if(!id)return false;
              const o=region.offset(id);
              return getDistrict(id).isReserved(a-o.x,b-o.z);
            };
            flag((left!==undefined||reserved(lx,lz))&&(right!==undefined||reserved(rx,rz))?"venueEdge":"tyreGap");
          }
          foot=region.groundHeight(x,z,foot??y);
          if(Math.abs(foot-y)>.4)flag("floor",Math.abs(foot-y));
          if(Math.abs(left-right)>.35)flag("roll",Math.abs(left-right));
          if(Math.abs(prev-y)>.32)flag("step",Math.abs(prev-y));
          const blocked=!region.canMove(x,z,.87,false,false);
          const walking=!region.canMove(x,z,.34),traffic=!region.canMove(x,z,.87,true);
          if(blocked&&walking&&traffic&&region.isOcean(x,z)&&next===0)flag("shoreEnd");
          else {
            if(blocked)flag("blocked");
            if(walking)flag("pedestrian");
            if(traffic)flag("traffic");
          }
        }
        if(y===undefined)foot=undefined;
        prev=y;
      }
      along+=len;
    }
    length+=along;
  }
  console.log({ways,length,count});console.table(stats);
  for(const [type,p] of Object.entries(problems)){
    console.log(type,p.total,p.worst,Object.keys(p.roads).length,"ways");
    for(const [id,r] of Object.entries(p.roads).sort((a,b)=>b[1].hits-a[1].hits).slice(0,8))
      console.log(id,r.name??r.kind,r.hits,r.max.toFixed(2),r.x.toFixed(1),r.z.toFixed(1));
  }
  if(process.env.RIO_REPORT)writeFileSync(process.env.RIO_REPORT,JSON.stringify({ways,length,count,stats,problems,samples}));
  assert.ok(ways>0 && count>0 && region.detailIds.every(id=>stats[id]?.samples),"Incomplete road scan");
  for(const kind of ["uncovered","blocked","pedestrian","traffic","tyreGap"])
    assert.equal(problems[kind]?.total??0,0,kind+" on a public road");
  for(const kind of ["roll","step","floor"])
    assert.ok((problems[kind]?.worst??0)<1,"Metre-scale "+kind+" on a public road");
}finally{await server.close();}
