// Fit the visible portions of Léo's original textured arms to the city's first-person animation rig.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

globalThis.ProgressEvent ??= class extends Event { constructor(type, props) { super(type); Object.assign(this, props); } };
async function readModel(path) {
  const raw = await readFile(new URL(path, import.meta.url));
  const bytes = path.endsWith(".rioped") ? gunzipSync(raw) : raw;
  const length = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + length));
  const data = bytes.subarray(28 + length), stripped = structuredClone(doc);
  delete stripped.images; delete stripped.textures; delete stripped.materials;
  for (const mesh of stripped.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  stripped.buffers[0].uri = "data:application/octet-stream;base64," + data.toString("base64");
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(JSON.stringify(stripped), "");
  gltf.scene.updateMatrixWorld(true);
  return { mesh: gltf.scene.getObjectsByProperty("isSkinnedMesh", true)[0], doc, data };
}
const source = await readModel("../../src/client/assets/crowd/leo.rioped");
const target = await readModel("../../src/gyms/combat/assets/models/p226.glb");
const pos = bone => bone.getWorldPosition(new T.Vector3());
const clean = T.PropertyBinding.sanitizeNodeName;
const find = (mesh, name) => mesh.skeleton.bones.find(b => b.name === clean(name));
const geometry = source.mesh.geometry, skeleton = target.mesh.skeleton;
const weights = [], joints = [], positions = [], uvs = [], indices = [];
const posed = new Map(), palmUvs = new Map();
const smooth = (a,b,t) => T.MathUtils.smoothstep(t,a,b);
function frame(a,b,across) {
  const along=b.clone().sub(a).normalize(), side=across.clone().projectOnPlane(along).normalize();
  return new T.Matrix4().makeBasis(along,side,along.clone().cross(side)).setPosition(a);
}
function limb(a,b,c,d,across) {
  const scale=c.distanceTo(d)/a.distanceTo(b);
  return frame(c,d,across).multiply(new T.Matrix4().makeScale(scale,scale,scale))
    .multiply(frame(a,b,new T.Vector3(0,0,1)).invert());
}
for (const [prefix,side,sign] of [["Left","L",1],["Right","R",-1]]) {
  const src=name=>pos(find(source.mesh,prefix+name));
  const joint=name=>find(target.mesh,name+"_"+side);
  const digit=i=>pos(find(target.mesh,"Bone_"+side+"."+String(i).padStart(3,"0")));
  const [shoulder,elbow,wrist]=["Arm","ForeArm","Hand"].map(src);
  const controls=["UpArm","Forearm","Hand"].map(joint);
  const [a,b,c]=controls.map(pos), across=digit(5).sub(digit(17)).normalize();
  const base=src("HandMiddle1");base.z=wrist.z+.009;
  const knuckle=digit(5).add(digit(17)).multiplyScalar(.5);
  const arm=limb(shoulder,elbow,a,b,across),fore=limb(elbow,wrist,b,c,across),palm=limb(wrist,base,c,knuckle,across);
  const donor=controls.map(bone=>skeleton.bones.indexOf(bone));
  const matrices=donor.map(i=>skeleton.bones[i].matrixWorld.clone().multiply(skeleton.boneInverses[i]).multiply(target.mesh.bindMatrix));
  for(let i=0;i<geometry.attributes.position.count;i++) {
    const p=source.mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(source.mesh.matrixWorld);
    if(sign*(p.x-shoulder.x)<.015 || Math.abs(p.y-wrist.y)>.19)continue;
    const t=smooth(-.045,.045,sign*(p.x-elbow.x)), u=smooth(-.035,.045,sign*(p.x-wrist.x));
    const world=p.clone().applyMatrix4(arm).lerp(p.clone().applyMatrix4(fore),t).lerp(p.clone().applyMatrix4(palm),u);
    const along=sign*(p.x-wrist.x);
    if (along>.035 && along<.05 && Math.abs(p.z-wrist.z)<.025) {
      palmUvs.set(side,[geometry.attributes.uv.getX(i),geometry.attributes.uv.getY(i)]);
    }
    if (along>.018) continue;
    const influences=[(1-t)*(1-u),t*(1-u),u], blend=new T.Matrix4();
    blend.elements.fill(0);
    for(let k=0;k<3;k++)for(let j=0;j<16;j++)blend.elements[j]+=influences[k]*matrices[k].elements[j];
    const bind=world.applyMatrix4(blend.invert());
    posed.set(i,{side,bind,donor,influences});
  }
}
const seen=new Map();
for(let i=0;i<geometry.index.count;i+=3) {
  const tri=[0,1,2].map(j=>geometry.index.getX(i+j)), first=posed.get(tri[0]);
  if(!first || !tri.every(j=>posed.get(j)?.side===first.side))continue;
  for(const j of tri) {
    if(!seen.has(j)){
      const {bind,donor,influences}=posed.get(j);
      seen.set(j,positions.length/3);positions.push(...bind.toArray());joints.push(...donor,0);weights.push(...influences,0);
      uvs.push(geometry.attributes.uv.getX(j),geometry.attributes.uv.getY(j));
    }
    indices.push(seen.get(j));
  }
}
// Léo has a single finger chain. Use the weapon grip's finger topology at the wrist seam,
// keeping its authored skin weights for reloads and sampling the palm colour from Léo's atlas.
const grip=target.mesh.geometry, hands=new Map();
for(const b of skeleton.bones) {
  for(let root=b;root;root=root.parent) {
    if (/^Hand_[LR]$/.test(root.name)) {hands.set(b,root.name.slice(-1));break;}
  }
}
const vertexSide=Array.from({length:grip.attributes.position.count},(_,i)=>{
  const leftRight={L:0,R:0};
  for(let k=0;k<4;k++){
    const side=hands.get(skeleton.bones[grip.attributes.skinIndex.getComponent(i,k)]);
    if(side)leftRight[side]+=grip.attributes.skinWeight.getComponent(i,k);
  }
  return leftRight.L>.34?"L":leftRight.R>.34?"R":null;
});
const gripSeen=new Map();
for(let i=0;i<grip.index.count;i+=3){
  const tri=[0,1,2].map(k=>grip.index.getX(i+k)),side=vertexSide[tri[0]];
  if(!side || !tri.every(j=>vertexSide[j]===side))continue;
  for(const j of tri){
    if(!gripSeen.has(j)){
      gripSeen.set(j,positions.length/3);
      positions.push(...new T.Vector3().fromBufferAttribute(grip.attributes.position,j).toArray());
      uvs.push(...palmUvs.get(side));
      for(let k=0;k<4;k++){joints.push(grip.attributes.skinIndex.getComponent(j,k));weights.push(grip.attributes.skinWeight.getComponent(j,k));}
    }
    indices.push(gripSeen.get(j));
  }
}
const result=new T.BufferGeometry();result.setAttribute("position",new T.Float32BufferAttribute(positions,3));
result.setIndex(indices);result.computeVertexNormals();result.computeBoundingBox();
const chunks=[], doc={asset:{version:"2.0",generator:"DegenCity Rio"},buffers:[],bufferViews:[],accessors:[],materials:source.doc.materials,
  textures:source.doc.textures,samplers:source.doc.samplers,images:[],meshes:[],nodes:[{name:"LeoArms",mesh:0}],scenes:[{nodes:[0]}],scene:0};
