// Os Marimbondos' compound sets on the Copacabana face of the Tabajaras (docs/GANG-ROUTE.md §3), in the style of
// rival-boteco.ts: procedural VenueKit pieces in each place's own frame (gang-places.ts). S1 builds the boca with
// Lurdinha's birosca, the quadra hub and Casa do Neblina with its pool laje. Every set is code; no survey data changes.
import {CastPerson,sitLift} from "../client/cast-person";
import {VenueKit,random,type VenueBatches} from "../world/venue-kit";
import {poolWater} from "./pool-water";
import {clayWall,courtPaint,courtWire,terrace} from "./tabajaras-surfaces";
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
  // Moulded plastic. Rotate the feet and slats about the same hip mark as the actor.
  function rail(a:number,b:number,h:number,w:number,rise:number,d:number){
    k.part("box","paint",color,x+c*a+s*b,y+h,z-s*a+c*b,w,rise,d,0,yaw,0);
  }
  rail(0,0,.44,.47,.045,.45);
  rail(0,-.252,.855,.47,.096,.044);
  for(let i=-2;i<=2;i++)rail(i*.085,-.237,.672,.053,.32,.027);
  for(const a of [-1,1]){
    rail(a*.213,-.237,.65,.04,.41,.055);
    for(const b of [-1,1]){
      const px=c*a*.2+s*b*.185,pz=-s*a*.2+c*b*.185;
      k.beam(color,[x+px*1.15,y,z+pz*1.15],[x+px,y+.43,z+pz],.022,"paint");
    }
  }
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

/** End the court at inhabited fronts. Keep the full step and the crew's standing marks clear. */
function houseFront(k:VenueKit,x:number,w:number,h:number,z:number,i:number){
  const paint=[0x365f63,0x4c5942,0x6f3335,0x3f5571,0x3c504b][i%5],trim=0xccc2ab;
  k.box(0x746253,x,.68,z-.024,w,.36,.055);
  k.box(trim,x,h,z-.09,w+.05,.13,.43);
  if(w<1.4)return;
  const door=x-w*.22;
  k.box(trim,door,1.59,z-.036,1.1,2.18,.09);
  k.box(paint,door,1.53,z-.089,.92,2.06,.04,"paint");
  k.box(0x21272c,door,2.25,z-.117,.69,.39,.027,"glass");
  k.box(0xd7ad6a,door+.31,1.53,z-.134,.12,.046,.04,"metal");
  k.box(0x534b42,x+w/2-.086,h*.5,z-.042,.087,h,.09);
  for(let fl=0;fl*3+2.45<h;fl++){
    const y=fl*3+1.67;
    k.box(trim,x,y+1.17,z-.041,w,.11,.13);
    for(const side of [-1,1]){
      if(!fl&&side<0||w<2.65&&side>0)continue;
      const a=x+side*w*.225,lit=(i*2+fl+side)%5===0;
      k.box(trim,a,y,z-.046,1.19,1.31,.1);
      k.box(lit?0xc18a5b:0x263239,a,y,z-.103,1.04,1.16,.032,"glass");
      k.box(paint,a,y,z-.13,.046,1.19,.032,"paint");
      k.box(trim,a,y-.65,z-.14,1.32,.092,.32);
      if(fl===0||lit)for(const offset of [-.36,-.18,0,.18,.36])k.box(0x4a514e,a+offset,y,z-.157,.026,1.19,.03,"metal");
      if(fl&&(i+fl)%3===0){
        k.part("box","paint",paint,a,y+.72,z-.31,1.47,.06,.65,-.23);
        k.box(paint,a,y+.59,z-.61,1.47,.14,.045,"paint");
      }
    }
    if(fl===1&&i%2===0){
      k.box(trim,x,y-.73,z-.39,w-.22,.15,.88);
      for(let dx=.25;dx<w-.2;dx+=.27)k.box(paint,x-w*.5+dx,y-.23,z-.76,.032,.94,.032,"paint");
      k.box(paint,x,y+.22,z-.76,w-.23,.064,.072,"paint");
      for(const side of [-1,1])k.box(paint,x+side*(w/2-.15),y+.22,z-.4,.061,.064,.74,"paint");
    }
  }
}

/** The quadra: a fenced concrete court cut level into the slope, its long side and gate on the Ladeira (local −z), a
 *  tall retaining wall of house fronts uphill (+z) with the crew's raised step, the north-west end wall (+x) painted
 *  white for the projector, two floodlight poles, last week's bunting and Neide's kiosk, shut. */
