import assert from "node:assert/strict";
import {Vector3} from "three/webgpu";
import {createServer} from "vite";

const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false,watch:null},appType:"custom",optimizeDeps:{noDiscovery:true},logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {bay,brisa,lineup}=await server.ssrLoadModule("/src/world/runways.ts");
  const {createAirfields}=await server.ssrLoadModule("/src/client/airfields.ts");
  const {pilotStep}=await server.ssrLoadModule("/src/client/sandbox-flight.ts");
  const {createDuel}=await server.ssrLoadModule("/src/client/jet-duel.ts");
  const {privateRunway:runway}=await server.ssrLoadModule("/src/client/private-airstrip.ts");
  const fields=createAirfields({},()=>0);
  const floor=(x,z)=>Math.max(.85,fields.heightAt(x,z)??region.groundHeight(x,z),region.flightFloor(x,z));
  const inside=(x,z)=>region.inside(x,z);
  for(const x of [-runway.halfWidth,0,runway.halfWidth])for(const z of [-runway.halfLength,0,runway.halfLength]){
    assert(inside(runway.x+x,runway.z+z));assert.equal(floor(runway.x+x,runway.z+z),runway.y);
  }
  function run(mode,field=bay,contract=true){
    const cues=[],duel=createDuel(contract,id=>cues.push({id,time:airtime}));
    const origin=lineup(field),p=new Vector3(origin.x,origin.y,origin.z);
    const state={position:p,heading:origin.heading,speed:0,climb:0,bank:0,flying:false,takeoff:false,returnTurn:0};
    let keys=new Set(),previous=0,locked=false,airtime=0;
    if(mode==="land"||mode==="fire")duel.hurt(24);
    for(let i=0;i<160*60&&!duel.result&&!duel.cleared;i++){
      // Steer with the same keys as a player. Only look at the target every 100 ms.
      if(i%6===0){
        keys=new Set(["KeyW"]);
        if(duel.started){
          const fight=duel.round<2;
          const to=duel.target(p).clone();
          if(mode==="miss"&&!fight)to.x+=40;
          if(mode==="timeout"&&!fight||mode==="deflect")keys=new Set(["KeyW","KeyD"]);
          else if(mode==="boost"||mode==="straight")keys=mode==="boost"?new Set(["KeyW","ShiftLeft"]):new Set(["KeyW"]);
          else if(mode==="early"||fight&&mode==="idle")keys=mode==="idle"?new Set():new Set(["KeyS"]);
          else{
            const a=Math.atan2(to.x-p.x,p.z-to.z)-state.heading;
            const turn=Math.atan2(Math.sin(a),Math.cos(a));
            if(Math.abs(turn)>.055)keys.add(turn>0?"KeyD":"KeyA");
            if(fight){
              keys.add("KeyE");
              if(p.distanceTo(to)>350)keys.add("ShiftLeft");
            }else if(!duel.final)keys.add("ShiftLeft");
            if(duel.final&&p.z>runway.z-310){
              keys=new Set(["KeyS"]);
              if(mode==="dive")keys.add("KeyC");
              if(mode==="angle"&&state.speed<28)keys.add("KeyD");
            }
            else if(Math.abs(to.y-p.y-state.climb*.34)>6)keys.add(to.y>p.y?"Space":"KeyC");
          }
        }
      }
      const climb=state.climb;
      pilotStep(state,1/60,keys,false,floor,inside);
      duel.step(state,1/60,keys.has("KeyE"),climb,floor);
      if(mode==="deflect"&&duel.missile>.25&&duel.flares){
        const before=duel.flares;
        assert(duel.flaresNow());assert(!duel.flaresNow());
        assert.equal(duel.flares,before-1);assert.equal(duel.lock,0);
      }
      if(!duel.started)assert(!state.flying);
      else airtime+=1/60;
      locked ||= duel.lock===1;
      if(process.argv.includes("--trace")&&(i%120===0||previous!==duel.round)){
        console.log(i/60,duel.round,p.toArray().map(Math.round),Math.round(state.heading*57.3),Math.round(duel.tag*100),Math.round(duel.hull),[...keys]);
        previous=duel.round;
      }
    }
    const end=duel.cleared?"clear":duel.result;
    console.log(field.title,contract?"job":"roam",mode,end,Math.round(airtime)+"s",p.toArray().map(Math.round));
    if(!contract){
      assert.equal(duel.fuel,145);
      if(mode==="early")assert(!state.flying&&state.speed<1.4);
    }
    if(mode==="fire"||mode==="land"){
      assert.equal(duel.round,2);
      assert.equal(cues.filter(e=>e.id==="down").length,2);
      assert(cues.filter(e=>e.id==="hit").length>30);
      assert(duel.hull<=76&&duel.hull>0);
    }
    if(mode==="deflect"){
      assert.equal(duel.flares,0);
      assert.equal(cues.filter(e=>e.id==="flare").length,3);
      assert(cues.some(e=>e.id==="evade"));
      assert(!duel.flaresNow());assert(airtime>14);
    }
    if(end==="caught"){
      assert(locked);assert.equal(duel.hull,0);
      const at=id=>cues.find(e=>e.id===id).time;
      assert(at("warning")>0&&at("incoming")-at("warning")>.8);
      assert(at("warning")<at("rising")&&at("rising")<at("urgent"));
      if(mode!=="deflect"){
        assert(at("damage")-at("incoming")>.4&&at("damage")<3);
        assert(airtime>4&&airtime<6);
      }
      assert(airtime<24);
    }
    if(mode==="timeout")assert.equal(duel.round,2);
    if(duel.result==="paid"){assert.equal(duel.round,2);assert.equal(state.speed,0);assert(!state.flying);}
    return end;
  }
  assert.equal(run("land"),"paid");
  const preflight=createDuel(false);
  assert(!preflight.flaresNow());assert.equal(preflight.flares,3);
  preflight.hurt(40);assert.equal(preflight.hull,60);
  preflight.hurt(65);assert.equal(preflight.hull,0);assert.equal(preflight.result,"caught");
  assert.equal(run("early"),"early");
  assert.equal(run("miss"),"miss");
  assert.equal(run("dive"),"dive");
  assert.equal(run("angle"),"angle");
  assert.equal(run("idle"),"caught");
  assert.equal(run("straight"),"caught");
  assert.equal(run("deflect"),"caught");
  assert.equal(run("timeout"),"fuel");
  for(const field of [bay,brisa]){
    assert.equal(run("early",field,false),"clear");
    assert.equal(run("idle",field,false),"caught");
    assert.equal(run("straight",field,false),"caught");
    assert.equal(run("boost",field,false),"caught");
    assert.equal(run("fire",field,false),"clear");
  }
}finally{await server.close();}
