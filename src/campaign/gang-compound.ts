// Os Marimbondos' compound sets on the Copacabana face of the Tabajaras (docs/GANG-ROUTE.md §3), in the style of
// rival-boteco.ts: procedural VenueKit pieces in each place's own frame (gang-places.ts). S1 builds the boca with
// Lurdinha's birosca, the quadra hub and Casa do Neblina with its pool laje. Every set is code; no survey data changes.
import {CastPerson,sitLift} from "../client/cast-person";
import {VenueKit,random,type VenueBatches} from "../world/venue-kit";
import {poolWater} from "./pool-water";
import {bocaFrame,casaFrame,casaRoof,frameMark,gangCompound,quadraFrame,type Frame} from "./gang-places";
import type {CampaignContext} from "./types";

type Set=ReturnType<VenueKit["finish"]>&{colliders:(()=>void)[];cast?:CastPerson[];variant?(name:string):void;update?(dt:number):void;release?():void};
export const white=0xe9e6dc,brick=0xa4593a,mortar=0x8c7b6a,steel=0x5b6066,yellow=0xf0c419,black=0x18181a;

/** Ground under a set point, relative to the set's own height. */
export function lift(c:CampaignContext,f:Frame,base:number){
  return (x:number,z:number)=>{const p=frameMark(f,x,z,"");return c.ground(p.x,p.z)-base;};
}
export function chair(k:VenueKit,x:number,y:number,z:number,yaw:number,color=0xf2f0ea){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  k.box(color,x,y+.44,z,.46,.04,.44,"paint");
  k.part("box","paint",color,x-s*.21,y+.7,z-c*.21,.46,.5,.04,-.12,yaw,0);
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])k.beam(color,[x+a*.2,y,z+b*.19],[x+a*.21,y+.43,z+b*.2],.018,"paint");
}
export function table(k:VenueKit,x:number,y:number,z:number,color=0xf2f0ea){
  k.part("column","paint",color,x,y+.72,z,.9,.03,.9);
  k.beam(color,[x,y,z],[x,y+.71,z],.04,"paint");
  k.part("column","paint",color,x,y+.02,z,.5,.04,.5);
}
/** Collision for cars and the physics world, for a box in a set's local frame. */
export function solid(c:CampaignContext,f:Frame,base:number,out:(()=>void)[],x:number,y:number,z:number,w:number,h:number,d:number){
  if(!c.staticBox)return;
  // An axis-aligned box in the world: rounded out to the set's turn by its corners.
  const cs=Math.abs(Math.cos(f.yaw)),sn=Math.abs(Math.sin(f.yaw)),p=frameMark(f,x,z,"");
  const remove=c.staticBox({x:p.x,y:base+y,z:p.z},{x:w*cs+d*sn,y:h,z:w*sn+d*cs});
  if(remove)out.push(remove);
}

/** The boca on the Ladeira's first bend: lookouts' chairs, the parasol, the radio on a chest freezer, tyres, the speed
 *  bump and Dona Lurdinha's birosca with its steel shutter. Local +x runs uphill along the road; −z is the west side. */
