import * as T from "three/webgpu";
import {sitLift} from "../client/cast-person";
import {VenueKit} from "../world/venue-kit";
import {exhibit} from "./evidence-art";
import type {Place} from "./types";

export const tunnel={x:-1219.12,z:5142.03,name:"Rua Real Grandeza · Aurélio’s SUV"};
// Axis of the rendered northern portal; the OSM tunnel road starts out in daylight.
export const boreYaw=-.35;
export const seatLift=.19+sitLift;
const cs=Math.cos(boreYaw),sn=Math.sin(boreYaw);
export function tunnelMark(x:number,z:number,name:string):Place{
  return {x:tunnel.x+cs*x+sn*z,z:tunnel.z-sn*x+cs*z,name};
}
export function besideLining(x:number,z:number,r:number){
  return (x-tunnel.x)*cs-(z-tunnel.z)*sn+r>3.32;
}
export const driverDoor=tunnelMark(.08,.83,"SUV · driver’s door");
export const driverSeat=tunnelMark(1.24,1.46,"Aurélio’s seat");
export const riderPosts=[
  {key:"ambush-left",x:-.63,z:6.9,coverX:1.47,barrierZ:5.98},
  {key:"ambush-right",x:-.16,z:-5.85,coverX:1.94,barrierZ:-5.04},
];

