import * as T from "three/webgpu";
import {bondinhoProgress,cableSpans,mountainSpan} from "./bondinho";
import {Sections,type Point} from "./bondinho-metalwork";
import {uploadFirst} from "./instance-upload";

const enamel=0xdd512d,ivory=0xffedd4,seal=0x25383b,alloy=0xb8c8c3,teal=0x164e54;
type Corner=[number,number];

// Rounded rectangle with two uninterrupted straight door bays, one on each flank.
function outline(){
  const points:Corner[]=[];
  for(let k=0;k<4;k++){
    const cx=k<2?.96:-.96,cz=k===0||k===3?2.08:-2.08;
    for(let i=0;i<=5;i++){
      const a=(k+i/5)*Math.PI/2;
      points.push([cx+.85*Math.sin(a),cz+.85*Math.cos(a)]);
    }
    if(k===0)points.push([1.81,.84],[1.81,-.84]);
    if(k===1)points.push([0,-3.08]);
    if(k===3)points.push([0,3.08]);
    if(k===2)points.push([-1.81,-.84],[-1.81,.84]);
  }
  return points;
}
const rim=outline();
function at([x,z]:Corner,y:number,scale:number):Point{
  // Rake the panoramic end lights back towards the roof. The sliding flanks stay vertical.
  const rake=Math.sign(z)*Math.max(0,Math.abs(z)-1.15)*.13*T.MathUtils.clamp((y-.60)/1.72,0,1);
  return [x*scale,y,(z-rake)*scale];
}
function band(builder:Sections,y0:number,s0:number,y1:number,s1:number,tint:number,door=false){
  let u=0;
  rim.forEach((a,i)=>{
    const b=rim[(i+1)%rim.length],length=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(!door||!(Math.abs(a[1])===.84 && Math.abs(b[1])===.84))
      builder.face([at(a,y0,s0),at(b,y0,s0),at(b,y1,s1),at(a,y1,s1)],
        [u,y0,u+length,y0,u+length,y1,u,y1],tint);
    u+=length;
  });
}
function lid(part:Sections,y:number,s:number,tint:number,down=false){
  const points=rim.map(p=>at(p,y,s)),indices:number[]=[];
  for(let i=1;i<points.length-1;i++)indices.push(0,down?i+1:i,down?i:i+1);
  part.face(points,points.flatMap(([x,,z])=>[x,z]),tint,indices);
}
function cabinShell(){
  const frame=new Sections(),glass=new Sections(),timber=new Sections(),door=new Sections(),doorGlass=new Sections();
  lid(frame,-.38,.88,seal,true);
  band(frame,-.38,.88,-.12,1,enamel);band(frame,-.12,1,.02,1,ivory);
  lid(timber,.021,1,0xc4b091);
  band(frame,.02,1,.47,1,enamel,true);band(frame,.47,1,.53,1,ivory,true);
  band(frame,.53,1,.60,1,seal,true);band(glass,.60,1,2.32,1,0xffffff,true);
  band(frame,.59,.992,.02,.992,0xc7cbbe,true);band(frame,.60,1,.59,.992,seal,true);
  band(frame,2.32,1,2.4,1.025,seal);band(frame,2.4,1.025,2.53,1.036,ivory);
  band(frame,2.53,1.036,2.72,.94,ivory);lid(frame,2.72,.94,ivory);lid(frame,2.37,1.013,0xf3e5cb,true);
  for(const p of rim){
    // Gaskets follow the glazing at the starts of the bends and either side of the sliding door.
    if(p[0]===0 || (Math.abs(p[0])<1.80 && Math.abs(p[1])<2.92))continue;
    frame.rod(at(p,.58,.995),at(p,2.38,.995),.041,seal);
  }
  rim.forEach((p,i)=>{
    const q=rim[(i+1)%rim.length];
    if(Math.abs(p[1])===.84&&Math.abs(q[1])===.84)return;
    frame.rod(at(p,1.03,.91),at(q,1.03,.91),.035,alloy);
  });
  for(const z of [-1.84,1.84])for(const x of [-1.64,1.64]){
    frame.rod([x,.08,z],[x,1.03,z],.035,alloy);
    frame.box([x*.65,2.349,z],[.70,.052,.174],seal);
    frame.box([x*.65,2.318,z],[.62,.020,.114],0xffedc2);
  }
  for(const end of [-1,1]){
    for(let slat=0;slat<4;slat++)timber.box([0,.45,end*(2.15+slat*.106)],[2.22,.063,.094],0xe3b27c);
    for(const x of [-.87,.87])frame.rod([x,.04,end*2.42],[x,.41,end*2.24],.045,alloy);
  }
  for(const z of [-1.14,1.14]){
    frame.rod([0,4.76,0],[0,2.76,z],.115,teal);
    frame.box([0,2.74,z],[.84,.12,.53],alloy);
  }
  frame.rod([0,4.66,0],[0,5.36,0],.15,teal);
  // A single sliding leaf per side travels outside the fixed glass, on a recessed top runner.
  for(const x of [-1.83,1.83]){
    door.box([x,.24,0],[.065,.46,1.64],enamel);door.box([x,.50,0],[.072,.05,1.64],ivory);
    for(const z of [-.80,.80])door.box([x,1.43,z],[.07,1.84,.055],seal);
    doorGlass.face([[x,.53,-.78],[x,.53,.78],[x,2.33,.78],[x,2.33,-.78]],[0,0,1.56,0,1.56,1.8,0,1.8],0xffffff);
  }
  return {frame,glass,timber,door,doorGlass};
}
function carriage(){
  const p=new Sections();
  for(const x of [-.49,.49]){
    p.box([x,.31,0],[.105,.19,2.54],teal);
    for(const z of [-1.08,-.56,.56,1.08]){
      p.rod([x-.095,.205,z],[x+.095,.205,z],.205,alloy,12);
      p.rod([x-.11,.205,z],[x-.095,.205,z],.227,seal,12);
    }
  }
  for(const z of [-.78,.78])p.rod([-.55,.27,z],[.55,.27,z],.075,seal);
  p.rod([-.51,.08,0],[.51,.08,0],.16,teal);return p;
}
export function createCabins(group:T.Group,metal:T.Material,glazing:T.Material,wood:T.Material){
  function fleet(parts:Sections,material:T.Material,name:string){
    const mesh=new T.InstancedMesh(parts.finish(),material,4);
    mesh.name="Bondinho · "+name;group.add(mesh);return mesh;
  }
  const p=cabinShell(),body=[fleet(p.frame,metal,"enamel shells"),fleet(p.glass,glazing,"curved glazing"),fleet(p.timber,wood,"saloon floors")];
  const doors=[fleet(p.door,metal,"door leaves"),fleet(p.doorGlass,glazing,"door lights")];
  const silhouette=new Sections();
  band(silhouette,-.38,.89,.57,1,enamel);lid(silhouette,-.38,.89,seal,true);
  band(silhouette,.57,1,2.31,1,0x719496);band(silhouette,2.31,1,2.71,.95,ivory);lid(silhouette,2.71,.95,ivory);
  for(const end of [-1,1])silhouette.rod([0,2.7,end*1.15],[0,5.4,0],.13,teal);
  const distant=fleet(silhouette,metal,"distant saloons");
  const bogies=fleet(carriage(),metal,"running gear"),all=[...body,...doors,bogies,distant],pose=new T.Object3D();
  // All four moving bounds fit within the two fixed mapped ways. Avoid per-frame bound recomputation.
  const bounds=new T.Box3();
  for(const s of cableSpans)for(let i=0;i<=16;i++)bounds.expandByPoint(new T.Vector3(...s.cable(i/16,0)));
  const sphere=bounds.expandByScalar(12).getBoundingSphere(new T.Sphere());
  for(const m of all)m.boundingSphere=sphere;
  return {update(time:number,x:number,z:number){
    let index=0,far=0;
    for(const [i,s] of cableSpans.entries())for(const offset of [-3.4,3.4]){
      const passenger=s===mountainSpan?bondinhoProgress():undefined;
      const t=passenger===undefined?T.MathUtils.clamp(.5-.53*Math.cos(time*.000098+i*.64+(offset<0?0:Math.PI)),0,1):offset>0?passenger:1-passenger;
      const car=s.cabin(t,offset);pose.position.set(car.x,car.y,car.z);pose.rotation.set(0,s.yaw,0,"YXZ");pose.updateMatrix();
      if(Math.hypot(car.x-x,car.z-z)>220){distant.setMatrixAt(far++,pose.matrix);continue;}
      for(const mesh of body)mesh.setMatrixAt(index,pose.matrix);
      const open=1-T.MathUtils.smoothstep(Math.min(t,1-t)*s.length,.08,1.8);
      pose.translateZ(open*1.68);pose.updateMatrix();
      for(const mesh of doors)mesh.setMatrixAt(index,pose.matrix);
      pose.position.set(car.x,car.y+5.4,car.z);
      pose.rotation.x=-Math.atan((s.toY-s.fromY)/s.length-.168*(1-2*t));pose.updateMatrix();bogies.setMatrixAt(index++,pose.matrix);
    }
    for(const mesh of all){mesh.count=mesh===distant?far:index;mesh.visible=mesh.count>0;uploadFirst(mesh.instanceMatrix,mesh.count);}
  },dispose(){for(const m of all){m.removeFromParent();m.geometry.dispose();m.dispose();}}};
}
