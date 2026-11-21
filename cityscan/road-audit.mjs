// Drive every drivable road of the regional map on paper and rank where a car would be stopped, left without
// asphalt, jolted or dropped at a dead end. Usage: node cityscan/road-audit.mjs  (make -C cityscan roads)
// Writes cityscan/out/road-audit.json and prints the worst places with a review link for each.
import fs from "node:fs";
import {createServer} from "vite";

const root=new URL("../",import.meta.url).pathname,out=new URL("./out/",import.meta.url).pathname;
const STEP=2,RADIUS=.87,AXLES=[-1.03,0,1.03];
// Racing happens on the big roads: a break there costs more than one in a service lane.
const WEIGHT={motorway:5,trunk:5,primary:4,secondary:3,tertiary:2,residential:1,unclassified:1,living_street:1,service:.5};
const SEVERITY={blocked:3,"no asphalt":2,jolt:2,"dead end":1};
const server=await createServer({root,server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {readStreetPlan,StreetHeights,isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {aqueductBlocks}=await server.ssrLoadModule("/src/world/lapa-aqueduct.ts");
  const {getDistrict}=await server.ssrLoadModule("/src/world/geography.ts");
  // The same rendered street deck the game drives on.
  const packed=fs.readFileSync(root+"src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  const decks=new Map();
  for(const [key,tile] of tiles){
    const heights=new Float32Array(tile.xy.length/2);
    for(let i=0;i<heights.length;i++)heights[i]=region.terrainHeight(tile.ix*cell+tile.xy[2*i]/scale,tile.iz*cell+tile.xy[2*i+1]/scale);
    const surface=new StreetHeights(tile,scale,cell,heights);decks.set(key,surface);region.setStreetHeights(key,surface);
  }
  const [lon0,lat0]=getDistrict("lapa").map.origin,east=111320*Math.cos(lat0*Math.PI/180),north=110760;
  const roads=region.roads.filter(r=>WEIGHT[r.kind]);
  // Where drivable roads meet: a major road whose end touches nothing is a dead end.
  const joins=new Map();
  for(const r of roads)for(const [x,z] of [r.points[0],r.points.at(-1)])for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const key=(Math.round(x/2)+i)+","+(Math.round(z/2)+j);joins.set(key,(joins.get(key)??new Set()).add(r.id));
  }
  const vertices=new Map();
  for(const r of roads)for(const [x,z] of r.points){const key=Math.round(x/2)+","+Math.round(z/2);vertices.set(key,(vertices.get(key)??new Set()).add(r.id));}
  const issues=[],metres={},totals={};
  const place=(x,z)=>({x:Math.round(x*10)/10,z:Math.round(z*10)/10,lat:+(lat0-z/north).toFixed(6),lon:+(lon0+x/east).toFixed(6)});
  for(const road of roads){
    const w=WEIGHT[road.kind],lanes=road.oneway?[0]:[-road.width/4,road.width/4];
    let run=null,previous=null,along=0;
    const close=()=>{if(run){issues.push(run);run=null;}};
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);if(l<.01)continue;
      const ux=dx/l,uz=dz/l,n=Math.max(1,Math.ceil(l/STEP));
      for(let j=i===1?0:1;j<=n;j++){
        const x=a[0]+dx*j/n,z=a[1]+dz*j/n;
        // A road leaving the map is not a break: stop measuring within a car length of the boundary.
        if(AXLES.some(t=>!region.inside(x+t*4*ux,z+t*4*uz))){close();previous=null;continue;}
        metres[road.kind]=(metres[road.kind]??0)+l/n;
        let type=null;
        for(const side of lanes){
          const lx=x-uz*side,lz=z+ux*side;
          if(AXLES.some(t=>!region.canMove(lx+t*ux,lz+t*uz,RADIUS,true)||aqueductBlocks(lx+t*ux,lz+t*uz,RADIUS))){type="blocked";break;}
        }
        if(!type && isSurfaceStreet(road) && decks.get(Math.floor(x/cell)+"_"+Math.floor(z/cell))?.at(x,z,"road")===undefined)type="no asphalt";
        const h=region.groundHeight(x,z);
        // More than 0.45 m in one 2 m step is a wall or a drop, not a hill.
        if(!type && previous!==null && Math.abs(h-previous)>.45*(l/n)/STEP)type="jolt";
        previous=h;along+=l/n;
        if(type){
          if(run && run.type===type){run.metres+=l/n;run.to=place(x,z);}
          else{close();run={type,road:road.id,name:road.name||"",kind:road.kind,metres:l/n,from:place(x,z),to:place(x,z),at:Math.round(along)};}
        }else close();
      }
    }
    close();
    if(w>=2)for(const [end,[x,z]] of [["start",road.points[0]],["end",road.points.at(-1)]]){
      const touching=new Set([...(joins.get(Math.round(x/2)+","+Math.round(z/2))??[]),...(vertices.get(Math.round(x/2)+","+Math.round(z/2))??[])]);touching.delete(road.id);
      // The map's own edge is a legitimate end.
      const edge=[[60,0],[-60,0],[0,60],[0,-60]].some(([ox,oz])=>!region.inside(x+ox,z+oz));
      if(!touching.size && !edge)issues.push({type:"dead end",road:road.id,name:road.name||"",kind:road.kind,metres:20,from:place(x,z),to:place(x,z),at:end});
    }
  }
  for(const issue of issues){
    issue.metres=Math.round(issue.metres*10)/10;issue.score=Math.round(issue.metres*WEIGHT[issue.kind]*SEVERITY[issue.type]);
    issue.cell=Math.floor(issue.from.x/cell)+"_"+Math.floor(issue.from.z/cell);issue.district=region.districtAt(issue.from.x,issue.from.z)??"";
    issue.link=`http://127.0.0.1:5174/?pos=${issue.from.x},${issue.from.z}&eye=45,1`;
    const t=totals[issue.type]??={count:0,metres:0};t.count++;t.metres+=issue.metres;
  }
  issues.sort((a,b)=>b.score-a.score);
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(out+"road-audit.json",JSON.stringify({date:new Date().toISOString().slice(0,10),stepMetres:STEP,drivableKm:Object.fromEntries(Object.entries(metres).map(([k,v])=>[k,+(v/1000).toFixed(1)])),totals,issues,
    roads:roads.map(r=>[r.kind,r.points.flat().map(Math.round)]),coast:region.coast.map(l=>l.flat().map(Math.round)),bounds:region.bounds}));
  const km=Object.values(metres).reduce((a,b)=>a+b,0)/1000;
  console.log(`${roads.length} drivable roads, ${km.toFixed(1)} km sampled every ${STEP} m`);
  for(const [type,t] of Object.entries(totals))console.log(`${type.padEnd(11)} ${String(t.count).padStart(5)} places ${(t.metres/1000).toFixed(2).padStart(7)} km`);
  const byKind={};for(const i of issues){const k=byKind[i.kind]??={score:0,metres:0};k.score+=i.score;k.metres+=i.metres;}
  console.log("by road class:",Object.entries(byKind).sort((a,b)=>b[1].score-a[1].score).map(([k,v])=>`${k} ${(v.metres/1000).toFixed(2)} km`).join(", "));
  const byCell={};for(const i of issues){const c=byCell[i.cell]??={score:0,count:0};c.score+=i.score;c.count++;}
  console.log("worst cells:",Object.entries(byCell).sort((a,b)=>b[1].score-a[1].score).slice(0,10).map(([k,v])=>`${k} (${v.count})`).join(", "));
  console.log("\nworst places:");
  for(const i of issues.slice(0,25))console.log(`${String(i.score).padStart(6)}  ${i.type.padEnd(10)} ${String(i.metres).padStart(7)} m  ${i.kind.padEnd(11)} ${(i.name||i.road).slice(0,34).padEnd(34)} ${i.district.padEnd(8)} ${i.link}`);
}finally{await server.close();}