export function buildBoca(c:CampaignContext,batches:VenueBatches):Set{
  const base=c.ground(bocaFrame.x,bocaFrame.z),y=lift(c,bocaFrame,base),k=new VenueKit(batches),colliders:(()=>void)[]=[];
  // Lurdinha's: a block hole-in-the-wall with the shutter rolled up, a freezer in the door, a hand-painted name.
  const bx=1.75,bz=-8.8,by=y(bx,bz);
  k.wall(0xd9c9a6,bx,by+1.3,bz-1.1,3.6,2.6,.2);
  for(const sx of [-1,1])k.wall(0xd9c9a6,bx+sx*1.7,by+1.3,bz,.2,2.6,2.4);
  k.box(0xd9c9a6,bx-1.25,by+1.3,bz+1.1,1.1,2.6,.2);k.box(0xd9c9a6,bx+1.25,by+1.3,bz+1.1,1.1,2.6,.2);
  k.box(0x6f6a62,bx,by+2.68,bz,3.8,.16,2.8);
  k.box(steel,bx,by+2.42,bz+1.2,1.5,.36,.14,"metal");
  k.box(0x3b6ea5,bx,by-.04,bz,3.4,.08,2.2);
  k.box(0xfafafa,bx,by+.45,bz+.55,1.2,.9,.6,"paint");k.box(0x2e5fb1,bx,by+.92,bz+.55,1.22,.06,.62,"paint");
  for(let i=0;i<3;i++)k.part("column","paint",[0x3b8f3a,0xd34a2a,0x3b8f3a][i],bx-1.1+i*.22,by+.2+0.02,bz-.6,.24,.4,.24);
  k.label("TEM DE TUDO DA LURDINHA",bx,by+2.95,bz+1.25,3.6,.45,"#c8402a","#fff4d6");
  solid(c,bocaFrame,base,colliders,bx,by+1.3,bz-.3,3.6,2.6,2.2);
  // The lookouts' corner below it: two plastic chairs, a parasol, the radio on a chest freezer, a pile of tyres.
  const lx=-2.6,lz=-6.2,ly=y(lx,lz);
  chair(k,lx,ly,lz,.6);chair(k,lx+1.1,ly,lz-.4,-.3,0x2f6fb0);
  k.beam(0xdcdcdc,[lx+.5,ly,lz-.8],[lx+.5,ly+2.2,lz-.8],.025,"paint");
  k.part("ball","paint",0xd8322a,lx+.5,ly+2.2,lz-.8,2.2,.55,2.2);
  k.box(0xf4f4f0,lx-1.2,ly+.42,lz-.9,1.1,.84,.62,"paint");k.box(black,lx-1.2,ly+.94,lz-.9,.34,.2,.14,"paint");
  k.beam(0x9aa0a6,[lx-1.06,ly+1.04,lz-.9],[lx-1.06,ly+1.36,lz-.92],.006);
  for(let i=0;i<4;i++)k.part("column","mineral",0x232323,lx+2.4+(i%2)*.15,ly+.12+i*.24,lz-1.1,.66,.22,.66,0,i*.4,0);
  k.box(0x2a2a2a,lx+2.4,ly+.06,lz-1.1,.66,.02,.66);
  // The quebra-mola: the police line (GANG-ROUTE §3), yellow and black across the whole road.
  const sx=-13.17,sz=1.29,sy=y(sx,sz);
  for(let i=0;i<8;i++)k.part("rounded","paint",i%2?black:yellow,sx,sy+.04,sz-3.15+i*.9,.55,.12,.9);
  const set=k.finish({x:bocaFrame.x,y:base,z:bocaFrame.z,yaw:bocaFrame.yaw});
  // The lookouts: two in the chairs who don't get up for anyone, a third on his feet by the parasol, watching the road.
  const cast=([["local-flanelinha",lx,lz,.6,true],["city-motoboy",lx+1.1,lz-.4,-.3,true],["protester-masked",lx+1.6,lz+1.2,.9,false]] as const).map(([id,x,z,yaw,sits],i)=>{
    const p=new CastPerson(id,"campaign",c.scene,81+i),at=frameMark(bocaFrame,x,z,"");
    p.root.position.set(at.x,c.ground(at.x,at.z)+(sits?.19+sitLift:0),at.z);
    p.root.rotation.y=bocaFrame.yaw+yaw;
    if(sits)p.pose="seat";
    return p;
  });
  return {...set,colliders,cast};
}

/** The quadra: a fenced concrete court cut level into the slope, its long side and gate on the Ladeira (local −z), a
 *  tall retaining wall of house fronts uphill (+z) with the crew's raised step, the north-west end wall (+x) painted
 *  white for the projector, two floodlight poles, last week's bunting and Neide's kiosk, shut. */
