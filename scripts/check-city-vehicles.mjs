import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const url=new URL(process.argv[2]||"http://127.0.0.1:5193/");url.searchParams.set("freeroam","1");
if(process.argv.includes("--gl"))url.searchParams.set("renderer","webgl2");
const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1100,height:700}}),errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  await page.goto(url.href);await page.locator("#play").click();
  await page.waitForFunction(()=>window.__fleet && window.__streetLife.crowd.actors().length===10,null,{timeout:120000});
  const park=await page.evaluate(()=>{
    const t=window.__traffic,s=window.__controller.state;
    const c=t.vehiclesNear(s.x,s.z,160).find(c=>c.type!=="bike" && !c.chase);
    const d=window.__raceCar.car.pos;t.seize(c);window.fixtureCar=c;
    const side=c.type==="bus"?2.1:1.65;
    window.__controller.reset({x:c.x+Math.cos(c.yaw)*side,z:c.z+Math.sin(c.yaw)*side,yaw:c.yaw},{x:d.x,z:d.z,yaw:0});
    return {type:c.type,paint:c.paint};
  });
  await page.keyboard.press("e");
  await page.waitForFunction(()=>window.__controller.state.mode==="drive");
  assert.deepEqual(await page.evaluate(()=>({type:window.__fleet.current.skin.type,paint:window.__fleet.current.skin.paint})),park);
  await page.keyboard.down("w");await page.waitForFunction(()=>window.__raceCar.car.speed>2,null,{timeout:15000});await page.keyboard.up("w");
  await page.keyboard.down("Space");await page.waitForFunction(()=>window.__controller.state.canExit,null,{timeout:18000});await page.keyboard.up("Space");
  await page.keyboard.press("e");await page.waitForFunction(()=>window.__controller.state.mode==="foot");
  await page.keyboard.press("e");await page.waitForFunction(()=>window.__controller.state.mode==="drive");
  assert.equal(await page.evaluate(()=>window.__fleet.current.skin.type),park.type);
  console.log("traffic E takeover, drive, stop, leave, re-entry",park);
  const kinds=await page.evaluate(()=>{
    const t=window.__traffic,f=window.__fleet,host=window.__controller.state,results=[];
    for(const type of ["hatch","sedan","van","bus","bike","rubi","relampago","cunha","formula","vibora","onca","brasa","mare","cavalo","carreta","bau","viatura","blindado","bombeiro","tanque"]){
      let c;
      for(let i=0;!c && i<40;i++)c=t.dispatch(type,{x:host.x,z:host.z},12,220);
      if(!c)throw Error("No traffic spawn: "+type);
      t.seize(c);
      let door;
      for(const side of [1,-1]){const x=c.x+Math.cos(c.yaw)*side*1.8,z=c.z+Math.sin(c.yaw)*side*1.8;
        door=f.find(x,c.y,z);if(door)break;}
      if(!door)throw Error("No accessible door for "+type);
      door.enter();if(f.current.skin?.type!==type)throw Error("Wrong car "+type+" -> "+f.current.skin?.type);
      results.push([type,window.__raceCar.car.body.isDynamic()]);
    }
    return results;
  });
  assert(kinds.every(k=>k[1]));console.log("traffic classes",kinds.length);
  const parked=await page.evaluate(()=>{
    const f=window.__fleet,v=window.__raceVenues.parkedCars.find(p=>p.node.visible);
    const x=v.x+Math.cos(v.yaw)*1.6,z=v.z+Math.sin(v.yaw)*1.6;
    const blocked=window.__raceVenues.blocks(v.x,v.z,.3);
    f.find(x,v.y,z)?.enter();
    const skin=f.current.skin;
    return {hidden:!v.node.visible,matched:skin?.type===v.type&&skin.paint===v.paint,
      tuned:f.current.car.look?.engine==="stage1",cleared:blocked&&!window.__raceVenues.blocks(v.x,v.z,.3)};
  });assert.deepEqual(parked,{hidden:true,matched:true,tuned:true,cleared:true});
  await page.keyboard.press("m");await page.locator("#game-tab").click();await page.locator("#restart").click();
  assert.equal(await page.evaluate(()=>window.__fleet.current.skin),undefined);
  const result=await page.evaluate(async()=>{
    const c=window.__raceCar,ctrl=window.__controller,scene=window.__camera.parent;
    const {x,z,yaw}=c.car.pos,y=window.__groundHeight(x,z,c.car.pos.y);
    c.place({x,y,z,yaw:0});ctrl.ride();
    const Person=[...window.__castPeople][0].constructor,p=new Person("rafa","spectator",scene);
    p.root.position.set(x,y,z-5);p.forced=true;
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    try{
      for(let i=0;!p.actor && i<500;i++)await tick();
      if(!p.actor)throw Error("No detailed cast");
      c.car.body.setLinvel({x:0,y:0,z:-12},true);
      for(let i=0;!p.ragdoll && i<140;i++)await tick();
      if(!p.ragdoll)throw Error("Car crossed crowd without a ragdoll");
      const parts=p.ped.parts,first=p.position.clone(),before=parts[4].rotation();
      parts[4].applyTorqueImpulse({x:.5,y:.25,z:.2},true);
      for(let i=0;i<18;i++)await tick();
      const after=parts[4].rotation(),arm=p.actor.bone("leftLowerArm"),armPos=arm.getWorldPosition(first.clone());
      const armFrame=p.ragdoll.partPose("leftLowerArm").p;
      return {parts:parts.length,moved:p.position.distanceTo(first),armRotated:Math.abs(after.x-before.x)+Math.abs(after.y-before.y),
        armError:armPos.distanceTo(armFrame),wounds:p.injury.body.stats().wounds};
    }finally{p.dispose();}
  });
  console.log("cast impact",result);assert(result.parts===11 && result.moved>.1 && result.armRotated>.01 && result.armError<.35 && result.wounds>0);
  url.searchParams.set("story","1.04");await page.goto(url.href);await page.locator("#play").click();
  await page.waitForFunction(()=>window.__raceCar?.raceVehicles?.size>0,null,{timeout:120000});
  const rival=await page.evaluate(()=>{
    const c=window.__raceCar,[opponent]=c.raceVehicles.keys(),parked=c.car.pos;
    window.__controller.reset({x:opponent.pos.x+Math.cos(opponent.yaw)*1.8,z:opponent.pos.z+Math.sin(opponent.yaw)*1.8,yaw:opponent.yaw},
      {x:parked.x,z:parked.z,yaw:c.car.yaw});
    return opponent.spec.id;
  });
  await page.keyboard.press("e");
  await page.waitForFunction(id=>window.__fleet.current.car.spec.id===id && window.__controller.state.mode==="drive",rival);
  assert(await page.evaluate(()=>window.__raceCar.sim.race.entrants.find(e=>e.player).car===window.__raceCar.car));
  console.log("race rival takeover",rival);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
