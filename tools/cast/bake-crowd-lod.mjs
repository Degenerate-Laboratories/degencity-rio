// Bake the distance crowd from the exact shipped street skins: a simplified mesh skinned to the humanoid bones and a
// bone texture of idle, eight walk, eight jog and a seated frame, plus water motion for the swimwear. Colour is sampled from their albedo.
import {readFile,writeFile} from "node:fs/promises";
import {gunzipSync,gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {VRMLoaderPlugin} from "@pixiv/three-vrm";
import {decodeCrowdMotion,retargetCrowdMotion} from "../../src/client/crowd-motion.ts";
import {MeshoptSimplifier} from "three/addons/libs/meshopt_simplifier.module.js";
globalThis.ProgressEvent ??= class extends Event {constructor(type,props){super(type);Object.assign(this,props);}};
const folder=new URL("../../src/client/assets/crowd/",import.meta.url);
const roster=JSON.parse(await readFile(new URL("roster.json",folder)));
await MeshoptSimplifier.ready;
const pack=[];
// Layout per skin, read by src/client/cast-lod.ts: header, id, sRGB colours, index, rest positions (int16/4096), rest
// normals (int8/127), four slots and four weights/255 a vertex, then FRAMES × SLOTS 3 × 4 bone rows (int16/4096), stored
// slot, element and frame outermost first, each the change from the frame before, low bytes then high bytes (gzips 30 % smaller).
// The slots are the 52 VRM humanoid bones: folding the fingers into the hands misplaced 1 % of vertices by 2–9 cm.
const SLOTS=["hips","spine","chest","upperChest","neck","head",...["left","right"].flatMap(s=>[...["Shoulder","UpperArm","LowerArm","Hand","UpperLeg","LowerLeg","Foot","Toes"].map(b=>s+b),
  ...["Thumb","Index","Middle","Ring","Little"].flatMap(f=>(f==="Thumb"?["Metacarpal","Proximal","Distal"]:["Proximal","Intermediate","Distal"]).map(k=>s+f+k))])];
const cycle=name=>Array.from({length:8},(_,i)=>[name,i/8]);
const frames=[["idle",0],...cycle("walk"),...cycle("jog"),["seat",0]];
const wardrobe=JSON.parse(await readFile(new URL("swimwear.json",folder)));
const swimmers=new Set([...wardrobe.trunks,...wardrobe.women]);
const waterFrames=[...cycle("swim"),...cycle("tread"),...Array.from({length:9},(_,i)=>["waterDive",i/8])];
const baked=decodeCrowdMotion(Uint8Array.from(gunzipSync(await readFile(new URL("clips.riomo",folder)))).buffer);
let worst=0;
// These campaign identities stream like the street cast but have fixed story roles.
const rival=["aurelio","crew-boteco","crew-flanelinha","crew-motoboy","luz","sabia","dona-bete"];
for(const id of [...roster.map(row=>row.id),...rival,...wardrobe.trunks]){
  const file=gunzipSync(await readFile(new URL(id+".rioped",folder)));
  const size=file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,20+size)),bin=file.subarray(28+size);
  const mat=doc.materials[0].pbrMetallicRoughness,texture=doc.textures[mat.baseColorTexture.index],image=doc.bufferViews[doc.images[texture.source].bufferView];
  const pixels=execFileSync("python3",["-c","from PIL import Image; import sys,io; sys.stdout.buffer.write(Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').resize((256,256)).tobytes())"],{input:bin.subarray(image.byteOffset,image.byteOffset+image.byteLength)});
  delete doc.images;delete doc.textures;delete doc.materials;
  doc.extensionsUsed=["VRMC_vrm"];
  for(const m of doc.meshes)for(const p of m.primitives)delete p.material;
  doc.buffers=[{byteLength:bin.length,uri:"data:application/octet-stream;base64,"+bin.toString("base64")}];
  const water=swimmers.has(id);
  const loader=new GLTFLoader();
  if(water)loader.register(parser=>new VRMLoaderPlugin(parser));
  const model=await loader.parseAsync(JSON.stringify(doc),"");
  const FRAMES=water?[...frames,...waterFrames]:frames;
  const swimClips=new Map();
  if(water){
    const retarget=retargetCrowdMotion(model.userData.vrm);
    for(const name of ["swim","tread","waterDive"]){
      const i=baked.clips.findIndex(c=>c.name===name);
      swimClips.set(name,retarget(baked,baked.clips[i],i));
    }
  }
  const mesh=model.scene.getObjectsByProperty("isSkinnedMesh",true)[0],g=mesh.geometry;
  const [slim]=MeshoptSimplifier.simplifySloppy(Uint32Array.from(g.index.array),g.attributes.position.array,3,null,2100,.15);
  const [remap,count]=MeshoptSimplifier.compactMesh(slim);
  const source=new Uint32Array(count);
  remap.forEach((n,i)=>{if(n!==0xffffffff)source[n]=i;});
  const colors=new Uint8Array(count*3);
  source.forEach((src,i)=>{
    const x=Math.min(255,Math.max(0,Math.floor(g.attributes.uv.getX(src)*256))), y=Math.min(255,Math.max(0,Math.floor(g.attributes.uv.getY(src)*256)));
    colors.set(pixels.subarray((y*256+x)*3,(y*256+x+1)*3),i*3);
  });
  const mixer=new T.AnimationMixer(model.scene);
  const roles=doc.extensions.VRMC_vrm.humanoid.humanBones;
  function joint(role){return roles[role]&&model.scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(doc.nodes[roles[role].node].name));}
  function point(role,end,dx,dy,dz) {
    const bone=joint(role),child=joint(end);
    const dir=child.getWorldPosition(new T.Vector3()).sub(bone.getWorldPosition(new T.Vector3())).normalize();
    const target=new T.Vector3(dx,dy,dz).normalize();
    const q=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromUnitVectors(dir,target));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
  }
  // Every other skin bone (hair, cloth) folds into its nearest humanoid ancestor.
  const bones=mesh.skeleton.bones,slotBone=SLOTS.map(joint),slotOf=bones.map(b=>{
    for(let o=b;o;o=o.parent){const s=slotBone.indexOf(o);if(s>=0)return s;}
    return 0;
  });
  const si=g.attributes.skinIndex,sw=g.attributes.skinWeight,skin=new Uint8Array(count*8);
  source.forEach((src,i)=>{
    const acc=new Map();
    for(let k=0;k<4;k++){const s=slotOf[si.getComponent(src,k)];acc.set(s,(acc.get(s)??0)+sw.getComponent(src,k));}
    const top=[...acc],sum=top.reduce((t,x)=>t+x[1],0);
    top.forEach(([s,w],k)=>{skin[i*8+k]=s;skin[i*8+4+k]=Math.round(w/sum*255);});
    skin[i*8+4]+=255-skin.subarray(i*8+4,i*8+8).reduce((a,b)=>a+b,0);
  });
  const rest=new Int16Array(count*3),restGeo=new T.BufferGeometry(),flat=new Float32Array(count*3);
  source.forEach((src,i)=>{for(let k=0;k<3;k++){rest[i*3+k]=Math.round(g.attributes.position.getComponent(src,k)*4096);flat[i*3+k]=rest[i*3+k]/4096;}});
  restGeo.setAttribute("position",new T.BufferAttribute(flat,3));restGeo.setIndex(Array.from(slim));restGeo.computeVertexNormals();
  const normal=Int8Array.from(restGeo.attributes.normal.array,x=>Math.round(x*127));
  // Per frame and slot, the rows of the 3 × 4 matrix taking a rest vertex to its posed place in the model.
  const rows=new Int16Array(FRAMES.length*SLOTS.length*12),posed=new T.Vector3(),rv=new T.Vector3();
  FRAMES.forEach(([name,frac],f)=>{
    mixer.stopAllAction();const clip=swimClips.get(name)??model.animations.find(c=>c.name===(name==="seat"?"idle":name));
    const action=mixer.clipAction(clip);
    if(name==="waterDive")action.setLoop(T.LoopOnce,1).clampWhenFinished=true;
    action.play();mixer.setTime(clip.duration*frac);model.scene.updateMatrixWorld(true);
    if(name==="seat")for(const side of ["left","right"]){
      point(side+"UpperLeg",side+"LowerLeg",0,-.2,1);point(side+"LowerLeg",side+"Foot",0,-1,-.3);
      point(side+"UpperArm",side+"LowerArm",side==="left"?.18:-.18,-.8,.6);point(side+"LowerArm",side+"Hand",0,.25,1);
    }
    const mats=slotBone.map(bone=>{
      if(!bone)return new T.Matrix4();
      const j=bones.indexOf(bone);
      return new T.Matrix4().multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse).multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[j]).multiply(mesh.bindMatrix);
    });
    mats.forEach((mat,s)=>{for(let r=0;r<3;r++)for(let c=0;c<4;c++){
      const x=mat.elements[c*4+r];if(Math.abs(x)>=8)throw Error(id+" bone row out of range");
      rows[(f*SLOTS.length+s)*12+r*4+c]=Math.round(x*4096);
    }});
    source.forEach((src,i)=>{
      const p=new T.Vector3();rv.fromArray(flat,i*3);
      for(let k=0;k<4;k++)p.add(posed.copy(rv).applyMatrix4(mats[skin[i*8+k]]).multiplyScalar(skin[i*8+4+k]/255));
      worst=Math.max(worst,p.distanceTo(mesh.getVertexPosition(src,posed).applyMatrix4(mesh.matrixWorld)));
    });
  });
  const key=Buffer.from(id);const header=Buffer.alloc(5);header[0]=key.length;header.writeUInt16LE(count,1);header.writeUInt16LE(slim.length,3);
  const F=FRAMES.length,S=SLOTS.length,lo=Buffer.alloc(rows.length),hi=Buffer.alloc(rows.length);let n=0;
  for(let s=0;s<S;s++)for(let e=0;e<12;e++)for(let f=0;f<F;f++,n++){
    const d=rows[(f*S+s)*12+e]-(f?rows[((f-1)*S+s)*12+e]:0);lo[n]=d&255;hi[n]=d>>8&255;
  }
  pack.push(header,key,colors,Buffer.from(Uint16Array.from(slim).buffer),Buffer.from(rest.buffer),Buffer.from(normal.buffer),skin,lo,hi);
}
console.log("largest error of the baked skin against the full skin:",(worst*1000).toFixed(1),"mm");
await writeFile(new URL("cast-lod.rio",folder),gzipSync(Buffer.concat(pack)));

