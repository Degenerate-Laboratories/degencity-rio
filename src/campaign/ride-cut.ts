import {CastPerson} from "../client/cast-person";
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
// [from x, z, toward x, z]
const streets=[
  [-1219.5,4263.2,-1149.7,4236.7],  // Voluntários
  [-293.2,3259.6,-319.1,3333.3],    // the bay
  [193.2,4534.6,217.5,4550.6],      // toward the hill
  [534.1,5402.2,569,5476],          // Princesa Isabel, the sea ahead
  [301.88,5643.76,401.88,5593.76],  // Avenida Atlântica, 4.2 m seaward of the raised divider
];
// [metres behind, metres right, height, metres ahead looked at]: chase, side, front, faces, wheel, high
const angles=[[5,1.6,2.1,2],[0,-4.6,1.6,0],[-6,1.8,1.5,-1],[-2.4,1.2,1.55,-.3],[2.2,-2,.7,.5],[11,3,7,4]];
const yellow=0xe8b21e,white=0xe8e6df,blue=0x2b4fb2,red=0x9c2f24,grey=0x6d7278,black=0x1c1d20,green=0x2f6b48;
// Staged traffic: [body, paint, metres ahead of the cut's start, metres right of the bike, metres a second].
type Car=[BodyType,number,number,number,number];
const traffic:Car[][]=[
  [["bus",blue,14,-7,6],["sedan",yellow,15,3.2,7],["hatch",white,30,-.4,7],["bike",red,6,2.2,9],["bus",green,44,-7,-7],["van",grey,26,5.6,0]],
  [["bus",blue,6,7,5.5],["sedan",yellow,-12,3.6,11],["hatch",red,20,3.6,7],["bike",black,16,-2.4,9],["sedan",black,34,7,-9]],
  [["sedan",grey,18,-3.4,7],["hatch",yellow,20,3.4,6.5],["van",white,34,0,7],["bus",green,40,-7.5,6],["bike",blue,5,2,9.5],["sedan",red,28,6.8,7]],
  [["sedan",yellow,18,-3.5,7.5],["bus",blue,24,7,6],["bike",black,6,2.1,9],["hatch",white,36,-3.5,7],["van",grey,30,-8,-8],["sedan",red,48,0,7]],
  [["sedan",grey,16,-2.8,7],["bus",green,22,2.9,6.5],["bike",red,9,2.8,8.5],["hatch",yellow,34,0,7]],
];
const people=["city-student","city-office","local-umbrella-seller","beach-tourist","city-motoboy","beach-volley"];
const CUT=6;

export function copaRide(ctx:CampaignContext){
  const away=ctx.state.bikePlace; // the real motorcycle waits at the bar; the ride draws its own
  const riders=["nando","leo"].map((id,i)=>{const p=new CastPerson(id,"passenger",ctx.scene,11+i);p.forced=true;p.face=true;return p;});
  riders[0].motorcycleClip="motorcycle";riders[1].motorcycleClip="pillion";
  const hero=exhibit();ctx.scene.add(hero.root);const bike=hero.vehicle("bike",0xb23f2b);
  let stage=exhibit(),extras:CastPerson[]=[],moving:((t:number)=>void)[]=[];
  let scene:RideScene="visor",t=CUT,cut=0,line=[0,0,1,0];

  function clear(){for(const p of extras)p.dispose();extras=[];moving=[];stage.dispose();}
  function person(id:string,seed:number){const p=new CastPerson(id,"passenger",ctx.scene,seed);extras.push(p);return p;}
  function place(node:{position:{set(x:number,y:number,z:number):unknown};rotation:{y:number}},x:number,z:number,turn:number,lift=0){
    node.position.set(x,ctx.ground(x,z)+lift,z);node.rotation.y=turn;
  }
  /** Traffic and passers-by along one street, moving on their own clock. */
  function dress(i:number){
    clear();stage=exhibit();ctx.scene.add(stage.root);
    const [ax,az,bx,bz]=line,len=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/len,dz=(bz-az)/len,ahead=Math.PI-Math.atan2(dx,-dz);
    const at=(s:number,right:number)=>[ax+dx*s-dz*right,az+dz*s+dx*right] as const;
    for(const [k,[body,paint,start,right,speed]] of traffic[i].entries()){
      const node=stage.vehicle(body,paint),rider=body==="bike"?person("city-motoboy",31+k):undefined;
      if(rider){rider.pose="seat";rider.motorcycleClip="motorcycle";rider.forced=true;}
      moving.push(time=>{
        const [x,z]=at(start+speed*time,right),turn=ahead+(speed<0?Math.PI:0);
        place(node,x,z,turn);if(rider)place(rider.root,x,z,turn,.026);
      });
    }
    for(const [k,id] of people.entries()){
      const p=person(id,41+k),back=k%2===0,start=4+k*7,right=i===4?6.3+k%2:(k%3?1:-1)*(8+k%2);p.pose=k%4===3?"idle":"walk";
      moving.push(time=>{const [x,z]=at(start+(p.pose==="idle"?0:(back?-1.3:1.3)*time),right);place(p.root,x,z,ahead+(back?Math.PI:0));});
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
      const street=cut%streets.length;
      if(fresh){
        line=arriving?[from.x,from.z,kerb.x,kerb.z]:streets[street];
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
