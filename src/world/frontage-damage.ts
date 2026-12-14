import * as T from "three/webgpu";
import type {Point} from "./geography";

// Regional cells batch many houses by material. Every lot in a cell points to
// the same few draws. The index goes away with the streamed collision rings.
export const frontageBatches=new WeakMap<Point[][],T.Mesh[]>();

type Vertex=number[]; // world xyz, uv, linear rgb
type Plane=[number,number,number,number];
type Cut={mesh:T.Mesh;patch?:T.Mesh;undo:{offset:number;positions:Float32Array}[]};

// Split against each successive half-space of the room. Keep the part outside
// immediately and continue with the part inside. Only the final core is lost.
function subtract(triangle:Vertex[],planes:Plane[]){
  const kept:Vertex[][]=[];
  let polygon=triangle;
  for(const [x,y,z,w] of planes){
    const inside:Vertex[]=[],outside:Vertex[]=[];
    const side=(v:Vertex)=>x*v[0]+y*v[1]+z*v[2]+w;
    let a=polygon.at(-1)!,da=side(a);
    for(const b of polygon){
      const db=side(b);
      if((da<0)!==(db<0)){
        const t=da/(da-db);
        const cross=a.map((v,i)=>v+(b[i]-v)*t);
        inside.push(cross);outside.push(cross);
      }
      (db<0?outside:inside).push(b);
      a=b;da=db;
    }
    if(inside.length<3)return;
    if(outside.length>=3)kept.push(outside);
    polygon=inside;
  }
  return kept;
}

export function createFrontageDamage(){
  const changes=new Map<T.Mesh,Cut>();
  function carve(mesh:T.Mesh,planes:Plane[],origin:T.Vector3,height:number){
    const existing=changes.get(mesh);
    const cut:Cut=existing??{mesh,undo:[]};
    const xyz:number[]=[],rgb:number[]=[],uv:number[]=[];
    function emit(p:Vertex){
      xyz.push(p[0],p[1],p[2]);uv.push(p[3],p[4]);rgb.push(p[5],p[6],p[7]);
    }
    let removed=0;
    function slice(geo:T.BufferGeometry,patch:boolean){
      const position=geo.getAttribute("position") as T.BufferAttribute;
      const p=position.array as Float32Array,c=geo.getAttribute("color").array,u=geo.getAttribute("uv").array;
      const vertex=(i:number):Vertex=>[p[i],p[i+1],p[i+2],u[i/3*2],u[i/3*2+1],c[i],c[i+1],c[i+2]];
      const left=origin.x-3,right=origin.x+3,near=origin.z-3,far=origin.z+3,bottom=origin.y-.3,top=origin.y+height;
      for(let i=0;i<p.length;i+=9){
        // Test coarse bounds before allocating anything for a vertex.
        const outside=Math.max(p[i],p[i+3],p[i+6])<left||Math.min(p[i],p[i+3],p[i+6])>right||
          Math.max(p[i+1],p[i+4],p[i+7])<bottom||Math.min(p[i+1],p[i+4],p[i+7])>top||
          Math.max(p[i+2],p[i+5],p[i+8])<near||Math.min(p[i+2],p[i+5],p[i+8])>far;
        // An earlier breach may have collapsed this source triangle. Never
        // record its collapsed coordinates as a second undo for the same face.
        if(!patch&&(outside||p[i]===p[i+3]&&p[i+1]===p[i+4]&&p[i+2]===p[i+5]))continue;
        const tri=[vertex(i),vertex(i+3),vertex(i+6)];
        const pieces=outside?undefined:subtract(tri,planes);
        if(!pieces){if(patch)tri.forEach(emit);continue;}
        removed++;
        if(!patch){
          // Collapse only the cut triangles in the original GPU buffer. Keep
          // their coordinates so retry can restore the exact original surface.
          cut.undo.push({offset:i+3,positions:p.slice(i+3,i+9)});
          p.copyWithin(i+3,i,i+3);p.copyWithin(i+6,i,i+3);
          position.addUpdateRange(i+3,6);
        }
        for(const face of pieces)for(let k=2;k<face.length;k++){
          emit(face[0]);emit(face[k-1]);emit(face[k]);
        }
      }
    }
    slice(mesh.geometry,false);
    if(removed)mesh.geometry.getAttribute("position").needsUpdate=true;
    // Two nearby openings may cut the same long wall. Clip the first
    // opening's offcuts too, retaining just one extra draw per material.
    if(cut.patch)slice(cut.patch.geometry,true);
    if(!removed)return 0;
    if(cut.patch){cut.patch.geometry.dispose();cut.patch.removeFromParent();cut.patch.dispose();cut.patch=undefined;}
    if(xyz.length){
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
      g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      g.computeVertexNormals();g.computeBoundingSphere();
      const patch=new T.Mesh(g,mesh.userData.solid??mesh.material);
      patch.name="Leme · cut masonry";patch.castShadow=mesh.castShadow;patch.receiveShadow=mesh.receiveShadow;
      mesh.add(patch);cut.patch=patch;
    }
    changes.set(mesh,cut);
    return removed;
  }
  return {
    open(lot:Point[][],origin:T.Vector3,sin:number,cos:number,half:number,height:number){
      const side=origin.x*cos-origin.z*sin,out=origin.x*sin+origin.z*cos;
      const planes:Plane[]=[
        [cos,0,-sin,half-side],[-cos,0,sin,half+side],
        [sin,0,cos,1.76-out],[-sin,0,-cos,1.22+out],
        [0,1,0,.3-origin.y],[0,-1,0,origin.y+height],
      ];
      // A tall building loses a tapered section of the bay above the shop.
      // Keep the corners under the neighbouring windows intact.
      if(height>3.54){
        const rise=(height-3.54)/(.82*half);
        for(const dir of [-1,1]){
          const k=rise*dir;
          planes.push([k*cos,-1,-k*sin,origin.y+3.54+rise*half-k*side]);
        }
      }
      let removed=0;
      for(const mesh of frontageBatches.get(lot)??[])removed+=carve(mesh,planes,origin,height);
      return removed;
    },
    dispose(){
      for(const {mesh,patch,undo} of changes.values()){
        const attr=mesh.geometry.getAttribute("position") as T.BufferAttribute;
        for(const {offset,positions} of undo){
          attr.array.set(positions,offset);attr.addUpdateRange(offset,positions.length);
        }
        attr.needsUpdate=true;
        if(patch){patch.removeFromParent();patch.geometry.dispose();patch.dispose();}
      }
      changes.clear();
    }
  };
}
