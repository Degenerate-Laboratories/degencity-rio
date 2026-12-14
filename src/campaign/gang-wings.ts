// The compound's wings on the Tabajaras (docs/GANG-ROUTE.md §3), S2: the party laje with the paredão, the rehearsal
// roof, Bar do Jurandir, the stash and armory house and the lookout. Procedural VenueKit sets in each wing's frame
// (gang-places.ts), local +x east along the set, +z south. A roof's `y` is its walking surface: the house under it
// runs down into the slope, and the roof meets the beco flush on its uphill edge, so each wing is walked onto from it.
import * as T from "three/webgpu";
import {CastPerson,sitLift} from "../client/cast-person";
import {VenueKit,random,type VenueBatches} from "../world/venue-kit";
import {black,brick,chair,lift,mortar,roofTank,solid,table,white,type GangSet} from "./gang-compound";
import {terrace} from "./tabajaras-surfaces";
import {frameMark,gangCompound,jurandirFrame,lookoutFrame,partyFrame,rehearsalFrame,stashFrame,wingApproaches,type Frame} from "./gang-places";
import type {CampaignContext} from "./types";

/** A bare-brick house under a roof slab at local y 0, `depth` metres down into the slope, mortar bands every storey,
 *  barred windows on the faces that look downhill (south and west). Visual only: its walls are the drop off the roof. */
function houseUnder(k:VenueKit,w:number,d:number,depth:number,seed:number,windows:("s"|"w"|"e")[]=["s","w"]){
  const rnd=random(seed);
  k.box(brick,0,-depth/2-.05,0,w,depth-.1,d);
  for(let y=-3;y>-depth;y-=3)k.box(mortar,0,y,0,w+.1,.12,d+.1);
  k.box(0x9b9790,0,-.06,0,w+.25,.12,d+.25);
  for(let y=-1.6;y>-depth+.8;y-=3)for(const face of windows){
    const along=face==="s"?w:d;
    for(let a=-along/2+1.6;a<along/2-1;a+=2.8+rnd()*.8){
      if(rnd()<.25)continue;
      const [x,z,ww,dd]=face==="s"?[a,d/2+.03,1.1,.04]:face==="w"?[-w/2-.03,a,.04,1.1]:[w/2+.03,a,.04,1.1];
      k.box(0x23282d,x,y,z,ww,1.1,dd,"glass");
      if(rnd()<.4)k.box(0xe9ecec,x,y+.75,z+(face==="s"?.18:0),face==="s"?.7:.3,.4,face==="s"?.3:.7,"paint");
    }
  }
}
/** A canvas painted by hand: a giant yellow-and-black wasp over the crew's name, on raw cotton (the paredão banner). */
function waspCanvas(){
  const cv=document.createElement("canvas");cv.width=1024;cv.height=384;
  const g=cv.getContext("2d")!,rnd=random(1452);
  g.fillStyle="#efe6cf";g.fillRect(0,0,1024,384);
  for(let i=0;i<900;i++){g.fillStyle=`rgba(120,100,70,${rnd()*.06})`;g.fillRect(rnd()*1024,rnd()*384,2+rnd()*6,1);}
  g.save();g.translate(520,170);g.rotate(-.12);
  // Wings, abdomen bands, thorax, head and sting, in thick brush strokes.
  g.fillStyle="rgba(150,200,215,.75)";g.strokeStyle="#151515";g.lineWidth=7;
  for(const s of [-1,1]){g.beginPath();g.ellipse(-30,-70*s,150,52,s*.35,0,Math.PI*2);g.fill();g.stroke();}
  for(let i=0;i<5;i++){g.fillStyle=i%2?"#151515":"#f2c312";g.beginPath();g.ellipse(-120-i*42,0,58-i*6,70-i*9,0,0,Math.PI*2);g.fill();}
  g.lineWidth=8;g.beginPath();g.ellipse(-200,0,150,70,0,0,Math.PI*2);g.stroke();
  g.fillStyle="#151515";g.beginPath();g.ellipse(25,0,62,52,0,0,Math.PI*2);g.fill();
  g.fillStyle="#f2c312";g.beginPath();g.ellipse(110,0,44,40,0,0,Math.PI*2);g.fill();g.stroke();
  g.fillStyle="#7a0f0f";g.beginPath();g.ellipse(128,-14,14,18,.3,0,Math.PI*2);g.fill();
  g.beginPath();g.moveTo(-345,0);g.lineTo(-395,-10);g.lineTo(-345,14);g.fillStyle="#151515";g.fill();
  g.lineWidth=6;for(const s of [-1,1])for(let i=0;i<3;i++){g.beginPath();g.moveTo(10+i*20,40*s);g.lineTo(-10+i*35,95*s);g.lineTo(-40+i*45,130*s);g.stroke();}
  g.beginPath();g.moveTo(140,-30);g.quadraticCurveTo(190,-110,230,-100);g.stroke();g.beginPath();g.moveTo(145,-20);g.quadraticCurveTo(210,-60,250,-40);g.stroke();
  g.restore();
  g.font="900 74px Impact, 'Arial Black', sans-serif";g.textAlign="center";g.fillStyle="#151515";
  g.fillText("OS MARIMBONDOS",512,360);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;return map;
}
/** The ramp from the beco onto a wing (gang-places.ts wingApproaches): a walkable slope from the ground at `a` to the
 *  floor at `b`, drawn as cast concrete steps on a block under it. */
