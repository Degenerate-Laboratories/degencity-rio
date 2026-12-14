import * as T from "three/webgpu";
import {createPeixeBoat} from "./peixe-speedboat";
import {boatGeometry} from "./marina-boats";
export {steerBoat} from "./boat-motion";
import {boatPoint,stepBoat,type BoatCoast,type BoatFootprint,type BoatInput,type BoatPose} from "./boat-motion";
import type {WorldPose} from "./driving";

export function createBoat(scene:T.Scene,at:WorldPose,coast:BoatCoast,kind:"speedboat"|"fishing"|"launch"="speedboat"){
  const patrol=kind==="launch",fast=kind==="speedboat";
  const hero=fast?createPeixeBoat():undefined;
  const hull=hero?.group??new T.Mesh(boatGeometry(kind,patrol?0:1),new T.MeshStandardMaterial({vertexColors:true,roughness:.68,side:T.DoubleSide}));
  const group=new T.Group();
  group.add(hull);
  let label:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>|undefined;
  let beacon:T.Mesh|undefined;
  if(patrol){
    const canvas=document.createElement("canvas");
    canvas.width=512;canvas.height=64;
    const ink=canvas.getContext("2d")!;
    ink.fillStyle="#153e63";ink.fillRect(0,0,512,64);
    ink.fillStyle="#fff";ink.font="bold 39px sans-serif";ink.textAlign="center";
    ink.fillText("PATRULHA COSTEIRA",256,46);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    label=new T.Mesh(new T.PlaneGeometry(4.2,.52),new T.MeshBasicMaterial({map}));
    label.position.set(1.92,.85,0);label.rotation.y=Math.PI/2;
    group.add(label);
    beacon=new T.Mesh(new T.BoxGeometry(.85,.12,.21),new T.MeshBasicMaterial({color:0x58b2ff}));
    beacon.position.set(0,2.61,-.5);group.add(beacon);
    const port=label.clone();port.position.x=-1.87;port.rotation.y=-Math.PI/2;group.add(port);
  }
  const pose:BoatPose={...at,hull:kind,y:0,speed:0,pitch:0,roll:0,name:fast?"Peixe’s speedboat":undefined};
  // A ring of foam patches remains behind the transom through turns. Port and
  // starboard spray leave the hull at the same emission point.
  const bubbles=document.createElement("canvas");bubbles.width=bubbles.height=128;
  const ink=bubbles.getContext("2d")!;
  const foam=ink.createRadialGradient(64,64,1,64,64,63);
  foam.addColorStop(0,"#ffffffcf");foam.addColorStop(.55,"#d7fafc59");foam.addColorStop(1,"#ffffff00");
  ink.fillStyle=foam;ink.fillRect(0,0,128,128);
  let seed=359;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  ink.fillStyle="#fff";
  for(let i=0;i<410;i++){
    const angle=random()*Math.PI*2,r=Math.sqrt(random())*62;
    ink.globalAlpha=(1-r/63)*.91;
    ink.beginPath();ink.ellipse(64+Math.cos(angle)*r,64+Math.sin(angle)*r,random()*3,random()*6,angle,0,Math.PI*2);ink.fill();
  }
  const foamMap=new T.CanvasTexture(bubbles);
  // The entire trail is one dynamic mesh. A faded patch costs no draw and no new material.
  const trail=fast?32:16,count=trail+(fast?6:0),wakeGeometry=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(count*16),4).setUsage(T.DynamicDrawUsage);
  const uv:number[]=[],triangles:number[]=[];
  for(let i=0;i<count;i++){
    const a=i*4;
    uv.push(0,0,1,0,1,1,0,1);
    triangles.push(a,a+1,a+2,a,a+2,a+3);
  }
  const spray=Array.from({length:trail},()=>{
    return {x:0,z:0,sin:0,cos:0,age:2,dx:0,dz:0};
  });
  wakeGeometry.setIndex(triangles);wakeGeometry.setAttribute("position",points);wakeGeometry.setAttribute("color",colors);
  wakeGeometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  const wake=new T.Mesh(wakeGeometry,new T.MeshBasicMaterial({map:foamMap,transparent:true,depthWrite:false,vertexColors:true,side:T.DoubleSide}));
  wake.material.forceSinglePass=true;
  wake.name=fast?"Peixe · wake":"Boat wake";wake.frustumCulled=false;
  let time=0,emit=0,cursor=0;
  function update(input:BoatInput,dt:number,swell:number,topSpeed=patrol?24:36,others:readonly BoatFootprint[]=[],lift=0){
    time+=dt;
    const impact=stepBoat(pose,input,dt,coast,swell,topSpeed,others);
    pose.y+=lift;
    group.position.set(pose.x,pose.y,pose.z);
    group.rotation.set(-pose.pitch+(fast?0:Math.sin(time*1.8)*.021),Math.PI-pose.yaw,pose.roll,"YXZ");
    if(beacon)beacon.visible=time% .55<.29;
    let live=0;
    for(const p of spray){
      p.age+=dt;
      if(p.age>=1.3)continue;
      p.x+=p.dx*dt;p.z+=p.dz*dt;
      const y=swell+.11+.31*Math.sin(Math.PI*p.age/1.3)*Math.exp(-p.age*2);
      const a=.73+p.age,b=(fast?2.67:1.65)+p.age*1.82,opacity=.76*(1-p.age/1.3);
      for(let i=0;i<4;i++){
        const across=i===0||i===3?-a:a,ahead=i<2?-b:b;
        points.setXYZ(live,p.x+p.cos*across+p.sin*ahead,y,p.z+p.sin*across-p.cos*ahead);
        colors.setXYZW(live++, .78,.96,1,opacity);
      }
    }
    // Two fans of spray ride the chines, even when the camera cannot see the trailing wake.
    // Keep the front edge low and fan the rear edge outward into the crest.
    const plane=Math.min(1,(pose.speed-5)/22);
    if(fast&&plane>0&&lift<.4){
      const sin=Math.sin(pose.yaw),cos=Math.cos(pose.yaw);
      for(const side of [-1,1])for(let fan=0;fan<3;fan++){
        const pulse=.5+.5*Math.sin(time*17+fan*3+side);
        for(let j=0;j<4;j++){
          const outside=j===1||j===2,back=j<2;
          const ahead=(back?-3.72:1.1)-fan*1.37+.22*pulse;
          const across=side*((outside?1.73:.88)+(back?plane*(outside?1.15:.33):0)+fan*.26);
          const y=swell+(outside?.17+plane*(.38+.28*pulse)/(1+fan):.025);
          points.setXYZ(live,pose.x+across*cos+ahead*sin,y,pose.z+across*sin-ahead*cos);
          colors.setXYZW(live++,.85,.99,1,plane*(.92-fan*.17));
        }
      }
    }
    wake.visible=live>0;
    wakeGeometry.setDrawRange(0,live*1.5);
    if(live)points.needsUpdate=colors.needsUpdate=true;
    emit-=dt;
    if(emit<=0&&pose.speed>4&&lift<.8){
      emit=.075;
      for(const side of [-1,1]){
        const p=spray[cursor++%spray.length],at=boatPoint(pose,side*.77,fast?-3.7:-5.2);
        p.age=0;p.x=at.x;p.z=at.z;p.sin=Math.sin(pose.yaw);p.cos=Math.cos(pose.yaw);
        p.dx=side*p.cos*(1.4+pose.speed*.1);p.dz=side*p.sin*(1.4+pose.speed*.1);
      }
    }
    return impact;
  }
  scene.add(wake,group);
  update({throttle:0,steer:0},0,0);
  return {pose,group,update,dispose(){
    group.removeFromParent();wake.removeFromParent();
    hero?.dispose();
    if(hull instanceof T.Mesh){hull.geometry.dispose();hull.material.dispose();}
    for(const child of group.children)if(child instanceof T.Mesh&&child!==hull&&child.geometry!==label?.geometry){child.geometry.dispose();child.material.dispose();}
    label?.geometry.dispose();label?.material.map?.dispose();label?.material.dispose();
    wakeGeometry.dispose();foamMap.dispose();wake.material.dispose();
  }};
}