export function buildQuadra(c:CampaignContext,batches:VenueBatches):Set{
  const {w,d,y:base}=gangCompound.quadra,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[],rnd=random(5468);
  k.box(0x8f8c86,0,-.25,0,w+1,.5,d+1);
  k.floor(0,0,w+.6,d+.6,0);
  // The lines of a futsal court and two goals.
  courtPaint(k,w,d);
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
    k.box(0x265957,mx,.63,-hd-.15,len,.46,.32,"paint");
    k.box(0xd9b566,mx,.89,-hd-.15,len,.06,.32,"paint");
    k.box(steel,mx,4,-hd-.15,len,.052,.052,"metal");
    k.box(0x877f70,mx,1,-hd-.15,len,.075,.36);
  }
  courtWire(k,[
    [(-hw+gateA)/2,2.5,-hd-.15,hw+gateA,3,0],[(hw+gateB)/2,2.5,-hd-.15,hw-gateB,3,0],
    [-hw-.2,4,0,d,2,Math.PI/2],
  ]);
  for(const x of [gateA,gateB])k.beam(steel,[x,0,-hd-.15],[x,4.2,-hd-.15],.06);
  k.beam(steel,[gateA,4.2,-hd-.15],[gateB,4.2,-hd-.15],.05);
  k.box(0xc5ac75,4,4.22,-hd-.15,4.85,.67,.1,"paint");
  k.label("QUADRA DOS TABAJARAS",4,4.22,-hd-.21,4.76,.57,"#154445","#ffedbc").rotation.y=Math.PI;
  // Uphill: the retaining wall of house fronts, the crew's raised concrete step along its foot.
  const fronts=[0xd8c3a0,0xb0563c,0xe6d7b8,0x8fa6a0,0xc98d5a,0xa4593a,0xe2c96f];
  for(let x=-hw,i=0;x<hw;i++){
    const width=3+rnd()*2.4,cx=Math.min(hw,x+width)/2+x/2,cw=Math.min(hw,x+width)-x,h=9+rnd()*5,col=fronts[i%fronts.length];
    k.wall(col,cx,h/2,hd+.6,cw,h,1.2);
    houseFront(k,cx,cw,h,hd,i);
    x+=cw;
  }
  solid(c,quadraFrame,base,colliders,0,7,hd+.6,w,14,1.2);
  k.box(0xa9a59c,0,.25,hd-.6,w-1,.5,1.2);k.floor(0,hd-.6,w-1,1.2,.5);
  // The end walls: north-west (+x) whitewashed for the projector, south-east (−x) block with fence above.
  k.wall(0xf3f1ea,hw+.2,3,0,.4,6,d+1);solid(c,quadraFrame,base,colliders,hw+.2,3,0,.4,6,d+1);
  k.wall(0xb9b2a4,-hw-.2,1.5,0,.4,3,d+1);solid(c,quadraFrame,base,colliders,-hw-.2,1.5,0,.4,3,d+1);
  for(let z=-hd;z<=hd;z+=2.5)k.beam(steel,[-hw-.2,3,z],[-hw-.2,5,z],.03);
  k.box(steel,-hw-.2,5,0,.055,.055,d,"metal");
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
  k.label("BARRACA DA NEIDE",nx,2.55,nz-.95,2.1,.32,"#2e5fb1","#fff4d6").rotation.y=Math.PI;
  k.layer=shut;
  k.box(0x49616d,nx,1.42,nz+.92,1.96,1.32,.045,"paint");
  for(let i=0;i<10;i++)k.box(0x748690,nx,.9+i*.12,nz+.957,1.91,.035,.038,"metal");
  k.label("NEIDE  •  ESPETINHOS",nx,2.55,nz+.95,2.1,.32,"#1c534e","#fff3bf");
  k.layer=undefined;
  for(const side of [-1,1])k.box(0x375651,nx+side*1.07,1.16,nz,.1,2.32,1.91,"paint");
  k.box(0x365953,nx,.39,nz,2.24,.72,1.88,"paint");
  k.box(0xe6b753,nx,.72,nz,2.25,.07,1.89,"paint");
  const set=k.finish({x:quadraFrame.x,y:base,z:quadraFrame.z,yaw:quadraFrame.yaw});
  return {...set,colliders,variant(name){open.visible=name==="open";shut.visible=!open.visible;}};
}

