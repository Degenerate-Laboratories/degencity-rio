import assert from "node:assert/strict";
import {createServer} from "vite";
const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",optimizeDeps:{noDiscovery:true},logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {aircraftModel}=await server.ssrLoadModule("/src/world/sandbox-aircraft.ts");
  const {pilotStep}=await server.ssrLoadModule("/src/client/sandbox-flight.ts");
  const {createAirfields,airfieldStops}=await server.ssrLoadModule("/src/client/airfields.ts");
  const {bay,brisa,runways,lineup,runwayPoint,links}=await server.ssrLoadModule("/src/world/runways.ts");
  const plates=createAirfields({},()=>0);
  for(const r of runways){
    for(let along=0;along<=r.length;along+=2)for(let across=-r.width/2;across<=r.width/2;across+=2){
      const {x,z}=runwayPoint(r,across,along);
      assert(region.inside(x,z));
      assert.equal(plates.heightAt(x,z),r.y);
      assert(region.groundHeight(x,z)<r.y,"terrain pokes through "+r.title+" at "+along+" m");
    }
    console.log(r.title,r.length+" m clear");
  }
  // Walk the joins in half-metre steps. The elevated verges must leave
  // the gate slabs at their original heights and the links traversable.
  for(const l of links){
    const dx=l.endX-l.x,dz=l.endZ-l.z,n=Math.ceil(2*Math.hypot(dx,dz));
    let prev=l.y;
    for(let i=0;i<=n;i++){
      const height=plates.heightAt(l.x+dx*i/n,l.z+dz*i/n);
      assert(Math.abs(height-prev)<.4,l.strip.title+" taxiway step or gap at "+i+"/"+n);
      prev=height;
    }
    assert(Math.abs(prev-l.strip.y)<.1);
  }
  const stops=airfieldStops();
  for(const [i,kind] of ["brisa","coral","azul"].entries()){
    const craft=aircraftModel(kind);
    let tris=0;
    for(const mesh of craft.root.children){
      const g=mesh.geometry;
      g.computeBoundingBox();
      assert(g.boundingBox.min.y>=-.02);
      tris+=(g.index?.count??g.getAttribute("position").count)/3;
      for(const prop of ["position","normal","color"])assert(g.getAttribute(prop).array.every(Number.isFinite));
    }
    assert(tris<6500);
    const at=stops[i],ground=(x,z)=>plates.heightAt(x,z)??region.groundHeight(x,z);
    const liner=i===2;
    for(let d=0;d<=(liner?29:20);d+=.2){
      const x=at.x-d;
      assert(region.canMove(x,at.z,.42));
      assert(Math.abs(ground(x,at.z)-ground(x-.2,at.z))<.52);
    }
    const p=craft.root.position;
    const runway=i===0?brisa:bay,start=lineup(runway);
    p.set(start.x,start.y,start.z);
    const state={position:p,heading:start.heading,speed:0,climb:0,bank:0,flying:false,takeoff:false,returnTurn:0};
    const advance=(frames,inputs,inside=()=>true)=>{
      for(let frame=0;frame<frames;frame++)pilotStep(state,1/60,new Set(inputs),liner,()=>2,inside);
    };
    const throttle=new Set(["KeyW"]);
    let frames=0;
    while(!state.flying&&frames<600){
      assert(Math.abs(p.y-runway.y)<.001);
      pilotStep(state,1/60,throttle,liner,ground,(x,z)=>region.inside(x,z));frames++;
    }
    const roll=Math.hypot(p.x-start.x,p.z-start.z);
    assert(state.flying&&roll>(liner?250:160)&&roll<runway.length-100);
    console.log(at.name,"wheels up at",roll.toFixed(1),"m after",(frames/60).toFixed(2),"s");
    advance(600-frames,["KeyW"]);
    assert(state.flying&&p.y>12&&state.speed>48);
    const first=p.x;
    advance(120,["KeyD"]);
    assert(p.x>first+20&&state.bank<-.4);
    const turn=p.clone(),bearing=state.heading;
    const inside=(x,z)=>(x-turn.x)*Math.sin(bearing)-(z-turn.z)*Math.cos(bearing)<144;
    advance(192,[],inside);
    assert(inside(p.x,p.z)&&state.heading>start.heading+3);
    advance(520,["KeyS"]);
    assert(!state.flying&&state.speed===0&&p.y===2&&state.bank===0);
    craft.dispose();
    console.log(at.name,tris,"triangles, approach, takeoff, turn, boundary and braking passed");
  }
  plates.dispose();
}finally{await server.close();}
