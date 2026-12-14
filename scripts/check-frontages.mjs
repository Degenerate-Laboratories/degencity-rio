// Check the compiled lots together so shared walls across district and tile seams
// are subject to the same clearance checks as adjacent buildings in one block.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";
import * as T from "three/webgpu";

const read=async file=>JSON.parse(await readFile("src/world/data/"+file,"utf8"));
const [districts,region,clearance]=await Promise.all([read("districts.json"),read("regional.json"),read("district-clearance.json")]);
const [lon,lat]=districts.lapa.origin,east=111320*Math.cos(lat*Math.PI/180);
const lots=[];
for(const [id,d] of Object.entries(districts)){
  const ox=(d.origin[0]-lon)*east,oz=(lat-d.origin[1])*110760;
  for(const [index,b] of d.buildings.entries()){
    const trim=clearance[id+"/"+b.id];
    if(trim){
      assert.equal(trim.edges.length,trim.rings[0].length);
      for(const [edge,old] of trim.edges.entries())if(old>=0){
        for(const k of [0,1])assert.deepEqual(trim.rings[0][(edge+k)%trim.edges.length],b.rings[0][(old+k)%b.rings[0].length],"Stale facade span "+b.id);
      }
    }
    lots.push({cell:"@"+id,index,id:Number(b.id.split("/")[1]),tag:b.height,edges:trim?.edges,
      rings:(trim?.rings??b.rings).map(r=>r.map(([x,z])=>[ox+x,oz+z]))});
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
  for(const {cell,index,id,tag,rings,edges} of lots){
    const row=frontagePlan(cell,index,id,edges);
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
  // G8 removes real geometry from batches shared by neighbouring façades.
  // Two breaches can cross the same triangle in one playthrough.
  const {frontageBatches,createFrontageDamage}=await server.ssrLoadModule("/src/world/frontage-damage.ts");
  const surface=output(),lot=[[[0,0],[28,0],[28,6],[0,6]]];
  buildingShell({...partyOnly,masonry:surface},lot,"lapa",5,9,[10,90,0,0,0],()=>0,true);
  const wall=new T.BufferGeometry(),xyz=surface.points.flat();
  wall.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  wall.setAttribute("color",new T.Float32BufferAttribute(xyz.map(()=>.6),3));
  wall.setAttribute("uv",new T.Float32BufferAttribute(surface.points.flatMap(([x,y])=>[x/5,y/3]),2));
  const original=wall.attributes.position.array.slice();
  const mesh=new T.Mesh(wall,new T.MeshBasicMaterial({side:T.DoubleSide}));
  frontageBatches.set(lot,[mesh]);
  const damage=createFrontageDamage();
  const wallAt=(x,y)=>new T.Raycaster(new T.Vector3(x,y,-2),new T.Vector3(0,0,1)).intersectObject(mesh,true)[0];
  assert.ok(wallAt(8,2)&&wallAt(18,2));
  assert.ok(damage.open(lot,new T.Vector3(8,0,0),0,-1,2,5.12)>0);
  assert.equal(wallAt(8,2),undefined);
  assert.equal(wallAt(8,4.8),undefined);
  assert.ok(wallAt(9.8,4.8)&&wallAt(8,6),"the upper corners and the floor above remain");
  assert.ok(damage.open(lot,new T.Vector3(18,0,0),0,-1,2,3.54)>0);
  assert.equal(wallAt(18,2),undefined);
  assert.equal(wallAt(8,2),undefined,"second cut did not seal the first one");
  assert.ok(wallAt(18,4.8),"the smaller cut leaves the upstairs window");
  assert.ok(wallAt(13,2).uv.distanceTo(new T.Vector2(13/5,2/3))<1e-5,"continuous UVs on the shared wall");
  assert.equal(mesh.children.length,1,"at most one patch draw per material batch");
  damage.dispose();
  assert.equal(mesh.children.length,0);
  assert.deepEqual(wall.attributes.position.array,original,"retry restores original mapped geometry");
  assert.ok(wallAt(8,2)&&wallAt(18,2));
  wall.dispose();mesh.material.dispose();
  const courtyard=[[[0,0],[30,0],[30,22],[0,22]],[[7,4],[23,4],[23,18],[7,18]]];
  const terrace=roofTerrace(courtyard);
  if(terrace)for(const corner of terrace)assert.ok(insideShape(...corner,courtyard));
  assert.equal(roofTerrace([[[0,0],[30,0],[30,2],[0,2]]]),undefined);
  console.log(lots.length+" measured or inferred heights and "+bays+" clearance-checked street bays plus "+party+" blind party walls. Recessed window geometry verified for both polygon windings.");
}finally{await server.close();}
