import {
  Box3, BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Mesh,
  MeshStandardMaterial, Vector3, type Material,
} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import hatch from "./traffic-assets/hatch.glb?url";
import sedan from "./traffic-assets/sedan.glb?url";
import van from "./traffic-assets/van.glb?url";
import bus from "./traffic-assets/bus.glb?url";
import bike from "./traffic-assets/bike.glb?url";
import rider from "./traffic-assets/rider.glb?url";
import {dimensions,prepared,type BodyType} from "./traffic-fleet";

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const urls:Record<string,string>={hatch,sedan,van,bus,bike,rider};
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
async function surfaces(url:string,turn:Matrix4) {
  const {scene}=await loader.loadAsync(url);
  scene.updateMatrixWorld(true);
  const buckets:Record<string,BufferGeometry[]>={coachwork:[],glass:[],trim:[]},vec=new Vector3();
  scene.traverse(node=>{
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
    buckets[role].push(piece);g.dispose();
  });
  return Object.entries(buckets).filter(([,pieces])=>pieces.length).map(([role,pieces])=>({role,geometry:mergeGeometries(pieces)!}));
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
    const [right,left]=await Promise.all([surfaces(wheel,about),surfaces(wheel,new Matrix4())]);
    for(const [name,side,end] of [["wheel-FL",1,1],["wheel-FR",-1,1],["wheel-RL",1,-1],["wheel-RR",-1,-1]] as const){
      const pivot=new Vector3(side*d.track!/2,d.radius,end*d.axles/2);
      for(const p of side>0?left:right)parts.push({geometry:p.geometry,material:finishes.trim,local:new Matrix4().makeTranslation(pivot.x,pivot.y,pivot.z),role:name,pivot});
    }
  }
  return parts;
}

async function vehicle(kind:BodyType):Promise<ModelPart[]> {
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
    const matrix=origin.clone().multiply(node.matrixWorld),normal=new Matrix3().getNormalMatrix(matrix);
    sourceGeos.add(g);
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
    if(!buckets.has(mat))buckets.set(mat,[]);buckets.get(mat)!.push(piece);
  });
  const parts:ModelPart[]=[];
  for(const [material,pieces] of buckets){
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
async function seatedRider() {
  const {scene}=await loader.loadAsync(rider);
  scene.updateMatrixWorld(true);
  const parts:ModelPart[]=[];
  const fit=new Matrix4().makeTranslation(0,-.07,-.19);
  scene.traverse(node=>{
    const mesh=node as Mesh<BufferGeometry,MeshStandardMaterial>;
    if(!mesh.isMesh)return;
    mesh.material.roughness=.83;
    parts.push({geometry:mesh.geometry,material:mesh.material,local:fit.clone().multiply(node.matrixWorld),role:"rider"});
  });
  return parts;
}
export function trafficModel(kind:BodyType|"rider"){
  let result=templates.get(kind);
  if(!result){
    result=(kind==="rider"?seatedRider():vehicle(kind)).catch(error=>{templates.delete(kind);throw error;});
    templates.set(kind,result);
  }
  return result;
}
