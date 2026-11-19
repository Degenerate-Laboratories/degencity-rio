// Check the compiled lots together so shared walls across district and tile seams
// are subject to the same clearance checks as adjacent buildings in one block.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";

const read=async file=>JSON.parse(await readFile("src/world/data/"+file,"utf8"));
const [districts,region,plans]=await Promise.all([read("districts.json"),read("regional.json"),read("frontage-plans.json")]);
const [lon,lat]=districts.lapa.origin,east=111320*Math.cos(lat*Math.PI/180);
const lots=[];
for(const [id,d] of Object.entries(districts)){
  const ox=(d.origin[0]-lon)*east,oz=(lat-d.origin[1])*110760;
  for(const [index,b] of d.buildings.entries()){
    lots.push({cell:"@"+id,index,id:Number(b.id.split("/")[1]),tag:b.height,rings:b.rings.map(r=>r.map(([x,z])=>[ox+x,oz+z]))});
  }
}
for(const cell of region.buildingCells){
  const [i,j]=cell.split("_").map(Number);
  const rows=await read("blocks/"+cell+".json");
  for(const [index,[id,tag,...packed]] of rows.entries()){
    const rings=packed.map(row=>{
      const points=[];
      for(let k=0;k<row.length;k+=2)points.push([i*region.cellSize+row[k]/2,j*region.cellSize+row[k+1]/2]);
      return points;
    });
    lots.push({cell,index,id,tag,rings});
  }
}
const bucket=(x,z)=>Math.floor(x/20)+"/"+Math.floor(z/20),nearby=new Map();
for(const lot of lots){
  const x=lot.rings[0].map(p=>p[0]),z=lot.rings[0].map(p=>p[1]);
  for(let i=Math.floor(Math.min(...x)/20);i<=Math.floor(Math.max(...x)/20);i++){
    for(let j=Math.floor(Math.min(...z)/20);j<=Math.floor(Math.max(...z)/20);j++){
      const key=i+"/"+j;if(!nearby.has(key))nearby.set(key,[]);nearby.get(key).push(lot);
    }
  }
}
const server=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"error"});
try{
  const {insideShape}=await server.ssrLoadModule("/src/world/geography.ts");
  const {buildingShell,frontagePlan,roofTerrace}=await server.ssrLoadModule("/src/world/building-frontages.ts");
  let bays=0,party=0;
  for(const {cell,index,id,tag,rings} of lots){
    const row=plans[cell]?.[index];
    assert.equal(row?.[0],id,"Stale frontage data for "+cell+" "+id);
    assert.ok(row[1]>0);
    if(tag>0)assert.ok(Math.abs(tag-row[1]/10)<=.051);
    assert.equal((row.length-2)%3,0);
    const ring=rings[0];
    const area=ring.reduce((sum,a,i)=>{const b=ring[(i+1)%ring.length];return sum+a[0]*b[1]-b[0]*a[1];},0);
    const sign=area>=0?1:-1;
    for(let j=2;j<row.length;j+=3){
      const [edge,count,mask]=row.slice(j,j+3),a=ring[edge],b=ring[(edge+1)%ring.length];
      assert.ok(a && b && count>=0);
      if(!count){assert.equal(mask,0);party++;continue;}
      assert.ok(mask>0 && mask<2**count);
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      const ux=dx/len,uz=dz/len,nx=uz*sign,nz=-ux*sign;
      for(let side=0;side<count;side++){
        if(!(mask&(1<<side)))continue;
        bays++;
        const lo=len*side/count+.26,hi=len*(side+1)/count-.26;
        for(const t of [lo,(lo+hi)/2,hi]){
          const x=a[0]+ux*t,z=a[1]+uz*t;
          assert.ok(insideShape(x-nx*.5,z-nz*.5,rings),"Recess leaves its lot "+cell+" "+id);
          const ox=x+nx*.91,oz=z+nz*.91;
          assert.ok(!(nearby.get(bucket(ox,oz))??[]).some(other=>insideShape(ox,oz,other.rings)),"Canopy encroaches on a building "+cell+" "+id);
        }
      }
    }
  }
  assert.ok(bays>10000 && party>1000);
  assert.equal(frontagePlan("@copa",0,0),undefined);
  // A distinctive street corner with an attached neighbor to the east: only
  // the open south side gets a shop. Capture actual positions, not just flags.
  const output=()=>({points:[],tri(a,b,c){this.points.push(a,b,c)}});
  for(const reversed of [false,true]){
    const lot=[[0,0],[12,0],[12,8],[0,8]];
    if(reversed)lot.reverse();
    const m={walls:Array.from({length:4},output),masonry:output(),glass:output(),display:output(),sign:output()};
    const top=buildingShell(m,[lot],"copa",302,0,[91,275,reversed?2:0,2,3],()=>1,true,"retail");
    assert.ok(top>=25.8 && top<=28.5);
    assert.equal(Math.max(...m.masonry.points.map(p=>p[1])),28.5);
    assert.ok(m.display.points.length>0);
    for(const point of m.display.points)assert.ok(Math.abs(point[2]-.51)<.001,"Window lost its recess");
    for(const p of m.masonry.points)assert.ok(p[0]>=0 && p[0]<=12 && p[2]>=-1,"Projection crossed the side boundary");
  }
  const partyOnly={walls:Array.from({length:4},output),masonry:output(),glass:output(),display:output(),sign:output()};
  buildingShell(partyOnly,[[[0,0],[6,0],[6,6],[0,6]]],"lapa",5,6,[10,60,0,0,0],()=>0,true);
  assert.equal(partyOnly.display.points.length,0);
  assert.ok(partyOnly.masonry.points.every(p=>p[2]===0),"Party wall has projecting hardware");
  assert.equal(partyOnly.masonry.points.length,6);
  const courtyard=[[[0,0],[30,0],[30,22],[0,22]],[[7,4],[23,4],[23,18],[7,18]]];
  const terrace=roofTerrace(courtyard);
  if(terrace)for(const corner of terrace)assert.ok(insideShape(...corner,courtyard));
  assert.equal(roofTerrace([[[0,0],[30,0],[30,2],[0,2]]]),undefined);
  console.log(lots.length+" measured or inferred heights and "+bays+" clearance-checked street bays plus "+party+" blind party walls. Recessed window geometry verified for both polygon windings.");
}finally{await server.close();}