function approach(k:VenueKit,c:CampaignContext,f:Frame,base:number,wing:keyof typeof wingApproaches){
  const spec=wingApproaches[wing];if(!spec)return;
  const {a:[ax,az],b:[bx,bz],half}=spec,len=Math.hypot(bx-ax,bz-az),foot=lift(c,f,base)(ax,az);
  const along=(lx:number,lz:number)=>Math.max(0,Math.min(1,((lx-ax)*(bx-ax)+(lz-az)*(bz-az))/(len*len)));
  const alongX=Math.abs(bx-ax)>Math.abs(bz-az),cx=(ax+bx)/2,cz=(az+bz)/2;
  k.floor(cx,cz,alongX?len:half*2,alongX?half*2:len,(lx,lz)=>foot*(1-along(lx,lz)));
  const steps=Math.max(2,Math.round(len/.35));
  for(let i=0;i<steps;i++){
    const t=(i+.5)/steps,x=ax+(bx-ax)*t,z=az+(bz-az)*t,y=foot*(1-t);
    k.box(0xa9a59c,x,y-.6,z,alongX?len/steps+.02:half*2,1.2,alongX?half*2:len/steps+.02);
  }
}
function people(c:CampaignContext,f:Frame,list:readonly (readonly [string,number,number,number,import("../client/cast-person").Pose,number?])[],seed:number){
  return list.map(([id,x,z,yaw,pose,y],i)=>{
    const p=new CastPerson(id,"campaign",c.scene,seed+i),at=frameMark(f,x,z,"");
    p.root.position.set(at.x,(y??c.ground(at.x,at.z))+(pose==="seat"?.19+sitLift:0),at.z);
    p.root.rotation.y=f.yaw+yaw;p.pose=pose;
    return p;
  });
}

/** The party laje: the highest roof on the face's east edge. The paredão stands on the east edge, facing back across
 *  the roof (the golden-hour sun comes from the west, over the shoulder): three rows of black cabinets, horn tweeters,
 *  a truss of moving heads and the wasp canvas across it. The north edge is open to the beco. */
