// Tests the distance batch and packed mission preload using Vite's SSR transforms.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Scene,Group,PerspectiveCamera,Vector3} from "three/webgpu";
import {createServer} from "vite";

const vite=await createServer({configFile:false,appType:"custom",optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const base=new URL("../",import.meta.url);
const originalFetch=globalThis.fetch;
globalThis.document=Object.assign(new EventTarget(),{hidden:false,baseURI:"http://cast.test/"});
globalThis.self=globalThis;
globalThis.ProgressEvent??=class extends Event {};
globalThis.createImageBitmap=async()=>({width:4,height:4});
const requests=[];
let release,assetRequested;
const held=new Promise(resolve=>{release=resolve;});
const sawAsset=new Promise(resolve=>{assetRequested=resolve;});
globalThis.fetch=async (input,options)=>{
  const url=new URL(input instanceof Request?input.url:String(input),document.baseURI);
  if(url.protocol==="blob:"||url.protocol==="data:")return originalFetch(input,options);
  const file=url.pathname.split("/").at(-1);
  options?.signal?.throwIfAborted();
  assert.match(file,/^(?:cast-lod\.rio|clips\.riomo|[a-z0-9.-]+\.rioped)$/);
  requests.push(file);
  if(file==="davi-19.face.rioped"){assetRequested();await held;}
  return new Response(await readFile(new URL("src/client/assets/crowd/"+file,base)));
};

try{
  const {CastPerson,castDetail,createCastRenderer}=await vite.ssrLoadModule("/src/client/cast-person.ts");
  const scene=new Scene(), carrier=new Group(), camera=new PerspectiveCamera(60,1,.12,100);
  scene.add(carrier);carrier.add(camera);
  carrier.position.set(180,0,180);
  camera.position.set(0,1,0);
  const kinds=["player","story","walker","gang ally","officer","coruja"];
  const people=kinds.map((kind,i)=>{
    const person=new CastPerson("city-office",kind,scene,i);
    if(i===0)person.root.position.set(180,1,180-12);
    else person.root.position.set(180+(i-2.5)*.3,1,180-11.8);
    if(kind==="coruja")person.forced=true;
    return person;
  });
  const distant=new CastPerson("city-office","walker",scene);
  distant.root.position.set(180,1,180-41);distant.forced=true;
  const renderer=await createCastRenderer(scene);
  castDetail.count=3;
  renderer.update(0,camera);
  assert.deepEqual(people.filter(person=>person.wantsRig).map(person=>person.kind),["player","story","gang ally","coruja"]);
  assert.equal(distant.wantsRig,false,"a forced actor beyond the range uses the batch");
  const batch=scene.getObjectByName("Rio cast distance mesh");
  assert.equal(batch.count,7,"close overflow and actors still loading remain visible in the distance mesh");
  for(const p of [...people,distant])p.dispose();
  console.log("Cast LOD check passed · close cap, scene and mission priority, and visible LOD overflow");

  const {loadStreetActor}=await vite.ssrLoadModule("/src/client/street-actor.ts");
  const signal=new AbortController().signal;
  const copies=await Promise.all([loadStreetActor("leo",signal,true,true),loadStreetActor("leo",signal,true,true)]);
  const firstMesh=actor=>{let first;actor.root.traverse(node=>{if(node.isSkinnedMesh&&!first)first=node;});return first;};
  const [a,b]=copies.map(firstMesh);
  assert.equal(a.geometry,b.geometry,"both rigs use one parsed geometry");
  assert.equal(a.material.map,b.material.map,"both rigs use one decoded texture");
  assert.notEqual(a.skeleton,b.skeleton);
  assert.notEqual(copies[0].bone("head"),copies[1].bone("head"));
  assert.ok(a.frustumCulled&&b.frustumCulled);
  assert.equal(requests.filter(file=>file==="leo.face.rioped").length,1);
  copies[0].vrm.expressionManager.setValue("aa",1);
  assert.equal(copies[1].vrm.expressionManager.getValue("aa"),0,"speaking morphs belong to each actor");
  copies[0].dispose();
  copies[1].play("chair",1);copies[1].update(.1);copies[1].dispose();
  console.log("Shared face rig check passed · one parse with independent bones, expression weights and seated animation");

  const {createMissionCastLoader}=await vite.ssrLoadModule("/src/client/mission-cast-loader.ts");
  const mission=createMissionCastLoader();
  const idle=new Map();let nextIdle=0;
  globalThis.requestIdleCallback=call=>{idle.set(++nextIdle,call);return nextIdle;};
  globalThis.cancelIdleCallback=id=>idle.delete(id);
  const checkpoint={track:"gang",flags:{gangConvoy:true},steps:{gang:22}};
  const before=requests.length;
  mission.sync(checkpoint);
  assert.equal(mission.status,"loading");
  const requested=AbortSignal.timeout(5000);
  await Promise.race([sawAsset,new Promise((_,reject)=>requested.addEventListener("abort",()=>{
    reject(new Error("G8 did not request Neblina's detailed model"));
  },{once:true}))]);
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(mission.status,"loading","a withheld cast model holds the checkpoint preload");
  release();
  const until=performance.now()+5000;
  while(mission.status&&performance.now()<until)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(mission.status,undefined);
  assert.deepEqual(requests.slice(before).sort(),["davi-19.face.rioped","gilvan-30.rioped"]);
  const [entry]=performance.getEntriesByName("cast-wait:gang-raid:preload");
  assert.ok(entry.duration>=150);
  const downloads=requests.length;
  mission.reset();
  mission.sync(checkpoint);
  assert.equal(mission.status,undefined,"a warm checkpoint opens immediately");
  assert.equal(requests.length,downloads,"a warm checkpoint reuses the packed models");
  assert.equal(idle.size,1,"restart cancels the old deferred queue");
  const [id,callback]=idle.entries().next().value;idle.delete(id);await callback();
  assert.equal(requests.at(-1),"carol.rioped","each idle callback pulls one later model");
  mission.dispose();
  assert.equal(idle.size,0);
  console.log("G8 packed cast preload · "+Math.round(entry.duration)+" ms with a 150 ms held response · warm restart immediate");

  // Replay the actual seats, including a backwards seek, on each figure's shipped rig.
  const seating={
    armchair:["leo"],withdrawn:["leo"],bunk:["leo"],interview:["police-1","leo"],
    dining:["aurelio","crew-motoboy","luana","tome","davi-19","serginho","coruja-rider","coruja-lieutenant",
      "city-student","crew-boteco","dani","nando","bikini-ipanema","bikini-barra","bikini-leme"],
    booth:["davi-19","carol","leo"],patio:["davi-19","carol","leo","serginho","aurelio"],
  };
  const {chairCycle}=await vite.ssrLoadModule("/src/client/seated-clip.ts");
  let seated=0;
  for(const [clip,ids] of Object.entries(seating))for(const id of ids){
    const actor=await loadStreetActor(id,signal,true,true);
    const bone=name=>actor.bone(name).getWorldPosition(new Vector3());
    const label=id+" "+clip;
    const feet=["leftFoot","rightFoot"],rest=feet.map(name=>bone(name).y);
    actor.poseAt(clip,1);
    assert.equal(actor.clip,clip);
    const hip=bone("hips"),head=bone("head"),planted=feet.map(bone);
    let motion=0;
    for(const seconds of [0,.25,.5,.75,1,1.75,2.5,3.1,1+chairCycle-.001,1]){
      actor.poseAt(clip,seconds);
      assert.ok(Math.abs(bone("head").x)<.085,label+" leans sideways");
      feet.forEach((name,i)=>{
        const foot=bone(name);
        assert.ok(Math.abs(foot.y-rest[i])<.015,label+" ankle leaves the floor");
        if(seconds>=1)assert.ok(foot.distanceTo(planted[i])<.002,label+" planted foot slides");
      });
      if(seconds===0)assert.ok(bone("hips").y>hip.y+.12,label+" failed to rise");
      if(seconds>=1){
        assert.ok(bone("hips").distanceTo(hip)<.002,label+" slides on the chair");
        motion=Math.max(motion,bone("head").distanceTo(head));
      }
    }
    assert.ok(motion>.002&&bone("head").distanceTo(head)<.001,label+" lacks motion or failed seek");
    actor.dispose();seated++;
  }
  console.log("Fitted seats passed · "+seated+" rig and furniture combinations · planted feet, stable hips, motion and rewind");

  // Evaluate the clip the live renderer uses. A late cut or replay must never wrap to standing.
  const deaths={tome:"tomeFall","davi-19":"neblinaFall",serginho:"sideFall",leo:"sideFall","local-flanelinha":"sideFall"};
  for(const [id,clip] of Object.entries(deaths)){
    const actor=await loadStreetActor(id,signal,true,true);
    const at=seconds=>{
      actor.poseAt(clip,seconds,true);
      assert.equal(actor.clip,clip,id+" missing the staged fall");
      return ["head","hips","rightHand","leftFoot"].map(name=>actor.bone(name).getWorldPosition(new Vector3()));
    };
    actor.play("idle",1);actor.update(.35);
    const start=at(0),early=at(.12),mid=at(.75),end=at(3);
    assert.ok(start[0].y>1.25&&early[0].y>1.2&&mid[0].y>.6,id+" cuts straight to the ground");
    assert.ok(end[0].y<.27&&end[0].y>.07&&end[1].y<.26,id+" failed to settle on the floor");
    assert.ok(Math.hypot(end[1].x-start[1].x,end[1].z-start[1].z)>.72,id+" missing hip travel");
    for(const [time,expected] of [[13,end],[.75,mid],[6,end]]){
      at(time).forEach((point,i)=>assert.ok(point.distanceTo(expected[i])<.001,id+" changed pose on hold or seek"));
    }
    actor.dispose();
  }
  console.log("Cinematic falls passed · 5 shipped rigs · hip travel, floor, last frame and rewind");

  // Check the real green marker on a close pass, a distant view and a return to the gate.
  const {raidFighter}=await vite.ssrLoadModule("/src/campaign/raid-combat.ts");
  const ally=new CastPerson("serginho","gang ally",scene),marker=raidFighter(ally,"ally");
  ally.raidFallback=true;castDetail.count=0;
  const height=marker.position.y;
  for(const [depth,fov] of [[2,60],[6,38],[40,60],[2,60]]){
    camera.fov=fov;camera.updateProjectionMatrix();
    ally.root.position.set(180,0,180-depth);renderer.update(.016,camera);
    const fraction=.8*marker.scale.x*camera.projectionMatrix.elements[5]/(2*depth);
    assert.ok(marker.visible&&fraction>.015&&fraction<.05,"ally marker should stay compact and visible");
    if(depth===40){
      assert.equal(marker.position.y,height);
      assert.ok(Math.abs(marker.scale.x-Math.hypot(depth,1)/26)<1e-6,"distant scale changed");
    }else assert.ok(marker.position.y<height&&marker.position.y>1.9);
  }
  ally.dispose();
  console.log("Ally marker passed · close, narrow view, distant and back");
}finally{
  globalThis.fetch=originalFetch;
  delete globalThis.document;
  delete globalThis.self;
  delete globalThis.createImageBitmap;
  delete globalThis.requestIdleCallback;
  delete globalThis.cancelIdleCallback;
  await vite.close();
}
