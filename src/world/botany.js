import '../../vendor/coast/core/TSLPatches.js';
import * as THREE from 'three/webgpu';
import {buildPalmNear,buildPalmFar,buildUnderstory,buildCanopyNear,buildTreeNear,buildShrubNear,lobeVariantGeometry,LOBE_TABLE,TREE_VARIANTS,SHRUB_VARIANTS} from '../../vendor/coast/world/vegetation/PlantGeometry.js';
import {createPlantLeafMaterial,createCanopyMaterial,createCanopyBakeMaterials,impostorColor,uCanopyNear} from '../../vendor/coast/world/vegetation/VegMaterials.js';
import {LeafAtlas} from '../../vendor/coast/world/vegetation/LeafTextures.js';
import {ImpostorAtlas,buildImpostorQuad,OCT_N} from '../../vendor/coast/world/vegetation/Impostors.js';
import {VegType} from '../../vendor/coast/world/vegetation/InstanceLOD.js';
import {uCamPos,uGustOffset,variantOf} from '../../vendor/coast/world/vegetation/VegNodes.js';
import {G} from '../../vendor/coast/core/Globals.js';
import {staticVelocityMRT} from '../../vendor/coast/post/CameraVelocity.js';
import {advancedWater} from '../client/settings';
import {prepareBotanicalCell,mergeBotanicalInstances} from './botany-instances.js';

function axisSphere(geometry){
 geometry.computeBoundingBox();const box=geometry.boundingBox,center=new THREE.Vector3(0,(box.min.y+box.max.y)/2,0),p=geometry.attributes.position,v=new THREE.Vector3();let radius=0,rh=0;
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);radius=Math.max(radius,v.distanceTo(center));rh=Math.max(rh,Math.hypot(v.x,v.z));}
 return {center,radius:radius*1.02,rh:rh*1.03,hv:(box.max.y-box.min.y)*.515};
}

/** WaterPro v2 botanical pipeline for this game's plant plans: procedural plant geometry, baked leaf atlas,
 * octahedral impostors and distance LOD. Ported from the Rio study's botanical renderer (degencity e033383).
 * This host has no off-frame pipeline compile, and ground cover is not wired yet. */