export function buildParty(c:CampaignContext,batches:VenueBatches):GangSet{
  const {w,d,y:base}=gangCompound.party,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[];
  houseUnder(k,w,d,base-68,9052,["s","w"]);
  k.floor(0,0,w,d,0);
  approach(k,c,partyFrame,base,"party");
  terrace(k,w,d,0,false);
  // A low parapet on three sides; the north side is the way on from the beco.
  for(const [x,z,lw,ld] of [[-hw,0,.2,d],[0,hd,w,.2],[hw,0,.2,d]] as const){k.wall(0xb7ad9f,x,.45,z,lw,.9,ld);solid(c,partyFrame,base,colliders,x,.45,z,lw,.9,ld);}
  for(const x of [-hw+.6,hw-.6])k.box(0xb7ad9f,x,.45,-hd,1.2,.9,.2);
  // Rebar stubs and a water tank where the next storey will go one day.
  for(let i=0;i<6;i++)k.beam(0x7a4a30,[-hw+1+i*.4,0,-hd+.5],[-hw+1+i*.4,1.1,-hd+.5],.012);
  roofTank(k,-hw+1.6,0,hd-1.4,1.14);
  const dressing=k.addLayer(),lastCabinet=k.addLayer(),speakerColliders:(()=>void)[]=[];
  dressing.add(lastCabinet);
  k.layer=dressing;
  const px=hw-1.2;
  // The paredão: cabinets three high along the east edge, fronts to the west.
  for(let row=0;row<3;row++)for(let col=-3;col<=3;col++){
    k.layer=row===2&&col===-2?lastCabinet:dressing;
    const y=.45+row*.82,z=col*.9;
    k.box(0x111113,px,y,z,.85,.8,.86,"paint");
    if(row<2){
      // Steel bezel, surround and dust cap catch the cross-light behind Biel.
      k.part("column","metal",0x858893,px-.436,y,z,.71,.03,.71,0,0,Math.PI/2);
      k.part("column","paint",0x121317,px-.45,y,z,.67,.035,.67,0,0,Math.PI/2);
      k.part("column","metal",0x464854,px-.47,y,z,.57,.016,.57,0,0,Math.PI/2);
      k.part("ball","paint",0x1b1b1d,px-.467,y,z,.14,.22,.22);
      for(const dz of [-.38,.38])k.box(0x626472,px-.428,y-.357,z+dz,.025,.08,.08,"metal");
    }
    else for(const dz of [-.2,.2]){k.box(0x202124,px-.42,y,z+dz,.1,.34,.3,"metal");k.box(0x3a3b3f,px-.47,y,z+dz,.02,.24,.2,"metal");}
  }
  k.layer=dressing;
  // The truss over it, the moving heads on top, the canvas hung under the truss.
  for(const z of [-3.4,3.4])k.beam(0x9aa0a6,[px,0,z],[px,4.6,z],.06);
  k.beam(0x9aa0a6,[px,4.6,-3.4],[px,4.6,3.4],.07);
  for(let i=0;i<5;i++){
    const z=-2.8+i*1.4;
    k.box(0x1a1a1c,px,4.75,z,.32,.18,.32,"metal");k.box(0x2a2a2d,px-.05,5.0,z,.28,.32,.28,"metal");
    k.part("column","light",[0xff3fa0,0x3fd0ff,0xffd23f,0x3fd0ff,0xff3fa0][i],px-.2,5.0,z,.16,.03,.16,0,0,Math.PI/2);
  }
  const banner=k.custom(new T.PlaneGeometry(6.6,2.48),new T.MeshStandardMaterial({map:waspCanvas(),roughness:.92,side:T.DoubleSide}),px-.5,3.45,0);
  banner.rotation.y=-Math.PI/2;
  // The DJ table and the mixer at the paredão's foot, a cable snake across the slab.
  table(k,px-2.6,0,1.8,0x2a2a2a);k.box(0x18181a,px-2.6,.8,1.8,.6,.08,.4,"metal");
  for(let i=0;i<6;i++)k.box(0x3fd0ff,px-2.85+i*.1,.85,1.68,.03,.02,.03,"light");
  k.beam(black,[px-2.6,.02,1.8],[px-.5,.02,.4],.02);
  k.layer=undefined;
  // A few plastic chairs and a cool box where the crew sits out the last light.
  chair(k,-3.8,0,1.6,.8);chair(k,-2.6,0,2.6,-.3,0x2f6fb0);k.box(0xd8322a,-3.2,.22,2,.6,.44,.4,"paint");
  k.box(white,-3.2,.44,2,.63,.08,.43,"paint");
  k.box(0x274d64,-3.2,.38,2,.616,.054,.402,"paint");
  const set=k.finish({x:partyFrame.x,y:base,z:partyFrame.z,yaw:partyFrame.yaw});
  const clearSpeakers=()=>{for(const off of speakerColliders.splice(0))off();};
  dressing.visible=false;
  return {...set,colliders,release:clearSpeakers,variant(name){
    const dressed=!!name;
    if(dressing.visible!==dressed){
      if(dressed)solid(c,partyFrame,base,speakerColliders,px,1.2,0,.85,2.4,6.4);
      else clearSpeakers();
      dressing.visible=dressed;
    }
    lastCabinet.visible=name==="paredao";
  }};
}

/** The rehearsal roof: a bare laje, a blue water tank and a phone on a speaker where the girls rehearse barefoot. Its
 *  east edge meets the beco from stair 535846712. In the day four dancers run the routine (cast by the route). */
