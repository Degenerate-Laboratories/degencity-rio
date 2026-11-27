// E2 crowd rendering spike: bakes one shipped street skin's walk clip three ways for the review page.
// Far model: the skin simplified to about 2,000 triangles, albedo sampled to vertex colours (as bake-crowd-lod does).
// Vertex animation texture: posed positions and normals per vertex per frame (half floats).
// Bone texture: per bone per frame, the 3 × 4 matrix that takes a rest-pose vertex to its posed place (float32).
// Writes src/review/crowd-spike/<id>.crowd (gzip) and <id>.json (layout, counts, byte sizes). Review build only.
// Usage: node tools/crowd/bake-crowd-spike.mjs [skin id, default city-office] [triangles, default 2000] [frames, default 32]
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {gunzipSync,gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptSimplifier} from "three/addons/libs/meshopt_simplifier.module.js";
globalThis.ProgressEvent ??= class extends Event {constructor(type,props){super(type);Object.assign(this,props);}};

const [id="city-office",tris="2000",frameCount="32"]=process.argv.slice(2);
const FRAMES=Number(frameCount);
const source=new URL(`../../src/client/assets/crowd/${id}.rioped`,import.meta.url);
const out=new URL("../../src/review/crowd-spike/",import.meta.url);
await MeshoptSimplifier.ready;

const file=gunzipSync(await readFile(source));
const size=file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,20+size)),bin=file.subarray(28+size);
const mat=doc.materials[0].pbrMetallicRoughness,texture=doc.textures[mat.baseColorTexture.index],image=doc.bufferViews[doc.images[texture.source].bufferView];
const pixels=execFileSync("python3",["-c","from PIL import Image; import sys,io; sys.stdout.buffer.write(Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').resize((256,256)).tobytes())"],{input:bin.subarray(image.byteOffset,image.byteOffset+image.byteLength)});
delete doc.images;delete doc.textures;delete doc.materials;delete doc.extensionsUsed;
for(const m of doc.meshes)for(const p of m.primitives)delete p.material;
doc.buffers=[{byteLength:bin.length,uri:"data:application/octet-stream;base64,"+bin.toString("base64")}];
const model=await new GLTFLoader().parseAsync(JSON.stringify(doc),"");
const mesh=model.scene.getObjectsByProperty("isSkinnedMesh",true)[0],g=mesh.geometry;
const sourceTris=g.index.count/3;

const [slim]=MeshoptSimplifier.simplifySloppy(Uint32Array.from(g.index.array),g.attributes.position.array,3,null,Number(tris)*3,.15);
const [remap,count]=MeshoptSimplifier.compactMesh(slim);
const from=new Uint32Array(count);
remap.forEach((n,i)=>{if(n!==0xffffffff)from[n]=i;});
const index=Uint16Array.from(slim);
const colors=new Uint8Array(count*3), joints=new Uint16Array(count*4), weights=new Float32Array(count*4), rest=new Float32Array(count*3);
from.forEach((src,i)=>{
  const x=Math.min(255,Math.max(0,Math.floor(g.attributes.uv.getX(src)*256))), y=Math.min(255,Math.max(0,Math.floor(g.attributes.uv.getY(src)*256)));
  colors.set(pixels.subarray((y*256+x)*3,(y*256+x+1)*3),i*3);
  for(let k=0;k<4;k++){joints[i*4+k]=g.attributes.skinIndex.getComponent(src,k);weights[i*4+k]=g.attributes.skinWeight.getComponent(src,k);}
  for(let k=0;k<3;k++)rest[i*3+k]=g.attributes.position.getComponent(src,k);
});
const normalsOf=positions=>{
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(positions,3));geo.setIndex(new T.BufferAttribute(index,1));
  geo.computeVertexNormals();return geo.attributes.normal.array;
};
const restNormal=normalsOf(rest);