// The workshop interior is authored on Davi. Store its reference segment frames once for fitting other skins.
const donorFile=await readFile(new URL("../../src/gyms/combat/assets/models/davi.glb",import.meta.url));
const n=donorFile.readUInt32LE(12),doc=JSON.parse(donorFile.subarray(20,20+n)),bin=donorFile.subarray(n+28);
delete doc.textures;delete doc.images;delete doc.materials;
for(const mesh of doc.meshes)for(const p of mesh.primitives)delete p.material;
doc.buffers[0].uri="data:application/octet-stream;base64,"+bin.toString("base64");
const {MeshoptDecoder}=await import("three/addons/libs/meshopt_decoder.module.js");
const donor=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(JSON.stringify(doc),"");
donor.scene.updateMatrixWorld(true);
const shell=donor.scene.getObjectsByProperty("isSkinnedMesh",true)[0],sk=shell.skeleton;
const inverse=role=>sk.boneInverses[sk.bones.findIndex(b=>b.name===T.PropertyBinding.sanitizeNodeName(doc.extras.humanoid[role]))].clone().invert();
const axes={};
const targets={hips:"chest",chest:"neck",head:null};
for(const side of ["left","right"])for(const [a,b] of [["UpperArm","LowerArm"],["LowerArm","Hand"],["UpperLeg","LowerLeg"],["LowerLeg","Foot"]])targets[side+a]=side+b;
const bake=JSON.parse(await readFile(new URL("../../src/gyms/combat/assets/models/davi-interior.json",import.meta.url)));
const names=["pelvis","torso","head","armL","foreL","legL","shinL","armR","foreR","legR","shinR"];
for(const [i,[role,child]] of Object.entries(targets).entries()){
  const a=new T.Vector3().setFromMatrixPosition(inverse(role));
  const b=child?new T.Vector3().setFromMatrixPosition(inverse(child)):a.clone().setY(bake.bbox.max[1]);
  axes[role]={a:a.toArray(),b:b.toArray(),r:bake.workshopR[names[i]]};
}
const hip=sk.bones.find(b=>b.name===doc.extras.humanoid.hips);
const bindFromWorld=inverse("hips").multiply(hip.matrixWorld.clone().invert()).toArray();
await writeFile(new URL("interior-reference.json",folder),JSON.stringify({axes,bindFromWorld})+"\n");
