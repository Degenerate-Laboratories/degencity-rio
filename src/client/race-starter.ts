import * as T from "three/webgpu";
import type {Gate,Race} from "../drive/race";
import type {RaceStart} from "../world/circuits";
import {region} from "../world/regional";
import {roadLevel,walkLevel} from "../world/street-plan";
import {CastPerson,civilianId} from "./cast-person";

function checkeredFlag(){
  const root=new T.Group();
  root.name="Race starter · flag";
  const pole=new T.Mesh(new T.CylinderGeometry(.017,.022,1.45,10),
    new T.MeshStandardMaterial({color:0xffbd23,metalness:.25,roughness:.38}));
  pole.position.y=.51;
  const grip=new T.Mesh(new T.CylinderGeometry(.028,.028,.29,10),new T.MeshStandardMaterial({color:0x232124}));
  grip.position.y=-.048;
  const canvas=document.createElement("canvas");canvas.width=384;canvas.height=256;
  const ctx=canvas.getContext("2d")!;
  for(let y=0;y<4;y++)for(let x=0;x<6;x++){
    ctx.fillStyle=(x+y)%2?"#fffaf0":"#101119";ctx.fillRect(x*64,y*64,64,64);
  }
  ctx.fillStyle="#ffbf20";ctx.fillRect(374,0,10,256);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const cloth=new T.PlaneGeometry(1.08,.72,24,8);
  const flag=new T.Mesh(cloth,new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide,emissiveMap:map,emissive:0x929292}));
  const {position,uv}=cloth.attributes;
  flag.frustumCulled=false;
  root.add(pole,grip,flag);
  return {root,
    wave(t:number,raised:number){
      // The hoist stays on the pole. A short travelling fold runs out to the fly.
      for(let i=0;i<position.count;i++){
        const u=1-uv.getX(i),v=uv.getY(i),phase=8*u-10*t+v;
        position.setXYZ(i,-.014-u*1.04,.47+.72*v-u*u*(.15-.08*raised)+u*.038*Math.sin(phase*.7),
          u*(.115*Math.sin(phase)+.026*Math.sin(phase*2.1)));
      }
      position.needsUpdate=true;cloth.computeVertexNormals();
    },
    dispose(){
      root.removeFromParent();map.dispose();
      for(const part of [pole,grip,flag]){part.material.dispose();part.geometry.dispose();}
    },
  };
}

/** The starter waiting at the kerb is the same rig that signals the cars.
 * The race clock owns the instant the flag reaches the top and the grid releases. */
export function raceStarter(scene:T.Object3D,venue:RaceStart){
  const id=civilianId(Math.round(venue.x+venue.z),"bikini");
  const starter=new CastPerson(id,"race starter",scene);
  starter.protectedFromTraffic=true;
  starter.damageable=false;
  starter.forced=starter.preload=true;
  const flag=checkeredFlag();
  scene.add(flag.root);
  const from=new T.Vector3(),to=new T.Vector3(),turn=new T.Quaternion(),parent=new T.Quaternion();
  let raised=0,elapsed=0,lit:Gate=venue;
  // Keep the walk and idle clips, steering only the flag arm in local space.
  function aim(joint:T.Object3D,end:T.Object3D,x:number,y:number,z:number){
    from.copy(end.getWorldPosition(to)).sub(joint.getWorldPosition(to)).normalize();
    to.set(x,y,z).normalize().applyQuaternion(starter.root.quaternion);
    turn.setFromUnitVectors(from,to).multiply(joint.getWorldQuaternion(parent));
    joint.quaternion.copy(joint.parent!.getWorldQuaternion(parent).invert().multiply(turn));
    joint.updateWorldMatrix(false,true);
  }
  starter.perform=actor=>{
    const shoulder=actor.bone("rightUpperArm"),elbow=actor.bone("rightLowerArm"),hand=actor.bone("rightHand");
    if(!shoulder||!elbow||!hand)return;
    actor.fist(true);
    aim(shoulder,elbow,-.51,-.86+raised*1.62,.34);
    aim(elbow,hand,-.37+raised*.24,.09+raised,.83-raised*.68);
    hand.getWorldPosition(flag.root.position);
    const knuckle=actor.bone("rightMiddleProximal");
    if(knuckle)flag.root.position.lerp(knuckle.getWorldPosition(to),.86);
  };
  function update(dt:number,race?:Race,key?:T.PointLight){
    elapsed+=dt;
    const t=race?.state==="countdown"?-race.clock:race?.state==="running"?race.clock:Infinity;
    const gate=race?.gates[0]??venue;
    // Some tracks place the starting grid down the block from the meet.
    // Move its light with the flag on the camera cut and keep it there until the race ends.
    if(key?.parent&&gate!==lit){
      const spot=gate.half*.61*venue.side;
      key.parent.worldToLocal(key.position.set(gate.x-gate.fz*spot-1.4*gate.fx,
        gate.y+5.86,gate.z+gate.fx*spot-1.4*gate.fz));
      lit=gate;
    }
    const yaw=Math.atan2(-gate.fx,-gate.fz);
    const smooth=T.MathUtils.smoothstep;
    const enter=smooth(t,-3,-.88),away=smooth(t,-.05,.44),back=smooth(t,1.77,2.59);
    // Wait on the approach side of the line, between traffic and the gantry
    // upright. This keeps the flag in front of the trees and the spectators.
    const kerb=gate.half+.55;
    const leave=.61*smooth(t,-.08,1.07)+.39*smooth(t,.91,2.33);
    const side=venue.side*T.MathUtils.lerp(kerb,1.9,enter-leave);
    // Step diagonally onto the line. Stay ahead of the cars during launch
    // until clear of the racing lane, then walk back down the kerb.
    const forward=T.MathUtils.lerp(-2.65,1.6,enter-back);
    const x=gate.x-side*gate.fz+forward*gate.fx,z=gate.z+side*gate.fx+forward*gate.fz;
    const y=gate===venue?venue.y+walkLevel-roadLevel:region.groundHeight(x,z,gate.y)+.025;
    starter.root.position.set(x,y,z);
    const facing=yaw+venue.side*(-.35-.98*(1-smooth(t,-1.61,-.82))+1.94*away-2.37*back);
    starter.root.rotation.y=facing;
    starter.pose=t<-.88||t>.04&&t<2.59?"jog":"idle";
    starter.speed=T.MathUtils.clamp(Math.hypot(kerb-1.9,4.25)/6,.82,1.45);
    const wave=.28+.12*Math.sin(elapsed*2.7);
    raised=wave*(1-enter+back)+smooth(t,-.68,0)*(1-smooth(t,.25,.81));
    flag.root.rotation.set(.08,facing+.15+.1*Math.sin(5*elapsed),.8-raised*.92+.08*Math.sin(8*elapsed),"YXZ");
    flag.wave(elapsed,raised);
    // The baked crowd pose can appear for a few frames while the rig loads.
    if(!starter.actor)flag.root.position.set(-.32,.86,.12).applyQuaternion(starter.root.quaternion).add(starter.root.position);
  }
  return {update,dispose(){starter.dispose();flag.dispose();}};
}
