import * as T from "three/webgpu";
import url from "./assets/crowd/cast-lod.rio?url";

const material = new T.MeshStandardMaterial({ vertexColors:true, roughness:.85 });
const shapes = new Map<string,T.BufferGeometry[]>();
let loading: Promise<void> | undefined;

/** Each frame is the corresponding posed street skin in metres, with its albedo baked to vertices. */
export function loadCastLods() {
  return loading ??= (async()=>{
    const response=await fetch(url);
    if(!response.ok || !response.body)throw Error("City crowd geometry unavailable");
    const bytes=new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    const data=new DataView(bytes.buffer), decoder=new TextDecoder();
    let at=0;
    while(at<bytes.length) {
      const length=data.getUint8(at++), count=data.getUint16(at,true), indices=data.getUint16(at+2,true);at+=4;
      const id=decoder.decode(bytes.subarray(at,at+length));at+=length;
      const colors=new Float32Array(count*3);
      const c=new T.Color();
      for(let i=0;i<count;i++){
        c.setRGB(bytes[at++]/255,bytes[at++]/255,bytes[at++]/255,T.SRGBColorSpace).toArray(colors,i*3);
      }
      const index=new T.Uint16BufferAttribute(new Uint16Array(bytes.slice(at,at+indices*2).buffer),1);at+=indices*2;
      const color=new T.BufferAttribute(colors,3), poses=[];
      for(let frame=0;frame<10;frame++) {
        const v=new Float32Array(count*3);
        for(let i=0;i<v.length;i++){v[i]=data.getInt16(at,true)/4096;at+=2;}
        const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(v,3));
        geo.setIndex(index);geo.setAttribute("color",color);geo.computeVertexNormals();poses.push(geo);
      }
      shapes.set(id,poses);
    }
  })().catch(error=>{loading=undefined;throw error;});
}

type Batch={matrices:T.Matrix4[];mesh?:T.InstancedMesh;geometry:T.BufferGeometry};
export function castBatches(scene:T.Scene) {
  const batches=new Map<string,Batch>();
  return {
    add(id:string,frame:number,matrix:T.Matrix4){
      const geometry=shapes.get(id)?.[frame];if(!geometry)return;
      const key=id+"/"+frame;
      let batch=batches.get(key);
      if(!batch){batch={geometry,matrices:[]};batches.set(key,batch);}
      batch.matrices.push(matrix);
    },
    draw(){
      for(const batch of batches.values()){
        const n=batch.matrices.length;
        if(n && (!batch.mesh || batch.mesh.instanceMatrix.count<n)){
          batch.mesh?.removeFromParent();batch.mesh?.dispose();
          const mesh=new T.InstancedMesh(batch.geometry,material,Math.max(8,2**Math.ceil(Math.log2(n))));
          mesh.name="Rio cast distance mesh";mesh.frustumCulled=false;mesh.receiveShadow=true;
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);batch.mesh=mesh;scene.add(mesh);
        }
        if(batch.mesh){
          batch.mesh.visible=n>0;batch.mesh.count=n;
          batch.matrices.forEach((m,i)=>batch.mesh!.setMatrixAt(i,m));
          if(n)batch.mesh.instanceMatrix.needsUpdate=true;
        }
        batch.matrices.length=0;
      }
    }
  };
}
