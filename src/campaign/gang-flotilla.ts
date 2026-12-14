import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {swimwearId} from "../client/swimming";
import type {createSurfMedia} from "../client/surf-media";
import {boatPoint,hullClearance,type BoatPose} from "../world/boat-motion";
import {partyBoats,partyGeometry} from "../world/regatta";
import {flotilla,gap} from "./gang-boat-places";
import type {Point3} from "./types";

type Media=ReturnType<typeof createSurfMedia>;
const cheers=["cheer-1","cheer-2","cheer-3"] as const;
const heckles=["heckle-1","heckle-2","heckle-3"] as const;

/** Anchored party boats share four baked geometries. Guests ride the deck transform,
 * with just the current anchorage in the crowd renderer's active set. */
export function createFlotilla(scene:T.Scene,media:Media){
  const fleet=new T.Group(),material=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,side:T.DoubleSide});
  const shapes=new Map<string,T.BufferGeometry>();
  const boats=flotilla.map((at,i)=>{
    const {hull,x,z,yaw}=at,variant=(i+(i>>1))%2,key=hull+variant;
    if(!shapes.has(key))shapes.set(key,partyGeometry(hull,variant));
    const root=new T.Mesh(shapes.get(key),material);
    root.name="Forte · "+hull+" "+(i+1);
    root.position.set(x,0,z);root.rotation.order="YXZ";root.rotation.y=Math.PI-yaw;
    fleet.add(root);
    const {deck,spots}=partyBoats[hull];
    const guests=spots.map(([across,ahead],j)=>{
      const p=new CastPerson(swimwearId(i*3+j,j===(i*3)%5),"party guest",root,800+i*7+j);
      p.root.position.set(across,deck+(hull==="yacht"?.065:0),ahead);
      p.root.rotation.y=(ahead<0?Math.PI:0)-across*.26;
      p.root.visible=false;p.crowdLod=true;p.noDrop=true;p.pose="dance";
      return p;
    });
    return {at,root,guests,i,near:false,react:0,passed:false,damage:0};
  });
  type Party=typeof boats[number];
  // Foam, chips and water kick up on contact. Reuse a single batch for the wake burst.
  const flecks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xd8faff}),54);
  flecks.frustumCulled=false;flecks.visible=false;fleet.add(flecks);
  const markShape=new T.CircleGeometry(.17,9);
  const marks=new T.InstancedMesh(markShape,new T.MeshBasicMaterial({color:0x352827,side:T.DoubleSide}),24);
  marks.frustumCulled=false;marks.count=0;fleet.add(marks);
  scene.add(fleet);
  const matrix=new T.Object3D(),splash=new T.Vector3();
  let burst=0,power=0,clock=0,nextVoice=0,nextMiss=0,calls=0,crashes=0,passes=0,strays=0;
  let cheering=0,jeering=0;
  let nearest:Party|undefined,distance=Infinity;
  const pan=(b:Party,player:BoatPose)=>Math.sign((b.at.x-player.x)*Math.cos(player.yaw)+(b.at.z-player.z)*Math.sin(player.yaw))*.66;
  function spray(at:Point3,scale:number){
    if(burst>.52&&power>scale)return;
    splash.copy(at);power=scale;burst=.9;
  }
  function react(b:Party,player:BoatPose,heckle:boolean,duck:boolean){
    const side=pan(b,player);
    b.react=clock+(duck?2.8:1.65);
    for(const guest of b.guests)guest.pose=duck?"cower":"handsUp";
    if(clock<nextVoice||heckle&&jeering>cheering)return;
    nextVoice=clock+2.65;
    const gain=duck?.84:.72;
    media.play(heckle?heckles[jeering++%3]:cheers[cheering++%3],gain*ducking,side);
    if(!heckle)media.play("party-whoop",.49*ducking,side);
    calls++;
  }
  let ducking=1;
  function update(player:BoatPose,dt:number,swell:number,speaking:boolean,chasing=true){
    clock+=dt;ducking=speaking?.44:1;
    nearest=undefined;distance=Infinity;
    for(const b of boats){
      const d=gap(player,b.at);
      b.root.visible=d<365;
      const near=d<140;
      if(b.near!==near){
        b.near=near;
        for(const guest of b.guests)guest.root.visible=near;
      }
      if(!b.root.visible)continue;
      b.root.position.y=swell*.38+.075*Math.sin(clock*1.27+b.i);
      b.root.rotation.x=.014*Math.sin(clock*.97+b.i);
      b.root.rotation.z=.022*Math.sin(clock*1.41+b.i)+Math.sin(clock*10)*Math.max(0,b.damage-clock)*.036;
      if(d<distance){nearest=b;distance=d;}
      if(b.react&&clock>b.react){
        b.react=0;
        for(const guest of b.guests)guest.pose="dance";
      }
      // Start the call on approach so it reaches the cockpit before a crash
      // or a flyby can drown it out. The opposite deck answers the patrol.
      if(chasing&&d<48&&!b.passed){
        b.passed=true;
        if(!b.react)react(b,player,cheering>jeering,false);
      }
    }
    burst=Math.max(0,burst-dt);flecks.visible=burst>0;
    if(burst){
      const age=.9-burst;
      for(let i=0;i<flecks.count;i++){
        const a=i*2.4,r=age*(1+i%7)*power,size=(.035+i%4*.024)*burst*power;
        matrix.position.copy(splash);
        matrix.position.x+=Math.sin(a)*r;matrix.position.z+=Math.cos(a)*r;
        matrix.position.y+=age*((3+i%9)*power-11*age);
        matrix.scale.set(size,2*size,size);matrix.rotation.set(a*.4,0,a);
        matrix.updateMatrix();flecks.setMatrixAt(i,matrix.matrix);
      }
      flecks.instanceMatrix.needsUpdate=true;
    }
  }
  // Only an existing miss can mark a nearby boat. The effect stays below its guests.
  function stray(player:BoatPose){
    const b=nearest;
    if(!b||distance>37||clock<nextMiss||b.damage>clock||marks.count>=marks.instanceMatrix.count)return;
    const side=(player.x-b.at.x)*Math.cos(b.at.yaw)+(player.z-b.at.z)*Math.sin(b.at.yaw)>0?-1:1;
    const along=-3.9+(strays%5)*1.4;
    const localX=partyBoats[b.at.hull].width*.5*side;
    const at=boatPoint(b.at,-localX,along);
    const point={...at,y:b.at.hull==="yacht"?1.26:.87};
    matrix.position.set(point.x,point.y,point.z);matrix.rotation.set(0,Math.PI-b.at.yaw+side*Math.PI/2,0);
    matrix.scale.set(1.36,.79,1);matrix.updateMatrix();
    marks.setMatrixAt(marks.count++,matrix.matrix);marks.instanceMatrix.needsUpdate=true;
    nextMiss=clock+.19;strays++;spray(point,.36);react(b,player,true,true);
    return point;
  }
  function collision(pose:BoatPose,player:BoatPose){
    const b=boats.find(v=>hullClearance(pose,v.at)<2.5);
    if(!b)return false;
    const patrol=pose!==player;
    const at=boatPoint(pose,0,4.3),d=gap(at,player);
    b.damage=clock+2.4;
    if(patrol)crashes++;
    if(d<95){
      media.play("party-impact",Math.min(.94,1.24-d*.011),pan(b,player));
      spray({...at,y:.65},1.25);react(b,player,true,true);
    }
    return patrol;
  }
  const clean=new Set<number>();
  function cleanPass(player:BoatPose){
    if(!nearest||distance>24||player.speed<22||clean.has(nearest.i))return false;
    const clearance=hullClearance(player,nearest.at);
    if(clearance<.4||clearance>9)return false;
    clean.add(nearest.i);passes++;return true;
  }
  return {update,collision,cleanPass,stray,stats:()=>({crashes,passes,calls,cheering,jeering,strays,parties:boats.length,
    guests:boats.reduce((n,b)=>n+(b.near?b.guests.length:0),0)}),dispose(){
    fleet.removeFromParent();
    for(const b of boats)for(const guest of b.guests)guest.dispose();
    for(const shape of shapes.values())shape.dispose();
    material.dispose();
    for(const batch of [flecks,marks]){batch.geometry.dispose();batch.material.dispose();batch.dispose();}
  }};
}