export function buildRehearsal(c:CampaignContext,batches:VenueBatches):GangSet{
  const {w,d,y:base}=gangCompound.rehearsal,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[];
  houseUnder(k,w,d,base-51,7311,["s","w"]);
  k.floor(0,0,w,d,0);
  approach(k,c,rehearsalFrame,base,"rehearsal");
  for(const [x,z,lw,ld] of [[-hw,0,.2,d],[0,hd,w,.2]] as const){k.wall(0xc2b8a8,x,.35,z,lw,.7,ld);solid(c,rehearsalFrame,base,colliders,x,.35,z,lw,.7,ld);}
  k.part("column","paint",0x2a62b8,-hw+1.2,.6,-hd+1.2,1.2,1.2,1.2);k.box(0x9a948a,-hw+1.2,-.02,-hd+1.2,1.4,.04,1.4);
  // The phone on the speaker, propped against the tank.
  k.box(0x1b1b1d,-hw+2.4,.3,-hd+1,.5,.6,.4,"paint");k.part("ball","metal",0x3a3b3f,-hw+2.4,.36,-hd+.78,.3,.3,.05);
  k.box(0x0d0d0f,-hw+2.4,.66,-hd+1,.09,.17,.02,"glass");
  // A washing line across the back, a few things on it.
  k.beam(0x333333,[-hw+.3,1.7,-hd+.3],[hw-.4,1.7,-hd+.3],.006);
  for(let i=0;i<6;i++)k.box([0xffffff,0xe06ab0,0x2f6fb0,0xf0c419,0xffffff,0x3b8f3a][i],-hw+1+i*1.2,1.4,-hd+.3,.5,.55,.02,"paint");
  const set=k.finish({x:rehearsalFrame.x,y:base,z:rehearsalFrame.z,yaw:rehearsalFrame.yaw});
  const cast=people(c,rehearsalFrame,[["bikini-copacabana",-1.8,.6,0,"dance",base],["bikini-leme",-.6,1.4,0,"dance",base],
    ["bikini-barra",.6,.6,0,"dance",base],["bikini-ipanema",1.8,1.4,0,"dance",base]] as const,141);
  return {...set,colliders,cast,variant(name){for(const p of cast)p.root.visible=!!name;}};
}

/** Bar do Jurandir: the crew's boteco on the downhill side of the Ladeira. A tiled counter, a sinuca table under a
 *  fluorescent tube, a television on a bracket, a karaoke machine, plastic tables out on the road edge. Its front
 *  (local −z) is open to the road. */
export function buildJurandir(c:CampaignContext,batches:VenueBatches):GangSet{
  const {w,d,y:base}=gangCompound.jurandir,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[],y=lift(c,jurandirFrame,base);
  k.floor(0,.2,w-.4,d-.4,.2);
  k.box(0xb9a98e,0,0,.2,w,.4,d);
  k.box(0xd9d2c2,0,.205,.2,w-.4,.01,d-.4,"paint");
  // Back and side walls, a roof slab with the house above it, the front open between two pillars.
  k.wall(0xe7dcc4,0,1.85,hd,w,3.3,.2);solid(c,jurandirFrame,base,colliders,0,1.85,hd,w,3.3,.2);
  for(const s of [-1,1]){k.wall(0xe7dcc4,s*hw,1.85,.1,.2,3.3,d-.2);solid(c,jurandirFrame,base,colliders,s*hw,1.85,.1,.2,3.3,d-.2);}
  for(const s of [-1,1])k.box(0xe7dcc4,s*(hw-.25),1.85,-hd+.1,.5,3.3,.3);
  k.box(0x9b9790,0,3.55,0,w+.3,.2,d+.3);
  k.box(0xd8c3a0,0,5.2,.6,w,3.1,d-1.2);k.box(0x23282d,-1.6,5.2,-hd+.58,1.1,1.1,.04,"glass");k.box(0x23282d,1.6,5.2,-hd+.58,1.1,1.1,.04,"glass");
  k.box(0x2e8b57,0,3.2,-hd-.05,w-.6,.6,.06,"paint");
  k.label("BAR DO JURANDIR",0,3.2,-hd-.09,w-1,.5,"#1f6b45","#fff4d6");
  // The counter along the back left, tiled blue and white, bottles on a shelf behind.
  k.box(0x2e5fb1,-1.6,.75,1.7,3.6,1.1,.7);k.box(0xf2f0ea,-1.6,1.32,1.7,3.8,.06,.8,"paint");
  k.block(-1.6,1.7,3.8,.8);
  solid(c,jurandirFrame,base,colliders,-1.6,.68,1.7,3.8,1.36,.8);
  for(let i=0;i<14;i++)k.part("column","glass",[0x3b8f3a,0x8a5a2a,0xd8e8e8][i%3],-3.3+i*.24,2.12,hd-.25,.07,.3,.07);
  k.box(0x6f4e37,-1.6,1.95,hd-.25,3.8,.04,.3);
  // The sinuca table, the tube over it, a cue on the wall.
  k.box(0x5a3a22,1.7,.92,-.2,1.3,.14,2.3);k.box(0x1f6b3a,1.7,1.0,-.2,1.1,.02,2.1,"paint");
  k.block(1.7,-.2,1.3,2.3);
  solid(c,jurandirFrame,base,colliders,1.7,.5,-.2,1.3,1,2.3);
  for(const [a,b] of [[-.55,-1],[.55,-1],[.55,1],[-.55,1]])k.box(0x5a3a22,1.7+a,.55,-.2+b,.12,.7,.12);
  k.box(0xf4fbff,1.7,3.1,-.2,.12,.06,1.3,"light");
  k.beam(0xc8a070,[hw-.15,.6,-.9],[hw-.15,2,-.6],.015,"paint");
  // The television on a bracket, the karaoke machine and its microphone in the corner.
  k.box(0x111113,-hw+.5,2.6,-.6,.1,.6,1,"paint");k.box(0x2a4a6a,-hw+.56,2.6,-.6,.01,.52,.9,"glass");
  k.box(0x2b2c30,-hw+.6,.6,-1.6,.6,.8,.5,"metal");k.box(0xd23a8a,-hw+.6,1.05,-1.6,.5,.1,.4,"light");k.beam(0x222222,[-hw+.6,1.1,-1.4],[-hw+.7,1.3,-1.3],.02);
  // Plastic tables out on the road edge.
  for(const [x,z] of [[-2,-hd-1.4],[1.6,-hd-1.6]] as const){const g=y(x,z);table(k,x,g,z,0xf4f4f0);chair(k,x-.7,g,z,Math.PI/2);chair(k,x+.7,g,z,-Math.PI/2,0x2f6fb0);}
  const set=k.finish({x:jurandirFrame.x,y:base,z:jurandirFrame.z,yaw:jurandirFrame.yaw});
  // Seu Jurandir behind his counter; one regular at the sinuca.
  const cast=people(c,jurandirFrame,[["city-busdriver",-1.6,2.3,Math.PI,"idle",base+.2],["local-biscoito",1.7,-1.7,0,"idle",base+.2]] as const,161);
  return {...set,colliders,cast,variant(name){for(const p of cast)p.root.visible=!!name;}};
}

