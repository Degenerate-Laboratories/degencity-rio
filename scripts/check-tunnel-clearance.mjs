// Probe both edges of every mapped approach and the actual rendered tunnel
// lining. A wheel ray under a car misses the walls and banks at eye level.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createServer} from "vite";
import {Box3,Group,MeshBasicMaterial,Triangle} from "three/webgpu";

globalThis.location=new URL("http://localhost/");
const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",logLevel:"error"});
try{
  const load=name=>server.ssrLoadModule("/src/"+name+".ts");
  const {region}=await load("world/regional");
  const {readStreetPlan,roadLevel,walkLevel,streetTileSurface}=await load("world/street-plan");
  const {roadSegments,apron,structureStrips,portalsIn}=await load("world/road-strips");
  const {fillRoads,portals}=await load("world/regional-city");
  const {groundCell,mouthSide,overlapsTunnelApproach}=await load("world/ground");
  const {tileGround}=await load("drive/tiles");
  const {DriveSim}=await load("drive/sim");
  const packed=readFileSync("src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  const height=(x,z)=>region.terrainHeight(x,z);
  // Sampaio Corrêa and Real Grandeza cross at two different driving levels.
  const crossing={x:-1220,z:5107.85};
  const crossingCell=Math.floor(crossing.x/cell)+"_"+Math.floor(crossing.z/cell);
  // The first two shells cut into Velho's entrance. The third sits on the
  // hillside above the covered section and should stay in the city.
  assert.ok(overlapsTunnelApproach([[-1215,5123],[-1217,5130],[-1210,5131.5],[-1209.5,5129.5],[-1206.5,5130]]));
  assert.ok(overlapsTunnelApproach([[-1213.5,5138],[-1215,5141],[-1219.5,5139.5],[-1220.5,5143]]));
  assert.ok(!overlapsTunnelApproach([[-1231.5,5137.5],[-1234,5141],[-1230.5,5143.5],[-1228,5140]]));
  const mouths=region.grade.pieces.flatMap(piece=>[true,false].filter(a=>a?piece.portalA:piece.portalB).map(start=>({piece,start})));
  const probes=[],groups=new Map(),cells=new Set(),bad=[];
  const bucket=(x,z)=>Math.floor(x/8)+"_"+Math.floor(z/8);
  const sim=await DriveSim.create();
  for(const [portal,mouth] of mouths.entries()){
    const m=apron(mouth)[0],ux=m.nz,uz=-m.nx;
    // Include the other carriageway of a shared bore and its approach.
    for(const p of region.grade.pieces){
      if(Math.abs(p.ax-m.x)>56||Math.abs(p.az-m.z)>56||p.road.kind==="service")continue;
      if(Math.abs(ux*p.ux+uz*p.uz)<.82||p.kind===2)continue;
      for(let along=.25;along<p.len;along+=1){
        const ax=p.ax+p.ux*along,az=p.az+p.uz*along,depth=(ax-m.x)*ux+(az-m.z)*uz;
        if(depth< -42||depth>26||Math.abs((ax-m.x)*uz-(az-m.z)*ux)>m.half+1)continue;
        const grade=p.ha+(p.hb-p.ha)*along/p.len;
        if(Math.abs(grade-m.y)>3.5)continue;
        const y=p.kind||p.road.tunnel?grade+.1:height(ax,az)+roadLevel;
        const half=p.half-.6;
        for(const side of [-half,-half/2,0,half/2,half]){
          const x=ax-p.uz*side,z=az+p.ux*side;
          const box=new Box3();
          box.min.set(x-.24,y+.34,z-.24);box.max.set(x+.24,y+3.85,z+.24);
          const point={portal,name:mouth.piece.road.name,road:p.road.id,x,z,y,side,box,issues:new Set()};
          probes.push(point);
          const k=bucket(x,z);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(point);
          for(const dx of [-20,20])for(const dz of [-20,20])cells.add(Math.floor((x+dx)/cell)+"_"+Math.floor((z+dz)/cell));
        }
      }
    }
  }
  const tri=new Triangle(),bounds=new Box3();
  function examine(name,xyz,indices){
    for(let n=0;n<(indices?.length??xyz.length/3);n+=3){
      tri.a.fromArray(xyz,(indices?.[n]??n)*3);
      tri.b.fromArray(xyz,(indices?.[n+1]??n+1)*3);
      tri.c.fromArray(xyz,(indices?.[n+2]??n+2)*3);
      bounds.setFromPoints([tri.a,tri.b,tri.c]).expandByScalar(.24);
      for(let i=Math.floor(bounds.min.x/8);i<=Math.floor(bounds.max.x/8);i++)
        for(let j=Math.floor(bounds.min.z/8);j<=Math.floor(bounds.max.z/8);j++)
          for(const q of groups.get(i+"_"+j)??[])if(q.box.intersectsBox(bounds)&&q.box.intersectsTriangle(tri))q.issues.add(name);
    }
  }
  const material=new MeshBasicMaterial();
  for(const k of cells){
    const group=new Group(),gen=groundCell(k,material);
    let terrain=gen.next();while(!terrain.done)terrain=gen.next();
    if(terrain.value){terrain.value.name="terrain";group.add(terrain.value);}
    fillRoads(group,roadSegments(k)??[],Array(5).fill(material));
    portals(group,portalsIn(k)??[],material,material,material);
    for(const mesh of group.children){
      const g=mesh.geometry;
      examine(mesh.name,g.attributes.position.array,g.index?.array);g.dispose();
    }
    const tile=tiles.get(k);
    if(tile){
      if(k===crossingCell)region.setStreetHeights(k,streetTileSurface(tile,scale,cell,height,mouthSide).surface);
      const ground=tileGround(tile,scale,cell,height,roadLevel,walkLevel,mouthSide);
      examine("street tile",ground.vertices,ground.indices);
      if(ground.indices.length)sim.addGround(ground.vertices,ground.indices);
    }
    const deck=structureStrips(k);
    if(deck.indices.length)sim.addGround(Float32Array.from(deck.positions),Uint32Array.from(deck.indices));
  }
  sim.world.step();
  const {x,z}=crossing,lower=sim.groundAt(x,z,10),upper=sim.groundAt(x,z,15);
  assert.ok(lower>7&&upper-lower>4.5,"Lost clearance under Real Grandeza");
  for(const floor of [lower,upper])assert.ok(Math.abs(region.groundHeight(x,z,floor)-floor)<.15,"Wrong floor at Real Grandeza");
  console.log("Real Grandeza crossing heights",lower.toFixed(2),upper.toFixed(2));
  for(const {issues,box,...q} of probes){
    const wheel=sim.groundAt(q.x,q.z,q.y+1);
    if(wheel===undefined||Math.abs(wheel-q.y)>.5)issues.add("wheel");
    if(issues.size)bad.push({...q,wheel,issues:[...issues]});
  }
  sim.world.free();material.dispose();
  const affected=new Set(bad.map(q=>q.portal));
  for(const id of affected){
    const entries=bad.filter(q=>q.portal===id),counts={};
    for(const q of entries)for(const issue of q.issues)counts[issue]=(counts[issue]??0)+1;
    console.log(id,entries[0].name,counts);
  }
  console.log(probes.length,"approach probes,",bad.length,"flagged at",affected.size,"of",mouths.length,"portals");
  if(process.env.RIO_REPORT)writeFileSync(process.env.RIO_REPORT,JSON.stringify(bad));
  assert.ok(mouths.length>=26&&probes.length>5000);
  assert.equal(bad.length,0);
}finally{await server.close();}