export function stalledSUV(ground:number){
  const k=new VenueKit(),art=exhibit(),paint=0x709989,steel=0x858d86,trim=0x303633;
  const cx=1.68,cz=1.35;
  // The open side windows reveal the driver. The buckled bonnet rests on its hinge.
  k.block(cx,cz,2.02,4.5);
  k.part("rounded","paint",paint,cx,.61,cz,2,.39,4.48);
  k.part("rounded","paint",paint,cx,.89,cz-1.64,2,.36,1.17);
  k.part("rounded","paint",paint,cx,.89,cz+1.23,2,.36,1.99);
  k.box(paint,cx+.95,.91,cz-.42,.1,.35,1.33,"paint");
  k.part("rounded","metal",trim,cx,.42,cz+.1,1.8,.22,4.1);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const x=cx+sx*.95,z=cz+sz*1.42;
    k.part("column","paint",0x272826,x,.396,z,.79,.265,.79,0,0,Math.PI/2);
    k.part("column","metal",steel,x+sx*.139,.396,z,.46,.035,.46,0,0,Math.PI/2);
    k.part("column","paint",trim,x+sx*.165,.396,z,.22,.022,.22,0,0,Math.PI/2);
  }
  k.part("rounded","paint",paint,cx,1.93,cz+.19,1.85,.15,2.92);
  for(const sx of [-1,1]){
    const x=cx+sx*.92;
    k.beam(paint,[x,1.03,cz-1.28],[cx+sx*.84,1.91,cz-.87],.064,"paint");
    for(const z of [cz+.43,cz+1.65])k.box(paint,x,1.48,z,.092,.83,.097,"paint");
    k.box(trim,x,1.08,cz+.21,.12,.10,2.9);
    for(const z of [cz-.22,cz+.97])k.box(steel,cx+sx*1.005,1.012,z,.03,.05,.18,"metal");
    k.part("rounded","paint",paint,cx+sx*1.10,1.26,cz-.94,.21,.15,.25);
    k.beam(steel,[cx+sx*.64,2.09,cz-.76],[cx+sx*.64,2.09,cz+1.47],.036);
    for(const z of [-.62,1.32])k.box(trim,cx+sx*.64,2.023,cz+z,.075,.095,.13);
    for(const z of [cz+.11,cz+1.16]){
      k.part("rounded","paint",0x494642,cx+sx*.43,1.045,z,.66,.15,.54);
      k.part("rounded","paint",0x494642,cx+sx*.43,1.26,z+.23,.64,.4,.12);
    }
  }
  const glass=new T.MeshStandardMaterial({color:0x97b6bf,roughness:.15,transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide});
  const windscreen=k.custom(new T.PlaneGeometry(1.7,.93),glass,cx,1.49,cz-1.07);windscreen.rotation.x=.44;
  k.custom(new T.PlaneGeometry(1.73,.73),glass,cx,1.49,cz+1.65);
  for(const sx of [-1,1]){
    k.custom(new T.PlaneGeometry(1.15,.72),glass,cx+sx*.9,1.49,cz+1.03).rotation.y=Math.PI/2;
    k.beam(trim,[cx+sx*.15,1.13,cz-1.25],[cx+sx*.63,1.21,cz-1.22],.014);
    k.box(trim,cx+sx*.995,.74,cz+.45,.025,.63,.018);
    k.beam(steel,[cx+sx*1.04,.51,cz-.91],[cx+sx*1.04,.51,cz+1.03],.048);
  }
  k.part("column","paint",trim,cx,1.16,cz+2.24,.81,.26,.81,Math.PI/2);
  k.part("column","metal",steel,cx,1.16,cz+2.38,.49,.03,.49,Math.PI/2);
  k.box(trim,cx,1.08,cz-.94,1.74,.25,.45);
  const wheel=k.custom(new T.TorusGeometry(.183,.023,7,20),new T.MeshStandardMaterial({color:0x292c29,roughness:.72}),cx-.43,1.35,cz-.70);
  wheel.rotation.x=-.37;
  k.beam(trim,[cx-.43,1.35,cz-.71],[cx-.43,1.10,cz-.94],.032);
  k.beam(trim,[cx-.60,1.37,cz-.69],[cx-.26,1.37,cz-.69],.018);
  k.box(trim,cx,1.075,cz-1.67,1.59,.05,.75);
  k.part("rounded","paint",paint,cx,1.35,cz-1.72,1.96,.1,1.03,.53);
  for(const x of [cx-.7,cx+.7]){
    k.box(0xffe7b9,x,.87,cz-2.245,.44,.2,.06,"light");
    k.box(0xab472e,x,.89,cz+2.245,.23,.23,.05,"paint");
  }
  for(let i=0;i<5;i++)k.box(steel,cx,.69+i*.049,cz-2.25,.82,.017,.03,"metal");
  k.box(trim,cx,.55,cz-2.28,2.01,.14,.12);
  // The bikes and striped road dividers mark the two sides of the encounter.
  for(const [i,post] of riderPosts.entries()){
    const bike=art.vehicle("bike",i?0x53655d:0x7c463e);
    bike.position.set(post.x*.84,0,post.z+(i?-1.65:1.65));bike.rotation.set(0,i?.24:-.27,.09);
    k.wall(0xaeaaa0,post.coverX,.4,post.barrierZ,2.25,.8,.42);
    k.box(0xc0ae68,post.coverX,.72,post.barrierZ,2.28,.15,.44,"paint");
    for(let j=-1;j<=1;j++)k.box(trim,post.coverX+j*.65,.72,post.barrierZ,.28,.152,.45);
  }
  // Aurélio’s people shelter beside the SUV. The two riders stay on the Corujas’ side.
  for(const [skin,x,z,yaw] of [["crew-boteco",1.75,4.24,2.9],["crew-flanelinha",.62,3.83,2.6]] as const){
    const ally=art.actor(skin,x,z,yaw);ally.pose="duck";ally.face=false;
  }
  const doorKit=new VenueKit();
  doorKit.part("rounded","paint",paint,0,.85,.7,.13,.45,1.39);
  doorKit.box(trim,0,1.10,.7,.14,.075,1.39);
  doorKit.beam(paint,[0,1.10,-.01],[.06,1.87,.32],.052,"paint");
  doorKit.beam(paint,[.06,1.87,.32],[.06,1.87,1.37],.044,"paint");
  doorKit.box(steel,-.08,1.015,1.2,.028,.046,.18,"metal");
  const door=doorKit.finish({x:cx-.99,y:0,z:cz-1.12,yaw:0});
  door.group.name="driver door";k.group.add(door.group);
  const set=k.finish({...tunnel,y:ground,yaw:boreYaw});set.group.add(art.root);
  return {...set,dispose(){art.dispose();door.dispose();set.dispose();}};
}