/** The stash and armory house: a narrow two-storey house at the top of stair 535846702. The steel door on the stair
 *  side stands open. Inside, feed sacks with vests and rifles, and a pickup bed's gun mount on the floor. */
export function buildStash(c:CampaignContext,batches:VenueBatches):GangSet{
  const {w,d,y:base}=gangCompound.stash,hw=w/2,hd=d/2,k=new VenueKit(batches),colliders:(()=>void)[]=[];
  // Below the floor the house runs down into the slope.
  k.box(0x9c8f80,0,-3,0,w,6,d);
  k.floor(0,0,w-.4,d-.4,0);
  k.floor(hw-.1,0,.4,1.5,0);
  approach(k,c,stashFrame,base,"stash");
  k.box(0x8a8378,0,-.02,0,w-.4,.04,d-.4);
  // Walls, with the door gap on the east (stair) side between z −0.75 and 0.75.
  const wall=(x:number,z:number,lw:number,ld:number)=>{k.wall(0x9c8f80,x,2.6,z,lw,5.2,ld);solid(c,stashFrame,base,colliders,x,2.6,z,lw,5.2,ld);};
  wall(0,-hd,w,.2);wall(0,hd,w,.2);wall(-hw,0,.2,d);
  wall(hw,-hd/2-.375,.2,hd-.75);wall(hw,hd/2+.375,.2,hd-.75);
  k.box(0x9c8f80,hw,2.1+1.55,0,.2,3.1,1.5);
  k.box(0x8b8378,0,5.3,0,w+.2,.2,d+.2);k.box(0x8b8378,0,2.7,0,w,.12,d);
  for(let fl=0;fl<2;fl++)for(const z of [-1.8,1.8])k.box(0x23282d,-hw-.03,fl*2.6+1.6,z,.04,.8,.9,"glass");
  // The steel door, swung open against the wall outside, and its frame.
  k.box(0x3d4248,hw+.62,1.05,.77,1.1,2.1,.06,"metal");
  for(let b=-.4;b<=.4;b+=.2)k.beam(0x23272b,[hw+.62+b,.05,.81],[hw+.62+b,2.05,.81],.01);
  k.box(0x2c3035,hw,2.12,0,.26,.1,1.6,"metal");
  // Feed sacks, piled, with the vests on top and a rack of rifles behind a tarp.
  const rnd=random(5410);
  for(let i=0;i<9;i++){const x=-hw+.7+(i%3)*.75,z=-hd+.7+Math.floor(i/3)*.65;k.part("rounded","mineral",0xd8c69a,x,.22+(i%2)*.36,z,.7,.38,.5,0,rnd()*.4,0);}
  for(let i=0;i<3;i++)k.box(0x2d3a2a,-hw+.9+i*.6,1.02,-hd+.9,.5,.08,.6);
  k.box(0x2a2a2a,-hw+.25,1.2,.8,.08,1.6,1.6,"metal");
  for(let i=0;i<4;i++)k.beam(0x1d1d1f,[-hw+.35,.5,.3+i*.35],[-hw+.35,1.7,.32+i*.35],.03);
  k.box(0x4a5a3a,-hw+.5,1.1,.8,.06,2,1.8,"paint");
  // The mount for a pickup bed's gun, on the floor: a steel plate, a post and a ring.
  k.box(0x45494e,.6,.03,1.6,1,.06,1,"metal");k.beam(0x45494e,[.6,.05,1.6],[.6,1.1,1.6],.06);
  k.part("column","metal",0x45494e,.6,1.12,1.6,.5,.06,.5);
  const set=k.finish({x:stashFrame.x,y:base,z:stashFrame.z,yaw:stashFrame.yaw});
  return {...set,colliders};
}

