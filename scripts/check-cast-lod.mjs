// Tests the distance batch and packed mission preload using Vite's SSR transforms.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Scene,Group,PerspectiveCamera} from "three/webgpu";
import {createServer} from "vite";

const vite=await createServer({configFile:false,appType:"custom",optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const base=new URL("../",import.meta.url);
const originalFetch=globalThis.fetch;
globalThis.document=Object.assign(new EventTarget(),{hidden:false,baseURI:"http://cast.test/"});
const requests=[];
let release,assetRequested;
const held=new Promise(resolve=>{release=resolve;});
const sawAsset=new Promise(resolve=>{assetRequested=resolve;});
globalThis.fetch=async (input,options)=>{
  const file=new URL(String(input),document.baseURI).pathname.split("/").at(-1);
  options?.signal?.throwIfAborted();
  assert.match(file,/^(?:cast-lod\.rio|[a-z0-9.-]+\.rioped)$/);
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
    return person;
  });
  const distant=new CastPerson("city-office","walker",scene);
  distant.root.position.set(180,1,180-12.2);
  const renderer=await createCastRenderer(scene);
  castDetail.count=0;
  renderer.update(0,camera);
  assert.ok(people.every(person=>person.visible&&!person.actor),"all six close bodies were waiting for their rigs");
  const batch=scene.getObjectByName("Rio cast distance mesh");
  assert.equal(batch.count,1,"only the actor beyond 12 m entered the actual distance mesh");
  assert.ok(Math.abs(batch.instanceMatrix.array[14]-(180-12.2))<.01);
  for(const p of [...people,distant])p.dispose();
  console.log("Cast LOD check passed · six close figures hidden · one at 12.2 m in the distance mesh");

  const {createMissionCastLoader}=await vite.ssrLoadModule("/src/client/mission-cast-loader.ts");
  const mission=createMissionCastLoader();
  const checkpoint={track:"gang",flags:{gangConvoy:true},steps:{gang:22}};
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
  const [entry]=performance.getEntriesByName("cast-wait:gang-raid:preload");
  assert.ok(entry.duration>=150);
  const downloads=requests.length;
  mission.reset();
  mission.sync(checkpoint);
  assert.equal(mission.status,undefined,"a warm checkpoint opens immediately");
  assert.equal(requests.length,downloads,"a warm checkpoint reuses the packed models");
  console.log("G8 packed cast preload · "+Math.round(entry.duration)+" ms with a 150 ms held response · warm restart immediate");
}finally{
  globalThis.fetch=originalFetch;
  delete globalThis.document;
  await vite.close();
}