export function buildQuadra(c:CampaignContext,batches:VenueBatches):Set{
  const {w,d,y:base}=gangCompound.quadra,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[],rnd=random(5468);
  k.box(0x8f8c86,0,-.25,0,w+1,.5,d+1);
  k.floor(0,0,w+.6,d+.6,0);
  // The lines of a futsal court and two goals.
  const line=(x:number,z:number,lw:number,ld:number)=>k.box(white,x,.012,z,lw,.01,ld,"paint");
  line(0,-hd+.6,w-1.2,.08);line(0,hd-.6,w-1.2,.08);line(-hw+.6,0,.08,d-1.2);line(hw-.6,0,.08,d-1.2);line(0,0,.08,d-1.2);
  for(let a=0;a<24;a++){const t=a/24*Math.PI*2;line(Math.cos(t)*2,Math.sin(t)*2,.12,.12);}
  for(const sx of [-1,1]){
    const gx=sx*(hw-.8);
    k.beam(white,[gx,0,-1.5],[gx,2,-1.5],.04);k.beam(white,[gx,0,1.5],[gx,2,1.5],.04);k.beam(white,[gx,2,-1.5],[gx,2,1.5],.04);
  }
  // Road side: a waist-high wall under chain-link, with the gate onto the Ladeira between x 1.5 and 6.5.
  const gateA=1.5,gateB=6.5;
  for(const [a,b] of [[-hw,gateA],[gateB,hw]]){
    const mx=(a+b)/2,len=b-a;
    k.wall(0xb9b2a4,mx,.5,-hd-.15,len,1,.3);solid(c,quadraFrame,base,colliders,mx,.5,-hd-.15,len,1,.3);
    for(let x=a;x<=b;x+=2.5)k.beam(steel,[x,1,-hd-.15],[x,4,-hd-.15],.03);
    k.box(0x7d858c,mx,2.5,-hd-.15,len,3,.02,"metal");
  }
  for(const x of [gateA,gateB])k.beam(steel,[x,0,-hd-.15],[x,4.2,-hd-.15],.06);
  k.beam(steel,[gateA,4.2,-hd-.15],[gateB,4.2,-hd-.15],.05);
  // Uphill: the retaining wall of house fronts, the crew's raised concrete step along its foot.
  const fronts=[0xd8c3a0,0xb0563c,0xe6d7b8,0x8fa6a0,0xc98d5a,0xa4593a,0xe2c96f];
  for(let x=-hw,i=0;x<hw;i++){
    const width=3+rnd()*2.4,cx=Math.min(hw,x+width)/2+x/2,cw=Math.min(hw,x+width)-x,h=9+rnd()*5,col=fronts[i%fronts.length];
    k.wall(col,cx,h/2,hd+.6,cw,h,1.2);
    for(let fl=1;fl*3<h-1;fl++)for(let wx=-cw/2+.8;wx<cw/2-.5;wx+=1.6)k.box(fl%2?0x2b3036:0x3a4148,cx+wx,fl*3+.2,hd-.02,.8,1.1,.05,"glass");
    x+=cw;
  }
  solid(c,quadraFrame,base,colliders,0,7,hd+.6,w,14,1.2);
  k.box(0xa9a59c,0,.25,hd-.6,w-1,.5,1.2);k.floor(0,hd-.6,w-1,1.2,.5);
  // The end walls: north-west (+x) whitewashed for the projector, south-east (−x) block with fence above.
  k.wall(0xf3f1ea,hw+.2,3,0,.4,6,d+1);solid(c,quadraFrame,base,colliders,hw+.2,3,0,.4,6,d+1);
  k.wall(0xb9b2a4,-hw-.2,1.5,0,.4,3,d+1);solid(c,quadraFrame,base,colliders,-hw-.2,1.5,0,.4,3,d+1);
  for(let z=-hd;z<=hd;z+=2.5)k.beam(steel,[-hw-.2,3,z],[-hw-.2,5,z],.03);
  k.box(0x7d858c,-hw-.2,4,0,.02,2,d,"metal");
  // Two floodlight poles on the uphill side.
  for(const fx of [-8,8]){
    k.beam(0x6e7378,[fx,0,hd-1.4],[fx,10,hd-1.4],.12);
    k.box(0x2c2f33,fx,10.2,hd-1.7,1.4,.5,.4,"metal");k.box(0xfff6d8,fx,10.2,hd-1.92,1.2,.36,.04,"light");
  }
  // Last week's bunting, faded, strung across the court.
  const bunting=[0xd8322a,0x2f6fb0,0xf0c419,0x3b8f3a,0xffffff,0xe06ab0];
  const shut=k.addLayer(),open=k.addLayer();
  k.layer=shut;
  for(const lz of [-4,0,4]){
    k.beam(0x333333,[-hw,5.4,lz],[hw,5.4,lz],.008);
    for(let x=-hw+.4,i=0;x<hw;x+=.55,i++)k.part("blade","paint",bunting[i%bunting.length],x,5.15,lz,.32,.4,.02,0,0,Math.PI);
  }
  k.layer=undefined;
  // Barraca da Neide, inside the gate: a tin kiosk, its flap down. It opens on baile nights (S2).
  const nx=9.5,nz=-5.5;
  k.wall(0x9aa4a8,nx,1.15,nz,2.2,2.3,1.8);solid(c,quadraFrame,base,colliders,nx,1.15,nz,2.2,2.3,1.8);
  k.box(0x6f7a80,nx,2.36,nz,2.5,.12,2.1,"metal");
  // The flap: down and padlocked, or propped up as an awning on baile nights, the counter and bottles behind it.
  // On baile nights the court side opens: the flap up as an awning, a counter, bottles, a bulb.
  k.layer=open;
  k.part("box","metal",0x58646a,nx,2.05,nz+1.35,1.9,.04,1.1,.35,0,0);k.box(0xf2f0ea,nx,1.05,nz+.96,1.9,.06,.3,"paint");
  for(let i=0;i<6;i++)k.part("column","glass",[0x3b8f3a,0x8a5a2a,0xd8e8e8][i%3],nx-.7+i*.28,1.34,nz+.96,.07,.3,.07);
  k.box(0xffe1a0,nx,2.2,nz+.95,1.6,.04,.06,"light");k.label("BARRACA DA NEIDE",nx,2.55,nz+.95,2.1,.32,"#2e5fb1","#fff4d6");
  k.layer=shut;
  k.box(0x58646a,nx,1.2,nz-.92,1.9,1.1,.04,"metal");
  k.layer=undefined;
  k.label("BARRACA DA NEIDE",nx,2.55,nz-.95,2.1,.32,"#2e5fb1","#fff4d6");
  const set=k.finish({x:quadraFrame.x,y:base,z:quadraFrame.z,yaw:quadraFrame.yaw});
  return {...set,colliders,variant(name){open.visible=name==="open";shut.visible=!open.visible;}};
}

