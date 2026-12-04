import {framedPhoto} from "./pool-photo";
import {furnishCorujaHouse} from "./coruja-house";
import {buildCourtyard} from "./coruja-courtyard";
import * as T from "three/webgpu";
import { VenueKit } from "../world/venue-kit";
import {corujaSite,eastStair,gateBell,parcelHeight,poolLanding,officeLanding,annexLanding,kennelLanding} from "../world/coruja-site";
import { region } from "../world/regional";
import type { Place } from "./types";

export const ridge = corujaSite;
export function mark(x:number,z:number,name:string):Place {
  return {x:ridge.x+x,z:ridge.z+z,name};
}
// Set the threshold from the same road surface on which Léo arrives.
const deckY=region.corujaGrade+.19;
export const compoundGate={x:gateBell[0],z:gateBell[1],name:"Rua Mário de Carvalho · Alto da Coruja gate"};
export const eastGate=mark(38,6,"Beco da Coruja · east gate");
export const terrace=mark(-1,-14,"Alto da Coruja · terrace");
export const kennel=mark(22.5,10,"Farofa’s kennel");
export const annex=mark(14,-9.5,"Luana’s annex");
export const vault=mark(7,-6,"Tomé’s office safe");
export const dinner=mark(-17,-19,"Aurélio’s table");
export const tableArrival=mark(-18,-18.25,"Aurélio’s table");
export const gen=mark(32,7.5,"East generator");
export const owlFlag={x:ridge.x+31.1,y:deckY+parcelHeight(32,23)+14.6,z:ridge.z+25.1};

