import {
  Box3, BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix3, Matrix4, Mesh,
  MeshStandardMaterial, Object3D, Shape, Vector3, type Material,
} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import hatch from "./traffic-assets/hatch.glb?url";
import sedan from "./traffic-assets/sedan.glb?url";
import van from "./traffic-assets/van.glb?url";
import bus from "./traffic-assets/bus.glb?url";
import bike from "./traffic-assets/bike.glb?url";
import {MeshStandardNodeMaterial} from "three/webgpu";
import {color as colorNode,mix as mixNode} from "three/tsl";
import {lampGlow} from "./city-materials";
import {dimensions,prepared,type BodyType} from "./traffic-fleet";
import {bikeFittings,vanFittings} from "./traffic-fittings";
import {designOf,bodyMesh,bodyParts,bikeModels,detailMounts,glassMesh,lampMounts,proceduralModels,type MeshData,type PartBox} from "../gyms/driving/car-geometry";
import {buildProceduralBike} from "../gyms/driving/procedural-car";
import {cars} from "../drive/cars";

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const urls:Record<string,string>={hatch,sedan,van,bus,bike};
// Low-triangle copies of the bodies tools/cars prepares: <kind>.glb and, where the wheels turn, <kind>_wheel.glb.
const wildUrls=import.meta.glob<string>("./traffic-assets/wild/*.glb",{eager:true,query:"?url",import:"default"});
const wildUrl=(name:string):string|undefined=>wildUrls[`./traffic-assets/wild/${name}.glb`];
export interface ModelPart {
  geometry:BufferGeometry;material:Material;local:Matrix4;role:string;pivot?:Vector3;
}
const templates=new Map<string,Promise<ModelPart[]>>();

/**
 * One merged piece of a prepared model per surface: paintwork (white, so each car takes its own colour), glass,
 * and everything else with its material colours baked into the vertices. `turn` faces it the way traffic drives.
 */
// Walk a model, bucketing each mesh by its material name into paintwork (white, so each takes its own colour), glass,
// and everything else with its material colours baked into the vertices. `turn` faces it the way traffic drives.
// Reads only attribute arrays, so a group built in three/webgpu (the shop's bike) buckets the same as a loaded GLB.
function bucketMeshes(root:Object3D,turn:Matrix4) {
  root.updateMatrixWorld(true);
  const buckets:Record<string,BufferGeometry[]>={coachwork:[],glass:[],trim:[]},vec=new Vector3();
  root.traverse(node=>{
    const mesh=node as Mesh<BufferGeometry,MeshStandardMaterial>;
    if(!mesh.isMesh)return;
    const g=mesh.geometry,name=mesh.material.name,role=name.startsWith("paint_")?"coachwork":name.startsWith("glass_")?"glass":"trim";
    const matrix=turn.clone().multiply(node.matrixWorld),normal=new Matrix3().getNormalMatrix(matrix);
    const pos=g.getAttribute("position"),nor=g.getAttribute("normal"),count=g.index?.count??pos.count;
    const positions=new Float32Array(count*3),normals=new Float32Array(count*3),colors=new Float32Array(count*3);
    const c=role==="coachwork"?{r:1,g:1,b:1}:mesh.material.color;
    for(let i=0;i<count;i++){
      const j=g.index?g.index.getX(i):i;
      vec.fromBufferAttribute(pos,j).applyMatrix4(matrix).toArray(positions,i*3);
      vec.fromBufferAttribute(nor,j).applyNormalMatrix(normal).normalize().toArray(normals,i*3);
      colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
    }
    const piece=new BufferGeometry();
    piece.setAttribute("position",new Float32BufferAttribute(positions,3));piece.setAttribute("normal",new Float32BufferAttribute(normals,3));
    piece.setAttribute("color",new Float32BufferAttribute(colors,3));
    buckets[role].push(piece);
  });
  return Object.entries(buckets).filter(([,pieces])=>pieces.length).map(([role,pieces])=>({role,geometry:mergeGeometries(pieces)!}));
}
async function surfaces(url:string,turn:Matrix4) {
  const {scene}=await loader.loadAsync(url);
  const parts=bucketMeshes(scene,turn);
  scene.traverse(n=>{const m=n as Mesh<BufferGeometry,MeshStandardMaterial>;if(m.isMesh)m.geometry.dispose();});
  return parts;
}
// A code-modelled motorbike (the Cavalaque): build the shop's bike group and bucket its meshes like a prepared body — the
// `paint_*` material becomes paintable coachwork, the rest bakes its colour into trim. Its two wheels are part of the
// frame, so there are no separate spinning wheels (no pivots).
async function proceduralBikeParts(kind:BodyType):Promise<ModelPart[]> {
  const spec=cars.find(c=>c.id===kind)!,{chassis}=buildProceduralBike(spec);
  const about=new Matrix4().makeRotationY(Math.PI); // the frame is built nose at −Z; traffic faces +Z
  return bucketMeshes(chassis as unknown as Object3D,about).map(p=>({...p,material:finishes[p.role],local:new Matrix4()}));
}
const finishes:Record<string,MeshStandardMaterial>={
  coachwork:new MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.55}),
  glass:new MeshStandardMaterial({vertexColors:true,color:0x2a3a44,roughness:.12,metalness:.6}),
  trim:new MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.2}),
};
async function preparedVehicle(kind:BodyType):Promise<ModelPart[]> {
  const d=dimensions[kind],about=new Matrix4().makeRotationY(Math.PI);
  // Prepared bodies face -Z with the origin on the ground between the axles. Traffic faces +Z.
  const parts:ModelPart[]=(await surfaces(wildUrl(kind)!,about)).map(p=>({...p,material:finishes[p.role],local:new Matrix4()}));
  const wheel=d.track&&wildUrl(kind+"_wheel");
  if(wheel){
    // The wheel model is a right-hand wheel. Turned about, its outer face looks the other way.
    // One trim mesh per side: traffic-art draws the two wheels on a side in one batch.
    const [right,left]=(await Promise.all([surfaces(wheel,about),surfaces(wheel,new Matrix4())])).map(ps=>{
      const merged=mergeGeometries(ps.map(p=>p.geometry))!;for(const p of ps)p.geometry.dispose();return merged;
    });
    for(const [name,side,end] of [["wheel-FL",1,1],["wheel-FR",-1,1],["wheel-RL",1,-1],["wheel-RR",-1,-1]] as const){
      const pivot=new Vector3(side*d.track!/2,d.radius,end*d.axles/2);
      parts.push({geometry:side>0?left:right,material:finishes.trim,local:new Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z),role:name,pivot});
    }
  }
  return parts;
}

