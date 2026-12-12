import {turned} from "../client/casa-kit";
import {framedPhoto,photoMount} from "./pool-photo";
import {buildCourtyard} from "./coruja-courtyard";
import * as T from "three/webgpu";
import { VenueKit } from "../world/venue-kit";
import {corujaSite,eastStair,eastWicket,gateBell,parcelHeight,poolLanding,officeLanding,annexLanding,kennelLanding} from "../world/coruja-site";
import { region } from "../world/regional";
import type { Place } from "./types";

export const ridge = corujaSite;
export function mark(x:number,z:number,name:string):Place {
  return {x:ridge.x+x,z:ridge.z+z,name};
}
// Set the threshold from the same road surface on which Léo arrives.
const deckY=region.corujaGrade+.19;
const eastWidth=eastWicket.southZ-eastWicket.northZ;
const eastHingeX=eastWicket.x+.27;
export const compoundGate={x:gateBell[0],z:gateBell[1],name:"Rua Mário de Carvalho · Alto da Coruja gate"};
export const eastGate=mark(eastWicket.x+eastWidth/2,eastStair.landingZ,"Beco da Coruja · east gate");
export const terrace=mark(-1,-14,"Alto da Coruja · terrace");
export const kennel=mark(22.5,10,"Farofa’s kennel");
export const annex=mark(14,-9.5,"Luana’s annex");
export const vault=mark(7,-6,"Tomé’s office safe");
export const dinner=mark(-17,-19,"Aurélio’s table");
export const tableArrival=mark(-18,-18.25,"Aurélio’s table");
export const gen=mark(32,7.5,"East generator");
export const yardCover=[
  {x:-5.2,z:13.8,width:2.4,depth:.86,height:1.18},
  {x:10,z:15.3,width:2.4,depth:.86,height:1.18},
];
export const owlFlag={x:ridge.x+31.1,y:deckY+parcelHeight(32,23)+14.6,z:ridge.z+25.1};

