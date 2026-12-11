import * as T from "three/webgpu";
import {boatGeometry} from "./marina-boats";
export {steerBoat} from "./boat-motion";
import {boatPoint,stepBoat,type BoatCoast,type BoatFootprint,type BoatInput,type BoatPose} from "./boat-motion";
import type {WorldPose} from "./driving";

export function createBoat(scene:T.Scene,at:WorldPose,coast:BoatCoast,kind:"speedboat"|"fishing"|"launch"="speedboat"){
  const patrol=kind==="launch",fast=kind==="speedboat";
  const hull=new T.Mesh(boatGeometry(kind,patrol?0:1),new T.MeshStandardMaterial({vertexColors:true,roughness:fast?.39:.68,side:T.DoubleSide}));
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
  const wakeGeometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const bubbles=document.createElement("canvas");bubbles.width=bubbles.height=64;
  const ink=bubbles.getContext("2d")!;
  const foam=ink.createRadialGradient(32,32,1,32,32,31);
  foam.addColorStop(0,"#fff");foam.addColorStop(1,"#ffffff00");
  ink.fillStyle=foam;ink.fillRect(0,0,64,64);
  const foamMap=new T.CanvasTexture(bubbles);
  const wake=new T.Group();
  const spray=Array.from({length:fast?32:16},()=>{
    const mesh=new T.Mesh(wakeGeometry,new T.MeshBasicMaterial({color:0xe7fbff,map:foamMap,transparent:true,depthWrite:false,opacity:0}));
    mesh.visible=false;wake.add(mesh);
    return {mesh,age:2,dx:0,dz:0};
  });
  let time=0,emit=0,cursor=0;
  function update(input:BoatInput,dt:number,swell:number,topSpeed=patrol?24:36,others:readonly BoatFootprint[]=[],lift=0){
    time+=dt;
    const impact=stepBoat(pose,input,dt,coast,swell,topSpeed,others);
    pose.y+=lift;
    group.position.set(pose.x,pose.y,pose.z);
    group.rotation.set(-pose.pitch+Math.sin(time*1.8)*.021,Math.PI-pose.yaw,pose.roll,"YXZ");
    if(beacon)beacon.visible=time% .55<.29;
    for(const p of spray){
      p.age+=dt;
      p.mesh.visible=p.age<1.3;
      if(!p.mesh.visible)continue;
      p.mesh.position.x+=p.dx*dt;p.mesh.position.z+=p.dz*dt;
      p.mesh.position.y=swell+.11+.31*Math.sin(Math.PI*p.age/1.3)*Math.exp(-p.age*2);
      p.mesh.scale.set(1.7+p.age*2,1,2.2+p.age*3.7);
      p.mesh.material.opacity=.54*(1-p.age/1.3);
    }
    emit-=dt;
    if(emit<=0&&pose.speed>4&&lift<.8){
      emit=.075;
      for(const side of [-1,1]){
        const p=spray[cursor++%spray.length],at=boatPoint(pose,side*.77,fast?-4.2:-5.2);
        p.age=0;p.dx=side*Math.cos(pose.yaw)*(1.4+pose.speed*.1);p.dz=side*Math.sin(pose.yaw)*(1.4+pose.speed*.1);
        p.mesh.position.set(at.x,swell+.11,at.z);
        p.mesh.rotation.y=-pose.yaw;
      }
    }
    return impact;
  }
  scene.add(wake,group);
  update({throttle:0,steer:0},0,0);
  return {pose,group,update,dispose(){
    group.removeFromParent();wake.removeFromParent();
    hull.geometry.dispose();hull.material.dispose();
    for(const child of group.children)if(child instanceof T.Mesh&&child!==hull&&child.geometry!==label?.geometry){child.geometry.dispose();child.material.dispose();}
    label?.geometry.dispose();label?.material.map?.dispose();label?.material.dispose();
    wakeGeometry.dispose();foamMap.dispose();for(const p of spray)p.mesh.material.dispose();
  }};
}