/** A body merged from the car-geometry arrays, turned to face +Z like traffic, with per-role vertex colours. */
function proceduralPart(data:MeshData,turn:Matrix4,r:number,g:number,b:number):BufferGeometry {
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(data.positions.slice(),3));
  geo.setAttribute("normal",new Float32BufferAttribute(data.normals.slice(),3));
  const colors=new Float32Array(data.positions.length);
  for(let i=0;i<colors.length;i+=3){colors[i]=r;colors[i+1]=g;colors[i+2]=b;}
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));
  geo.setIndex(Array.from(data.index));
  geo.applyMatrix4(turn);
  return geo;
}
// Lamps follow the day clock (lampGlow): barely lit by day, full glow after dark.
const lampHead=new MeshStandardNodeMaterial({color:0xfff1d6,roughness:.25});
lampHead.emissiveNode=colorNode(0xfff1d6).mul(mixNode(.12,2.2,lampGlow));
// A dark resting tail (dim red by day, glowing red at night); traffic-art lays a bright brake bar over it when the driver brakes.
const lampTail=new MeshStandardNodeMaterial({color:0x5a0d06,roughness:.3});
lampTail.emissiveNode=colorNode(0xff2410).mul(mixNode(.18,1.1,lampGlow));
const lampHousing=new MeshStandardMaterial({color:0x0d0e11,roughness:.5,metalness:.4});
const chrome=new MeshStandardMaterial({color:0xc9ccd2,roughness:.25,metalness:.95});
const plateMat=new MeshStandardMaterial({color:0xdfe3e8,roughness:.6,metalness:.1});
/** Merge a group of [w,h,d,x,y,z] boxes into one geometry, tinted, turned to face +Z like the body. Null if empty. */
function boxGroup(boxes:PartBox[],turn:Matrix4,r:number,g:number,b:number):BufferGeometry|null {
  if(!boxes.length)return null;
  const geos=boxes.map(([bw,bh,bd,x,y,z])=>{const q=new BoxGeometry(bw,bh,bd);q.translate(x,y,z);return tint(q,r,g,b);});
  const merged=mergeGeometries(geos)!;merged.applyMatrix4(turn);return merged;
}
/** Give a piece its own vertex colour so several can merge into one coloured geometry. */
function tint(g:BufferGeometry,r:number,gr:number,b:number):BufferGeometry {
  g.deleteAttribute("uv");
  const c=new Float32Array(g.getAttribute("position").count*3);
  for(let i=0;i<c.length;i+=3){c[i]=r;c[i+1]=gr;c[i+2]=b;}
  g.setAttribute("color",new Float32BufferAttribute(c,3));
  return g;
}
/** One wheel centred on the origin and rolling about X: a dark tyre with a steel rim, dished faces and spokes. */
function proceduralWheel(radius:number):BufferGeometry {
  const w=.235,pieces:BufferGeometry[]=[tint(new CylinderGeometry(radius,radius,w,22).rotateZ(Math.PI/2),.07,.07,.08)];
  // Five-point star spokes: points reach the rim lip, a dark recess behind, a hub cap with lugs and a lip bolt ring.
  const star=new Shape(),outer=radius*.82,inner=radius*.3;
  for(let i=0;i<10;i++){const ang=i*Math.PI/5-Math.PI/2,rad=i%2===0?outer:inner;const x=Math.cos(ang)*rad,y=Math.sin(ang)*rad;i===0?star.moveTo(x,y):star.lineTo(x,y);}
  star.closePath();
  pieces.push(tint(new CylinderGeometry(radius*.2,radius*.2,w*1.02,12).rotateZ(Math.PI/2),.5,.53,.58));
  for(const s of [-1,1]){
    const back=new CylinderGeometry(radius*.9,radius*.9,.02,28).rotateZ(Math.PI/2);back.translate(s*(w/2-.01),0,0);pieces.push(tint(back,.09,.1,.12));
    const st=new ExtrudeGeometry(star,{depth:.05,bevelEnabled:false}).rotateY(s*Math.PI/2);st.translate(s*(w/2-.02),0,0);pieces.push(tint(st,.5,.53,.58));
    const cap=new CylinderGeometry(radius*.2,radius*.2,.03,16).rotateZ(Math.PI/2);cap.translate(s*(w/2+.05),0,0);pieces.push(tint(cap,.55,.58,.63));
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const lug=new CylinderGeometry(.016,.016,.03,6).rotateZ(Math.PI/2);lug.translate(s*(w/2+.04),Math.cos(a)*radius*.24,Math.sin(a)*radius*.24);pieces.push(tint(lug,.62,.65,.7));}
    for(let i=0;i<18;i++){const a=i*Math.PI*2/18;const bolt=new CylinderGeometry(.012,.012,.045,6).rotateZ(Math.PI/2);bolt.translate(s*(w/2+.005),Math.cos(a)*radius*.9,Math.sin(a)*radius*.9);pieces.push(tint(bolt,.08,.08,.1));}
  }
  // ExtrudeGeometry (the star) is non-indexed while the cylinders are indexed; normalise so mergeGeometries succeeds.
  return mergeGeometries(pieces.map(g=>g.index?g.toNonIndexed():g))!;
}
/** A merged box cluster (dark housings or a lit lens) as one part, turned to face +Z like the body. */
function lampPart(boxes:[number,number,number,number,number,number][],material:Material,turn:Matrix4,role:string):ModelPart {
  const geos=boxes.map(([bw,bh,bd,x,y,z])=>{const g=new BoxGeometry(bw,bh,bd);g.translate(x,y,z);g.deleteAttribute("uv");return g;});
  const geometry=mergeGeometries(geos)!;geometry.applyMatrix4(turn);
  return {geometry,material,local:new Matrix4(),role};
}
async function proceduralVehicle(kind:BodyType):Promise<ModelPart[]> {
  const design=designOf(kind)!,d=dimensions[kind],about=new Matrix4().makeRotationY(Math.PI),m=lampMounts(design);
  const parts:ModelPart[]=[
    {geometry:proceduralPart(bodyMesh(design),about,1,1,1),material:finishes.coachwork,local:new Matrix4(),role:"coachwork"},
    {geometry:proceduralPart(glassMesh(design),about,1,1,1),material:finishes.glass,local:new Matrix4(),role:"glass"},
    lampPart(m.head.map(h=>[.3,.12,.06,h.x,h.y,h.z] as [number,number,number,number,number,number]),lampHousing,about,"lamp-house"),
    lampPart(m.head.map(h=>[.24,.08,.03,h.x,h.y,h.z-.05] as [number,number,number,number,number,number]),lampHead,about,"lamp-head"),
    lampPart([[design.width*.74,.09,.04,0,m.tail[0].y,m.tail[0].z+.04],...m.tail.map(t=>[.22,.13,.05,t.x,t.y,t.z+.02] as [number,number,number,number,number,number])],lampTail,about,"lamp-tail"),
  ];
  const dm=detailMounts(design);
  if(dm.roof){
    const roof=tint(new BoxGeometry(dm.roof.w,.06,dm.roof.d).translate(0,dm.roof.y,dm.roof.z),1,1,1);roof.applyMatrix4(about);
    parts.push({geometry:roof,material:finishes.coachwork,local:new Matrix4(),role:"coachwork"});
  }
  if(dm.mirror.length)parts.push(lampPart(dm.mirror.flatMap(m=>[[.1,.04,.08,m.x+m.side*.05,m.y,m.z],[.06,.1,.14,m.x+m.side*.11,m.y+.03,m.z]] as [number,number,number,number,number,number][]),lampHousing,about,"mirror"));
  if(dm.exhaust.length){
    const pipes=dm.exhaust.map(e=>{const g=new CylinderGeometry(.05,.05,.14,12).rotateX(Math.PI/2);g.translate(e.x,e.y,e.z+.04);g.deleteAttribute("uv");return g;});
    const pipeG=mergeGeometries(pipes)!;pipeG.applyMatrix4(about);
    parts.push({geometry:pipeG,material:chrome,local:new Matrix4(),role:"pipe"});
  }
  // The exterior parts catalogue, each group on its own material. `body` (e.g. the spoiler) is coachwork so it takes
  // the car's paint; the rest are dark trim, chrome and the light plates. Each present only if its flag is on.
  const bp=bodyParts(design);
  const dark=boxGroup(bp.dark,about,.08,.085,.1);if(dark)parts.push({geometry:dark,material:finishes.trim,local:new Matrix4(),role:"trim"});
  const bright=boxGroup(bp.chrome,about,1,1,1);if(bright)parts.push({geometry:bright,material:chrome,local:new Matrix4(),role:"chrome"});
  const plates=boxGroup(bp.plate,about,1,1,1);if(plates)parts.push({geometry:plates,material:plateMat,local:new Matrix4(),role:"plate"});
  const painted=boxGroup(bp.body,about,1,1,1);if(painted)parts.push({geometry:painted,material:finishes.coachwork,local:new Matrix4(),role:"coachwork"});
  const wheel=proceduralWheel(d.radius);
  for(const [name,side,end] of [["wheel-FL",1,1],["wheel-FR",-1,1],["wheel-RL",1,-1],["wheel-RR",-1,-1]] as const){
    const pivot=new Vector3(side*d.track!/2,d.radius,end*d.axles/2);
    parts.push({geometry:wheel,material:finishes.trim,local:new Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z),role:name,pivot});
  }
  return parts;
}