/** Casa do Neblina: four storeys of bare brick with a tiled front to the south, a bolted-on glass balcony and a steel
 *  back gate to the beco on the east. The roof is the pool laje: a fibreglass pool under a plastic awning, four blue
 *  tanks on a block plinth, a plastic table, string lights and a half-drum churrasqueira. */
export function buildCasa(c:CampaignContext,batches:VenueBatches):Set{
  const {w,d,y:base}=gangCompound.casa,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[],top=casaRoof;
  // The brick body, storey by storey, with mortar bands where the slabs are.
  for(let fl=0;fl<4;fl++){
    k.wall(brick,0,fl*3.1+1.5,0,w,3,d);
    k.box(mortar,0,fl*3.1+3.05,0,w+.12,.12,d+.12);
  }
  solid(c,casaFrame,base,colliders,0,top/2,0,w,top,d);
  // The tiled front, two windows a storey with grilles, the balcony on the second floor.
  k.box(0xe9eef0,0,top/2,hd+.03,w,top,.05,"paint");
  for(let fl=0;fl<4;fl++)for(const x of [-2.6,2.6]){
    k.box(0x22272c,x,fl*3.1+1.6,hd+.07,1.4,1.3,.04,"glass");
    for(let b=-.6;b<=.6;b+=.2)k.beam(steel,[x+b,fl*3.1+.95,hd+.1],[x+b,fl*3.1+2.25,hd+.1],.01);
  }
  k.box(0x3a3f45,0,6.25,hd+.9,6.2,.12,1.8,"metal");
  k.box(0x9fc8d4,0,6.85,hd+1.78,6.2,1.1,.03,"glass");
  for(const x of [-3,3])k.box(0x9fc8d4,x,6.85,hd+.9,.03,1.1,1.8,"glass");
  // The back wall's windows above the gate, barred like the front's, so the beco side reads as a house.
  for(let fl=1;fl<4;fl++)for(const z of [-2.6,2.6]){
    k.box(0x22272c,hw+.07,fl*3.1+1.6,z,.04,1.3,1.4,"glass");
    for(let b=-.6;b<=.6;b+=.2)k.beam(steel,[hw+.1,fl*3.1+.95,z+b],[hw+.1,fl*3.1+2.25,z+b],.01);
  }
  // The steel back gate on the east wall, onto the beco from the stair.
  k.box(0x3d4248,hw+.06,1.1,1,.08,2.2,1.4,"metal");
  for(let b=-.6;b<=.6;b+=.15)k.beam(0x23272b,[hw+.11,.05,1+b],[hw+.11,2.15,1+b],.012);
  k.box(0x7b7c7c,hw+1,-.05,1,2,.1,2.2);k.floor(hw+1,1,2,2.2,0);
  // The pool laje.
  k.box(0x9b9790,0,top+.05,0,w+.2,.1,d+.2);k.floor(0,0,w,d,top+.1);
  for(const [x,z,lw,ld] of [[0,hd,w,.2],[0,-hd,w,.2],[hw,0,.2,d],[-hw,0,.2,d]])k.wall(0xb7ad9f,x,top+.6,z,lw,1,ld);
  k.box(0xd8e3e6,-1.2,top+.45,2,4.4,.7,2.9,"paint");
  poolWater(k,-1.2,top+.81,2,4,2.5);
  k.box(0xe9ecec,-1.2,top+.84,2,4.4,.02,.2,"paint");
  for(const x of [-3.2,.8])k.beam(0xbfbfbf,[x,top+.1,.4],[x,top+2.7,.4],.03);
  k.part("box","glass",0x6aa3b8,-1.2,top+2.8,1.7,4.6,.03,3.4,.08,0,0);
  // Four blue tanks on a block plinth at the back.
  k.box(0x9a948a,2.6,top+.45,-3.6,4.2,.7,1.4);
  for(let i=0;i<4;i++)k.part("column","paint",0x2a62b8,1.1+i*1.0,top+1.25,-3.6,.95,.9,.95);
  // A plastic table and chairs, the half-drum churrasqueira, string lights from the tank stand to the awning.
  table(k,2.4,top+.1,1.4);
  for(const [x,z,yaw] of [[1.6,1.4,-Math.PI/2],[3.2,1.4,Math.PI/2],[2.4,2.3,Math.PI],[2.4,.5,0]])chair(k,x,top+.1,z,yaw);
  k.part("column","metal",0x2c2c2c,4,top+.85,3.6,.6,.8,.6,0,0,Math.PI/2);
  for(const [x,z] of [[3.75,3.35],[4.25,3.35],[3.75,3.85],[4.25,3.85]])k.beam(0x2c2c2c,[x,top+.1,z],[x,top+.62,z],.015);
  const bulbs:[number,number,number][]=[];
  for(let i=0;i<=10;i++){const t=i/10;bulbs.push([-3.2+t*7.4,top+2.6-Math.sin(t*Math.PI)*.35,.4-t*3.5]);}
  for(let i=1;i<bulbs.length;i++)k.beam(0x222222,bulbs[i-1],bulbs[i],.006);
  for(const [x,yy,z] of bulbs)k.box(0xffe1a0,x,yy-.06,z,.07,.09,.07,"light");
  const set=k.finish({x:casaFrame.x,y:base,z:casaFrame.z,yaw:casaFrame.yaw});
  return {...set,colliders};
}
export type GangSet=Set;
export function disposeSet(set:Set){set.release?.();for(const off of set.colliders.splice(0))off();for(const p of set.cast?.splice(0)??[])p.dispose();set.group.removeFromParent();set.dispose();}
/** The pool laje's floor in world metres. */
export const casaRoofY=()=>gangCompound.casa.y+casaRoof+.1;