/** The lookout: a plank platform on a boulder at the forest edge, a plastic chair, a radio aerial and a walkie on a nail.
 *  A plank ramp climbs to it from the path up from the Casa. */
export function buildLookout(c:CampaignContext,batches:VenueBatches):GangSet{
  const {w,d,y:base}=gangCompound.lookout,k=new VenueKit(batches),colliders:(()=>void)[]=[];
  const rampFoot=frameMark(lookoutFrame,-9.5,0,""),footY=c.ground(rampFoot.x,rampFoot.z)-base;
  k.part("ball","mineral",0x7d7a72,0,-2.2,0,5.2,4.4,4.6);k.part("ball","mineral",0x6e6b63,-1.4,-2.8,1.2,3,2.6,3);
  k.floor(0,0,w,d,0);
  for(let i=0;i<8;i++)k.box(i%2?0x8a6a48:0x7a5c3e,-w/2+.2+i*.4,-.05,0,.38,.1,d,"paint");
  for(const [x,z] of [[-1.4,-1.4],[1.4,-1.4],[1.4,1.4],[-1.4,1.4]])k.beam(0x6a5038,[x,-2.4,z],[x,-.1,z],.07,"paint");
  // Rails on three sides; the west side is the ramp.
  for(const [x,z,lw,ld] of [[1.6,0,.08,d],[0,1.6,w,.08],[0,-1.6,w,.08]] as const){k.wall(0x6a5038,x,.95,z,lw,.08,ld,"paint");k.box(0x6a5038,x,.5,z,lw,.06,ld,"paint");}
  for(const [x,z] of [[1.6,1.6],[1.6,-1.6],[-1.6,1.6],[-1.6,-1.6]])k.beam(0x6a5038,[x,0,z],[x,1,z],.04,"paint");
  // The ramp from the path: planks on two stringers, rising along local −x.
  const len=-1.6-(-9.5),rise=(lx:number)=>footY+(0-footY)*Math.max(0,Math.min(1,(lx+9.5)/len));
  k.floor(-1.6-len/2,0,len,1.1,(lx)=>rise(lx));
  for(let x=-9.4;x<-1.6;x+=.35)k.box(0x8a6a48,x,rise(x)-.04,0,.3,.06,1.1,"paint");
  for(const z of [-.5,.5])k.beam(0x5a4430,[-9.5,footY-.12,z],[-1.6,-.12,z],.05,"paint");
  chair(k,.5,0,-.4,2.4);
  k.beam(0x9aa0a6,[1.3,0,1.3],[1.3,6.5,1.3],.03);k.beam(0x9aa0a6,[1,5.8,1.3],[1.6,5.8,1.3],.012);
  k.box(0x1b1b1d,1.3,1.35,1.22,.06,.2,.04,"paint");
  const set=k.finish({x:lookoutFrame.x,y:base,z:lookoutFrame.z,yaw:lookoutFrame.yaw});
  return {...set,colliders};
}
