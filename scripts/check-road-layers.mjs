// node scripts/check-road-layers.mjs. Use RIO_REPORT=path.json to locate rough spots.
// Walk both ways across every bridge, tunnel and layered street. Keep the previous
// level for feet and tyres independently, including across cell and panel boundaries.
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {createServer} from "vite";

const server=await createServer({server:{middlewareMode:true,ws:false},appType:"custom",logLevel:"error"});
try{
  const {region,segmentProjection}=await server.ssrLoadModule("/src/world/regional.ts");
  const {readStreetPlan,roadLevel,walkLevel,isSurfaceStreet,streetTileSurface}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {structureStrips}=await server.ssrLoadModule("/src/world/road-strips.ts");
  const {circuits,courseThrough}=await server.ssrLoadModule("/src/world/circuits.ts");
  const {mouthSide}=await server.ssrLoadModule("/src/world/ground.ts");
  const {DriveSim}=await server.ssrLoadModule("/src/drive/sim.ts");
  const {tileGround}=await server.ssrLoadModule("/src/drive/tiles.ts");
  const bytes=await readFile("src/world/data/street-deck.bin");
  const {tiles,cell,scale}=readStreetPlan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const grade=region.grade,roads=region.roads.filter(r=>grade.has(r));
  // Inspect the raw route before the running mean can hide a U-turn at
  // the shared tip of two carriageways. Include joins between race legs.
  for(const c of circuits){
    const stops=c.closed?[...c.via,c.via[0]]:c.via;
    const line=[],point=([x,z])=>({x,z});
    for(let i=1;i<stops.length;i++){
      const leg=region.route(point(stops[i-1]),point(stops[i]));
      assert.ok(leg.length>=2,c.name+" disconnected leg "+i);
      line.push(...leg.slice(i===1?0:1));
    }
    if(c.closed)line.push(line[1]);
    for(let i=1;i<line.length-1;i++){
      const [a,b]=line[i-1],[x,z]=line[i],[p,q]=line[i+1];
      const dot=(x-a)*(p-x)+(z-b)*(q-z);
      assert.ok(dot>Math.cos(150*Math.PI/180)*Math.hypot(x-a,z-b)*Math.hypot(p-x,q-z),
        c.name+" reverses at "+[x,z]);
    }
  }
  // Exercise the full approaches above the Velho and Novo cuts even if
  // the grade solver regresses and stops identifying their upper decks.
  const approaches=new Set([
    "105181608","105181610", // Rua Real Grandeza
    "1073120962","14818781","14819100", // Praça Vereador Rocha Leão and Rua Henrique Oswald
    "74519043","30989367","14800596", // Avenida Carlos Peixoto over Avenida Lauro Sodré
  ].map(id=>"way/"+id+"/0"));
  const structures=roads.filter(r=>approaches.has(r.id)||!isSurfaceStreet(r)||grade.of(r).some(p=>p.kind));
  for(const id of approaches)assert.ok(structures.some(r=>r.id===id),"Missing approach "+id);
  const checked=new Set(),cells=new Set();
  function include(p){
    if(checked.has(p))return;
    checked.add(p);
    // The neighbouring cell can own a long segment by its midpoint.
    for(const dx of [-18,18])for(const dz of [-18,18])
      cells.add(Math.floor((p.ax+dx)/cell)+"_"+Math.floor((p.az+dz)/cell));
  }
  // Include the traffic below a deck and the streets across buried bores.
  for(const r of structures)for(const p of grade.of(r)){
    include(p);
    const x=p.ax+p.len*p.ux/2,z=p.az+p.len*p.uz/2;
    for(const s of region.segmentsAt(x,z)){
      if(s.road===r||!grade.has(s.road)||segmentProjection(x,z,s).d2>(p.half+s.road.width/2+6)**2)continue;
      for(const q of grade.of(s.road))if(Math.hypot(q.ax-x,q.az-z)<25)include(q);
    }
  }
  const sim=await DriveSim.create(),height=(x,z)=>region.terrainHeight(x,z);
  for(const key of cells){
    const tile=tiles.get(key);
    if(tile){
      const {surface}=streetTileSurface(tile,scale,cell,height,mouthSide);
      region.setStreetHeights(key,surface);
      const ground=tileGround(tile,scale,cell,height,roadLevel,walkLevel,mouthSide);
      if(ground.indices.length)sim.addGround(ground.vertices,ground.indices);
    }
    const deck=structureStrips(key);
    if(deck.indices.length)sim.addGround(Float32Array.from(deck.positions),Uint32Array.from(deck.indices));
  }
  sim.world.step();

  let samples=0,boundaries=0;
  const findings=[],tested=new Set();
  for(const r of roads){
    const pieces=grade.of(r);
    if(!pieces.some(p=>checked.has(p)))continue;
    tested.add(r);
    const margin=Math.min(1.35,r.width/2-.45);
    for(const direction of [1,-1])for(const side of [-margin,0,margin]){
      let foot,tyre,previousCell;
      for(const p of direction===1?pieces:[...pieces].reverse()){
        if(!checked.has(p)){foot=tyre=previousCell=undefined;continue;}
        const n=Math.ceil(p.len*2);
        for(let j=0;j<n;j++){
          const f=direction===1?(j+.5)/n:1-(j+.5)/n;
          const x=p.ax+p.ux*f*p.len-p.uz*side,z=p.az+p.uz*f*p.len+p.ux*side;
          const key=Math.floor(x/cell)+"_"+Math.floor(z/cell);
          if(previousCell&&key!==previousCell)boundaries++;
          previousCell=key;
          const elevated=p.kind||r.tunnel&&r.kind!=="service";
          const expected=elevated?p.ha+(p.hb-p.ha)*f+.1:region.streetHeight(x,z)??height(x,z)+roadLevel;
          const walk=region.groundHeight(x,z,foot??expected),wheel=sim.groundAt(x,z,(tyre??expected)+1);
          const rise=Math.abs(walk-(foot??walk)),bump=Math.abs(wheel-(tyre??wheel));
          const gap=Math.abs(walk-wheel),error=Math.abs(wheel-expected);
          if(wheel===undefined||rise>.45||bump>.45||gap>.4||error>.6)
            findings.push({road:r.id,name:r.name,x,z,kind:p.kind,direction,side,walk,wheel,rise,bump,gap,error});
          foot=walk;tyre=wheel;samples++;
        }
      }
    }
  }
  console.log(`${samples} probes on ${tested.size} roads, ${structures.length} full routes, ${cells.size} cells, ${boundaries} boundary crossings`);
  console.log(`${findings.length} flagged samples, ${findings.filter(f=>f.wheel===undefined).length} missing tyres, ${findings.filter(f=>f.rise>.45).length} walking steps, ${findings.filter(f=>f.bump>.45).length} wheel steps, ${findings.filter(f=>f.gap>.4).length} height mismatches`);
  if(process.env.RIO_REPORT)await writeFile(process.env.RIO_REPORT,JSON.stringify(findings,null,2));
  assert.ok(boundaries>0&&samples>0,"No continuous layer traversals");
  // A strip can meet its own grade yet leave a bumper-high lip across
  // another road. Cross the join itself rather than restarting at station 0.
  for(const id of ["14800589","203648796"]){ // Túnel Novo and Rua Cosme Velho under the viaduct
    const p=grade.of(roads.find(r=>r.id==="way/"+id+"/0"))[0];
    for(const side of [-1.25,0,1.25])for(const dir of [1,-1]){
      let foot,tyre;
      for(let i=0;i<=40;i++){
        const along=dir===1?i/4-2:8-i/4;
        const x=p.ax+p.ux*along-p.uz*side,z=p.az+p.uz*along+p.ux*side;
        const expected=p.ha+(p.hb-p.ha)*along/p.len+roadLevel;
        const walk=region.groundHeight(x,z,foot??expected),wheel=sim.groundAt(x,z,(tyre??expected)+1);
        assert.ok(Math.abs(walk-(foot??walk))<.2&&Math.abs(wheel-(tyre??wheel))<.2,
          "Abrupt approach at "+[x,z,walk,wheel]);
        foot=walk;tyre=wheel;
      }
    }
  }
  // The smoothed racing line advances about 8 m per sample. At the fork
  // the lower road initially stays closer to the previous height.
  for(const end of [[-1307.5,5363.1],[-1282.9,5337.7]]){
    const climb=courseThrough([[-1223.8,5121.4],[-1274.4,5298.9],[-1280.8,5320.3],end]);
    for(const {x,y,z} of climb){
      assert.ok(Math.abs(sim.groundAt(x,z,y+1)-y)<.4,"Race line leaves the Velho approach at "+[x,z]);
    }
    assert.ok(climb.at(-1).y>climb[0].y+3,"Race line followed the lower branch");
  }
  // Keep smaller at-grade bumps in the report. No disappearing surface,
  // jumping between levels, or rough transitions on the raised corridors.
  const failed=findings.filter(f=>f.kind||approaches.has(f.road)||f.wheel===undefined||Math.max(f.rise,f.bump,f.gap,f.error)>1.2);
  assert.equal(failed.length,0,"Lost road support: "+JSON.stringify(failed.slice(0,3)));
}finally{await server.close();}
