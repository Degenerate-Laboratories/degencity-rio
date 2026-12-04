// Bake posed distance meshes from the exact shipped street skins. Material colour is sampled from their albedo.
import {readFile,writeFile} from "node:fs/promises";
import {gunzipSync,gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptSimplifier} from "three/addons/libs/meshopt_simplifier.module.js";
globalThis.ProgressEvent ??= class extends Event {constructor(type,props){super(type);Object.assign(this,props);}};
const folder=new URL("../../src/client/assets/crowd/",import.meta.url);
const roster=JSON.parse(await readFile(new URL("roster.json",folder)));
await MeshoptSimplifier.ready;
const pack=[];
const v=new T.Vector3();
// These campaign identities stream like the street cast but have fixed story roles.
const rival=["aurelio","crew-boteco","crew-flanelinha","crew-motoboy","luz","sabia","dona-bete"];
for(const id of [...roster.map(row=>row.id),...rival]){
  const file=gunzipSync(await readFile(new URL(id+".rioped",folder)));
  const size=file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,20+size)),bin=file.subarray(28+size);
  const mat=doc.materials[0].pbrMetallicRoughness,texture=doc.textures[mat.baseColorTexture.index],image=doc.bufferViews[doc.images[texture.source].bufferView];
  const pixels=execFileSync("python3",["-c","from PIL import Image; import sys,io; sys.stdout.buffer.write(Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').resize((256,256)).tobytes())"],{input:bin.subarray(image.byteOffset,image.byteOffset+image.byteLength)});
  delete doc.images;delete doc.textures;delete doc.materials;delete doc.extensionsUsed;
  for(const m of doc.meshes)for(const p of m.primitives)delete p.material;
  doc.buffers=[{byteLength:bin.length,uri:"data:application/octet-stream;base64,"+bin.toString("base64")}];
  const model=await new GLTFLoader().parseAsync(JSON.stringify(doc),"");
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
  function joint(role){return model.scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(doc.nodes[roles[role].node].name));}
  function point(role,end,dx,dy,dz) {
    const bone=joint(role),child=joint(end);
    const dir=child.getWorldPosition(new T.Vector3()).sub(bone.getWorldPosition(new T.Vector3())).normalize();
    const target=new T.Vector3(dx,dy,dz).normalize();
    const q=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().setFromUnitVectors(dir,target));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
  }
  const frames=[];
  for(const [name,frac] of [["idle",0],["walk",.06],["walk",.31],["walk",.56],["walk",.81],["jog",.06],["jog",.31],["jog",.56],["jog",.81],["seat",0]]){
    mixer.stopAllAction();const clip=model.animations.find(c=>c.name===(name==="seat"?"idle":name));
    mixer.clipAction(clip).play();mixer.setTime(clip.duration*frac);model.scene.updateMatrixWorld(true);
    if(name==="seat")for(const side of ["left","right"]){
      point(side+"UpperLeg",side+"LowerLeg",0,-.2,1);point(side+"LowerLeg",side+"Foot",0,-1,-.3);
      point(side+"UpperArm",side+"LowerArm",side==="left"?.18:-.18,-.8,.6);point(side+"LowerArm",side+"Hand",0,.25,1);
    }
    const coords=new Int16Array(count*3);
    source.forEach((src,i)=>{mesh.getVertexPosition(src,v).applyMatrix4(mesh.matrixWorld);for(let k=0;k<3;k++)coords[i*3+k]=Math.round(v.getComponent(k)*4096);});
    frames.push(Buffer.from(coords.buffer));
  }
  const key=Buffer.from(id);const header=Buffer.alloc(5);header[0]=key.length;header.writeUInt16LE(count,1);header.writeUInt16LE(slim.length,3);
  pack.push(header,key,colors,Buffer.from(Uint16Array.from(slim).buffer),...frames);
}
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
