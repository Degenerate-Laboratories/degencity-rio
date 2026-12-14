import {CastPerson} from "../client/cast-person";
import type {Object3D} from "three";
import {lidoSite,workplaceMark} from "../world/copa-workplaces";
import {babilonia} from "../world/babilonia";
import type {BodyType} from "../world/traffic-fleet";
import {exhibit} from "./evidence-art";
import {openingStop} from "./ride-stop";
import type {CampaignContext} from "./types";

// The intro from Santa Marta to Copacabana, staged live: the game's own streets, bike, riders and traffic.
export type RideScene="visor"|"ride"|"call"|"arrive";

// Along the front of the bar: in from the east, stopping by the terrace, watched from the road.
const from=workplaceMark(lidoSite,42,16,"kerb"),kerb=workplaceMark(lidoSite,9,15,"kerb"),watch=workplaceMark(lidoSite,3,18.5,"camera");
// [metres behind, metres right, height, metres ahead looked at]: chase, side, front, faces, wheel, high
const angles=[[5,1.6,2.1,2],[0,-4.6,1.6,0],[-6,1.8,1.5,-1],[-2.4,1.2,1.55,-.3],[2.2,-2,.7,.5],[11,3,7,4]];
const yellow=0xe8b21e,white=0xe8e6df,blue=0x2b4fb2,red=0x9c2f24,grey=0x6d7278,black=0x1c1d20,green=0x2f6b48;
// Use the centreline of the correct one-way carriageway. Offsets are measured from
// that line, never from the full boulevard (which includes medians and sidewalks).
type Path=[start:number,right:number,speed:number];
interface RideStreet {
  line:[number,number,number,number];
  traffic:[BodyType,number,...Path][];
  walks:Path[];
}
export const rideStreets:RideStreet[]=[
  { // Voluntários, three lanes
    line:[-1192.4,4252.9,-1149.7,4236.7],
    traffic:[["bus",blue,17,-3.4,6.5],["sedan",yellow,15,3.4,7],["hatch",white,30,0,7],["bike",red,7,-1.4,8],["bus",green,43,-3.4,7],["van",grey,34,3.4,6]],
    walks:[[6,-6.6,1.3],[19,-6.6,1.3],[11,6.5,1.2],[35,-6.6,0],[48,-6.6,-1.2],[46,6.6,1.3]],
  },
  { // Praia de Botafogo, four lanes heading south
    line:[-331,3265.3,-345.5,3323.9],
    traffic:[["bus",blue,13,4.9,6],["sedan",yellow,15,1.6,8],["hatch",red,27,-1.6,7],["bike",black,12,-1.6,8],["sedan",black,23,-4.9,7]],
    walks:[[8,-8,-1.3],[7,8,1.2],[20,-8,-1.2],[24,8,0],[38,-8,-1.3],[36,8,1.3]],
  },
  { // Lauro Müller, two lanes each way. The bus is on the opposing carriageway.
    line:[230.2,4559.1,278,4591.6],
    traffic:[["sedan",grey,18,-1.7,6],["hatch",yellow,20,1.7,6],["van",white,31,1.7,6],["bus",green,40,-7.4,-6],["bike",blue,8,1.7,7],["sedan",red,30,-1.7,6]],
    walks:[[4,4.6,1.2],[21,4.6,1.3],[17,-11.7,-1.2],[35,4.6,0],[44,-11.7,-1.3],[52,4.6,-1.3]],
  },
  { // Princesa Isabel, four lanes toward the sea
    line:[503.3,5417.3,541.4,5492.9],
    traffic:[["sedan",yellow,18,-1.6,7.5],["bus",blue,24,4.9,6],["bike",black,9,1.6,9],["hatch",white,36,-1.6,7],["van",grey,30,-4.9,8],["sedan",red,42,1.6,7]],
    walks:[[9,-7.6,-1.3],[10,7.7,1.3],[22,-7.6,-1.3],[24,7.7,0],[38,-7.6,-1.3],[36,7.7,1.3]],
  },
  { // Atlântica, three lanes west to the bar
    line:[324.8,5632.9,191.8,5704.8],
    traffic:[["sedan",grey,16,-3.4,7],["bus",green,22,3.4,6.5],["bike",red,9,1.4,8.5],["hatch",yellow,34,0,7],["van",white,40,-3.4,7]],
    walks:[[2,-6,1.2],[9,6,-1.2],[13,-6,1.2],[18,6,0],[13,6,-.7],[22,-6,0]],
  },
];
const people=["city-student","city-office","local-umbrella-seller","beach-tourist","city-motoboy","beach-volley"];
export const CUT=6;

