// Exercise the live cast and raid fall simulation without a browser.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {Group,PerspectiveCamera,Quaternion,Scene,Vector3} from "three/webgpu";
import {createServer} from "vite";
import {decodeCrowdMotion} from "../src/client/crowd-motion.ts";

const vite=await createServer({configFile:false,appType:"custom",optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const assets=new URL("../src/client/assets/crowd/",import.meta.url);
globalThis.document=Object.assign(new EventTarget(),{hidden:false,baseURI:"http://cast.test/"});
const fetchBefore=globalThis.fetch;
globalThis.fetch=async (input,options)=>{
  const file=new URL(String(input),document.baseURI).pathname.split("/").at(-1);
  options?.signal?.throwIfAborted();
  return new Response(await readFile(new URL(file,assets)));
};

try{
  const {CastPerson,castDetail,createCastRenderer}=await vite.ssrLoadModule("/src/client/cast-person.ts");
  const {armRaidBody,carryRaidBody,clearRaidBodies,hasRaidBody,hitRaidBody,nudgeRaidBody,poseRaidBody,raidBodyLife,raidBodyLimit,raidBystander,stepRaidBodies}=
    await vite.ssrLoadModule("/src/client/raid-body.ts");
  const {makeGuard}=await vite.ssrLoadModule("/src/campaign/coruja-crew.ts");
  const {raidLauncher}=await vite.ssrLoadModule("/src/campaign/raid-art.ts");
  const rendererScene=new Scene(),camera=new PerspectiveCamera(60,1,.1,100);
  camera.position.set(0,2,0);camera.lookAt(0,0,-20);
  const renderer=await createCastRenderer(rendererScene);
  castDetail.count=0;
  const dt=1/60,ground=()=>0;
  const road=new CastPerson("coruja-rider","coruja",rendererScene);
  road.root.position.set(0,0,-30);
  armRaidBody(road,{scene:rendererScene,ground});
  assert.equal(hitRaidBody(road,1,0,35),false,"roadside rifle survives a sidearm hit");
  assert.equal(road.health,65);
  assert.equal(road.react.clip,"hit2");
  assert.ok(road.flinch>0);
  assert.equal(hitRaidBody(road,1,0,100,"mounted"),true);
  const frame=()=>renderer.update(dt,camera);
  for(let i=0;i<90;i++)frame();
  const up=new Vector3(0,1,0).transformDirection(road.worldMatrix);
  assert.equal(road.pose,"ko");
  assert.ok(road.fall===1&&road.root.position.y<.05&&up.x>.95,"the mounted gun puts a horizontal body on the road within 1.5 seconds");
  const bytes=gunzipSync(await readFile(new URL("clips.riomo",assets)));
  const baked=decodeCrowdMotion(Uint8Array.from(bytes).buffer);
  let samples=0;
  const actor={poseAt(name,seconds){
    assert.equal(name,"ko");
    const index=baked.clips.findIndex(clip=>clip.name===name),stride=baked.bones.length*4+1;
    const at=Math.round(seconds*baked.fps)*stride, frame=baked.data[index];
    const hips=new Quaternion().fromArray([...frame.subarray(at,at+4)].map(n=>n/32767)).normalize();
    assert.ok(frame[at+stride-1]/16384<.25&&Math.abs(new Vector3(0,1,0).applyQuaternion(hips).y)<.45,
      "the detailed actor stops on a low, horizontal baked pose before the standing loop seam");
    samples++;
  }};
  poseRaidBody(road,actor,true);poseRaidBody(road,actor,true);
  assert.equal(samples,1,"a settled knockout pose is sampled once");
  assert.ok(road.root.position.x>.2,"the impact pushes in the shot direction");
  const impact=road.root.position.clone().add(new Vector3(.65,.2,0)),before=road.root.position.x;
  nudgeRaidBody(road,impact,{x:1,z:0});
  for(let i=0;i<60;i++)frame();
  assert.ok(road.root.position.x>before+.05,"a subsequent mounted impact jolts the body");
  clearRaidBodies(rendererScene);

  const scene=new Scene(),scope=Symbol("column"),bike=new Group();
  bike.position.set(12,0,-20);scene.add(bike);
  const rider=new CastPerson("coruja-rider","coruja",bike);
  rider.root.position.y=.55;rider.pose="seat";
  armRaidBody(rider,{scene,ground,scope});carryRaidBody(rider,{x:0,z:9});
  hitRaidBody(rider,1,0,100,"mounted");
  assert.equal(rider.root.parent,scene);
  bike.position.z+=30;
  for(let i=0;i<90;i++)stepRaidBodies(scene,dt);
  assert.ok(rider.root.position.z>-19.8&&rider.root.position.z<-16,"rider inherits motion then stays behind");
  assert.equal(rider.root.position.y,0);

  const p=new CastPerson("coruja-young","coruja",scene);
  p.root.position.set(-1.5,6,0);
  const launcher=raidLauncher();
  p.root.add(launcher.root);
  armRaidBody(p,{scene,ground,roof:x=>x<0?6:-Infinity,edge:{x:1,z:0},weapon:launcher,scope});
  hitRaidBody(p,-1,0,100,"blast");
  assert.equal(launcher.root.parent,scene,"the RPG comes out of the fighter's hands");
  let rolled=false,raised=false;
  for(let i=0;i<110;i++){
    stepRaidBodies(scene,dt);
    rolled||=Math.abs(p.root.rotation.z)>.5;
    raised||=p.root.position.y>6.2;
  }
  assert.ok(raised&&rolled&&p.root.position.x>2&&p.root.position.y===0&&p.pose==="ko","a blast throws the launcher crew off the roof");
  assert.ok(Math.abs(launcher.root.position.y-6.16)<.001,"the dropped launcher lands on its own support");
  clearRaidBodies(scene,scope);
  assert.equal(rider.root.parent,null,"column retry removes its old bodies");
  assert.equal(launcher.root.parent,null,"column retry removes its dropped launcher");

  // A street extra keeps its last pose when the camera changes. Hand the
  // actor to the raid until expiry, even when the street wakes up again.
  const {createCityCrowd}=await vite.ssrLoadModule("/src/client/city-crowd.ts");
  const walker={state:"walk",x:0,y:0,z:-15,heading:0,panic:0,spawn:{speed:1,look:0}};
  const crowd=createCityCrowd(rendererScene,{peds:[walker],time:0});
  crowd.update(dt,0,0,false);
  const extra=crowd.person(walker);
  extra.visible=true;
  assert.equal(raidBystander(extra,true),false,"an undrawn civilian cannot absorb a contact");
  extra.raidDetail=true;
  extra.raidSide="ally";
  assert.equal(raidBystander(extra,true),false,"allies stay protected");
  extra.raidSide=undefined;
  assert.equal(raidBystander(extra,true),true);
  armRaidBody(extra,{scene:rendererScene,ground,scope});
  assert.equal(hitRaidBody(extra,1,0,150,"mounted"),true);
  assert.equal(hitRaidBody(extra,1,0,150,"mounted"),false,"a second hit cannot count another casualty");
  crowd.update(dt,0,0,false);
  assert.equal(crowd.person(walker),undefined,"a fallen pedestrian leaves the street simulation");
  assert.equal(walker.state,"gone");
  for(let i=0;i<90;i++)renderer.update(dt,camera,true);
  assert.ok(extra.visible&&extra.health===0&&extra.fall===1&&Math.abs(extra.worldMatrix.elements[5])<.05,
    "a civilian stays down with street physics paused");
  clearRaidBodies(rendererScene,scope);
  assert.equal(extra.root.parent,null,"retry clears the fallen pedestrian");
  crowd.dispose();

  let probes=0;
  for(const track of ["gang","police"]){
    const guard=makeGuard({scene,state:{track,flags:{policeAssault:track==="police"},steps:{}},ground:()=>{probes++;return 0;}},
      {skin:"coruja-young",name:"Coruja",key:"test-yard",x:0,z:0,yaw:0},undefined,track==="gang");
    assert.equal(hitRaidBody(guard.p,0,1,100),true,track+" yard guard uses the raid fall");
    for(let i=0;i<90;i++)stepRaidBodies(scene,dt);
    assert.ok(guard.p.pose==="ko"&&guard.p.fall===1&&guard.p.root.position.y<.05);
    const settled=probes;
    stepRaidBodies(scene,1);
    assert.equal(probes,settled,"a settled body samples no collision or ground");
    guard.dispose();
  }

  const crew=Array.from({length:raidBodyLimit+1},()=>new CastPerson("coruja-young","coruja",scene));
  for(const person of crew){armRaidBody(person,{scene,ground});hitRaidBody(person,0,1,100);}
  assert.equal(crew.filter(hasRaidBody).length,raidBodyLimit);
  assert.equal(crew[0].root.parent,null,"the oldest body is evicted at the cap");
  for(let i=0;i<19*60;i++)stepRaidBodies(scene,dt);
  assert.ok(crew.at(-1).root.position.y<-.5,"old bodies sink");
  for(let i=0;i<2*60;i++)stepRaidBodies(scene,dt);
  assert.ok(raidBodyLife===20&&crew.every(p=>p.root.parent===null),"bodies expire after 20 seconds");
  console.log("Raid bodies passed · flinch, horizontal fall within 1.5 s, bike momentum, roof tumble, yard guards, cap and expiry");
}finally{
  globalThis.fetch=fetchBefore;
  await vite.close();
}