export function createBotany(group,host){
 const leafAtlas=new LeafAtlas(),leaf=createPlantLeafMaterial(),canopy=createCanopyMaterial(leafAtlas),bake=createCanopyBakeMaterials(leafAtlas),tree=buildTreeNear().geometry,shrub=buildShrubNear().geometry;
 const variants=(geometry,count,offset)=>Array.from({length:count},(_,i)=>lobeVariantGeometry(geometry,LOBE_TABLE,offset+i*8));
 const atlas=new ImpostorAtlas([{variants:variants(tree,TREE_VARIANTS,0),...axisSphere(tree)},{variants:variants(shrub,SHRUB_VARIANTS,TREE_VARIANTS*8),...axisSphere(shrub)}],bake);
 const impostor=atlas.createMaterial({isGroup1:d=>d.y.lessThan(0),variantOf,colorOf:impostorColor,nearDist:isShrub=>isShrub.select(uCanopyNear.y,uCanopyNear.x)});
 uCanopyNear.value.set(65,45);
 // Plants do not move in the world: camera-only motion vectors, so three keeps no previous instance matrices.
 if(advancedWater)for(const material of [leaf,canopy,impostor])material.mrtNode=staticVelocityMRT; // motion vectors exist only in the advanced water's scene passes
 const geometries={palm:buildPalmNear().geometry,palmFar:buildPalmFar().geometry,under:buildUnderstory().geometry,canopy:buildCanopyNear().geometry,impostor:buildImpostorQuad()},types=new Map();
 let renderer=host,rebuilds=0,preparedCells=0,bakeJob=null,bakeSteps=0;
 const prepared=new WeakMap(),submitted=new Map(),retiring=new Map();
 function disposeType(type){for(const mesh of type.meshes){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();}}
 // A rebuilt type (new capacity) replaces the one it retires at once.
 function show(name,type){for(const mesh of type.meshes)group.add(mesh);const old=retiring.get(name);if(old){disposeType(old);retiring.delete(name);}}
 // The impostor atlas bake (both atlases, every plant variant) as one render per frame: each draw builds a pipeline.
 function* bakeAtlas(r){
  leafAtlas.bake(r);yield;
  const scene=new THREE.Scene(),clear=new THREE.Color();
  for(const [rt,mat] of [[atlas.rtA,bake.albedo],[atlas.rtB,bake.normal]]){
   let first=true;
   for(const g of atlas.groups){
    // the atlas plane is one orthographic view: every cell of this group is 2R wide (as ImpostorAtlas.bake)
    const R=g.radius,cam=new THREE.OrthographicCamera(0,atlas.variantCount*OCT_N*2*R,OCT_N*2*R,0,.1,6*R+10);cam.position.set(0,0,3*R+2);cam.lookAt(0,0,-1);cam.updateMatrixWorld();cam.updateProjectionMatrix();
    for(let vi=0;vi<g.variants.length;vi++){
     const target=r.getRenderTarget(),auto=r.autoClear,alpha=r.getClearAlpha();r.getClearColor(clear);
     r.setRenderTarget(rt);r.setClearColor(0x000000,0);r.autoClear=false;if(first){r.clear();first=false;}
     const mats=atlas._frameMatrices(g,vi),mesh=new THREE.InstancedMesh(g.variants[vi],mat,mats.length);mats.forEach((m,k)=>mesh.setMatrixAt(k,m));mesh.frustumCulled=false;
     scene.add(mesh);r.render(scene,cam);scene.remove(mesh);mesh.dispose();
     r.setRenderTarget(target);r.setClearColor(clear,alpha);r.autoClear=auto;bakeSteps++;yield;
    }
   }
  }
  atlas.baked=true;
 }
 function setType(name,chunks,options){
  const active=chunks.filter(chunk=>chunk.count),previous=submitted.get(name);
  if(previous?.length===active.length&&active.every((chunk,i)=>chunk===previous[i]))return false;
  const inst=mergeBotanicalInstances(active,types.get(name)?.inst);submitted.set(name,active);
  // With velocity output three copies every instanced mesh's whole previous instanceMatrix on each render,
  // so size near the live count (at most 1/8 headroom, never above the old power of two), grow on demand, shrink under half full.
  const capacity=Math.max(1100,Math.min(2**Math.ceil(Math.log2(inst.count||1)),Math.ceil(inst.count*1.125)));
  let type=types.get(name);
  if(!type||(type.far&&type.far.capacity<inst.count)||(type.near&&type.nearIds.length<inst.count)||type.nearIds.length>2*capacity){
   if(type){const old=retiring.get(name);if(old)disposeType(old);retiring.set(name,type);}
   const cloneParts=parts=>parts.map(p=>({...p,geometry:p.geometry.clone()}));
   type=new VegType(name,[],{...options,instances:inst,capacity,near:cloneParts(options.near),...(options.far?{far:{...options.far,parts:cloneParts(options.far.parts)}}:{})});
   types.set(name,type);
   for(const mesh of type.meshes){mesh.renderOrder=mesh.name.endsWith('-far')?2:1;mesh.onBeforeRender=r=>{renderer??=r;};}
   show(name,type);
  }else{
   type.inst=inst;if(type.far){type.far.fill(type.inst);type.farX=type.farZ=Infinity;}type.lastX=type.lastY=type.lastZ=Infinity;
  }return true;
 }
 function prepare(plants){let chunk=prepared.get(plants);if(!chunk){chunk=prepareBotanicalCell(plants);prepared.set(plants,chunk);preparedCells++;}return chunk;}
 function setCells(cells){
  const chunks=cells.map(prepare);
  const palms=setType('palms',chunks.map(c=>c.palms),{nearRange:120,margin:16,farExcludeNear:true,near:[{geometry:geometries.palm,material:leaf,castShadow:true,name:'rio-palm'}],far:{parts:[{geometry:geometries.palmFar,material:leaf,name:'rio-palm-far'}],fade:[3100,3400]}});
  const crowns=setType('canopy',chunks.map(c=>c.crowns),{nearRange:65,margin:14,sortNear:true,sortFar:true,near:[{geometry:geometries.canopy,material:canopy,castShadow:true,name:'rio-canopy'}],far:{parts:[{geometry:geometries.impostor,material:impostor,name:'rio-canopy-far'}],fade:[1000000,1100000]}});
  const under=setType('understory',chunks.map(c=>c.under),{nearRange:120,fade:[120,140],margin:12,sortNear:true,near:[{geometry:geometries.under,material:leaf,name:'rio-understory'}]});if(palms||crowns||under)rebuilds++;
 }
 return {prepare,setCells,setPlants(plants){setCells([plants]);},update(camera,dt=1/60){
  camera.updateMatrixWorld();uCamPos.value.copy(camera.position);uGustOffset.value.addScaledVector(G.windDir.value,(G.windSpeed.value*.7+1.5)*dt);
  if(renderer&&!atlas.baked&&(bakeJob??=bakeAtlas(renderer)).next().done)bakeJob=null;
  group.visible=atlas.baked; // unbaked atlases draw black leaves and cards
  for(const type of types.values())type.update(camera.position);for(const type of retiring.values())type.update(camera.position);
 },get ready(){return atlas.baked;},get stats(){
  let nearPlants=0,farPlants=0,nearTriangles=0,farTriangles=0,drawCalls=0;const counts={};
  for(const [name,type]of types){nearPlants+=type.near?.count??0;farPlants+=type.far?.count??0;nearTriangles+=type.near?.triangles??0;farTriangles+=type.far?.triangles??0;drawCalls+=type.meshes.filter(m=>m.count>0).length;counts[name]={planned:type.inst.count,near:type.near?.count??0,far:type.far?.count??0};}
  return {nearPlants,farPlants,nearTrees:counts.canopy?.near??0,nearTriangles,farTriangles,drawCalls,visibleTriangles:nearTriangles+farTriangles,instanceRebuilds:rebuilds,preparedCells,impostorsBaked:atlas.baked,impostorBakeSteps:bakeSteps,leafAtlasBaked:leafAtlas.baked,types:counts,source:'WaterPro v2 procedural botanical geometry, leaf atlas and source-baked octahedral impostors'};
 },dispose(){for(const type of types.values())disposeType(type);types.clear();for(const type of retiring.values())disposeType(type);retiring.clear();for(const g of Object.values(geometries))g.dispose();tree.dispose();shrub.dispose();for(const g of atlas.groups)for(const geometry of g.variants)geometry.dispose();for(const m of [leaf,canopy,impostor,bake.albedo,bake.normal])m.dispose();atlas.rtA.dispose();atlas.rtB.dispose();leafAtlas.rt.dispose();}};
}
