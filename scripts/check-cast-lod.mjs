// Tests the distance batch and packed mission preload using Vite's SSR transforms.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Scene,Group,PerspectiveCamera} from "three/webgpu";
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
}finally{
  globalThis.fetch=originalFetch;
  delete globalThis.document;
  delete globalThis.self;
  delete globalThis.createImageBitmap;
  delete globalThis.requestIdleCallback;
  delete globalThis.cancelIdleCallback;
  await vite.close();
}