async function vehicle(kind:BodyType):Promise<ModelPart[]> {
  if(bikeModels.has(kind))return proceduralBikeParts(kind); // before the car path: a bike has no CarDesign
  if(proceduralModels.has(kind))return proceduralVehicle(kind);
  if(prepared(kind))return preparedVehicle(kind);
  const {scene}=await loader.loadAsync(urls[dimensions[kind].model??kind]);
  scene.updateMatrixWorld(true);
  const box=new Box3().setFromObject(scene,true),center=box.getCenter(new Vector3());
  const origin=new Matrix4().makeTranslation(-center.x,-box.min.y,-center.z);
  const buckets=new Map<MeshStandardMaterial,BufferGeometry[]>();
  const sourceGeos=new Set<BufferGeometry>(),vec=new Vector3();
  scene.traverse(node=>{
    const mesh=node as Mesh<BufferGeometry,MeshStandardMaterial>;
    if(!mesh.isMesh)return;
    const mat=mesh.material,g=mesh.geometry;
    sourceGeos.add(g);
    if(!buckets.has(mat))buckets.set(mat,[]);
    if(kind==="van"&&!mat.name.startsWith("wheel-"))return; // Rebuild the body in its existing material slots.
    const matrix=origin.clone().multiply(node.matrixWorld),normal=new Matrix3().getNormalMatrix(matrix);
    const pos=g.getAttribute("position"),nor=g.getAttribute("normal"),col=g.getAttribute("color");
    const count=g.index?.count??pos.count;
    const positions=new Float32Array(count*3),normals=new Float32Array(count*3),colors=new Float32Array(count*3);
    for(let i=0;i<count;i++){
      const j=g.index?g.index.getX(i):i;
      vec.fromBufferAttribute(pos,j).applyMatrix4(matrix).toArray(positions,i*3);
      vec.fromBufferAttribute(nor,j).applyNormalMatrix(normal).toArray(normals,i*3);
      if(col)vec.fromBufferAttribute(col,j).toArray(colors,i*3);else colors.fill(1,i*3,i*3+3);
    }
    const piece=new BufferGeometry();
    piece.setAttribute("position",new Float32BufferAttribute(positions,3));piece.setAttribute("normal",new Float32BufferAttribute(normals,3));
    piece.setAttribute("color",new Float32BufferAttribute(colors,3));
    buckets.get(mat)!.push(piece);
  });
  const parts:ModelPart[]=[];
  for(const [material,pieces] of buckets){
    if(kind==="bike"&&material.name==="trim")bikeFittings(pieces);
    if(kind==="van")vanFittings(material.name,pieces);
    const geometry=mergeGeometries(pieces)!;
    material.vertexColors=true;
    const local=new Matrix4();let pivot:Vector3|undefined;
    if(material.name.startsWith("wheel-")){
      geometry.computeBoundingBox();
      pivot=geometry.boundingBox!.getCenter(new Vector3());
      geometry.translate(-pivot.x,-pivot.y,-pivot.z);
      local.makeTranslation(pivot.x,pivot.y,pivot.z);
    }
    parts.push({geometry,material,local,role:material.name,pivot});
    for(const p of pieces)p.dispose();
  }
  for(const g of sourceGeos)g.dispose();
  return parts;
}
/**
 * A distant car: every part merged where it rests (wheels still), material colours baked into the vertex colours and
 * `finish` = (paintwork, roughness, metalness) per vertex, so one draw of one material carries the whole body. Null when
 * a part needs its own shader (the lit lamp lenses of the code-modelled cars), which then stay on their parts at any range.
 */
