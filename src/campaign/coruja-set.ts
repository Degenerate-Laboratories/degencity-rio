import * as T from "three/webgpu";
import { VenueKit } from "../world/venue-kit";
import { clearings } from "../world/geography";
import { region } from "../world/regional";
import type { Place } from "./types";

export const ridge = { x:-1830, z:3335 };
export function mark(x:number,z:number,name:string):Place {
  return {x:ridge.x+x,z:ridge.z+z,name};
}
// The Mirante road tip is 335.82 m with the baked street deck. Level the courtyard
// to the arrival, before the regional terrain or any tree tile is built.
const deckY=335.82;
if(!region.pads.some(p=>p.x===ridge.x && p.z===ridge.z)){
  region.pads.push({...ridge,y:deckY,r:46});
  clearings.push({...ridge,r:52},{x:ridge.x+56,z:ridge.z+7,r:12});
  // Two canopy crowns on the surveyed ray from the front-door landing to the banner.
  clearings.push({x:-1625,z:3387,r:2},{x:-1632,z:3388,r:2});
}
export const compoundGate=mark(-30,30.2,"Alto da Coruja · gate bell");
export const eastGate=mark(38,6,"Beco da Coruja · east gate");
export const terrace=mark(-1,-14,"Alto da Coruja · terrace");
export const kennel=mark(22.5,10,"Farofa’s kennel");
export const annex=mark(14,-9.5,"Luana’s annex");
export const vault=mark(7,-6,"Tomé’s office safe");
export const dinner=mark(-17,-19,"Aurélio’s table");
export const gen=mark(32,7.5,"East generator");
export const owlFlag={x:ridge.x+31.1,y:deckY+14.6,z:ridge.z+25.1};