export function makeRidgeSet() {
  const k=new VenueKit();
  const tile=0xb55440,iron=0x435b56;
  const updateWater=buildCourtyard(k);
  // Precast planter bodies and cap pieces. Their top edges give a crouched player cover
  // while leaving both the east wicket route and the police dismount path open.
  for(const {x,z,width,depth,height} of yardCover){
    k.elevation=parcelHeight(x,z);
    k.box(0x827970,x,.07,z,width-.13,.19,depth-.12);
    k.box(0xa39783,x,(height+.16)/2,z,width-.045,height-.16,depth-.045);
    k.box(0xc2ac92,x,height-.045,z,width,.09,depth);
    k.box(0x5b5845,x,height+.002,z,width-.24,.012,depth-.24,"paint");
  }
  k.elevation=officeLanding;
  k.wall(0x87664e,5.6,.76,-4.3,1.74,.054,.82,"paint");
  for(const x of [4.84,6.36])for(const z of [-4.60,-4.0])
    k.box(0x644c3d,x,.37,z,.065,.74,.065,"paint");
  k.box(0x765440,5.6,.66,-4.3,1.59,.145,.62,"paint");
  k.box(0xb69d72,5.6,.66,-3.97,.14,.024,.04,"metal");
  k.box(0x385044,5.8,.822,-4.3,.42,.067,.32,"paint");
  k.wall(0x455854,7.7,.75,-7,1.4,1.5,1.35,"metal");
  k.box(0x334540,7.7,.77,-6.30,1.19,1.25,.06,"metal");
  k.part("column","metal",0xc6b8a2,7.54,.81,-6.25,.18,.07,.18,Math.PI/2);
  k.box(0xb9afa2,7.98,.74,-6.235,.043,.27,.069,"metal");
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
  // Wall-face anchors in site metres, with the bracket turned out toward the walk.
  const lamps=[
    [-34,2.47,28.35,0,0xffe0ae],[35.78,parcelHeight(36,9)+1.76,9,-Math.PI/2,0xffcc93],
    [-35.76,parcelHeight(-36,12)+1.84,12,Math.PI/2,0xffd7a0],[-20.1,2.60,22.05,Math.PI,0xffc783],
    [29,kennelLanding+1.09,14.05,0,0xfeba7a],[6,officeLanding+2.76,-8.42,0,0xffe9ab],
    [15,annexLanding+2.75,-16.87,0,0xffd998],[photoMount.x,poolLanding+photoMount.top+1.0,-26.38,0,0xffdfaa],
  ];
  k.elevation=poolLanding;
  k.box(0x674a38,photoMount.x,photoMount.top+.39,-26.364,.28,.055,.034,"paint");
  k.elevation=0;
  for(const [x,y,z,yaw,hue] of lamps){
    const lamp=turned(k,x,z,yaw);
    lamp.box(iron,x,y,z+.025,.16,.14,.056,"metal");
    lamp.box(iron,x,y+.018,z+.11,.07,.045,.15,"metal");
    lamp.box(iron,x,y,z+.21,.46,.095,.12,"metal");
    lamp.box(hue,x,y-.055,z+.21,.398,.02,.098,"light");
  }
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
  k.label("T. CORUJA",7.0,1.60,1.435,.91,.25);
  k.elevation=poolLanding;
  // A small dining setting occupies the northwest corner beyond the pool mitre.
  const x=-18.45,z=-23.78;
  k.wall(0x916d4f,x,.753,z,1.46,.055,.79,"paint");
  for(const dx of [-.61,.61])for(const dz of [-.28,.28])
    k.box(0x70513c,x+dx,.36,z+dz,.064,.72,.064,"paint");
  k.box(0x78583e,x,.666,z,1.30,.12,.58,"paint");
  const chair=x-.02,back=z-.68;
  for(const dx of [-.18,.18])for(const dz of [-.18,.18])
    k.box(iron,chair+dx,dz<0?.43:.215,back+dz,.039,dz<0?.86:.43,.039,"metal");
  k.wall(0xa47d54,chair,.445,back,.43,.043,.43,"paint");
  for(const h of [.66,.80])k.box(0xa47d54,chair,h,back-.18,.42,.084,.044,"paint");
  k.part("column","glass",0x476b3b,x+.34,.89,z,.087,.22,.087);
  k.part("column","glass",0x476b3b,x+.34,1.044,z,.039,.09,.039);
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
  const {x:stairX,streetZ,headZ:topZ,width,landingNorthZ:bottomZ,landingSouthZ,apronZ}=eastStair;
  // A small concrete reveal at the tile edge keeps the two surfaces distinct.
  const startY=kennelLanding+.025;
  const streetHeight=(x:number,z:number)=>region.groundHeight(ridge.x+x,ridge.z+z)-deckY;
  const streetY=streetHeight(stairX,streetZ);
  const concrete=new T.MeshStandardMaterial({color:0xb4aa97,roughness:.94});
  function pavement(name:string,left:number,right:number,near:number,far:number,height:(x:number,z:number)=>number){
    const w=right-left,d=far-near,cx=(left+right)/2,cz=(near+far)/2;
    const depth=2.2,geometry=new T.BoxGeometry(w,depth,d,10,1,9);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+cx,z=p.getZ(i)+cz;
      p.setXYZ(i,x,p.getY(i)-depth/2+height(x,z),z);
    }
    geometry.computeVertexNormals();
    k.custom(geometry,concrete).name=name;
    k.floor(cx,cz,w,d,height);
  }
  const leftEdge=eastWicket.x-.20,railX=stairX+width/2;
  const apronStart=[streetHeight(leftEdge,apronZ),streetHeight(railX,apronZ)];
  pavement("East wicket south approach",leftEdge,railX,landingSouthZ,apronZ,(x,z)=>{
    const side=(x-leftEdge)/(railX-leftEdge),t=(z-landingSouthZ)/(apronZ-landingSouthZ);
    const approach=apronStart[0]+(apronStart[1]-apronStart[0])*side;
    return startY+(approach-startY)*t;
  });
  // Overlap the courtyard paving under the gate and support both edges of
  // the stoop down to the bank. The surface and foot collision share a level.
  pavement("East wicket landing",leftEdge,railX,bottomZ-.28,landingSouthZ,()=>startY);
  const returnZ=topZ-.82,stairLeft=stairX-width/2;
  const kerb=[streetHeight(stairLeft,returnZ),streetHeight(railX,returnZ)];
  pavement("East stair street threshold",stairLeft,railX,returnZ,topZ,(x,z)=>{
    const across=(x-stairLeft)/width,t=(z-returnZ)/(topZ-returnZ);
    const edge=kerb[0]+(kerb[1]-kerb[0])*across;
    return edge+(streetY-edge)*t+.012*(1-t);
  });
  const count=Math.ceil(Math.abs(streetY-startY)/.17),run=(bottomZ-topZ)/count;
  for(let i=0;i<count;i++){
    const y=startY+(streetY-startY)*(i+1)/count;
    const z=bottomZ-(i+.5)*run;
    k.box(0xb4aa97,stairX,y-1.1,z,width,2.2,run+.001);
    k.floor(stairX,z,width,run+.001,y);
  }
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
    const ranked=lamps.map(([lx,y,lz,yaw,hue])=>({lx:lx+.21*Math.sin(yaw),y,lz:lz+.21*Math.cos(yaw),hue,d:(x-lx)**2+(z-lz)**2})).sort((a,b)=>a.d-b.d);
    lights.forEach((light,i)=>{const p=ranked[i];light.position.set(p.lx,p.y-.09,p.lz);light.color.setHex(p.hue);light.intensity=p.hue===0xffdfaa?4:52;light.visible=true;});
  }
  function leaf(name:string,x:number,z:number,w:number,h:number,color:number){
    const p=new T.Group();p.name=name;p.position.set(x,parcelHeight(x,z),z);set.group.add(p);
    const leaf=new T.Mesh(new T.BoxGeometry(w,h,.13),new T.MeshStandardMaterial({color,roughness:.65}));
    leaf.position.set(w/2,h/2,0);leaf.castShadow=true;p.add(leaf);return p;
  }
  const front=leaf("Portão",-34,28,9,2.75,0x586762);
  const east=leaf("Wicket",eastHingeX,eastWicket.northZ,eastWidth,1.78,0x735540);
  east.position.y=startY;
  const guest=leaf("Annex door",12.95,-11.58,2.1,2.5,0x6e4935);
  const latch=leaf("Kennel gate",21,8,4,1.28,0x4b625d);
  const states={front:false,east:false,guest:false,latch:false};
  function openDoors(frontOpen:boolean,eastOpen:boolean,guestOpen:boolean,latchOpen:boolean,frontDown=false){
    Object.assign(states,{front:frontOpen||frontDown,east:eastOpen,guest:guestOpen,latch:latchOpen});
    // The front gate slides along the wall. Hinged leaves park beside the opening. The police tank lays it flat in the yard.
    front.position.x=frontOpen&&!frontDown?-24.8:-34;front.rotation.x=frontDown?-1.47:0;
    east.rotation.y=eastOpen?Math.PI/2:-Math.PI/2;
    guest.rotation.y=guestOpen?Math.PI/2:0;
    latch.rotation.y=latchOpen?Math.PI:-Math.PI/2;
  }
  openDoors(false,false,false,false);
  function blocks(x:number,z:number,r:number,y?:number){
    if(set.blocks(x,z,r))return true;
    const lx=x-ridge.x,lz=z-ridge.z;
    const planter=yardCover.some(p=>Math.abs(lx-p.x)<p.width/2+r&&Math.abs(lz-p.z)<p.depth/2+r&&
      (y===undefined||y<=deckY+parcelHeight(p.x,p.z)+p.height));
    return planter||(!states.front&&Math.abs(lx+29.5)<=4.5+r&&Math.abs(lz-28)<r+.08)
      ||(Math.abs(lx-eastHingeX)<r+.08&&Math.abs(lz-(states.east?eastWicket.northZ-eastWidth/2:eastStair.landingZ))<=eastWidth/2+r)
      ||(states.guest ? Math.abs(lx-12.95)<r+.08&&Math.abs(lz+12.63)<=1.05+r : Math.abs(lx-14)<=1.05+r&&Math.abs(lz+11.58)<r+.08)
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