export function makeRidgeSet() {
  const k=new VenueKit();
  const tile=0xb55440,iron=0x435b56;
  const updateWater=buildCourtyard(k);
  k.elevation=poolLanding;
  k.wall(0x795741,-9,.45,-5,3,.9,1);
  k.elevation=officeLanding;
  k.wall(0x87664e,5.6,.41,-4.3,2.8,.82,1.2);
  k.box(0x385044,5.8,.88,-4.3,.57,.10,.42);
  k.wall(0x455854,7.7,.75,-7,1.4,1.5,1.35,"metal");
  k.box(0xc9c0a5,7.7,.77,-6.30,.63,.37,.04);
  k.elevation=annexLanding;
  k.wall(0xe7d7b8,11.3,.36,-15.7,1.5,.72,2.1);
  k.wall(0x704938,16.5,.44,-16,1.4,.88,.62);
  k.part("column","glass",0x4b643d,16.5,1.10,-16,.11,.42,.11);
  k.part("column","metal",0xd9b944,16.5,1.35,-16,.05,.12,.05);
  k.elevation=parcelHeight(32,23);
  const tx=32,tz=23;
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
  // Floodlights over the lane, lanterns along the house and kennel. The nearest pair
  // of real lamps is selected below; the others keep their glass visible from afar.
  const lamps:[[number,number,number],number][]=[
    [[-34.4,4.6,29.4],0xffe0ae],[[35.7,3.6,8.3],0xffcc93],[[-30.9,3.3,11.7],0xffd7a0],
    [[-24,4.1,20.4],0xffc783],[[-9.5,4.6,9],0xffce9b],[[23,3.45,12],0xfeba7a],
    [[-3.35,4.0,-12],0xffcc86],[[6,3.12,-6.7],0xffe9ab],[[15,2.75,-15.7],0xffd998],
    [[21,4.1,-8],0xffc386],[[-18.4,3.7,-20],0xffad66],
  ];
  for(const [[x,y,z],hue] of lamps){
    k.elevation=parcelHeight(x,z);
    k.part("column","metal",iron,x,y*.5,z,.075,y,.075);
    k.box(iron,x,y+.06,z,.6,.13,.42);k.box(hue,x,y-.075,z,.56,.13,.37,"light");
  }
  furnishCorujaHouse(k);
  k.elevation=kennelLanding;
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
  k.elevation=0;
  k.label("ALTO DA CORUJA",-29.5,6.20,28.34,3.8,.53,"#374b48");
  k.elevation=kennelLanding;
  k.label("CANIL",24,1.28,14.1,1.3,.40);
  k.elevation=officeLanding;
  k.label("T. CORUJA",6,2.20,-1.72,1.5,.42);
  k.elevation=poolLanding;
  k.wall(0x805a39,-17,.77,-20.8,3.2,.21,1.35);
  for(const x of [-17.9,-16.1])for(const z of [-22,-19.5]){
    k.wall(0x6d4430,x,.45,z,.64,.17,.7);k.box(0x865942,x,.92,z+(z<-20?-.3:.3),.62,.84,.14);
  }
  k.part("column","glass",0x476b3b,-17,.99,-20.8,.12,.38,.12);
  // A continuous stepped path from the last district lane to the east wicket.
  k.elevation=0;
  // Cross the side lane and meet the edge of Rua Doutor Vitorino. The road
  // is cambered around a bend, so each side of the apron has its own elevation.
  const sillWidth=8.8,sillEnd=39,sillRun=sillEnd-28;
  function streetEdge(x:number){
    const road=region.nearbyRoad(ridge.x+x,ridge.z+sillEnd,true),s=road.s!;
    return region.grade.height(s.road,s.along+road.t*s.length)+.11-deckY;
  }
  const left=streetEdge(-29.5-sillWidth/2),right=streetEdge(-29.5+sillWidth/2);
  function sillHeight(x:number,z:number){
    const across=(x+29.5)/sillWidth+.5;
    return ((1-across)*left+across*right)*(z-28)/sillRun;
  }
  const apron=new T.BoxGeometry(sillWidth,1.7,sillRun,8,1,10);
  const vertices=apron.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i)-29.5,z=vertices.getZ(i)+28+sillRun/2;
    vertices.setXYZ(i,x,vertices.getY(i)-.85+sillHeight(x,z),z);
  }
  apron.computeVertexNormals();
  k.custom(apron,new T.MeshStandardMaterial({color:0x978d7c,roughness:.96}));
  k.floor(-29.5,28+sillRun/2,sillWidth,sillRun,sillHeight);
  const startY=parcelHeight(36,6);
  const {x:stairX,streetZ,landingZ,width}=eastStair;
  // Finish the flight at the near edge of the mapped carriageway. Keep a
  // level turning landing beside the open wicket and a full tread at the kerb.
  const topZ=streetZ+2.45,bottomZ=landingZ-width/2;
  const streetY=region.groundHeight(ridge.x+stairX,ridge.z+streetZ)-deckY;
  function tread(x:number,z:number,w:number,d:number,y:number){
    k.box(0xbba991,x,y-.6,z,w,1.2,d);k.floor(x,z,w,d,y);
  }
  tread((36+stairX+width/2)/2,landingZ,stairX+width/2-36,width,startY);
  const count=Math.ceil(Math.abs(streetY-startY)/.17),run=(bottomZ-topZ)/count;
  for(let i=0;i<count;i++){
    const y=startY+(streetY-startY)*(i+1)/count;
    tread(stairX,bottomZ-(i+.5)*run,width,run+.001,y);
  }
  const railX=stairX+width/2;
  k.beam(iron,[railX,startY+.9,bottomZ],[railX,streetY+.9,topZ],.035);
  for(const f of [0,.5,1]){
    const z=bottomZ+(topZ-bottomZ)*f,y=startY+(streetY-startY)*f;
    k.beam(iron,[railX,y,z],[railX,y+.9,z],.03);
  }
  const set=k.finish({...ridge,y:deckY,yaw:0});
  set.group.name="Alto da Coruja";
  const photo=framedPhoto();
  set.group.add(photo.root);
  flag.position.set(tx-.9,14.6+parcelHeight(tx,tz),tz+2.1);flag.name="Bandeira da Coruja";set.group.add(flag);
  const lights=[new T.PointLight(0xffdda6,0,28,1.5),new T.PointLight(0xffcf91,0,27,1.5)];
  for(const light of lights){light.visible=false;set.group.add(light);}
  let lampX=Infinity,lampZ=Infinity;
  function lightYard(x:number,z:number,dark:boolean){
    if(!dark){for(const light of lights)light.visible=false;lampX=Infinity;return;}
    if((x-lampX)**2+(z-lampZ)**2<2.25)return;
    lampX=x;lampZ=z;
    const ranked=lamps.map(([[lx,y,lz],hue])=>({lx,y,lz,hue,d:(x-lx)**2+(z-lz)**2})).sort((a,b)=>a.d-b.d);
    lights.forEach((light,i)=>{const p=ranked[i];light.position.set(p.lx,p.y+parcelHeight(p.lx,p.lz)-.27,p.lz);light.color.setHex(p.hue);light.intensity=52;light.visible=true;});
  }
  function leaf(name:string,x:number,z:number,w:number,h:number,color:number){
    const p=new T.Group();p.name=name;p.position.set(x,parcelHeight(x,z),z);set.group.add(p);
    const leaf=new T.Mesh(new T.BoxGeometry(w,h,.13),new T.MeshStandardMaterial({color,roughness:.65}));
    leaf.position.set(w/2,h/2,0);leaf.castShadow=true;p.add(leaf);return p;
  }
  const front=leaf("Portão",-34,28,9,2.75,0x586762);
  const east=leaf("Wicket",36,4,4,1.78,0x735540);
  const guest=leaf("Annex door",12.95,-11,2.1,2.5,0x6e4935);
  const latch=leaf("Kennel gate",21,8,4,1.28,0x4b625d);
  const states={front:false,east:false,guest:false,latch:false};
  function openDoors(frontOpen:boolean,eastOpen:boolean,guestOpen:boolean,latchOpen:boolean,frontDown=false){
    Object.assign(states,{front:frontOpen||frontDown,east:eastOpen,guest:guestOpen,latch:latchOpen});
    // The front gate slides along the wall. Hinged leaves park beside the opening. The police tank lays it flat in the yard.
    front.position.x=frontOpen&&!frontDown?-24.8:-34;front.rotation.x=frontDown?-1.47:0;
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
  return {...set,photo,updateWater,blocks,openDoors,deckY,lightYard,dispose(){
    for(const holder of [front,east,guest,latch])holder.traverse(obj=>{
      if(obj instanceof T.Mesh){obj.geometry.dispose();(obj.material as T.Material).dispose();}
    });
    photo.dispose();panel.geometry.dispose();(panel.material as T.Material).dispose();disc.dispose();gold.dispose();ink.dispose();
    lights.forEach(light=>light.dispose());set.dispose();
  }};
}
