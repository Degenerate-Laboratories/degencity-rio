import { Box3, Group, Mesh, Texture, Vector3 } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import lookingUp from "./assets/street/tram-observer.glb?url";
import thoughtful from "./assets/street/plaza-visitor.glb?url";
import type { District } from "./geography";

const visitors = [
  {url: lookingUp, x:-48.2, z:-249.7, yaw:-1.92, height:1.71},
  {url: thoughtful, x:-49.2, z:-251.2, yaw:-1.01, height:1.78},
];

function closeModel(model:Group, detached:boolean) {
  const maps=new Set<Texture>();
  model.traverse(node=>{
    if(!(node as Mesh).isMesh)return;
    const mesh=node as Mesh;
    if(detached)mesh.geometry.dispose();
    for(const material of [mesh.material].flat()) {
      for(const value of Object.values(material))if(value instanceof Texture)maps.add(value);
      if(detached)material.dispose();
    }
  });
  for(const map of maps) {
    if(detached)map.dispose();
    if(typeof ImageBitmap!=="undefined" && map.image instanceof ImageBitmap)map.image.close();
  }
}

export function addPlazaVisitors(city:Group, district:District) {
  let retired=false;
  const loaded:Group[]=[];
  const abort=new AbortController();
  const onRemoved=()=>{
    retired=true;abort.abort();
    // District streaming disposes mounted mesh resources before detaching the city.
    for(const model of loaded)closeModel(model,false);
    city.removeEventListener("removed",onRemoved);
  };
  city.addEventListener("removed",onRemoved);
  for(const guest of visitors)void (async()=>{
    try {
      const response=await fetch(guest.url,{signal:abort.signal});
      if(!response.ok)return;
      const bytes=await response.arrayBuffer();
      if(retired)return;
      const {scene:model}=await new GLTFLoader().parseAsync(bytes,"");
      if(retired){closeModel(model,true);return;}
      const box=new Box3().setFromObject(model,true), center=box.getCenter(new Vector3());
      const height=box.max.y-box.min.y;
      if(height<.01){closeModel(model,true);return;}
      model.position.set(-center.x,-box.min.y,-center.z);
      model.traverse(node=>{if((node as Mesh).isMesh){node.castShadow=true;node.receiveShadow=true;}});
      const frame=new Group();
      frame.name="Praça Cardeal Câmara · visitor";
      frame.scale.setScalar(guest.height/height);frame.rotation.y=guest.yaw;
      frame.position.set(guest.x,district.groundHeight(guest.x,guest.z)+.13,guest.z);
      frame.add(model);city.add(frame);loaded.push(model);
    }catch{
      // The mapped square and its walking crowd remain available if a local LOD cannot decode.
    }
  })();
}
