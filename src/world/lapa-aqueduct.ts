import * as T from "three/webgpu";
import {vec2,vec3,positionGeometry,normalGeometry,texture,smoothstep,mix} from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {createTram} from "./lapa-tram";
import data from "./data/arcos.json";
import { streetTexture } from "./street-detail-materials";

const [start, end] = data.centerline;
const dx = end[0]-start[0], dz=end[1]-start[1], length=Math.hypot(dx,dz);
const ux=dx/length, uz=dz/length;
const station=(p:number[])=>(p[0]-start[0])*ux+(p[1]-start[1])*uz;
const mapped = data.parts.filter(p=>p.role==="pilastras nível inferior").map(p=>{
  const s=p.ring.map(station);
  return {lo:Math.min(...s),hi:Math.max(...s)};
}).sort((a,b)=>a.lo-b.lo);
const first=Math.min(...data.outline.map(station));
const piers=[{lo:first,hi:-1.2},...mapped];
const base = data.parts.find(p=>p.role==="pilastras nível inferior")!.ele;
export const archesView={x:-31,z:-250,yaw:Math.atan2(-60,24)};
export function aqueductBlocks(x:number,z:number,r:number) {
  const t=station([x,z]), cross=(x-start[0])*(-uz)+(z-start[1])*ux;
  if (Math.abs(cross)>1.77+r || t<first-r || t>piers.at(-1)!.hi+r) return false;
  return piers.some(p=>Math.hypot(Math.max(p.lo-t,0,t-p.hi),Math.max(0,Math.abs(cross)-1.77))<r);
}

// Build solid intrados and spandrels. Daylight, passing pedestrians and shadow are visible through each bay.
export function createAqueduct() {
  const group=new T.Group();
  group.name="Arcos da Lapa · Aqueduto da Carioca";
  group.rotation.y=-Math.atan2(uz,ux);
  group.position.set(start[0],base,start[1]);
  const parts:T.BufferGeometry[]=[], trim:T.BufferGeometry[]=[], iron:T.BufferGeometry[]=[];
  const slab=(bucket:T.BufferGeometry[],x:number,y:number,z:number,w:number,h:number,d:number)=>{
    bucket.push(new T.BoxGeometry(w,h,d).translate(x,y,z).toNonIndexed());
  };
  const extrude=(profile:T.Shape,thickness:number)=>{
    const geometry=new T.ExtrudeGeometry(profile,{depth:thickness,bevelEnabled:false,curveSegments:20});
    geometry.translate(0,0,-thickness/2);parts.push(geometry);
  };
  for (const [i,p] of piers.entries()) {
    const w=p.hi-p.lo, x=(p.hi+p.lo)/2, abutment=i===0||i===piers.length-1;
    slab(parts,x,3-.65,0,w,7.3,3.54);
    slab(trim,x,.17,0,w+.14,.44,3.72);
    slab(trim,x,5.87,0,w+.13,.22,3.65);
    const upper=new T.Shape();
    upper.moveTo(p.lo,6);upper.lineTo(p.hi,6);upper.lineTo(p.hi,17);upper.lineTo(p.lo,17);upper.closePath();
    if(!abutment) {
      const oculus=new T.Path();oculus.absellipse(x,15.93,.30,.38,0,Math.PI*2,true,0);upper.holes.push(oculus);
    }
    extrude(upper,3.16);
    if (i===piers.length-1) break;
    const lo=p.hi,hi=piers[i+1].lo,span=hi-lo;
    for(const [spring,crown,top,depth] of [[6,8.05,8.55,3.54],[13.2,15.68,17,3.16]]) {
      const shape=new T.Shape();
      shape.moveTo(lo,top);shape.lineTo(lo,spring);
      // The wide road arch at the northern abutment has a segmented rise.
      for(let j=0;j<=30;j++) {
        const a=Math.PI*(1-j/30);
        shape.lineTo((hi+lo)/2+span*.5*Math.cos(a),spring+(crown-spring)*Math.sin(a));
      }
      shape.lineTo(hi,top);shape.closePath();
      extrude(shape,depth);
    }
  }
  const last=piers.at(-1)!.hi, mid=(first+last)/2, total=last-first;
  for (const z of [-1.62,1.62]) {
    slab(trim,mid,17.06,z,total,.16,.33);
    slab(parts,mid,17.36,z,total,.50,.24);
    slab(trim,mid,17.65,z,total,.13,.32);
  }
  slab(iron,mid,17.09,-.55,total,.14,.09);slab(iron,mid,17.09,.55,total,.14,.09);
  slab(iron,mid,21.67,0,total,.029,.029);
  for(let x=first+5;x<last;x+=31){
    slab(iron,x,19.52,1.54,.078,4.40,.078);
    slab(iron,x,21.71,.73,.065,.065,1.68);
  }
  // Scale the generated mineral grain in metres. Both façades and the vault soffits use it.
  function draw(batch:T.BufferGeometry[],mat:T.Material,name:string) {
    const geometry=mergeGeometries(batch,false)!;
    for(const g of batch)g.dispose();
    const mesh=new T.Mesh(geometry,mat);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  const plaster=streetTexture("concrete");
  const lime=new T.MeshStandardNodeMaterial({bumpMap:plaster,bumpScale:.045,roughness:.93});
  const p=positionGeometry;
  const grain=texture(plaster,vec2(p.x.add(p.z.mul(.62)),p.y).mul(.15));
  // Limewash has a warm, worn foot; the underside catches less sky than the outward face.
  const splash=smoothstep(.08,1.85,p.y.add(grain.r.mul(.64)));
  const runoff=texture(plaster,vec2(p.x.mul(.45),p.y.mul(.045))).r;
  const wash=mix(vec3(.51,.49,.43),vec3(.94,.93,.89),splash.mul(.86).add(runoff.mul(.14)));
  const soffit=mix(.83,1,smoothstep(-.82,0,normalGeometry.y));
  lime.colorNode=wash.mul(grain.r.mul(.115).add(.94)).mul(soffit);
  draw(parts,lime,"Limewashed piers, pierced spandrels and vaults");
  draw(trim,new T.MeshStandardMaterial({color:0xd6d0ba,roughness:.9}),"Stone coping and imposts");
  draw(iron,new T.MeshStandardMaterial({color:0x65635c,metalness:.65,roughness:.65}),"Santa Teresa tram rails");
  const tram=createTram();group.add(tram);
  return {group,update(time:number){
    // Ease into each end of the surveyed track before returning through the square.
    tram.position.set(mid+Math.sin(time*.028)*(total/2-5.5),17.18,0);
  }};
}