const standby=new WeakMap<Object3D,CastPerson[]>();
function createRiders(scene:Object3D){
  return ["nando","leo"].map((id,i)=>{
    const p=new CastPerson(id,"passenger",scene,11+i);
    p.forced=p.face=true;
    p.motorcycleClip=i?"pillion":"motorcycle";
    return p;
  });
}

/** Load behind the dawn conversation. Neither scene waits on these optional rigs. */
export function prepareMorningRiders(scene:Object3D){
  if(standby.has(scene))return;
  const pair=createRiders(scene);
  for(const p of pair){p.root.visible=false;p.preload=true;}
  standby.set(scene,pair);
}

export function cancelMorningRiders(scene:Object3D){
  for(const p of standby.get(scene)??[])p.dispose();
  standby.delete(scene);
}

export function copaRide(ctx:CampaignContext){
  const away=ctx.state.bikePlace; // the real motorcycle waits at the bar; the ride draws its own
  const riders=standby.get(ctx.scene)??createRiders(ctx.scene);
  standby.delete(ctx.scene);
  for(const p of riders){p.preload=false;p.root.visible=true;}
  const hero=exhibit();ctx.scene.add(hero.root);const bike=hero.vehicle("bike",0xb23f2b);
  let stage=exhibit(),extras:CastPerson[]=[],moving:((t:number)=>void)[]=[];
  let scene:RideScene="visor",t=CUT,cut=0,line=[0,0,1,0];

  function clear(){for(const p of extras)p.dispose();extras=[];moving=[];stage.dispose();}
  function person(id:string,seed:number){const p=new CastPerson(id,"passenger",ctx.scene,seed);extras.push(p);return p;}
  function place(node:{position:{set(x:number,y:number,z:number):unknown};rotation:{y:number}},x:number,z:number,turn:number,lift=0){
    node.position.set(x,ctx.ground(x,z)+lift,z);node.rotation.y=turn;
  }
  /** Traffic and passers-by along one street, moving on their own clock. */
  function dress({traffic,walks}:RideStreet){
    clear();stage=exhibit();ctx.scene.add(stage.root);
    const [ax,az,bx,bz]=line,len=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/len,dz=(bz-az)/len,ahead=Math.PI-Math.atan2(dx,-dz);
    const at=(s:number,right:number)=>[ax+dx*s-dz*right,az+dz*s+dx*right] as const;
    for(const [k,[body,paint,start,right,speed]] of traffic.entries()){
      const node=stage.vehicle(body,paint),rider=body==="bike"?person("city-motoboy",31+k):undefined;
      if(rider){rider.pose="seat";rider.motorcycleClip="motorcycle";rider.forced=true;}
      moving.push(time=>{
        const [x,z]=at(start+speed*time,right),turn=ahead+(speed<0?Math.PI:0);
        place(node,x,z,turn);if(rider)place(rider.root,x,z,turn,.026);
      });
    }
    for(const [k,[start,right,speed]] of walks.entries()){
      const p=person(people[k],41+k);p.pose=speed?"walk":"idle";
      moving.push(time=>{const [x,z]=at(start+speed*time,right);place(p.root,x,z,ahead+(speed<0?Math.PI:0));});
    }
  }
  function move(x:number,z:number,heading:number){
    ctx.travel({x,z,name:"The ride to Copacabana"},heading,away);
  }
  function look(x:number,y:number,z:number,tx:number,ty:number,tz:number){ctx.shot({x,y,z},{x:tx,y:ty,z:tz},.5,undefined,true);}

  return {
    /** Changes what is on screen. The next frame cuts to it. */
    play(next:RideScene){scene=next;t=CUT;},
    update(dt:number){
      ctx.hideTraffic?.(true);
      t+=dt;
      const fresh=t>=CUT&&!(scene==="arrive"&&line[2]===kerb.x);
      if(fresh){t=0;cut++;}
      if(scene==="visor"){
        // Pulled in at the bend: Léo and Nando over the cracked visor and the velvet box.
        const {x,z}=openingStop;
        if(fresh){line=[x-30,z,x,z];move(x-3,z-3,0);clear();stage=exhibit();ctx.scene.add(stage.root);}
        place(bike,x-3.2,z+.4,Math.PI/2);
        for(const [i,p] of riders.entries()){p.pose=i?"crouch":"idle";const px=x+(i?-.9:.8),pz=z+(i?.5:.9);place(p.root,px,pz,Math.atan2(x-px,z-pz));}
        const y=ctx.ground(x,z),close=cut%2===0,drift=t*.06;
        if(close)look(x+1.05-drift,y+.5,z-1.05,x+.1,y+.14,z);else look(x+3.4,y+1.9,z-3+drift*4,x-.4,y+.9,z+.4);
        return;
      }
      if(scene==="call"&&cut%2){
        // Over Tomé's hill while the voice on the line talks.
        const {x,z}=babilonia;
        if(fresh){move(x-120,z+70,0);clear();stage=exhibit();ctx.scene.add(stage.root);}
        const y=ctx.ground(x-134,z),a=cut*.7+t*.04;
        ctx.carryPassenger?.({x:x-120,y:ctx.ground(x-120,z+70),z:z+70},0);
        // The slope climbs above the compound: keep clear of it and its trees.
        const cx=x-134+Math.sin(a)*95,cz=z+Math.cos(a)*95;
        look(cx,Math.max(y+75,ctx.ground(cx,cz)+45),cz,x-134,y+4,z);
        return;
      }
      const arriving=scene==="arrive";
      const street=rideStreets[cut%rideStreets.length];
      if(fresh){
        line=arriving?[from.x,from.z,kerb.x,kerb.z]:street.line;
        move(line[0],line[1],0);
        if(arriving){clear();stage=exhibit();ctx.scene.add(stage.root);}else dress(street);
      }
      const [ax,az,bx,bz]=line,len=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/len,dz=(bz-az)/len,heading=Math.atan2(dx,-dz);
      // The arrival brakes to a stop at the kerb; the others cruise.
      const along=arriving?len*(1-(1-Math.min(1,t/CUT))**2):Math.min(len,t*7);
      const x=ax+dx*along,z=az+dz*along,y=ctx.ground(x,z),turn=Math.PI-heading;
      ctx.carryPassenger?.({x,y,z},heading);
      place(bike,x,z,turn);
      for(const p of riders){p.pose="seat";place(p.root,x,z,turn,.026);}
      for(const step of moving)step(t);
      if(arriving){look(watch.x,ctx.ground(watch.x,watch.z)+2.1,watch.z,x,y+1.1,z);return;}
      const [back,right,height,reach]=angles[cut%angles.length];
      const cx=x-dx*back-dz*right,cz=z-dz*back+dx*right;
      look(cx,Math.max(ctx.ground(cx,cz),y)+height,cz,x+dx*reach,y+1.1,z+dz*reach);
    },
    end(){clear();hero.dispose();for(const p of riders)p.dispose();ctx.hideTraffic?.(false);ctx.endShot?.();},
  };
}