export function makeRidgeSet() {
  const k=new VenueKit();
  const lime=0xe8e2cc,tile=0xb55440,trim=0x70867a,iron=0x435b56;
  k.box(0x8c8472,0,-1.82,0,72.2,3.6,56.2); k.floor(0,0,72.2,56.2,-.02);
  k.box(0xc8bbaa,0,-.035,0,72,.04,56);
  function wall(x:number,z:number,w:number,d:number,h=3.1,col=lime){
    k.wall(col,x,h/2,z,w,h,d); k.box(trim,x,h+.07,z,w+.12,.14,d+.12);
  }
  wall(0,-28,72,.42); wall(-36,0,.42,56);
  wall(-35,28,2,.42); wall(5.5,28,61,.42);
  wall(36,-12,.42,32); wall(36,18,.42,20);
  for(const x of [-36,-24,-12,0,12,24,36]) for(const z of [-28,28]){
    if(z===28&&x===-24)continue;
    k.box(trim,x,1.62,z,.52,3.24,.52);
  }
  function room(x:number,z:number,w:number,d:number,door:number,opening:number,height:number){
    wall(x,z-d/2,w,.25,height);wall(x-w/2,z,.25,d,height);wall(x+w/2,z,.25,d,height);
    const a=x-w/2,b=x+w/2,left=door-opening/2,right=door+opening/2;
    wall((a+left)/2,z+d/2,left-a,.25,height);wall((b+right)/2,z+d/2,b-right,.25,height);
    k.box(lime,door,height-.30,z+d/2,opening,.60,.26);
    k.box(tile,x,height+.2,z,w+.55,.24,d+.55);
    k.box(0xdad5be,x,.005,z,w-.2,.045,d-.2); k.floor(x,z,w-.2,d-.2,.029);
  }
  room(-2,-2,22,14,-4,3.4,3.8);
  wall(-2,-5,.22,7.8,2.9,0xbdb196);
  k.wall(0x795741,-9,.45,-5,3,.9,1);
  k.wall(0x87664e,5.6,.41,-4.3,2.8,.82,1.2);
  k.box(0x385044,5.8,.88,-4.3,.57,.10,.42);
  k.wall(0x455854,7.7,.75,-7,1.4,1.5,1.35,"metal");
  k.box(0xc9c0a5,7.7,.77,-6.30,.63,.37,.04);
  room(14,-14,8,6,14,2.1,3.15);
  k.wall(0xe7d7b8,11.3,.36,-15.7,1.5,.72,2.1);
  k.wall(0x704938,16.5,.44,-16,1.4,.88,.62);
  k.part("column","glass",0x4b643d,16.5,1.10,-16,.11,.42,.11);
  k.part("column","metal",0xd9b944,16.5,1.35,-16,.05,.12,.05);
  // Gatehouse and lookout tower have distinct silhouettes from Léo's balcony.
  room(-26,19,6,5,-26,2,2.8);
  // The east shoulder faces Léo's landing. The northwest corner disappears behind the ridge.
  const tx=32,tz=23;
  for(const x of [tx-1.55,tx+1.55])for(const z of [tz-1.55,tz+1.55])k.wall(lime,x,4.6,z,.53,9.2,.53);
  k.box(trim,tx,9.2,tz,4.6,.36,4.6);
  for(const z of [tz-1.95,tz+1.95])k.box(lime,tx,9.95,z,4.2,1.25,.25);
  for(const x of [tx-1.95,tx+1.95])k.box(lime,x,9.95,tz,.25,1.25,3.8);
  for(const x of [tx-1.9,tx+1.9])for(const z of [tz-1.9,tz+1.9])k.box(lime,x,11,z,.25,2.9,.25);
  k.box(tile,tx,12.55,tz,5,.34,5);
  // The banner faces the slope beneath the balcony. Its owl is on both faces.
  k.part("column","metal",iron,tx-.9,12.9,tz,.13,5.7,.13);
  const flag=new T.Group();
  const panel=new T.Mesh(new T.BoxGeometry(.07,2.3,4.2),new T.MeshStandardMaterial({color:0x362740}));
  flag.add(panel);
  const gold=new T.MeshStandardMaterial({color:0xffcd4f}),ink=new T.MeshStandardMaterial({color:0x322b34});
  const disc=new T.SphereGeometry(1,10,6);
  for(const sx of [-1,1])for(const sz of [-.67,.67]){
    const eye=new T.Mesh(disc,gold);eye.scale.set(.085,.46,.50);eye.position.set(sx*.04,.12,sz);flag.add(eye);
    const pupil=new T.Mesh(disc,ink);pupil.scale.set(.045,.20,.22);pupil.position.set(sx*.11,.13,sz);flag.add(pupil);
  }
  for(const [x,z,color] of [[-18,14,0x847757],[-6,14,0x43585d],[8,12,0x895349]]){
    k.wall(color,x,.68,z,1.9,.78,4.1,"paint"); k.part("rounded","glass",0x374950,x,1.23,z-.12,1.56,.73,2.18);
    for(const sx of [-1,1]) for(const sz of [-1.3,1.3])k.part("column","paint",0x27292a,x+sx*.91,.39,z+sz,.64,.22,.64,0,0,Math.PI/2);
  }
  // Floodlights over the lane, lanterns along the house and kennel. The nearest pair
  // of real lamps is selected below; the others keep their glass visible from afar.
  const lamps:[[number,number,number],number][]=[
    [[-24,4.1,20.4],0xffc783],[[-9.5,4.6,9],0xffce9b],[[23,3.45,12],0xfeba7a],
    [[-12,4.0,-12],0xffcc86],[[6,3.12,-6.7],0xffe9ab],[[15,2.75,-15.7],0xffd998],
    [[21,4.1,-8],0xffc386],[[-18.4,3.7,-20],0xffad66],
  ];
  for(const [[x,y,z],hue] of lamps){
    k.part("column","metal",iron,x,y*.5,z,.075,y,.075);
    k.box(iron,x,y+.06,z,.6,.13,.42);k.box(hue,x,y-.075,z,.56,.13,.37,"light");
  }
  // Pool lip, water and the helipad at the north edge.
  k.wall(0xe7d3af,-2,.1,-22,24,.2,10);
  k.box(0x53a5a6,-2,.212,-22,23.3,.055,9.29,"glass");
  k.box(0x626e69,27,.01,-12,14,.08,14);
  for(const x of [25.6,28.4])k.box(0xe4cf91,x,.06,-12,.5,.035,4);
  k.box(0xe4cf91,27,.06,-12,3.2,.035,.5);
  k.floor(27,-12,14,14,.06);
  // The run has a permanent opening on the west; its hinged leaf opens once unlatched.
  for(const [x,z,w,d] of [[26,6,10,.1],[26,14,10,.1],[31,10,.1,8],[21,7,.1,2],[21,13,.1,2]]){
    k.block(x,z,w,d);
    for(const y of [.28,.7,1.13])k.box(iron,x,y,z,w,.07,d);
    const n=Math.max(w,d);
    for(let i=0;i<n;i+=.63)k.box(iron,x+(w>d?i-n/2:0),.68,z+(d>w?i-n/2:0),.06,1.34,.06);
  }
  k.box(tile,29,.73,8.3,2.1,.17,1.8);k.box(0xad876e,29,.33,7.5,2,.66,.13);
  k.part("column","metal",0xb6b3ac,24.5,.10,11,.55,.18,.55);
  k.wall(0x526e50,32.5,.7,9,1.65,1.4,.9);
  k.label("ALTO DA CORUJA",-26,2.14,21.63,3.4,.7,"#374b48");
  k.label("CANIL",24,1.28,14.1,1.3,.40);
  k.label("T. CORUJA",6,2.20,-1.72,1.5,.42);
  k.wall(0x805a39,-17,.77,-20.8,3.2,.21,1.35);
  for(const x of [-17.9,-16.1])for(const z of [-22,-19.5]){
    k.wall(0x6d4430,x,.45,z,.64,.17,.7);k.box(0x865942,x,.92,z+(z<-20?-.3:.3),.62,.84,.14);
  }
  k.part("column","glass",0x476b3b,-17,.99,-20.8,.12,.38,.12);
  // A continuous stepped path from the last district lane to the east wicket.
  for(let i=0;i<35;i++){
    const x=36+i*.85,z=6+(i/34)*4,y=region.terrainHeight(ridge.x+x,ridge.z+z)-deckY;
    k.box(i%3===0?0x9c886d:0xb5a588,x,y-.21,z,.92,.42,2.5);
    k.floor(x,z,.92,2.5,y);
    if(i%4===0)k.part("column","metal",iron,x,y+.55,z-1.1,.055,1.1,.055);
  }
  const set=k.finish({...ridge,y:deckY,yaw:0});
  set.group.name="Alto da Coruja";
  flag.position.set(tx-.9,14.6,tz+2.1);flag.name="Bandeira da Coruja";set.group.add(flag);
  const lights=[new T.PointLight(0xffdda6,0,28,1.5),new T.PointLight(0xffcf91,0,27,1.5)];
  for(const light of lights){light.visible=false;set.group.add(light);}
  let lampX=Infinity,lampZ=Infinity;
  function lightYard(x:number,z:number,dark:boolean){
    if(!dark){for(const light of lights)light.visible=false;lampX=Infinity;return;}
    if((x-lampX)**2+(z-lampZ)**2<2.25)return;
    lampX=x;lampZ=z;
    const ranked=lamps.map(([[lx,y,lz],hue])=>({lx,y,lz,hue,d:(x-lx)**2+(z-lz)**2})).sort((a,b)=>a.d-b.d);
    lights.forEach((light,i)=>{const p=ranked[i];light.position.set(p.lx,p.y-.27,p.lz);light.color.setHex(p.hue);light.intensity=52;light.visible=true;});
  }
  function leaf(name:string,x:number,z:number,w:number,h:number,color:number){
    const p=new T.Group();p.name=name;p.position.set(x,0,z);set.group.add(p);
    const leaf=new T.Mesh(new T.BoxGeometry(w,h,.13),new T.MeshStandardMaterial({color,roughness:.65}));
    leaf.position.set(w/2,h/2,0);leaf.castShadow=true;p.add(leaf);return p;
  }
  const front=leaf("Portão",-34,28,9,2.75,0x586762);
  const east=leaf("Wicket",36,4,4,1.78,0x735540);
  const guest=leaf("Annex door",12.95,-11,2.1,2.5,0x6e4935);
  const latch=leaf("Kennel gate",21,8,4,1.28,0x4b625d);
  const states={front:false,east:false,guest:false,latch:false};
  function openDoors(frontOpen:boolean,eastOpen:boolean,guestOpen:boolean,latchOpen:boolean){
    Object.assign(states,{front:frontOpen,east:eastOpen,guest:guestOpen,latch:latchOpen});
    // The front gate slides along the wall. Hinged leaves park beside the opening.
    front.position.x=frontOpen?-24.8:-34;
    east.rotation.y=eastOpen?0:-Math.PI/2;
    guest.rotation.y=guestOpen?Math.PI/2:0;
    latch.rotation.y=latchOpen?Math.PI:-Math.PI/2;
  }
  openDoors(false,false,false,false);
  function blocks(x:number,z:number,r:number){
    if(set.blocks(x,z,r))return true;
    const lx=x-ridge.x,lz=z-ridge.z;
    return (!states.front&&Math.abs(lx+29.5)<=4.5+r&&Math.abs(lz-28)<r+.08)
      ||(states.east ? Math.abs(lz-4)<r+.08&&Math.abs(lx-38)<=2+r : Math.abs(lx-36)<r+.08&&Math.abs(lz-6)<=2+r)
      ||(states.guest ? Math.abs(lx-12.95)<r+.08&&Math.abs(lz+12.05)<=1.05+r : Math.abs(lx-14)<=1.05+r&&Math.abs(lz+11)<r+.08)
      ||(states.latch ? Math.abs(lz-8)<r+.08&&Math.abs(lx-19)<=2+r : Math.abs(lx-21)<r+.08&&Math.abs(lz-10)<=2+r);
  }
  const homes=[
    [-17,31,0xb57952],[-7,33,0xb8a884],[5,33,0x929b83],[18,32,0xb69665],
    [26,37,0x9c644e],[9,43,0x889aab],[20,45,0xa18c69],[-2,43,0xb77d68],
  ].flatMap(([lx,lz,color])=>{
    const x=ridge.x+lx,z=ridge.z+lz;
    const road=region.nearbyRoad(x,z,true);
    if(road.s&&road.distance<road.s.road.width*.5+5.4)return [];
    const y=region.groundHeight(x,z),kit=new VenueKit();
    kit.wall(color,0,.65,0,5.2,3.9,4.7);
    kit.box(0x524640,0,2.68,0,5.75,.18,5.1,"metal");
    kit.box(0x382a20,.96,.86,2.37,.78,1.76,.09,"paint");
    kit.box(0x35444a,-1,.99,2.37,1.06,.64,.1,"glass");
    kit.box(0x5b5044,-1,.65,2.43,1.19,.09,.28);
    kit.box(0x2b3333,1.62,3.03,-1.16,.94,.68,.94,"paint");
    const home=kit.finish({x,y,z,yaw:0});set.group.add(home.group);
    home.group.position.sub(set.group.position);return [home];
  });
  return {...set,blocks:(x:number,z:number,r:number)=>blocks(x,z,r)||homes.some(home=>home.blocks(x,z,r)),openDoors,deckY,lightYard,dispose(){
    for(const holder of [front,east,guest,latch])holder.traverse(obj=>{
      if(obj instanceof T.Mesh){obj.geometry.dispose();(obj.material as T.Material).dispose();}
    });
    panel.geometry.dispose();(panel.material as T.Material).dispose();disc.dispose();gold.dispose();ink.dispose();
    lights.forEach(light=>light.dispose());homes.forEach(home=>home.dispose());set.dispose();
  }};
}