let length=0;
function view(bytes){ const index=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length})-1;chunks.push(bytes);length+=bytes.length;
  const pad=(4-length%4)%4;chunks.push(Buffer.alloc(pad));length+=pad;return index; }
function accessor(array,type,componentType,size,extra={}){return doc.accessors.push({bufferView:view(Buffer.from(array.buffer,array.byteOffset,array.byteLength)),type,componentType,count:array.length/size,...extra})-1;}
const bbox=result.boundingBox;
const attributes={POSITION:accessor(Float32Array.from(positions),"VEC3",5126,3,{min:bbox.min.toArray(),max:bbox.max.toArray()}),
  NORMAL:accessor(result.attributes.normal.array,"VEC3",5126,3),TEXCOORD_0:accessor(Float32Array.from(uvs),"VEC2",5126,2),
  JOINTS_0:accessor(Uint16Array.from(joints),"VEC4",5123,4),WEIGHTS_0:accessor(Float32Array.from(weights),"VEC4",5126,4)};
doc.meshes.push({primitives:[{attributes,indices:accessor(Uint16Array.from(indices),"SCALAR",5123,1),material:0}]});
for(const image of source.doc.images){const b=source.doc.bufferViews[image.bufferView];doc.images.push({mimeType:image.mimeType,bufferView:view(source.data.subarray(b.byteOffset,b.byteOffset+b.byteLength))});}
doc.buffers.push({byteLength:length});
const json=Buffer.from(JSON.stringify(doc)), header=Buffer.alloc(20), jsonPad=Buffer.alloc((4-json.length%4)%4,32), binHeader=Buffer.alloc(8);
header.write("glTF");header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+jsonPad.length+length,8);
header.writeUInt32LE(json.length+jsonPad.length,12);header.write("JSON",16);binHeader.writeUInt32LE(length);binHeader.writeUInt32LE(0x004e4942,4);
await writeFile(new URL("../../src/client/assets/leo-arms.glb",import.meta.url),Buffer.concat([header,json,jsonPad,binHeader,...chunks]));
console.log(positions.length/3,"vertices",indices.length/3,"triangles");
