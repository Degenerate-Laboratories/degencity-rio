// Cotton shirts printed for the fictional Maré Cheia march. The teacher's original
// shirt is already the right colour. Each VRM instance owns its original materials.
import * as T from "three/webgpu";
import type { CastPerson } from "../client/cast-person";
import drummer from "./police-art/drummer.webp?url";
import masked from "./police-art/masked.webp?url";
import resident from "./police-art/resident.webp?url";
import retiree from "./police-art/retiree.webp?url";
import dress from "./police-art/luana-evening.webp?url";

const shirts:Record<string,string>={"protester-drummer":drummer,"protester-masked":masked,"protester-resident":resident,"protester-retiree":retiree,"luana-towel":dress};
const images=new Map<string,HTMLImageElement>();
const dressed=new WeakSet<T.Object3D>();

export function dressForScene(person:CastPerson){
  const root=person.actor?.root, url=shirts[person.id];
  if(!root || !url || dressed.has(root))return;
  let image=images.get(url);
  if(!image){image=new Image();image.src=url;images.set(url,image);}
  if(!image.complete||!image.naturalWidth)return;
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const mat of [node.material].flat() as T.MeshStandardMaterial[]){
      if(!mat.map)continue;
      mat.map.source=new T.Source(image);
      mat.map.needsUpdate=true;
    }
  });
  dressed.add(root);
}
