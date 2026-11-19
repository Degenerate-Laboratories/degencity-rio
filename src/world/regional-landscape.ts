import * as T from "three/webgpu";
import landscapeImage from "./data/regional-landscape.webp?url";

import {landscapeBounds} from "./regional-landscape-height";

export function landscapeUv(x:number,z:number):[number,number]{
  const [left,top,right,bottom]=landscapeBounds;
  return [(x-left)/(right-left),1-(z-top)/(bottom-top)];
}

export function landscapeMaterial(){
  const photo=new T.TextureLoader().load(landscapeImage);
  photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=4;
  const material=new T.MeshStandardMaterial({map:photo,roughness:.97,side:T.FrontSide});
  material.name="Rio terrain · Copernicus Sentinel-2C, 26 June 2025";
  return material;
}

export function decodeRelief(bytes:ArrayBuffer,material:T.Material){
  const view=new DataView(bytes);
  if(view.getUint32(0)!==0x52494f32)throw new Error("Unsupported regional terrain");
  const count=view.getUint32(4,true),indexCount=view.getUint32(8,true);
  const source=new Int16Array(bytes,12,count*3);
  const offset=12+count*6;
  const xyz=new Float32Array(count*3),uv=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=source[i*3],z=source[i*3+2];
    xyz.set([x,source[i*3+1]/4-.25,z],i*3);uv.set(landscapeUv(x,z),i*2);
  }
  const indices=new Uint32Array(indexCount);
  for(let i=0;i<indexCount;i++)indices[i]=view.getUint32(offset+i*4,true);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(xyz,3));
  g.setAttribute("uv",new T.BufferAttribute(uv,2));
  g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name="Tijuca, Guanabara and the Atlantic islands";
  return mesh;
}
