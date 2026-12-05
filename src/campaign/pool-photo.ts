// The wall print and the pickup camera share a datum above the pool terrace.
import * as T from "three/webgpu";
import {corujaSite,poolLanding} from "../world/coruja-site";
import {suiteLevel} from "./coruja-house";
import {exhibit} from "./evidence-art";
import snapshot from "./assets/yacht-snapshot.jpg?url";

export const photoShotSeconds=3.2;
export const photoMount={x:-24.15,z:-26.337,top:suiteLevel+1.38};
// The existing pickup shot uses this datum for its camera height.
export {photoMount as photoTable};
export const photoPlace={x:corujaSite.x+photoMount.x,z:corujaSite.z+photoMount.z+1.44,name:"Tomé’s bedroom"};
export const photoNote="A framed photo from Tomé’s house. His arm is around Luana. The print is dated August, before the package ever reached Léo.";

export function framedPhoto(){
  const e=exhibit();
  e.root.name="Luana and Tomé · August";
  // Mitred freijó moulding with a recessed mount and a narrow gilded sight edge.
  const xyz:number[]=[],rgb:number[]=[],cy=.23;
  const profile=[[.555,.444,-.018],[.555,.444,.040],[.544,.433,.055],
    [.523,.412,.055],[.510,.399,.034],[.505,.394,.037],[.499,.388,.030]];
  const finishes=[0x573c30,0x80523a,0x9d6d4a,0x714831,0xbc9354,0xe2bf7b];
  for(let j=0;j<finishes.length;j++){
    const color=new T.Color(finishes[j]);
    for(let side=0;side<4;side++){
      for(const [ring,corner] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
        const [w,h,z]=profile[j+ring],i=(side+corner)%4;
        xyz.push(i===0||i===3?-w:w,cy+(i<2?-h:h),z);rgb.push(color.r,color.g,color.b);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
  e.mesh(geo,0xffffff,0,0,0).material.vertexColors=true;
  e.box(0x4e4037,0,cy,-.019,.98,.76,.014);
  e.box(0xefe0c4,0,cy,.009,1.015,.791,.012);
  e.picture(0,cy+.036,.016,.865,.647,snapshot);
  e.sign(0,cy-.333,.017,.27,.049,"AGOSTO","#efe0c4","#483521");
  const pane=e.mesh(new T.PlaneGeometry(1.005,.782),0xdfe9e8,0,cy,.026);
  Object.assign(pane.material,{transparent:true,opacity:.065,roughness:.13,depthWrite:false});
  pane.castShadow=false;
  let elapsed=Infinity;
  e.root.position.set(photoMount.x,poolLanding+photoMount.top,photoMount.z);
  return {...e,lift(){elapsed=0;},update(taken:boolean,dt:number){
    elapsed+=dt;e.root.visible=!taken||elapsed<photoShotSeconds;
    const lift=taken?Math.min(1,elapsed/.5):0;
    e.root.position.y=poolLanding+photoMount.top+.075*lift*(2-lift);
    e.root.position.z=photoMount.z+.12*lift;
  }};
}
