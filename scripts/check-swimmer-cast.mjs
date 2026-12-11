// Verify shipped swimwear, full-rig motion and the live distance fallback without a browser.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {AnimationMixer,Group,PerspectiveCamera,Scene,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {VRMLoaderPlugin} from "@pixiv/three-vrm";
import {createServer} from "vite";
import {decodeCrowdMotion,retargetCrowdMotion} from "../src/client/crowd-motion.ts";

const assets=new URL("../src/client/assets/crowd/",import.meta.url);
const packed=name=>readFile(new URL(name,assets));
const wardrobe=JSON.parse(await packed("swimwear.json"));
const baked=decodeCrowdMotion(Uint8Array.from(gunzipSync(await packed("clips.riomo"))).buffer);
const vite=await createServer({configFile:false,appType:"custom",optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
const fetchBefore=globalThis.fetch,documentBefore=globalThis.document;
globalThis.document=Object.assign(new EventTarget(),{hidden:false,baseURI:"http://cast.test/"});
globalThis.ProgressEvent??=class extends Event {};
globalThis.fetch=async (input,options)=>{
  const url=new URL(input instanceof Request?input.url:String(input),document.baseURI);
  if(url.protocol==="data:")return fetchBefore(input,options);
  options?.signal?.throwIfAborted();
  return new Response(await packed(url.pathname.split("/").at(-1)));
};

async function rig(id){
  const raw=gunzipSync(await packed(id+".rioped")),n=raw.readUInt32LE(12);
  const doc=JSON.parse(raw.subarray(20,20+n)),bytes=raw.subarray(28+n);
  for(const key of ["materials","textures","images"])delete doc[key];
  for(const mesh of doc.meshes)for(const primitive of mesh.primitives)delete primitive.material;
  doc.buffers[0].uri="data:application/octet-stream;base64,"+bytes.toString("base64");
  const model=await new GLTFLoader().register(parser=>new VRMLoaderPlugin(parser)).parseAsync(JSON.stringify(doc),"");
  return model.userData.vrm;
}

const reach=(samples,axis)=>Math.max(...samples.map(v=>v[axis]))-Math.min(...samples.map(v=>v[axis]));
const span=samples=>Math.max(...samples.flatMap((a,i)=>samples.slice(i+1).map(b=>a.distanceTo(b))));
try{
  const {CastPerson,castDetail,createCastRenderer}=await vite.ssrLoadModule("/src/client/cast-person.ts");
  const {beachPersonSkin,createBeachPeople}=await vite.ssrLoadModule("/src/world/beach-people.ts");
  const {placeSwimmer,swimDuration,swimwear}=await vite.ssrLoadModule("/src/client/swimming.ts");
  const roles=["hips","head","leftHand","rightHand","leftFoot","rightFoot","leftUpperArm","rightUpperArm"];
  const allowed=[...wardrobe.trunks,...wardrobe.women];
  assert.deepEqual([...swimwear],allowed);
  for(const pose of ["swim","tread"]){
    const used=new Set(Array.from({length:1000},(_,seed)=>beachPersonSkin(seed*24571,pose)));
    assert.deepEqual([...used].sort(),[...allowed].sort(),pose+" spawns only the swimwear cast, including both wardrobes");
  }

  const beach=createBeachPeople();
  beach.update(.1,-945,7050,0);
  const bathers=beach.stats().filter(p=>p.kind==="swim"||p.kind==="tread");
  assert.deepEqual([...new Set(bathers.map(p=>p.kind))].sort(),["swim","tread"],"Posto 5 spawns swimmers and treaders");
  assert.ok(bathers.every(p=>swimwear.has(p.id)),"the actual beach spawner dresses everyone in the water");
  beach.dispose();

  for(const id of allowed){
    const vrm=await rig(id),retarget=retargetCrowdMotion(vrm),mixer=new AnimationMixer(vrm.scene);
    const root=new Group();root.add(vrm.scene);
    for(const pose of ["waterDive","swim","tread"]){
      const i=baked.clips.findIndex(c=>c.name===pose);
      const clip=retarget(baked,baked.clips[i],i);
      assert.ok(Math.abs(clip.duration-swimDuration[pose])<.0001,pose+" duration matches runtime");
      const action=mixer.clipAction(clip).play(),points=Object.fromEntries(roles.map(r=>[r,[]]));
      const headQuats=[];
      for(let f=0;f<24;f++){
        const t=f*clip.duration/24;
        placeSwimmer(root,pose,t,0,0,0,0);
        mixer.setTime(t);root.updateMatrixWorld(true);
        for(const role of roles)points[role].push(vrm.humanoid.getRawBoneNode(role).getWorldPosition(new Vector3()));
        headQuats.push(vrm.humanoid.getRawBoneNode("head").quaternion.clone());
      }
      if(pose==="waterDive"){
        const first=points.head[0].clone().sub(points.hips[0]),last=points.head.at(-1).clone().sub(points.hips.at(-1));
        assert.ok(first.y>.34&&last.z>.22&&reach(points.head,"y")>1,id+" dives from the deck to the stroke");
      }else for(const side of ["left","right"]){
        const armMotion=pose==="tread"?span(points[side+"Hand"]):reach(points[side+"Hand"],"z");
        assert.ok(armMotion>(pose==="tread"?.055:.32),id+" "+pose+" arm motion "+armMotion.toFixed(3));
        assert.ok(reach(points[side+"Foot"],pose==="swim"?"y":"z")>.10,id+" "+pose+" kick");
      }
      if(pose==="swim"){
        const [left,right]=[points.leftHand,points.rightHand];
        assert.ok(left.some((p,j)=>p.z-right[j].z>.30)&&right.some((p,j)=>p.z-left[j].z>.30),id+" alternating reach");
        assert.ok(headQuats.some(q=>q.angleTo(headQuats[0])>.65),id+" turns to breathe");
        assert.ok(points.head.every((h,j)=>h.z-points.hips[j].z>.22),id+" prone stroke faces travel");
      }else if(pose==="tread"){
        assert.ok(points.head.every((h,j)=>h.y-points.hips[j].y>.34),id+" treads upright");
        assert.ok(points.head.every(h=>h.y>-.045),id+" keeps the head at the surface");
      }
      if(pose!=="waterDive"){
        for(const track of clip.tracks){
          const n=track.getValueSize(),v=track.values;
          const gap=Math.hypot(...Array.from({length:n},(_,i)=>v[i]-v[v.length-n+i]));
          // A quaternion and its negation represent the same pose.
          const inverse=Math.hypot(...Array.from({length:n},(_,i)=>v[i]+v[v.length-n+i]));
          assert.ok(Math.min(gap,n===4?inverse:Infinity)<.15,id+" "+pose+" loop seam "+track.name);
        }
      }
      action.stop();
    }
  }

  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,150);
  camera.position.set(0,1,0);camera.lookAt(0,0,-12);
  const renderer=await createCastRenderer(scene);
  const peixe=new CastPerson("gilvan-60","campaign",scene),bather=new CastPerson(wardrobe.women[0],"swimmer",scene);
  const actorSkin=peixe.renderSkin;
  castDetail.count=0;
  castDetail.range=0;
  function at(time,pose="swim"){
    peixe.swimAt(pose,0,-20,0,0,time);
    bather.swimAt("tread",2,-25,0,0,time);
    renderer.update(.1,camera);
  }
  at(0,"waterDive");
  assert.equal(peixe.renderSkin,wardrobe.trunks[0],"Peixe changes wardrobe at the rail");
  assert.equal(bather.renderSkin,wardrobe.women[0],"a beach swimmer keeps her assigned swimwear");
  at(0);
  const mesh=scene.getObjectByName("Rio cast distance mesh"),ripples=scene.getObjectByName("Swimmer ripples");
  assert.equal(mesh.count,2,"both swimmers are drawn beyond rig range");
  assert.equal(ripples.count,4,"freestyle and treading both disturb the surface");
  const look=mesh.geometry.getAttribute("look"),rows=[look.getY(0),look.getY(1)];
  at(.62);
  assert.notEqual(rows[0],look.getY(0),"distance freestyle advances its baked bone frames");
  assert.notEqual(rows[1],look.getY(1),"distance treading advances its baked bone frames");
  peixe.pose="sit";assert.equal(peixe.renderSkin,actorSkin,"Peixe uses his original rig at the tarp");
  peixe.dispose();bather.dispose();
  renderer.update(0,camera);
  assert.equal(mesh.count+ripples.count,0,"disposed swimmers leave no body or wake");
  console.log("Swimmer cast check passed · six swimwear rigs · alternating stroke, breath, kick, tread and dive · animated distance cast and ripples");
}finally{
  globalThis.fetch=fetchBefore;
  if(documentBefore)globalThis.document=documentBefore;
  else delete globalThis.document;
  await vite.close();
}