/** The door faces +x. All fittings stay behind the line where Bruna and Thaís wait. */
function casaEntry(k:VenueKit,x:number,depth:number,height:number){
  clayWall(k,x,height,depth);
  const frame=0xd6bf97,enamel=0x225052;
  // Ground render, cap, vertical ties and a rain pipe against the bare brick.
  k.box(0x966d54,x+.02,.34,0,.04,.68,depth);
  k.box(0x795642,x+.04,.66,0,.043,.061,depth);
  for(const z of [-depth/2+.15,depth/2-.15])k.box(mortar,x+.034,height/2,z,.085,height,.3);
  k.beam(0xa19c8a,[x+.103,0,-2.32],[x+.103,height,-2.32],.065,"paint");
  for(let i=0;i<5;i++)k.box(steel,x+.09,.44+i*2.8,-2.32,.17,.058,.155,"metal");
  // Recessed teal steel leaf, fixed grille, jambs and a letter slot.
  k.box(0x282b28,x+.064,1.12,1,.082,2.24,1.55,"paint");
  k.box(enamel,x+.101,1.09,1,.047,2.12,1.34,"paint");
  for(const side of [-1,1]){
    k.box(frame,x+.09,1.14,1+side*.79,.2,2.28,.16);
    k.box(0x183638,x+.142,1.1,1+side*.65,.045,2.14,.055,"paint");
  }
  for(let i=-5;i<=5;i++)k.box(0x487474,x+.134,1.08,1+i*.113,.023,2.04,.022,"paint");
  k.box(0x15272b,x+.15,1.79,1,.04,.48,1.21,"paint");
  for(let i=-4;i<=4;i++)k.box(0x718883,x+.177,1.79,1+i*.134,.032,.48,.023,"metal");
  for(const y of [.12,1.44,2.09])k.box(0x2f6665,x+.154,y,1,.052,.077,1.31,"paint");
  k.box(0x152824,x+.159,1.24,1,.038,.083,.43);
  k.box(0xc3a268,x+.18,1.28,1,.073,.021,.45,"metal");
  k.box(0xb79b6d,x+.176,1.03,.48,.055,.23,.095,"metal");
  k.box(0xd6bb83,x+.217,1.07,.56,.08,.03,.19,"metal");
  k.box(frame,x+.15,2.3,1,.35,.18,1.8);
  k.box(0x816958,x+.32,2.45,1,.75,.105,2.16);
  k.box(0x513d32,x+.31,2.37,1,.22,.094,.33,"metal");
  k.box(0xffce95,x+.31,2.315,1,.17,.052,.24,"light");
  // Small blue ceramic house number and a surface mounted electricity meter.
  k.box(0xe2d9c6,x+.052,1.83,2.2,.085,.32,.49);
  k.label("58",x+.097,1.83,2.2,.45,.28,"#1d3e59","#f8f3e7").rotation.y=Math.PI/2;
  k.box(0xb9b4a5,x+.09,1.55,-.7,.17,.55,.39,"paint");
  k.box(0x383f3d,x+.177,1.58,-.7,.022,.27,.26,"glass");
  k.part("column","paint",0xe7e0d0,x+.19,1.58,-.7,.17,.035,.17,0,0,Math.PI/2);
  k.beam(0x716960,[x+.09,1.82,-.7],[x+.09,3.25,-.7],.02);
  k.beam(0x242523,[x+.09,3.25,-.7],[x+.09,3.42,-3.95],.011);
  k.box(0x91877a,x+1,-.061,1,2,.122,2.2);k.floor(x+1,1,2,2.2,0);
}

export function roofTank(k:VenueKit,x:number,y:number,z:number,size=1){
  const band=(offset:number,w:number,h:number,color:number)=>
    k.part("column","paint",color,x,y+offset*size,z,w*size,h*size,w*size);
  band(.436,.88,.87,0x2860a0);
  for(const h of [.08,.33,.58,.8])band(h,.927,.044,0x3878b2);
  band(.883,.96,.081,0x183e70);
  band(.942,.74,.052,0x2b5584);
  band(.987,.22,.053,0x183e70);
}

/** Casa do Neblina: four storeys of bare brick with a tiled front to the south, a bolted-on glass balcony and a steel
 *  back gate to the beco on the east. The roof is the pool laje: a fibreglass pool under a plastic awning, four blue
 *  tanks on a block plinth, a plastic table, string lights and a half-drum churrasqueira. */