const clip=model.animations.find(c=>c.name==="walk");
const mixer=new T.AnimationMixer(model.scene);
mixer.clipAction(clip).play();
const bones=mesh.skeleton.bones, BONES=bones.length;
const half=T.DataUtils.toHalfFloat;
const vatPos=new Uint16Array(FRAMES*count*4), vatNormal=new Uint16Array(FRAMES*count*4), boneRows=new Float32Array(FRAMES*BONES*12);
const v=new T.Vector3(), m=new T.Matrix4(), toWorld=new T.Matrix4();
let maxError=0;
for(let f=0;f<FRAMES;f++){
  mixer.setTime(clip.duration*f/FRAMES);model.scene.updateMatrixWorld(true);
  toWorld.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse);
  for(let b=0;b<BONES;b++){
    m.copy(toWorld).multiply(bones[b].matrixWorld).multiply(mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix);
    const e=m.elements,at=(f*BONES+b)*12;
    for(let r=0;r<3;r++)for(let c=0;c<4;c++)boneRows[at+r*4+c]=e[c*4+r];
  }
  const posed=new Float32Array(count*3);
  from.forEach((src,i)=>{mesh.getVertexPosition(src,v).applyMatrix4(mesh.matrixWorld);v.toArray(posed,i*3);});
  const normal=normalsOf(posed);
  for(let i=0;i<count;i++)for(let k=0;k<4;k++){
    vatPos[(f*count+i)*4+k]=half(k<3?posed[i*3+k]:1);vatNormal[(f*count+i)*4+k]=half(k<3?normal[i*3+k]:0);
  }
  // The bone texture must reproduce the same pose: skin the rest vertex with the baked rows and compare.
  for(let i=0;i<count;i++){
    const p=[0,0,0];
    for(let k=0;k<4;k++){const w=weights[i*4+k],at=(f*BONES+joints[i*4+k])*12;if(!w)continue;
      for(let r=0;r<3;r++)p[r]+=w*(boneRows[at+r*4]*rest[i*3]+boneRows[at+r*4+1]*rest[i*3+1]+boneRows[at+r*4+2]*rest[i*3+2]+boneRows[at+r*4+3]);}
    maxError=Math.max(maxError,Math.hypot(p[0]-posed[i*3],p[1]-posed[i*3+1],p[2]-posed[i*3+2]));
  }
}
if(maxError>1e-3)throw Error(`Bone texture does not match the posed mesh (${maxError} m)`);

// The current runtime stores 10 posed frames as int16 millimetre-ish coordinates (bake-crowd-lod.mjs).
const posed10=new Int16Array(10*count*3);
for(let f=0;f<10;f++)for(let i=0;i<count;i++)for(let k=0;k<3;k++)posed10[(f*count+i)*3+k]=Math.round(T.DataUtils.fromHalfFloat(vatPos[((f*3)%FRAMES*count+i)*4+k])*4096);

const sections={index,colors,rest,restNormal,joints,weights,vatPos,vatNormal,boneRows};
const layout={};let offset=0;const parts=[];
for(const [name,array] of Object.entries(sections)){
  const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
  const pad=(4-offset%4)%4;if(pad){parts.push(Buffer.alloc(pad));offset+=pad;}
  layout[name]={offset,length:array.length};parts.push(bytes);offset+=bytes.length;
}
const gz=a=>gzipSync(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).length;
const shared=gz(index)+gz(colors);
const download={
  posed:shared+gz(posed10),
  vat:shared+gz(vatPos)+gz(vatNormal),
  skin:shared+gz(rest)+gz(restNormal)+gz(joints)+gz(weights)+gz(boneRows),
};
const textureBytes={posed:0,vat:2*count*FRAMES*8,skin:BONES*3*FRAMES*16};
await mkdir(out,{recursive:true});
await writeFile(new URL(id+".crowd",out),gzipSync(Buffer.concat(parts),{level:9}));
const meta={id,sourceTriangles:sourceTris,triangles:index.length/3,vertices:count,bones:BONES,frames:FRAMES,duration:clip.duration,layout,download,textureBytes,maxBoneError:maxError};
await writeFile(new URL(id+".json",out),JSON.stringify(meta,null,1)+"\n");
console.log(JSON.stringify({...meta,layout:undefined}));
