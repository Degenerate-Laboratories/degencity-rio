// The authoring checkout's verified retargeter runs offline. Only baked local transforms enter Rio.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin } from "@pixiv/three-vrm";

globalThis.ProgressEvent ??= class extends Event { constructor(type, props) { super(type); Object.assign(this,props); } };
const [source, temp, jogPath] = process.argv.slice(2);
const rigDir = join(source, "cache/degencity-rio/cast-v02");
const motionDir = join(rigDir, "motion");
const three = import.meta.resolve("three");
const loaderURL = import.meta.resolve("three/addons/loaders/GLTFLoader.js");
const moduleFrom = code => import("data:text/javascript;base64,"+Buffer.from(code.replaceAll("'three'",JSON.stringify(three)).replaceAll("'three/addons/loaders/GLTFLoader.js'", JSON.stringify(loaderURL))).toString("base64"));
const adapter = await readFile(join(rigDir,"rig-features.mjs"),"utf8");
const factory = await readFile(join(motionDir,"createEmoteFactory.js"),"utf8");
const hash = text => createHash("sha256").update(text).digest("hex");
if (hash(adapter) !== "386d7ad340d2ff456f29752fef611bced8645719b9905c1db541e44b3ff38c27" ||
    hash(factory) !== "a128facd609a5fe621f29aa9b13db14a87b19e6751fc9bc5323f6fa2c83c6990") {
  throw Error("Authoring retargeter does not match the v03 loader reports");
}
const { createEmoteFactory } = await moduleFrom(factory);
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (url,options) => String(url).startsWith("file:") ? new Response(await readFile(new URL(url))) : nativeFetch(url,options);
const urls = Object.fromEntries(["idle","walk"].map(id=>[id,pathToFileURL(join(motionDir,"mp-"+id+".glb"))]));
const { loadLegacyMotions } = await moduleFrom(adapter);
const motions = await loadLegacyMotions(urls,{createEmoteFactory});
const jogHash = createHash("sha256").update(await readFile(jogPath)).digest("hex");
if(jogHash!=="e94eda7ef1777d73497fb8cf21b305b1d05d95d1aa586cf78c3b88e5e0895f65") throw Error("Jog source integrity mismatch");
const jogAdapter = adapter.replace(motions.sources.walk.sha256,jogHash);
const jog = await (await moduleFrom(jogAdapter)).loadLegacyMotions({...urls,walk:pathToFileURL(jogPath)},{createEmoteFactory});
const pad = (buffer,fill=0) => Buffer.concat([buffer,Buffer.alloc((4-buffer.length%4)%4,fill)]);
const loader = new GLTFLoader().register(p=>new VRMLoaderPlugin(p));
for(const name of (await readdir(temp)).filter(name=>name.endsWith(".glb"))) {
  const raw = await readFile(join(temp,name)), size=raw.readUInt32LE(12);
  const doc=JSON.parse(raw.subarray(20,20+size)), binary=raw.subarray(28+size);
  const skeleton=structuredClone(doc);
  delete skeleton.images; delete skeleton.textures; delete skeleton.samplers; delete skeleton.materials;
  for(const mesh of skeleton.meshes) for(const p of mesh.primitives) delete p.material;
  skeleton.buffers=[{byteLength:binary.length,uri:"data:application/octet-stream;base64,"+binary.toString("base64")}];
  const model=await loader.parseAsync(JSON.stringify(skeleton),"");
  const vrm=model.userData.vrm;
  // The eyes of a face rig are left out: the look-at turns them.
  const nodes=Object.entries(doc.extensions.VRMC_vrm.humanoid.humanBones).filter(([role])=>!role.endsWith("Eye")).map(([role,{node}])=>({role,node,bone:vrm.humanoid.getRawBoneNode(role)}));
  let length=binary.length;
  const chunks=[binary];
  function accessor(values,type,count,limits={}) {
    const buffer=Buffer.from(Float32Array.from(values).buffer);
    const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:buffer.length})-1;
    chunks.push(buffer);length+=buffer.length;
    return doc.accessors.push({bufferView:view,componentType:5126,count,type,...limits})-1;
  }
  doc.animations=[];
  for(const [name,library,id] of [["idle",motions,"idle"],["walk",motions,"walk"],["jog",jog,"walk"]]) {
    const driver=library.bind(vrm),duration=library.sources[id].duration,steps=Math.ceil(duration*20);
    driver.play(id);
    const time=accessor(Array.from({length:steps+1},(_,i)=>i*duration/steps),"SCALAR",steps+1,{min:[0],max:[duration]});
    const tracks=nodes.map(j=>({...j,rotation:[],translation:[]}));
    for(let i=0;i<=steps;i++){
      if(i)driver.update(duration/steps);
      for(const t of tracks){
        t.rotation.push(...t.bone.quaternion.toArray());
        if(t.role==="hips")t.translation.push(...t.bone.position.toArray());
      }
    }
    const channels=[],samplers=[];
    for(const t of tracks)for(const [path,type] of [["rotation","VEC4"],["translation","VEC3"]]){
      if(!t[path].length)continue;
      const output=accessor(t[path],type,steps+1);
      channels.push({sampler:samplers.push({input:time,output,interpolation:"LINEAR"})-1,target:{node:t.node,path}});
    }
    doc.animations.push({name,channels,samplers});driver.dispose();
  }
  doc.buffers[0].byteLength=length;
  const json=pad(Buffer.from(JSON.stringify(doc)),32), header=Buffer.alloc(20), binHeader=Buffer.alloc(8);
  header.write("glTF");header.writeUInt32LE(2,4); header.writeUInt32LE(28+json.length+length,8);header.writeUInt32LE(json.length,12);header.write("JSON",16);
  binHeader.writeUInt32LE(length);binHeader.write("BIN\0",4);
  await writeFile(join(temp,name.replace(".glb",".animated")),Buffer.concat([header,json,binHeader,...chunks]));
}