export function buildCasa(c?:CampaignContext,batches?:VenueBatches):Set{
  const {w,d,y:base}=gangCompound.casa,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[],top=casaRoof;
  // The brick body, storey by storey, with mortar bands where the slabs are.
  for(let fl=0;fl<4;fl++){
    k.wall(brick,0,fl*3.1+1.5,0,w,3,d);
    k.box(mortar,0,fl*3.1+3.05,0,w+.12,.12,d+.12);
  }
  if(c)solid(c,casaFrame,base,colliders,0,top/2,0,w,top,d);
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
  casaEntry(k,hw,d,top);
  // The pool laje.
  k.box(0x9b9790,0,top+.05,0,w+.2,.1,d+.2);k.floor(0,0,w,d,top+.1);
  terrace(k,w,d,top+.1,true);
  for(const [x,z,lw,ld] of [[0,hd,w,.2],[0,-hd,w,.2],[hw,0,.2,d],[-hw,0,.2,d]]){
    k.wall(0xb7ad9f,x,top+.6,z,lw,1,ld);
    k.box(0xe0ceb1,x,top+1.11,z,lw+.07,.076,ld+.07);
    k.box(0x827564,x,top+.18,z,lw+.042,.14,ld+.042);
  }
  k.box(0xd8e3e6,-1.2,top+.45,2,4.4,.7,2.9,"paint");
  poolWater(k,-1.2,top+.81,2,4,2.5);
  for(const z of [.65,3.35])k.box(0xf0e4cf,-1.2,top+.808,z,4.49,.063,.236,"paint");
  for(const x of [-3.3,.9])k.box(0xf0e4cf,x,top+.808,2,.24,.063,2.46,"paint");
  // Brace the cantilever at the tank side, leaving the table sightline open.
  for(const x of [-3.2,.8]){
    k.beam(0xbfbfbf,[x,top+.1,.4],[x,top+2.9,.4],.03);
    k.beam(steel,[x,top+2.17,.4],[x,top+2.81,1.37],.023);
    k.beam(steel,[x,top+2.93,0],[x,top+2.66,3.4],.042);
  }
  k.part("box","glass",0x6aa3b8,-1.2,top+2.8,1.7,4.6,.03,3.4,.08,0,0);
  // Four blue tanks on a block plinth at the back.
  k.box(0x9a948a,2.6,top+.45,-3.6,4.2,.7,1.4);
  for(let i=0;i<4;i++){
    const x=1.1+i;
    roofTank(k,x,top+.8,-3.6);
    k.beam(white,[x,top+.45,-2.86],[x,top+.98,-2.86],.028,"paint");
    k.beam(white,[x,top+.98,-2.86],[x,top+.98,-3.28],.028,"paint");
  }
  k.beam(white,[1.07,top+.45,-2.86],[4.85,top+.45,-2.86],.032,"paint");
  // A plastic table and chairs, the half-drum churrasqueira, string lights from the tank stand to the awning.
  table(k,2.4,top+.1,1.4);
  for(const [x,z,yaw] of [[1.6,1.4,Math.PI/2],[3.2,1.4,-Math.PI/2],[2.4,2.3,Math.PI],[2.4,.5,0]])chair(k,x,top+.1,z,yaw);
  k.part("column","metal",0x2c2c2c,4,top+.85,3.6,.6,.8,.6,0,0,Math.PI/2);
  for(const x of [3.68,4.32])k.part("column","metal",steel,x,top+.85,3.6,.618,.04,.618,0,0,Math.PI/2);
  for(const x of [3.83,4.17])k.box(steel,x,top+.99,3.31,.024,.13,.11,"metal");
  k.box(0x985533,4,top+.99,3.24,.48,.058,.065,"paint");
  k.part("column","metal",0x323638,4.25,top+1.222,3.63,.079,.22,.079);
  for(const [x,z] of [[3.75,3.35],[4.25,3.35],[3.75,3.85],[4.25,3.85]])k.beam(0x2c2c2c,[x,top+.1,z],[x,top+.62,z],.015);
  const bulbs:[number,number,number][]=[];
  for(let i=0;i<=10;i++){const t=i/10;bulbs.push([-3.2+t*7.4,top+2.6-Math.sin(t*Math.PI)*.35,.4-t*3.5]);}
  for(let i=1;i<bulbs.length;i++)k.beam(0x222222,bulbs[i-1],bulbs[i],.006);
  k.beam(steel,[4.2,top+.8,-3.1],[4.2,top+2.62,-3.1],.022);
  for(const [x,yy,z] of bulbs){
    k.box(black,x,yy-.037,z,.049,.072,.049);
    k.part("blade","light",0xffe1a0,x,yy-.11,z,.088,.111,.088);
  }
  const set=k.finish({x:casaFrame.x,y:base,z:casaFrame.z,yaw:casaFrame.yaw});
  set.group.name="Casa do Neblina";
  return {...set,colliders};
}
export type GangSet=Set;
export function disposeSet(set:Set){set.release?.();for(const off of set.colliders.splice(0))off();for(const p of set.cast?.splice(0)??[])p.dispose();set.group.removeFromParent();set.dispose();}
/** The pool laje's floor in world metres. */
export const casaRoofY=()=>gangCompound.casa.y+casaRoof+.1;