export function farBody(parts:readonly ModelPart[]):BufferGeometry|null {
  const pieces:BufferGeometry[]=[];
  for(const p of parts){
    const m=p.material as MeshStandardMaterial&{isNodeMaterial?:boolean};
    if(!m.isMeshStandardMaterial||m.isNodeMaterial||m.map||m.emissive.getHex())return null;
    const src=p.geometry.index?p.geometry.toNonIndexed():p.geometry,col=src.getAttribute("color"),n=src.getAttribute("position").count;
    const g=new BufferGeometry(),c=new Float32Array(n*3),f=new Float32Array(n*3),paint=p.role==="coachwork"?1:0;
    for(let i=0;i<n;i++){
      c[i*3]=(col?col.getX(i):1)*m.color.r;c[i*3+1]=(col?col.getY(i):1)*m.color.g;c[i*3+2]=(col?col.getZ(i):1)*m.color.b;
      f[i*3]=paint;f[i*3+1]=m.roughness;f[i*3+2]=m.metalness;
    }
    g.setAttribute("position",src.getAttribute("position").clone());g.setAttribute("normal",src.getAttribute("normal").clone());
    g.setAttribute("color",new Float32BufferAttribute(c,3));g.setAttribute("finish",new Float32BufferAttribute(f,3));
    if(src!==p.geometry)src.dispose();
    pieces.push(g.applyMatrix4(p.local));
  }
  const body=mergeGeometries(pieces);
  for(const g of pieces)g.dispose();
  return body;
}
export function trafficModel(kind:BodyType){
  let result=templates.get(kind);
  if(!result){
    result=vehicle(kind).catch(error=>{templates.delete(kind);throw error;});
    templates.set(kind,result);
  }
  return result;
}
