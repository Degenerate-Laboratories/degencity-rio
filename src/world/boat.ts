import * as T from "three/webgpu";
import {boatGeometry} from "./marina-boats";
export {steerBoat} from "./boat-motion";
import {stepBoat,type BoatCoast,type BoatInput,type BoatPose} from "./boat-motion";
import type {WorldPose} from "./driving";

export function createBoat(scene:T.Scene,at:WorldPose,coast:BoatCoast,patrol=false){
  const hull=new T.Mesh(boatGeometry(patrol?"launch":"fishing",patrol?0:1),new T.MeshStandardMaterial({vertexColors:true,roughness:.7}));
  const group=new T.Group();
  group.add(hull);
  let label:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>|undefined;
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
    const beacon=new T.Mesh(new T.BoxGeometry(.85,.12,.21),new T.MeshBasicMaterial({color:0x307dcc}));
    beacon.position.set(0,2.61,-.5);group.add(beacon);
    const port=label.clone();port.position.x=-1.87;port.rotation.y=-Math.PI/2;group.add(port);
  }
  const pose:BoatPose={...at,y:0,speed:0,pitch:0,roll:0};
  let time=0;
  function update(input:BoatInput,dt:number,swell:number,topSpeed=patrol?21:24,others:readonly {x:number;z:number}[]=[]){
    time+=dt;
    stepBoat(pose,input,dt,coast,swell,topSpeed,others);
    group.position.set(pose.x,pose.y,pose.z);
    group.rotation.set(pose.pitch+Math.sin(time*1.8)*.028,Math.PI-pose.yaw,pose.roll,"YXZ");
  }
  scene.add(group);
  update({throttle:0,steer:0},0,0);
  return {pose,group,update,dispose(){
    group.removeFromParent();
    hull.geometry.dispose();hull.material.dispose();
    for(const child of group.children)if(child instanceof T.Mesh&&child!==hull&&child.geometry!==label?.geometry){child.geometry.dispose();child.material.dispose();}
    label?.geometry.dispose();label?.material.map?.dispose();label?.material.dispose();
  }};
}

