// Indoor venues: whole buildings with a ground floor to walk into, authored in code where they stand. Each is a
// VenueKit room (box walls with a doorway, a slab, a ceiling, its furniture) under a plain residential shell, with
// its own collision, floor height, roof and door, so the player, walkers, officers and the helicopter all treat it
// as a building. Fictional places only; real sites only set where and how big.
import * as T from "three/webgpu";
import {VenueKit,venueLamps} from "../world/venue-kit";
import {buildingShell} from "../world/building-frontages";
import {facadeMaterial} from "../world/city-materials";
import {Faces} from "../world/regional-city";
import {region} from "../world/regional";
import {getDistrict,type DistrictId} from "../world/geography";
import {rivalFace} from "../campaign/rival-face";
import {CastPerson,type Pose} from "./cast-person";
import {flags} from "../content/flags";
import {copaWorkrooms} from "./copa-workrooms";
import {lidoSite} from "../world/copa-workplaces";
import {casa} from "./casa";
export {casa,casaProps} from "./casa";

type Spot={x:number;z:number};
type Rect={x:number;z:number;w:number;d:number};
type Guest={id:string;kind:string;x:number;z:number;yaw:number;seed:number;role?:string;speaker?:string;night?:boolean;pose?:Pose};
/**
 * A room in its own frame: footprint `w` × `d` round the origin, roofed, with the doorway in its +z wall at x =
 * `door`, `wide` across; `y` its floor in the world; `shell` the height of the plain storeys over the ground floor;
 * `lights` where the pooled lights hang (x, y, z, colour, power, reach: short of the outer walls, as they cast no shadow);
 * `back` the ones that take their place while the player is past local z (a back corridor); `music` where its soundsystem plays from; `gates`
 * the doorways (x, z, wide) in walls across the room that someone inside going after someone else inside takes;
 * `zone` the detail district whose mapped building it replaces, whose distant massing draws it from afar; `cell` when
 * it replaces one in the regional city instead, drawn while that cell's own buildings are; `level` the ground levelled
 * round it, `r` from its middle, to `y`.
 */
type Light=[number,number,number,number,number,number];
export interface Room{bare?:boolean;name:string;x:number;z:number;yaw:number;y:number;w:number;d:number;door:number;wide:number;shell:number;seed:number;dot:string;gates?:[number,number,number][];zone?:DistrictId;
  cell?:boolean;level?:{r:number;y:number};
  lights:Light[];back?:[number,(Light|null)[]];music?:[number,number];spots:Record<string,[number,number]>;guests:Guest[];build(k:VenueKit,low:(r:Rect)=>void):void;
  /** What moves in it, each frame while its furnishings are drawn. */
  tick?(dt:number,s:Spot):void}

export function glow(color:number,opacity=1){
  return new T.MeshBasicMaterial({color,toneMapped:false,...opacity<1?{transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}:{}});
}
function canvasMap(w:number,h:number,draw:(c:CanvasRenderingContext2D,w:number,h:number)=>void){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;draw(canvas.getContext("2d")!,w,h);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}
/** A lit sign: text on a board, or a neon line with a glow round it. */
export function sign(k:VenueKit,text:string,x:number,y:number,z:number,w:number,h:number,ink:string,back?:string,ry=0){
  const map=canvasMap(640,Math.round(640*h/w),(c,cw,ch)=>{
    if(back){c.fillStyle=back;c.fillRect(0,0,cw,ch);}
    c.font=`800 ${Math.round(ch*.5)}px Inter,Arial,sans-serif`;c.textAlign="center";c.textBaseline="middle";c.fillStyle=ink;
    if(!back){c.shadowColor=ink;c.shadowBlur=ch*.2;c.fillText(text,cw/2,ch*.54,cw*.92);c.fillStyle="#fff2f8";c.shadowBlur=ch*.05;}
    c.fillText(text,cw/2,ch*.54,cw*.92);
  });
  const mesh=k.custom(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,transparent:!back}),x,y,z);mesh.rotation.y=ry;return mesh;
}
export function ring(k:VenueKit,color:number,x:number,z:number,r:number,y=.12){
  const mesh=k.custom(new T.RingGeometry(r*.78,r,40).rotateX(-Math.PI/2),glow(color,.55),x,y,z);
  mesh.receiveShadow=false;mesh.renderOrder=2;return mesh;
}
/** A match on the bar's televisions: a pitch, the two sides and the score. */
function screen(k:VenueKit,x:number,y:number,z:number,w:number,ry:number){
  const map=canvasMap(512,288,(c,cw,ch)=>{
    c.fillStyle="#2f7d3a";c.fillRect(0,0,cw,ch);
    for(let i=0;i<8;i++){c.fillStyle=i%2?"#2a7334":"#33853f";c.fillRect(i*cw/8,0,cw/8,ch);}
    c.strokeStyle="#e8f2e8";c.lineWidth=3;c.strokeRect(20,30,cw-40,ch-50);c.beginPath();c.moveTo(cw/2,30);c.lineTo(cw/2,ch-20);c.stroke();
    c.beginPath();c.arc(cw/2,ch/2+5,34,0,Math.PI*2);c.stroke();c.strokeRect(20,ch/2-40,50,90);c.strokeRect(cw-70,ch/2-40,50,90);
    for(const [px,py,col] of [[180,120,"#e33"],[260,170,"#fff"],[330,110,"#e33"],[300,200,"#fff"]] as const){c.fillStyle=col;c.beginPath();c.arc(px,py,6,0,Math.PI*2);c.fill();}
    c.fillStyle="#111a";c.fillRect(14,8,170,26);c.fillStyle="#fff";c.font="700 18px Inter,Arial,sans-serif";c.fillText("CASA 1 × 0 FORA  62'",22,27);
  });
  k.box(0x15161a,x-Math.sin(ry)*.04,y,z-Math.cos(ry)*.04,ry?.06:w+.12,w*.5625+.12,ry?w+.12:.06,"paint");
  k.custom(new T.PlaneGeometry(w,w*.5625),new T.MeshBasicMaterial({map,toneMapped:false}),x,y,z).rotation.y=ry;
}
/** The menu over the kitchen pass, chalk on a black board; or another list, as the club's. */
function menu(k:VenueKit,x:number,y:number,z:number,title="CARDÁPIO",rows=[["Prato feito","R$ 15"],["Pastel","R$ 8"],["Chope","R$ 9"],["Caipirinha","R$ 18"]]){
  const map=canvasMap(512,200,(c,w,h)=>{
    c.fillStyle="#1c1f1d";c.fillRect(0,0,w,h);c.strokeStyle="#c9a45c";c.lineWidth=6;c.strokeRect(3,3,w-6,h-6);
    c.fillStyle="#f4efe6";c.font="800 30px Inter,Arial,sans-serif";c.textAlign="center";c.fillText(title,w/2,40);
    c.font="500 24px Inter,Arial,sans-serif";
    rows.forEach(([a,b],i)=>{c.textAlign="left";c.fillText(a,40,80+i*30);c.textAlign="right";c.fillText(b,w-40,80+i*30);});
  });
  return k.custom(new T.PlaneGeometry(2.6,1.02),new T.MeshBasicMaterial({map,color:0xd8d8d8}),x,y,z);
}
/** Terracotta and cream tiles, the boteco floor. */
function tiles(w:number,d:number){
  const map=canvasMap(128,128,(c)=>{for(let i=0;i<4;i++){c.fillStyle=(i%2)^(i>>1)?"#b0563a":"#e6dcc8";c.fillRect((i%2)*64,(i>>1)*64,64,64);}
    c.strokeStyle="#8a7a66";c.lineWidth=2;for(const v of [0,64,128]){c.beginPath();c.moveTo(v,0);c.lineTo(v,128);c.moveTo(0,v);c.lineTo(128,v);c.stroke();}});
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/1.2,d/1.2);
  return new T.MeshStandardMaterial({map,roughness:.55});
}
/** A café table for four or two, its chairs round it, and the room it takes on the floor. */
function table(k:VenueKit,low:(r:Rect)=>void,x:number,z:number,top:number,seats:[number,number][]){
  k.part("column","paint",0x2b2b2e,x,.37,z,.08,.74,.08);k.part("column","metal",0x2b2b2e,x,.02,z,.5,.04,.5);
  k.box(top,x,.76,z,.86,.04,.86,"paint");
  for(const [sx,sz] of seats){
    const cx=x+sx*.72,cz=z+sz*.72;
    k.part("rounded","paint",0x8a5a34,cx,.46,cz,.44,.06,.44);
    k.part("rounded","paint",0x8a5a34,cx+sx*.2,.72,cz+sz*.2,sx?.05:.44,.5,sz?.05:.44);
    for(const [lx,lz] of [[-.18,-.18],[.18,-.18],[-.18,.18],[.18,.18]])k.part("column","metal",0x2b2b2e,cx+lx,.22,cz+lz,.03,.44,.03);
  }
  low({x,z,w:1.9,d:1.9});
}

/**
 * Farol do Lido: a beachfront restaurant and bar on the Lido corner of Avenida Atlântica, a plain residential block
 * over it. Glass front and a red-and-white awning on the beach side with tables out under it; inside, a bar down the
 * west wall, tables, two televisions, the kitchen pass and a corridor to the toilets. Placed against the road and
 * footway widths in the browser: the lot between the tower behind and the Atlântica kerb, the front 8 m off the
 * kerb. Local +z faces the beach.
 */
const farol:Room={name:"Farol do Lido",...lidoSite,y:3.8,w:25,d:17,door:0,wide:3.2,shell:27,seed:0x5a3f17,dot:"#ffb34a",gates:[[-3,-5.2,1.6]],
  lights:[[-5,2.9,-.8,0xffc07a,18,7],[4.5,2.9,0,0xfff0d8,19,7.5],[0,1.9,10.6,0xffb066,18,14]],
  spots:{duda:[2.6,-3.1],meal:[-6.9,1.6]},
  guests:[
    {id:"luz",kind:"staff",role:"luz",speaker:"Luz",x:6.6,z:-5.99,yaw:0,seed:19},
    {id:"city-boteco",kind:"staff",x:2.6,z:-4.3,yaw:0,seed:5,role:"duda"},
    {id:"crew-boteco",kind:"staff",role:"farolRunner",speaker:"Gil do Farol",x:-4.85,z:12.42,yaw:-.28,seed:29},
    {id:"city-busdriver",kind:"staff",x:-10.4,z:-.6,yaw:Math.PI/2,seed:10},
    {id:"city-office",kind:"plaza",x:-7.2,z:-3.1,yaw:-Math.PI/2,seed:3},
    {id:"local-arpoador-uncle",kind:"plaza",x:-7.2,z:-1.7,yaw:-Math.PI/2-.3,seed:21},
    {id:"beach-tourist",kind:"plaza",x:6.3,z:.2,yaw:-2.6,seed:9},
    // The corner: people on the pavement off the terrace's west end, talking, more of them after dark.
    {id:"city-student",kind:"plaza",x:-11.6,z:12.9,yaw:-0.79,seed:4},
    {id:"local-umbrella-seller",kind:"plaza",x:-12.5,z:13.8,yaw:2.36,seed:14},
    {id:"city-motoboy",kind:"plaza",x:-10.9,z:14.3,yaw:-2.04,seed:11,night:true},
    {id:"beach-volley",kind:"plaza",x:-13.2,z:12.6,yaw:0.80,seed:2,night:true},
    {id:"beach-altinha",kind:"plaza",x:-12.0,z:15.0,yaw:-3.11,seed:9,night:true},
  ],
  build(k,low){
    const W=25,D=17,h=W/2,d=D/2,wall=0xf0e4cf,wood=0x4a2f20,frame=0x2c2f33;
    // The slab and the closed walls run a metre down into the ground so no terrain shows under them; ceiling 4 m up.
    k.box(0xd6cdbd,0,-.6,0,W,1.2,D);k.floor(0,0,W,D,0);
    // The ceiling carries a little of the room's own light, as a lit room's would.
    k.custom(new T.BoxGeometry(W,.4,D),new T.MeshStandardMaterial({color:0xf3eee4,emissive:0x4a3c2c,roughness:.9}),0,4.2,0).castShadow=true;
    k.wall(wall,-h+.15,1.6,0,.3,5.6,D);k.wall(wall,h-.15,1.6,0,.3,5.6,D);k.wall(wall,0,1.6,-d+.15,W,5.6,.3);
    // Everything inside the walls is drawn only from near by (`inside`); the shell, its fronts and signs from afar, and
    // so are the light panels, the floor and the back bar's glow, which show through the glass front.
    for(let x=-10;x<=10;x+=5)for(const z of [-2.2,3])k.box(0xfff4dc,x,3.99,z,1.4,.03,.36,"light");
    k.custom(new T.PlaneGeometry(W-.6,D-.6).rotateX(-Math.PI/2),tiles(W-.6,D-.6),0,.01,0);
    // The beach front: a timber sill and glass either side of a 3.2 m doorway, under one header.
    const glass=new T.MeshStandardMaterial({color:0xa8c8cc,transparent:true,opacity:.18,roughness:.05,metalness:.2,depthWrite:false,side:T.DoubleSide});
    for(const s of [-1,1]){
      const a=1.6,len=h-a,cx=s*(a+len/2);
      k.wall(wood,cx,-.25,d-.15,len,1.9,.3);
      k.custom(new T.BoxGeometry(len,2.6,.04),glass,cx,2,d-.15);
      for(let i=0;i<=3;i++)k.part("box","metal",frame,s*(a+len*i/3),2,d-.15,.12,2.6,.16);
    }
    k.box(wood,0,3.85,d-.15,W,1.1,.34);k.box(0x23242a,0,.01,d-.15,3.2,.02,.3,"metal");
    sign(k,"FAROL DO LIDO",-.6,3.85,d+.05,8,1.08,"#ffd27a");
    // A small lighthouse beside the name, and a blade sign out from the corner for the avenue.
    k.part("column","paint",0xf4efe6,3.9,3.7,d+.12,.26,.6,.26);k.part("column","paint",0xc9302c,3.9,3.62,d+.12,.28,.14,.28);
    k.custom(new T.CylinderGeometry(.11,.11,.16,10),glow(0xffe08a),3.9,4.08,d+.12);k.custom(new T.ConeGeometry(.17,.16,10),glow(0xc9302c),3.9,4.24,d+.12);
    k.box(0x1f2a3a,-10.6,6.4,d+.55,.14,3.6,.86,"paint");
    for(const s of [-1,1])sign(k,"FAROL",-10.6+s*.08,6.4,d+.55,3.3,.74,"#ffd27a",undefined,s*Math.PI/2).rotation.z=Math.PI/2;
    // The awning: red and white canvas sloping out over the terrace on posts, a valance along its edge.
    for(let i=0;i<20;i++){
      const x=-h+(i+.5)*W/20,c=i%2?0xf4efe6:0xc9302c;
      k.part("box","paint",c,x,3.0,d+1.75,W/20,.05,3.55,-.17);
      k.part("box","paint",c,x,2.58,d+3.53,W/20,.32,.03);
    }
    // The name again on a board along its front edge, where the pavement under the header can read it.
    k.box(0x1f2a3a,-.6,2.99,d+3.6,6.2,.5,.05,"paint");sign(k,"FAROL DO LIDO",-.6,2.99,d+3.63,6,.46,"#ffd27a");
    // Lamps hang from it on cords; the middle one is the terrace's light.
    for(const x of [-10.2,-6.2,0,6.2,10.2]){k.part("column","metal",0x1a1a1a,x,2.48,d+2.1,.02,.9,.02);k.custom(new T.SphereGeometry(.11,10,8),glow(0xffd9a0),x,2,d+2.1);}
    for(const x of [-12.2,-6.4,-2.2,2.2,6.4,12.2]){k.part("column","metal",frame,x,1.35,d+3.4,.09,2.7,.09);k.block(x,d+3.4,.14,.14);}
    // The terrace: tables for two under the awning, the doorway kept clear, a planter at each end.
    k.box(0x9a8268,0,-.55,d+1.8,W,1.2,3.6);k.floor(0,d+1.8,W,3.6,.05);
    for(const x of [-10.2,-6.2,6.2,10.2])table(k,low,x,d+1.9,0xf2f0ea,[[-1,0],[1,0]]);
    for(const x of [-12,12]){k.plant(x,.05,d+2.6,.95,x>0?7:3);k.block(x,d+2.6,.7,.7);}
    // The side wall on the open lot is painted with what the place is, like the botecos round it.
    sign(k,"BAR · RESTAURANTE · PETISCOS",-h-.04,2.4,1,10,1.1,"#f4efe6","#b8322c",-Math.PI/2);
    k.box(0xf4efe6,-h-.02,2.4,1,.01,1.3,10.2,"paint");
    // The closed sides outside in the block's plaster over a stone plinth, a cornice at the ceiling; shuttered windows
    // round the back, and a service door to the side street with a lamp over it.
    const face=(cx:number,cz:number,nx:number,nz:number,len:number,t:number,y:number,hh:number,c:number,f:"mineral"|"paint"="mineral")=>
      k.box(c,cx+nx*t/2,y,cz+nz*t/2,nx?t:len,hh,nz?t:len,f);
    for(const [cx,cz,nx,nz,len] of [[-h,-.15,-1,0,D-.3],[h,-.15,1,0,D-.3],[0,-d,0,-1,W+.02]]){
      face(cx,cz,nx,nz,len,.01,1.9,4.6,0xe2cfa8);face(cx,cz,nx,nz,len+.1,.06,-.15,1.1,0x8f877b);
      face(cx,cz,nx,nz,len+.3,.2,4.36,.2,0xd9cdb6,"paint");face(cx,cz,nx,nz,len+.1,.08,4.08,.08,0xd9cdb6,"paint");
    }
    const shutter=(x:number,z:number,nx:number,nz:number,w=1.1)=>{
      const at=(o:number,t:number)=>[x+nx*t+(nz?o:0),z+nz*t+(nx?o:0)];
      for(const [o,t,y,ww,hh,c,f] of [[0,.04,2.1,w+.24,1.84,0xf2ead8,"paint"],[-w/4,.07,2.1,w/2-.04,1.6,0x3f5f4a,"paint"],[w/4,.07,2.1,w/2-.04,1.6,0x3f5f4a,"paint"],[0,.1,1.22,w+.36,.08,0xd9cdb6,"paint"]] as const){
        const [px,pz]=at(o,t);k.box(c,px,y,pz,nx?.04:ww,hh,nz?.04:ww,f);
      }
      for(let i=0;i<7;i++)for(const s of [-1,1]){const [px,pz]=at(s*w/4,.095);k.box(0x2f4a3a,px,1.45+i*.22,pz,nx?.01:w/2-.1,.03,nz?.01:w/2-.1,"paint");}
    };
    for(const x of [-9.5,-5.5,2.5,8.5])shutter(x,-d,0,-1);
    for(const z of [-3,3.5])shutter(h,z,1,0);
    k.box(0x5a3a28,-h-.03,1.1,-6.9,.06,2.2,1.1,"paint");k.box(0xf2ead8,-h-.04,2.28,-6.9,.08,.12,1.34,"paint");
    k.box(0x1a1a1a,-h-.12,2.7,-6.9,.2,.14,.14,"metal");k.custom(new T.SphereGeometry(.1,10,8),glow(0xffd9a0),-h-.22,2.62,-6.9);
    k.inside=true;
    // The bar down the west wall: counter, stools, taps, the lit back bar with its bottles, a television above.
    k.box(wood,-8.6,.55,-.8,.6,1.1,8.4);k.box(0x1d1e22,-8.55,1.13,-.8,.86,.06,8.6,"paint");
    k.box(0xc9a45c,-8.28,.12,-.8,.04,.06,8.4,"metal");low({x:-8.3,z:-.8,w:1.5,d:8.8});
    for(let z=-4.3;z<=3;z+=1.2){k.part("column","metal",0x9a9ca0,-7.85,.36,z,.05,.72,.05);k.part("column","paint",0xb3261e,-7.85,.74,z,.38,.07,.38);}
    for(const z of [-2.4,-2,-1.6])k.part("column","metal",0xd8d9dc,-8.6,1.36,z,.05,.42,.05);
    k.box(0x3a2418,-11.95,.5,-.8,.5,1,7);k.box(0x3a2418,-11.95,2.2,-.8,.42,.04,6.6);
    k.inside=false;k.custom(new T.PlaneGeometry(6.6,1.5),glow(0xffb45a),-12.18,1.85,-.8).rotation.y=Math.PI/2;k.inside=true;
    for(let i=0;i<26;i++){
      const z=-3.9+(i%13)*.52,y=i<13?1.14:2.34;
      k.part("column","glass",[0x3d6b2e,0x6b2a1e,0xd9c9a0,0x2a3f6b,0x8a5a1e][i%5],-11.95,y,z,.08,.28+(i%3)*.04,.08);
    }
    screen(k,-12.15,3.3,-.8,1.6,Math.PI/2);screen(k,12.15,2.7,1,2.4,-Math.PI/2);
    // The back: a corridor to the toilets behind the west half, the kitchen and its pass behind the east half.
    k.wall(wall,-8,2,-5.2,8.4,4,.3);k.wall(wall,-.5,2,-6.7,.2,4,3);
    k.wall(wall,.9,2,-5.2,6.2,4,.3);k.wall(wall,10.6,2,-5.2,3.2,4,.3);k.block(5,-5.2,14.4,.3);menu(k,6.5,3.2,-5.04);
    k.box(wall,6.5,.52,-5.2,5,1.04,.3);k.box(wall,6.5,3.1,-5.2,5,1.8,.3);k.box(0xc3c6ca,6.5,1.08,-5.05,5.2,.06,.7,"metal");
    for(const x of [5,6.5,8])k.custom(new T.BoxGeometry(.3,.12,.3),glow(0xff8a3a),x,2.1,-5.2);
    // Glazed splashback, utensil rail and prep shelf behind the pass.
    k.box(0xd8cfbc,6.5,1.66,-8.12,6.4,1.57,.06);
    for(let row=0;row<5;row++)for(let col=0;col<16;col++)
      k.box([0xdce3d8,0xd4ded3,0xc9d9cf][(row+col*3+Math.floor(col/3))%3],3.55+col*.394,1.03+row*.305,-8.08,.388,.298,.025,"paint");
    k.beam(0x8c9088,[7.09,2.17,-7.89],[9.16,2.17,-7.89],.026);
    for(let i=0;i<4;i++){
      const x=7.26+i*.48;
      k.beam(0x7c817b,[x,2.16,-7.88],[x,1.75,-7.86],.016);
      k.part("ball","metal",0xb3b6a9,x,1.69,-7.86,.156,.17,.065);
    }
    k.label("HOJE   •   FEIJÃO E ARROZ",5.11,1.77,-8.05,2.65,.42,"#35574d");
    k.label("LUZ   •   MARMITAS",6.5,.76,-5.039,3.6,.35,"#335977");
    for(let i=0;i<8;i++){
      const x=5.1+(i%4)*.37,y=1.16+Math.floor(i/4)*.12;
      k.part("rounded","metal",0xaab6af,x,y,-4.91,.35,.11,.27);
      k.box(0xe3d4a8,x,y+.058,-4.91,.085,.009,.25);
    }
    k.part("column","metal",0xb7b8ad,7.8,1.32,-5.03,.53,.42,.53);
    k.part("column","metal",0x808f87,7.8,1.54,-5.03,.57,.04,.57);
    k.beam(wood,[7.72,1.59,-5.03],[7.88,1.59,-5.03],.025);
    k.box(0xb8bcc0,5.5,.45,-7.7,10,.9,.8,"metal");k.box(0xa8acb0,5.5,3.1,-7.6,6,.5,1.1,"metal");
    k.box(0xfff4dc,5.5,3.99,-6.7,3,.03,.4,"light");
    for(const [x,label] of [[-9.5,"MASC"],[-5.5,"FEM"]] as const){
      k.box(0x5a3a28,x,1.05,-8.17,.9,2.1,.05,"paint");k.label(label,x,2.4,-8.13,.9,.28,"#1f3d5a","#f4efe6");
    }
    k.box(0xfff4dc,-6,3.99,-6.7,3,.03,.3,"light");
    // Timber wainscot round the dining room, a band of blue tile over it.
    k.box(wood,h-.31,.5,1.5,.03,1,13.4,"paint");k.box(0x2f6aa8,h-.31,1.12,1.5,.03,.24,13.4,"paint");
    for(const [x,w] of [[.9,6.2],[10.6,3.2],[-8,8.4]]){k.box(wood,x,.5,-5.04,w,1,.03,"paint");k.box(0x2f6aa8,x,1.12,-5.04,w,.24,.03,"paint");}
    // The tables: six for four across the room, the aisle from the door to the pass left clear.
    for(const x of [-4.4,4,8.6])for(const z of [-2.2,2.4])table(k,low,x,z,0xe9e2d2,[[-1,0],[1,0],[0,-1],[0,1]]);
    k.inside=false;
  },
};
/** Neon in one draw: lit boxes [colour, x, y, z, w, h, d], unshaded and kept out of the tone map. */
function neon(k:VenueKit,list:number[][]){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),glow(0xffffff),list.length),m=new T.Matrix4();
  list.forEach(([c,x,y,z,w,h,d],i)=>{mesh.setMatrixAt(i,m.makeScale(w,h,d).setPosition(x,y,z));mesh.setColorAt(i,new T.Color(c));});
  mesh.computeBoundingSphere();(k.inside?k.inner:k.group).add(mesh);
}
// The two lightboxes introduce Bruna before the camera finds her on stage.
// The fan of feathers echoes the neon motif behind the band.
function plumaBill(k:VenueKit,x:number,z:number,singer:boolean){
  const map=canvasMap(512,384,(c,w,h)=>{
    const gold="#ffda86",rose="#fb739e",bg=c.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,singer?"#5c153e":"#322556");bg.addColorStop(.7,"#200d27");bg.addColorStop(1,"#471339");
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.strokeStyle=gold;c.lineWidth=2;c.strokeRect(13,13,w-26,h-26);
    c.strokeStyle="#975367";c.strokeRect(19,19,w-38,h-38);
    c.save();c.translate(w/2,167);
    for(let i=-4;i<=4;i++){
      c.save();c.rotate(i*.28);
      const r=127-7*Math.abs(i);
      c.fillStyle=i%2?rose:gold;
      c.beginPath();c.moveTo(0,-7);c.bezierCurveTo(-3,-37,-29,-r+19,0,-r);
      c.bezierCurveTo(28,-r+19,7,-59,0,-7);c.fill();
      c.strokeStyle="#611c4a";c.beginPath();c.moveTo(0,-9);c.lineTo(0,-r+14);c.stroke();
      c.restore();
    }
    c.restore();
    for(const cx of [92,420])for(const [dx,y,r] of [[0,93,12],[-23,136,7],[28,64,5]]){
      c.fillStyle="#ffefbd";c.beginPath();c.moveTo(cx+dx,y-r);c.lineTo(cx+dx+r*.6,y);
      c.lineTo(cx+dx,y+r);c.lineTo(cx+dx-r*.6,y);c.fill();
    }
    c.textAlign="center";c.fillStyle=gold;c.font="600 19px Arial";c.fillText("P L U M A   D O U R A D A",256,201);
    c.fillStyle="#fff1df";c.font="bold 84px Georgia,serif";c.fillText(singer?"BRUNA":"SAMBA",256,289,436);
    c.fillStyle=rose;c.font="bold 27px Arial";c.fillText(singer?"A O   V I V O":"C O P A C A B A N A",256,340);
  });
  map.anisotropy=4;
  k.custom(new T.PlaneGeometry(2.49,1.87),new T.MeshBasicMaterial({map,toneMapped:false}),x,1.3,z);
}

/** A club carpet: deep plum with small gold stars and violet rings. */
function carpet(w:number,d:number){
  const map=canvasMap(128,128,c=>{
    c.fillStyle="#1d1222";c.fillRect(0,0,128,128);c.strokeStyle="#4a2a5e";c.lineWidth=3;
    for(const [x,y] of [[32,32],[96,96]]){c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.stroke();}
    c.fillStyle="#b8904a";for(const [x,y] of [[96,32],[32,96],[64,64],[0,0]]){c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fill();}
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/1.4,d/1.4);
  return new T.MeshStandardMaterial({map,roughness:.95});
}

function hazeBeams() {
  const positions:number[]=[], uvs:number[]=[], colors:number[]=[];
  const shades=[0xff3d9a,0xffc24a,0x3fd6e8];
  for(let i=0;i<6;i++){
    const tip=new T.Vector3(-5.2+i*1.7,3.38,-3.5);
    const end=new T.Vector3(-4.2+Math.min(i,4)*1.6,.84,-4.7);
    const axis=end.clone().sub(tip).normalize();
    const right=new T.Vector3(0,0,1).cross(axis).normalize(), up=axis.clone().cross(right);
    const edge=(j:number)=>end.clone().addScaledVector(right,.58*Math.cos(j*Math.PI/6)).addScaledVector(up,.58*Math.sin(j*Math.PI/6));
    const tint=new T.Color(shades[i%shades.length]);
    for(let j=0;j<12;j++){
      positions.push(...tip.toArray(),...edge(j).toArray(),...edge(j+1).toArray());
      uvs.push(.5,1,.5,0,.5,0);
      for(let v=0;v<3;v++)colors.push(tint.r,tint.g,tint.b);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const map=canvasMap(2,64,c=>{
    const fade=c.createLinearGradient(0,0,0,64);
    fade.addColorStop(0,"transparent");fade.addColorStop(.18,"white");fade.addColorStop(1,"transparent");
    c.fillStyle=fade;c.fillRect(0,0,2,64);
  });
  return new T.Mesh(geometry,new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,
    transparent:true,opacity:.08,depthWrite:false,blending:T.AdditiveBlending,forceSinglePass:true}));
}

/**
 * Pluma Dourada: a nightclub on the corner of Avenida Atlântica and a side street in Copacabana, in the ground floor
 * of the mapped block that stood there (the city no longer draws or collides with it; its storeys are drawn again
 * over the club from the same seed and height). Steps up to a door on the avenue under a canopy and a neon name,
 * a doorman and a rope; inside, a vestibule, then the main room: a raised stage with a runway, a
 * bar down the side-street wall, booths down the other, a light rig and a mirror ball; a back corridor to the
 * dressing room and toilets. Local +z faces the avenue, +x the side street.
 */
let plumaCurtain: T.Mesh[] = [];
export function setPlumaCurtain(open: number) {
  for (const [i, curtain] of plumaCurtain.entries()) {
    const side = i ? 1 : -1;
    curtain.position.x = 3.2 + side * (.76 + open * .26);
    curtain.rotation.y = side * open * .38;
  }
}
const venus:Room={name:"Pluma Dourada",x:-1102,z:7082.95,yaw:1.362,y:6.2,w:13.45,d:22.2,door:3.2,wide:1.8,shell:31.5,seed:0x3c26c678,dot:"#ff4fa8",zone:"copa",gates:[[3.2,7.6,1.8],[5.6,-6.8,1.9]],
  lights:[[-1,3.4,-3.8,0xff3d9a,32,6],[-1.5,3.4,3.5,0xffc24a,20,5.5],[2.5,3.2,.2,0x3fd6e8,14,4]],music:[-1,-4],
  // The back corridor, behind the stage wall, takes two of them: the stage's stays, seen through the way by the bar.
  back:[-6.8,[null,[-3.4,2.8,-7.8,0xffa6c9,16,3.25],[3,2.8,-7.8,0xffa6c9,16,3.25]]],
  spots:{stage:[-1,2.15]},
  guests:[
    {id:"stripper-neon",kind:"plaza",x:.6,z:-4.7,yaw:.35,seed:1,role:"dancer",pose:"dance"},
    {id:"stripper-velvet",kind:"plaza",x:-4.2,z:-4.7,yaw:-.35,seed:4,role:"dancer",pose:"dance"},
    {id:"stripper-gold",kind:"plaza",x:-2.6,z:-4.7,yaw:0,seed:7,role:"dancer",pose:"dance"},
    {id:"passista-gold",kind:"plaza",x:-1,z:-4.5,yaw:0,seed:10,role:"dancer",pose:"dance"},
    {id:"city-busdriver",kind:"staff",x:5.3,z:12.75,yaw:-.5,seed:0},
    {id:"city-office",kind:"staff",x:5.85,z:.6,yaw:-Math.PI/2,seed:6},
    {id:"local-arpoador-uncle",kind:"plaza",x:.75,z:-2,yaw:-Math.PI/2,seed:12},
    {id:"city-motoboy",kind:"plaza",x:3.85,z:2.38,yaw:Math.PI/2,seed:21},
    {id:"beach-tourist",kind:"plaza",x:2.4,z:3.4,yaw:-2.4,seed:15},
  ],
  build(k,low){
    const W=13.45,D=22.2,h=W/2,d=D/2,plum=0x34172c,black=0x141117,leather=0x7a1630,gilt=0xc9a45c,dr=venus.door,pink=0xff3d9a,violet=0x8f5cff;
    const lit:number[][]=[];
    // Slab, ceiling and the four outer walls; the ground floor runs dark and windowless.
    k.box(0x1b171c,0,-.6,0,W,1.2,D);k.floor(0,0,W,D,0);
    k.custom(new T.BoxGeometry(W,.4,D),new T.MeshStandardMaterial({color:0x17121c,roughness:.85}),0,4.2,0).castShadow=true;
    k.custom(new T.PlaneGeometry(W-.6,D-.6).rotateX(-Math.PI/2),carpet(W-.6,D-.6),0,.01,0);
    k.wall(plum,-h+.15,1.6,0,.3,5.6,D);k.wall(plum,h-.15,1.6,0,.3,5.6,D);k.wall(plum,0,1.6,-d+.15,W,5.6,.3);
    const a=dr-venus.wide/2,b=dr+venus.wide/2;
    k.wall(plum,(-h+a)/2,1.6,d-.15,a+h,5.6,.3);k.wall(plum,(b+h)/2,1.6,d-.15,h-b,5.6,.3);k.box(plum,dr,3.5,d-.15,venus.wide,1.8,.3);
    k.box(0x2a2026,dr,.01,d-.15,venus.wide,.02,.3,"metal");
    k.inside=true;
    // Stars in the ceiling and a pink cove line round the room.
    for(let i=0;i<46;i++)lit.push([i%5?0xfff2e0:0xffc4e8,-6+((i*7.31)%12),3.99,-6.4+((i*5.17)%13.8),.05,.02,.05]);
    for(const [x,z,w,dd] of [[0,-6.62,W-.7,.04],[-h+.32,.4,.04,14],[h-.32,.4,.04,14]])lit.push([pink,x,3.9,z,w,.04,dd]);
    // A black wainscot under the plum walls.
    for(const [x,z,w,dd] of [[-h+.31,.4,.02,14.2],[h-.31,.4,.02,14.2],[-1,-6.68,W-.6,.02]])k.box(black,x,.55,z,w,1.1,dd,"paint");

    // The stage at the back: a platform, a runway into the room with a round end; light runs
    // round its edges and a rig hangs over it.
    k.box(black,-1,.4,-5.03,7.6,.8,3.25,"paint");k.box(black,-1,.4,-1.65,2,.8,3.6,"paint");k.part("column","paint",black,-1,.4,.15,2.4,.8,2.4);
    k.box(0x241c28,-1,.81,-5.03,7.6,.02,3.25,"metal");k.box(0x241c28,-1,.81,-1.65,2,.02,3.6,"metal");k.part("column","metal",0x241c28,-1,.81,.15,2.4,.02,2.4);
    k.floor(-1,-5.03,7.6,3.25,.82);k.floor(-1,-1.65,2,3.6,.82);k.floor(-1,.15,2.4,2.4,.82);
    low({x:-1,z:-5.03,w:7.6,d:3.25});low({x:-1,z:-1.65,w:2,d:3.6});low({x:-1,z:.15,w:2.4,d:2.4});
    lit.push([pink,-1,.79,-3.39,7.6,.04,.04],[pink,-2.01,.79,-1.65,.04,.04,3.6],[pink,.01,.79,-1.65,.04,.04,3.6],[0xffc24a,-1,.04,-3.38,7.6,.06,.03]);
    k.custom(new T.TorusGeometry(1.21,.025,6,48,Math.PI*1.62).rotateX(-Math.PI/2).rotateY(Math.PI*.69),glow(pink),-1,.79,.15);
    k.box(0x0d0b10,-1,2.2,-6.6,8.6,3.6,.04,"metal");
    sign(k,"PLUMA DOURADA",-1,3.22,-6.55,5.5,.58,"#ffcf70");
    for(let i=-2;i<=2;i++){
      const curve=new T.QuadraticBezierCurve3(new T.Vector3(-1,1.95,-6.55),
        new T.Vector3(-1+i*.29,2.75,-6.55),new T.Vector3(-1+i*.56,2.82-.08*Math.abs(i),-6.55));
      k.custom(new T.TubeGeometry(curve,16,.018,6,false),glow(0xffc24a));
    }
    const haze=hazeBeams();
    k.custom(haze.geometry,haze.material);
    for(const x of [-5,-4.3,2.3,3])lit.push([violet,x,2.2,-6.56,.06,3.2,.02]);
    k.box(0x2a2a2e,-1,3.72,-3.5,9.4,.16,.16,"metal");k.box(0x2a2a2e,-1,3.72,-6.1,9.4,.16,.16,"metal");
    for(const z of [-3.5,-6.1])for(let i=0;i<6;i++){const x=-5.2+i*1.7;k.box(0x1d1d20,x,3.52,z,.26,.26,.3,"metal");lit.push([[pink,violet,0xffd36a][i%3],x,3.38,z,.18,.02,.18]);}
    // The mirror ball over the floor.
    k.part("column","metal",0x2a2a2e,-1,3.85,3.6,.02,.3,.02);k.part("ball","metal",0xdfe3ee,-1,3.45,3.6,.5,.5,.5);
    // Stools along the runway.
    for(const [x,z] of [[-2.55,-2.7],[-2.55,-1.3],[.55,-2.7],[.55,-1.3],[-2.45,.75],[.45,.75],[-1,1.62]]){
      k.part("column","metal",0x9a9ca0,x,.36,z,.05,.72,.05);k.part("column","paint",leather,x,.74,z,.38,.07,.38);
    }

    // The bar down the side-street wall: counter, lit underside, stools, the back bar and its bottles.
    k.box(black,4.9,.55,1.2,.6,1.1,6.8);k.box(0x0d0b10,4.85,1.13,1.2,.86,.06,7,"metal");low({x:4.95,z:1.2,w:1.5,d:7.2});
    lit.push([violet,4.57,.08,1.2,.03,.05,6.8]);lit.push([pink,4.42,1.1,1.2,.02,.02,7]);
    for(let z=-1.75;z<=4.2;z+=1.18){k.part("column","metal",0x9a9ca0,4.05,.36,z,.05,.72,.05);k.part("column","paint",leather,4.05,.74,z,.38,.07,.38);}
    k.box(0x221a20,6.35,.5,.2,.4,1,7);k.box(0x221a20,6.35,1.55,.2,.34,.04,6.6);k.box(0x221a20,6.35,2.25,.2,.34,.04,6.6);
    const shelves=canvasMap(64,256,(c,w,ch)=>{
      const g=c.createLinearGradient(0,0,0,ch);
      for(const [at,tint] of [[0,"#20132e"],[.32,"#62396b"],[.35,"#d07870"],[.38,"#211532"],[.69,"#62396b"],[.72,"#d07870"],[.75,"#20132e"],[1,"#58304c"]] as const)g.addColorStop(at,tint);
      c.fillStyle=g;c.fillRect(0,0,w,ch);
    });
    k.custom(new T.PlaneGeometry(6.6,1.9),new T.MeshBasicMaterial({map:shelves,toneMapped:false}),6.395,1.95,.2).rotation.y=-Math.PI/2;
    for(const y of [1.55,2.25,2.91])k.box(gilt,6.16,y,.2,.053,.045,6.66,"metal");
    for(let i=0;i<=4;i++)k.box(gilt,6.16,1.96,-3.1+i*1.65,.055,1.94,.044,"metal");
    for(let i=0;i<40;i++){
      const z=-2.81+(i%5)*.231+(Math.floor(i/5)%4)*1.65,y=i<20?1.57:2.27;
      const size=.19+(i*7%5)*.028,glass=[0x447550,0x913d28,0xe0c591,0x43639d,0xc08840][(i+Math.floor(i/5))%5];
      k.part("column","glass",glass,6.26,y+size/2,z,.104,size,.104);
      k.part("column","glass",glass,6.26,y+size+.054,z,.042,.11,.042);
      k.part("column","paint",i%3?0xd5bd94:0x942a43,6.26,y+size*.46,z,.108,.083,.108);
      k.part("column","paint",gilt,6.26,y+size+.113,z,.046,.03,.046);
    }
    sign(k,"BAR",6.39,3.3,.2,1.6,.6,"#ffd36a",undefined,-Math.PI/2);

    // Booths down the other wall: red leather banquettes round low tables, a small lamp over each.
    const lacquer=new T.MeshStandardMaterial({color:0x241018,roughness:.67,metalness:.28});
    for(const z of [.6,3.3,6]){
      k.part("rounded","paint",leather,-6.3,.75,z,.3,1.1,2.3);k.part("rounded","paint",leather,-5.95,.25,z,.7,.42,2.3);
      for(const s of [-1,1])k.part("rounded","paint",leather,-5.75,.6,z+s*1.17,1.3,1.2,.14);
      k.part("column","metal",gilt,-4.95,.3,z,.08,.6,.08);
      k.custom(new T.CylinderGeometry(.45,.45,.04,32),lacquer,-4.95,.62,z);
      lit.push([0xffb070,-6.5,2.1,z,.03,.24,.24]);low({x:-5.6,z,w:2.2,d:2.5});
    }
    k.part("column","metal",gilt,-4.15,.045,3.3,.52,.09,.52);
    k.part("column","paint",leather,-4.15,.25,3.3,.56,.42,.56);
    low({x:-4.15,z:3.3,w:.56,d:.56});
    // High tables for those who stand.
    for(const [x,z] of [[2.2,-1.6],[2.2,1.2],[-3.4,4.3]]){
      k.part("column","metal",gilt,x,.53,z,.07,1.06,.07);k.part("column","metal",0x2a2a2e,x,.02,z,.45,.04,.45);k.part("column","paint",0x0d0b10,x,1.07,z,.7,.04,.7);
      low({x,z,w:.8,d:.8});
    }

    // The back: a wall behind the stage with a way through by the bar, the corridor, and its doors.
    k.wall(plum,-1.07,2,-6.8,11.3,4,.2);k.wall(plum,0,2,-8.8,W,4,.2);
    for(const [x,label,ink] of [[-4.6,"CAMARIM","#ffb0d8"],[-1.4,"BANHEIRO","#f4efe6"],[1.6,"BANHEIRO","#f4efe6"],[4.4,"ESCRITÓRIO","#f4efe6"]] as const){
      k.box(0x2a1a24,x,1.05,-8.68,1,2.1,.05,"paint");k.label(label,x,2.35,-8.64,1.2,.26,"#140f16",ink);
    }
    k.box(0x2a1a24,-h+.33,1.05,-7.8,.05,2.1,1,"paint");sign(k,"SAÍDA",-h+.37,2.4,-7.8,.9,.3,"#ffffff","#1f7a3a",Math.PI/2);
    k.box(0xfff4dc,-.5,3.99,-7.8,11,.03,.2,"light");
    // Two pooled lights move into the corridor while the player is in it (`back`); its walls glow a little as well.
    const dim=new T.MeshStandardMaterial({color:plum,emissive:0x3a1632,roughness:.9});
    k.custom(new T.PlaneGeometry(W-.6,4),dim,0,2,-8.695);k.custom(new T.PlaneGeometry(11,4),dim,-.92,2,-6.905).rotation.y=Math.PI;
    for(const s of [-1,1])k.custom(new T.PlaneGeometry(1.8,4),dim,s*(h-.302),2,-7.8).rotation.y=-s*Math.PI/2;
    k.custom(new T.PlaneGeometry(W-.6,1.8).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0x2a1424,emissive:0x1e0b1a,roughness:.9}),0,3.985,-7.8);

    // The vestibule: the door's steps up inside, a cashier's hatch, a red runner, the room through a curtain.
    k.wall(plum,1.05,2,9.35,.2,4,3.3);k.wall(plum,(-h+2.6)/2,2,7.6,h+2,4,.2);k.wall(plum,(4.1+h-.3)/2,2,7.6,h-4.4,4,.2);k.box(plum,3.2,3.4,7.6,1.8,1.2,.2);
    k.box(0x8e1630,dr,.02,9.3,1.4,.02,3.6,"paint");
    k.box(0x0d0b10,1.16,1.1,9.2,.06,.9,1.4,"glass");lit.push([0xffd36a,1.18,1.6,9.2,.02,.03,1.4]);sign(k,"CAIXA",1.17,2.15,9.2,1.1,.3,"#ffd36a",undefined,Math.PI/2);
    const velvet=new T.MeshStandardMaterial({color:0x5a0e22,roughness:.94});
    plumaCurtain=[-1,1].map(s=>{
      const folds=new T.Shape();
      for(let i=0;i<=16;i++){
        const x=(i/16-.5)*.46,y=Math.cos(i*Math.PI/2)*.042;
        if(i===0)folds.moveTo(x,y);else folds.lineTo(x,y);
      }
      folds.lineTo(.23,-.07);folds.lineTo(-.23,-.07);folds.closePath();
      return k.custom(new T.ExtrudeGeometry(folds,{depth:2.75,bevelEnabled:false}).rotateX(-Math.PI/2),
        velvet,dr+s*1.02,.02,7.38);
    });
    lit.push([pink,dr,2.75,7.48,1.8,.04,.04]);
    for(const z of [8.6,10.2])k.box(0xfff4dc,dr+1.5,3.99,z,.5,.03,.5,"light");

    neon(k,lit.splice(0));k.inside=false;
    // Outside: steps down to the avenue under a black canopy with the name in neon on its front, the rope, a blade
    // sign at the corner and the name again on the side street.
    for(let i=0;i<3;i++){const top=-.25*(i+1),z=11.32+i*.42;k.box(0x8a8790,dr,top-.55,z,3.2,1.1,.42);k.box(0x8e1630,dr,top+.005,z,1.4,.01,.42,"paint");}
    k.floor(dr,11.75,3.2,1.3,(_x,z)=>-(z-11.1)/1.3*.95);
    k.part("box","paint",black,dr,3.02,d+1.15,3.6,.14,2.3);k.custom(new T.PlaneGeometry(3.5,2.2).rotateX(Math.PI/2),glow(0x6a1a4c),dr,2.945,d+1.15);lit.push([pink,dr-1.79,2.94,d+1.15,.04,.04,2.3],[pink,dr+1.79,2.94,d+1.15,.04,.04,2.3]);
    // The name on the canopy's front, where the forecourt and the rope see it, and small over the door under it.
    sign(k,"PLUMA DOURADA",dr,2.78,d+.02,1.76,.3,"#ffcf70");
    k.box(black,dr,3,d+2.33,3.6,.52,.05,"paint");sign(k,"PLUMA DOURADA",dr,3,d+2.37,3.4,.48,"#ff4fb0");lit.push([pink,dr,2.73,d+2.36,3.6,.035,.035],[pink,dr,3.27,d+2.36,3.6,.035,.035]);
    for(const x of [dr-1.6,dr+1.6])for(const z of [d+.5,d+2.1])k.box(0xfff0f8,x,2.92,z,.18,.02,.18,"light");
    for(const x of [a-.06,b+.06]){
      k.box(gilt,x,1.32,d+.04,.102,2.67,.102,"metal");
      lit.push([0xffc878,x,1.33,d+.097,.023,2.58,.012]);
    }
    for(const x of [-1.4,.1,1.5]){
      k.part("column","metal",gilt,x,-.55,12.9,.08,.95,.08);
      k.part("column","metal",gilt,x,-.99,12.9,.34,.074,.34);
      k.part("ball","metal",gilt,x,-.06,12.9,.12,.12,.12);k.block(x,12.9,.16,.16);
    }
    for(const [x0,x1] of [[-1.4,.1],[.1,1.5]]){
      const y=(t:number)=>-.17-.21*Math.sin(t*Math.PI);
      for(let i=0;i<8;i++)k.beam(0xa3122e,[x0+(x1-x0)*i/8,y(i/8),12.9],[x0+(x1-x0)*(i+1)/8,y((i+1)/8),12.9],.032,"paint");
    }
    sign(k,"BAR · SHOW · DANÇA",-3.6,3.8,d+.06,4.6,.6,"#c9a6ff");
    // Show bills on the avenue and shaded glass down the side street.
    for(const x of [-4.6,-1.2]){
      k.box(0x0c0a0e,x,1.3,d+.02,2.6,2,.04,"glass");
      plumaBill(k,x,d+.051,x===-1.2);
      k.box(gilt,x,.245,d+.075,2.77,.056,.16,"metal");
      lit.push([violet,x,2.32,d+.05,2.7,.04,.04],[violet,x,.28,d+.05,2.7,.04,.04],[violet,x-1.33,1.3,d+.05,.04,2.04,.04],[violet,x+1.33,1.3,d+.05,.04,2.04,.04]);
    }
    for(const z of [-7.6,-4.2,-.8]){
      k.box(0x0c0a0e,h+.02,1.3,z,.04,2,2.6,"glass");
      lit.push([violet,h+.05,2.32,z,.04,.04,2.7],[violet,h+.05,.28,z,.04,.04,2.7],[violet,h+.05,1.3,z-1.33,.04,2.04,.04],[violet,h+.05,1.3,z+1.33,.04,2.04,.04]);
    }
    lit.push([pink,0,4.42,d+.04,W,.05,.05],[pink,h+.04,4.42,0,.05,.05,D]);
    k.box(black,h-.55,6.3,d+.55,.14,4.2,.9,"paint");
    for(const s of [-1,1])sign(k,"PLUMA DOURADA",h-.55+s*.08,6.3,d+.55,3.6,.74,"#ff4fb0",undefined,s*Math.PI/2).rotation.z=Math.PI/2;
    sign(k,"PLUMA DOURADA",h+.05,3.2,4.5,4.2,1.1,"#ff4fb0",undefined,Math.PI/2);
    k.custom(new T.TorusGeometry(.4,.035,8,40),glow(0xffd36a),h+.05,3.25,1.7).rotation.set(0,Math.PI/2,.5);
    neon(k,lit);
  },
};
/** Orion drawn in gold and starlight, the club's mark, with its name under it in a serif. */
function mark(k:VenueKit,x:number,y:number,z:number,w:number,named=true,ry=0){
  const map=canvasMap(512,named?512:384,c=>{
    const st=[[.3,.16],[.68,.22],[.47,.06],[.42,.5],[.5,.47],[.58,.44],[.34,.84],[.72,.8]].map(([u,v])=>[u*512,v*384]);
    c.strokeStyle="rgba(214,178,110,.75)";c.lineWidth=3;c.beginPath();
    for(const [a,b] of [[0,2],[2,1],[0,3],[1,5],[3,4],[4,5],[3,6],[5,7]]){c.moveTo(st[a][0],st[a][1]);c.lineTo(st[b][0],st[b][1]);}
    c.stroke();c.fillStyle="#f2f6ff";c.shadowColor="#9fc0ff";
    st.forEach(([u,v],i)=>{c.shadowBlur=22;c.beginPath();c.arc(u,v,i===0||i===7?11:8,0,Math.PI*2);c.fill();});
    if(named){c.shadowColor="#e8c987";c.shadowBlur=10;c.fillStyle="#ecd39a";c.font="400 96px Georgia,'Times New Roman',serif";c.textAlign="center";c.fillText("ÓRION",256,470,480);}
  });
  const mesh=k.custom(new T.PlaneGeometry(w,w*(named?1:.75)),new T.MeshBasicMaterial({map,toneMapped:false,transparent:true}),x,y,z);mesh.rotation.y=ry;return mesh;
}
/** A night sea in oils: a dusk sky over dark water, a moon and its path, a few stars. */
function painting(k:VenueKit,x:number,y:number,z:number,w:number,h:number,seed:number){
  const map=canvasMap(256,Math.round(256*h/w),(c,cw,ch)=>{
    const g=c.createLinearGradient(0,0,0,ch*.62);g.addColorStop(0,"#141c34");g.addColorStop(1,["#a8643a","#7a4a5a","#c07a3a"][seed%3]);c.fillStyle=g;c.fillRect(0,0,cw,ch*.62);
    c.fillStyle="#0e1626";c.fillRect(0,ch*.62,cw,ch*.38);c.fillStyle="#f2e6c8";c.beginPath();c.arc(cw*(.25+.2*seed%.5),ch*.3,ch*.07,0,Math.PI*2);c.fill();
    c.fillStyle="rgba(242,230,200,.35)";for(let i=0;i<9;i++)c.fillRect(cw*(.25+.2*seed%.5)-10+i%3*4,ch*(.65+i*.035),20-i%3*6,2);
    c.fillStyle="#e8ecf8";for(let i=0;i<14;i++)c.fillRect((i*73+seed*31)%cw,(i*37)%(ch*.4),2,2);
  });
  return k.custom(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.7}),x,y,z);
}
/** Gold serif lettering on nothing, lit. */
function serif(k:VenueKit,text:string,x:number,y:number,z:number,w:number,h:number){
  const map=canvasMap(1024,Math.round(1024*h/w),(c,cw,ch)=>{c.font=`400 ${Math.round(ch*.7)}px Georgia,'Times New Roman',serif`;c.textAlign="center";c.textBaseline="middle";
    c.fillStyle="#ecd39a";c.shadowColor="#e8c987";c.shadowBlur=ch*.12;c.fillText(text,cw/2,ch*.55,cw*.95);});
  return k.custom(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,transparent:true}),x,y,z);
}
/** A repeating floor from a canvas: cream marble slabs, or walnut boards. */
function flooring(w:number,d:number,kind:"marble"|"boards"){
  const map=canvasMap(256,256,c=>{
    if(kind==="marble"){
      c.fillStyle="#8a8070";c.fillRect(0,0,256,256);c.strokeStyle="rgba(235,225,205,.18)";c.lineWidth=2;
      for(let i=0;i<7;i++){c.beginPath();c.moveTo(-10,i*40+10);c.bezierCurveTo(80,i*40-20,170,i*40+50,266,i*40+5);c.stroke();}
      c.strokeStyle="#5f574b";c.lineWidth=2;c.strokeRect(1,1,127,127);c.strokeRect(129,129,126,126);c.strokeRect(129,1,126,127);c.strokeRect(1,129,127,126);
    } else for(let i=0;i<8;i++){c.fillStyle=["#4a2e1c","#553522","#3f2718","#5c3a24"][i%4];c.fillRect(0,i*32,256,32);c.fillStyle="#24160c";c.fillRect(0,i*32,256,2);c.fillRect((i*97)%256,i*32,2,32);}
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/2.4,d/2.4);
  return new T.MeshStandardMaterial({map,roughness:kind==="marble"?.25:.5});
}
/** A buttoned leather sofa of `n` seats (an armchair at 1), its back to `ry` + π (0 faces +z), and the room it takes. */
function sofa(k:VenueKit,low:(r:Rect)=>void,x:number,z:number,n:number,ry:number,color=0x6b3a22){
  const L=.2+n*.72,c=Math.cos(ry),s=Math.sin(ry);
  for(const [ox,oy,oz,w,h,d] of [[0,.22,0,L,.36,.86],[0,.47,.07,L-.44,.13,.7],[0,.53,-.33,L,.66,.22],[-L/2+.11,.33,0,.22,.62,.86],[L/2-.11,.33,0,.22,.62,.86]])
    k.part("rounded","paint",color,x+ox*c+oz*s,oy,z-ox*s+oz*c,w,h,d,0,ry,0);
  low({x,z,w:Math.abs(c)*L+Math.abs(s)*.9,d:Math.abs(s)*L+Math.abs(c)*.9});
}
/** A low walnut table with a bottle and two glasses on it. */
function lowTable(k:VenueKit,low:(r:Rect)=>void,x:number,z:number,w:number,d:number){
  k.box(0x3a2416,x,.4,z,w,.05,d,"paint");k.box(0x1a1210,x,.19,z,w-.12,.36,d-.12,"paint");
  k.part("column","glass",0x7a3e14,x-.12,.57,z,.09,.3,.09);for(const o of [.1,.24])k.part("column","glass",0xc98a3a,x+o,.47,z+o-.17,.07,.09,.07);
  low({x,z,w,d});
}

/**
 * Clube Órion: a discreet bar and lounge on a short residential street at Arpoador, in a low building of its own put
 * up where a mapped block stood (the city no longer draws or collides with it, and the ground under it is levelled to
 * the street). Dark granite at street level, lit blinds, a small canopy over a bronze door, a doorman and the name in
 * gold; inside, a marble hall with a reception desk, then through a curtain the main room: a long walnut bar with the
 * whisky lit behind it down one wall, leather sofas round low tables down the other, a low stage at the back before
 * a curtain of stars. Local +z faces the street, +x the alley to the next block.
 */
const orion:Room={name:"Clube Órion",x:-1598.13,z:7747.57,yaw:-.8721,y:12.2,w:16.8,d:27.4,door:3.8,wide:1.6,shell:9.7,seed:0x2f61c3,dot:"#8fb4ff",cell:true,level:{r:16,y:11.9},gates:[[-1.5,9,2]],
  lights:[[0,3,2,0xffb878,24,7.5],[0,3,-6.2,0x9fb0ff,20,7],[1.5,1.9,11.2,0xffd0a0,24,2.9]],music:[0,-7.7],
  spots:{dose:[-4.2,2]},
  guests:[
    {id:"city-busdriver",kind:"staff",x:2.5,z:14.7,yaw:.35,seed:3},
    {id:"city-student",kind:"staff",x:7.3,z:11.4,yaw:-Math.PI/2,seed:8},
    {id:"city-office",kind:"staff",x:-6.7,z:2.6,yaw:Math.PI/2,seed:11},
    {id:"stripper-velvet",kind:"plaza",x:-1.5,z:-7.6,yaw:.25,seed:2,pose:"dance"},
    {id:"stripper-gold",kind:"plaza",x:1.5,z:-7.6,yaw:-.25,seed:5,pose:"dance"},
    {id:"local-arpoador-uncle",kind:"plaza",x:7,z:5.2,yaw:-Math.PI/2,seed:21,pose:"sit"},
    {id:"beach-tourist",kind:"plaza",x:-4.4,z:.4,yaw:-Math.PI/2,seed:9},
  ],
  build(k,low){
    const W=16.8,D=27.4,h=W/2,d=D/2,navy=0x1d2a44,walnut=0x4a2e1c,granite=0x252428,bronze=0x4a3a28,gilt=0xc9a45c,dr=orion.door,amber=0xffb060;
    const lit:number[][]=[];
    // Slab, ceiling and the outer walls; the side on the next block is thick, so its old façade stays inside it.
    k.box(0x1b1a1e,0,-.6,0,W,1.2,D);k.floor(0,0,W,D,0);
    k.custom(new T.BoxGeometry(W,.4,D),new T.MeshStandardMaterial({color:0x10141f,roughness:.85}),0,4.2,0).castShadow=true;
    k.wall(navy,-h+.3,1.6,0,.6,5.6,D);k.wall(navy,h-.15,1.6,0,.3,5.6,D);k.wall(navy,0,1.6,-d+.15,W,5.6,.3);
    const a=dr-orion.wide/2,b=dr+orion.wide/2;
    k.wall(navy,(-h+a)/2,1.6,d-.15,a+h,5.6,.3);k.wall(navy,(b+h)/2,1.6,d-.15,h-b,5.6,.3);k.box(navy,dr,3.5,d-.15,orion.wide,1.8,.3);
    k.custom(new T.PlaneGeometry(W-.9,4.4).rotateX(-Math.PI/2),flooring(W-.9,4.4,"marble"),.15,.01,11.3);
    k.custom(new T.PlaneGeometry(W-.9,18.6).rotateX(-Math.PI/2),flooring(W-.9,18.6,"boards"),.15,.01,-.4);
    k.inside=true;
    // Walnut wainscot under navy walls with a brass rail, downlights in the ceiling, a warm cove round the main room.
    for(const [x,z,w,dd] of [[-h+.61,-.4,.02,18.4],[h-.31,-.4,.02,18.4],[-h+.61,11.3,.02,4.4],[h-.31,11.3,.02,4.4],[.15,d-.31,W-.9,.02]]){
      k.box(walnut,x,.55,z,w,1.1,dd,"paint");k.box(gilt,x,1.12,z,w+.01,.04,dd,"metal");
    }
    for(let x=-5;x<=5;x+=2.5)for(const z of [-4.5,0,4.5])k.box(0xfff0d8,x,3.99,z,.22,.02,.22,"light");
    for(const x of [-4,0,4])k.box(0xfff0d8,x,3.99,11.3,.22,.02,.22,"light");
    lit.push([amber,-h+.64,3.88,-.4,.03,.04,18.4],[amber,h-.34,3.88,-.4,.03,.04,18.4],[amber,.15,3.88,8.86,W-1,.04,.03],[amber,.15,3.88,-9.66,W-1,.04,.03]);

    // The hall: a reception desk by the door, two armchairs and a lamp, the mark on the wall facing the door, and
    // the way on through a curtain.
    k.wall(navy,(-h+.6-2.5)/2,2,9,h-.6-2.5,4,.2);
    k.wall(navy,(-.5+h-.3)/2,2,9,h-.3+.5,4,.2);k.box(navy,-1.5,3.4,9,2,1.2,.2);
    k.box(walnut,3.8,2.2,9.12,3,3,.04,"paint");mark(k,3.8,2.3,9.15,2.2);
    for(const s of [-1,1])k.part("box","paint",0x5a1020,-1.5+s*1.02,1.4,8.84,.34,2.8,.12);
    k.box(walnut,6.4,.55,11.4,.7,1.1,2.6);k.box(0x111114,6.35,1.13,11.4,.86,.06,2.8,"glass");k.box(gilt,6.04,.6,11.4,.02,.04,2.6,"metal");low({x:6.4,z:11.4,w:.9,d:2.8});
    k.part("column","metal",gilt,6.4,1.3,12.3,.05,.3,.05);k.part("column","light",0xffe0b0,6.4,1.5,12.3,.28,.18,.28);
    for(const z of [10.3,12.4])sofa(k,low,-6.7,z,1,Math.PI/2);
    lowTable(k,low,-6.7,11.35,.6,.6);
    k.part("column","metal",gilt,-7.4,.8,9.7,.05,1.6,.05);k.part("column","light",0xffe0b0,-7.4,1.66,9.7,.36,.3,.36);
    k.plant(-7.2,0,13,.9,5);k.block(-7.2,13,.6,.6);k.box(0x5a1020,1.2,.012,11.2,6.6,.01,1.6,"mineral");
    k.box(gilt,-3.2,2.4,d-.32,2.4,1.5,.04,"metal");painting(k,-3.2,2.4,d-.345,2.2,1.3,3).rotation.y=Math.PI;k.box(0xfff0d8,-3.2,3.22,d-.4,.8,.04,.08,"light");

    // The bar down the west wall: walnut and black marble, a brass foot rail, light under the overhang, stools; the
    // whisky in rows on lit shelves behind, the list over them.
    k.box(walnut,-5.7,.55,2.5,.6,1.1,8);k.box(0x111114,-5.62,1.13,2.5,.84,.06,8.2,"glass");k.box(gilt,-5.3,.14,2.5,.04,.05,8,"metal");
    low({x:-5.75,z:2.5,w:1.4,d:8.4});lit.push([amber,-5.22,1.08,2.5,.02,.02,8]);
    for(let z=-1;z<=6.1;z+=1.18){k.part("column","metal",gilt,-4.95,.36,z,.05,.72,.05);k.part("column","paint",0x5a2a16,-4.95,.74,z,.4,.07,.4);}
    k.box(0x2a1a10,-7.5,.5,2.5,.5,1,7);
    for(const y of [1.4,1.95,2.5])k.box(walnut,-7.58,y,2.5,.36,.04,6.6,"paint");
    k.custom(new T.PlaneGeometry(6.6,1.6),glow(0x7a4a1e),-7.77,1.98,2.5).rotation.y=Math.PI/2;
    for(let z=-.8;z<=5.8;z+=1.65)k.box(walnut,-7.6,1.98,z,.36,1.6,.05,"paint");
    for(let i=0;i<48;i++){const z=-.6+(i%16)*.41,y=[1.57,2.12,2.67][i>>4],hh=.2+(i%3)*.04,c=[0x8a4a1a,0xb5652a,0x5a2e12,0xc98a3a,0x2e4a24][(i*7)%5];
      k.part("column","glass",c,-7.55,y-.03,z,.08,hh,.08);k.part("column","glass",c,-7.55,y-.03+hh/2+.05,z,.03,.1,.03);}
    menu(k,-7.74,3.42,2.5,"UÍSQUES",[["Doze anos · dose","R$ 50"],["Dezoito anos","R$ 90"],["Malte da casa","R$ 70"],["Bourbon","R$ 45"]]).rotation.y=Math.PI/2;

    // The lounge down the east wall and in the middle: sofas round low tables on rugs, lamps, pictures over them.
    for(const z of [5.2,-.4]){
      k.box(0x3a1420,5.9,.012,z,3.4,.01,4.2,"mineral");
      sofa(k,low,7.3,z,3,-Math.PI/2);for(const s of [-1,1])sofa(k,low,5.6,z+s*1.55,1,s>0?Math.PI:0);
      lowTable(k,low,5.9,z,.8,1.4);
      k.box(gilt,h-.33,2.3,z,.04,1,1.5,"metal");painting(k,h-.36,2.3,z,1.36,.86,z>0?1:2).rotation.y=-Math.PI/2;k.box(0xfff0d8,h-.42,2.92,z,.08,.04,.6,"light");
    }
    k.box(0x1a2440,1.3,.012,1.6,3.8,.01,3.4,"mineral");
    for(const s of [-1,1])sofa(k,low,1.3,1.6+s*1.15,2,s>0?Math.PI:0,0x5a2a1a);
    lowTable(k,low,1.3,1.6,1.4,.7);
    for(const [x,z] of [[3.1,1.6],[7.5,2.4]]){k.part("column","metal",gilt,x,.45,z,.36,.9,.36);k.part("column","light",0xffe0b0,x,1.05,z,.34,.26,.34);}

    // The stage at the back: low, in walnut with a lit edge, one brass pole, the curtain behind with Orion in it;
    // the doors either side to the cellar and the toilets.
    k.wall(navy,.15,2,-9.8,W-.9,4,.2);
    k.box(0x1a1410,0,.17,-7.7,8,.34,3,"paint");k.custom(new T.PlaneGeometry(8,3).rotateX(-Math.PI/2),flooring(8,3,"boards"),0,.35,-7.7);
    k.floor(0,-7.7,8,3,.35);low({x:0,z:-7.7,w:8,d:3});lit.push([0xffd9a0,0,.3,-6.19,8,.03,.03]);
    k.part("column","metal",gilt,0,2.18,-7.7,.08,3.64,.08);k.part("column","metal",gilt,0,.37,-7.7,.34,.04,.34);
    for(let i=0;i<46;i++)k.part("column","paint",i%2?0x1b2350:0x232c62,-4.5+i*.2,1.9,-9.55+(i%2)*.05,.16,3.8,.16);
    for(const [u,v] of [[.3,.16],[.68,.22],[.47,.06],[.42,.5],[.5,.47],[.58,.44],[.34,.84],[.72,.8]])lit.push([0xe8f0ff,-2.4+u*4.8,3.5-v*2.6,-9.4,.07,.07,.03]);
    for(let i=0;i<24;i++)lit.push([0xb8c8ff,-4.3+((i*3.71)%8.6),.9+((i*1.37)%2.8),-9.42,.035,.035,.02]);
    for(const x of [-3,0,3]){k.box(0x15151a,x,3.88,-6.6,.24,.2,.24,"metal");k.custom(new T.CircleGeometry(.09,16).rotateX(Math.PI/2),glow(0xdfe6ff),x,3.77,-6.6);}
    for(const [x,label] of [[-6.2,"BANHEIROS"],[6.2,"ADEGA"]] as const){k.box(walnut,x,1.05,-9.68,1,2.1,.05,"paint");k.label(label,x,2.35,-9.64,1.1,.24,"#1a1410","#e8c987");}

    neon(k,lit);k.inside=false;
    // Outside: polished dark granite, a bronze door frame under a small canopy with the mark over it, a brass plate, wall
    // lights, two plants, lit blinds in bronze frames, a cornice over the ground floor and a step to the pavement.
    for(const [x,y,w,hh,dd] of [[(-h+a)/2,1.6,a+h,5.6,.01],[(b+h)/2,1.6,h-b,5.6,.01],[dr,3.5,orion.wide,1.8,.01]])k.box(granite,x,y,d+.005,w,hh,dd,"paint");
    k.box(granite,h+.005,1.6,0,.01,5.6,D,"paint");k.box(granite,0,1.6,-d-.005,W,5.6,.01,"paint");
    for(const [x,y,w,hh] of [[a-.05,1.3,.1,2.6],[b+.05,1.3,.1,2.6],[dr,2.63,orion.wide+.2,.1]])k.box(bronze,x,y,d+.02,w,hh,.1,"metal");
    k.box(0x2a241e,dr,2.92,d+.62,2.8,.34,1.25,"metal");for(const x of [dr-.8,dr+.8])k.box(0xfff0d8,x,2.745,d+.62,.16,.02,.16,"light");
    serif(k,"CLUBE ÓRION",dr,2.92,d+1.255,2.6,.3);mark(k,dr,3.72,d+.02,.95,false);
    k.box(gilt,2.45,1.55,d+.01,.52,.36,.02,"metal");k.label("CLUBE ÓRION",2.45,1.62,d+.025,.46,.11,"#b8924a","#2a1d0e");k.label("BAR · LOUNGE",2.45,1.48,d+.025,.46,.08,"#b8924a","#2a1d0e");
    for(const x of [a-.45,b+.45]){k.box(bronze,x,2.3,d+.06,.12,.36,.1,"metal");k.custom(new T.BoxGeometry(.08,.22,.04),glow(0xffd9a0),x,2.3,d+.12);}
    for(const x of [1.7,5.9]){k.plant(x,0,d+.45,1.1,x>3?8:4);k.block(x,d+.45,.7,.7);}
    const blind=new T.MeshBasicMaterial({toneMapped:false,color:0x8a7a6a,map:canvasMap(64,128,c=>{c.fillStyle="#f0d8b0";c.fillRect(0,0,64,128);c.fillStyle="#7a6450";for(let y=0;y<128;y+=8)c.fillRect(0,y,64,3);})});
    for(const x of [-6.4,-3.6,-.8]){
      k.custom(new T.PlaneGeometry(1.5,2.1),blind,x,1.65,d+.02);
      for(const [ox,oy,w,hh] of [[-.8,0,.1,2.3],[.8,0,.1,2.3],[0,1.1,1.7,.1],[0,-1.1,1.7,.1]])k.box(bronze,x+ox,1.65+oy,d+.03,w,hh,.06,"metal");
    }
    k.box(0x3a3836,0,4.5,d+.12,W+.1,.22,.3,"paint");
    k.box(granite,dr,-.6,d+.35,2.4,1.06,.7);k.floor(dr,d+.35,2.4,.7,-.07);
  },
};

export const rooms=[farol,venus,orion,casa,...copaWorkrooms];
export const clubs={venus,orion};
/** Without flags.clubs (src/content/flags.ts) the two clubs stand closed: their buildings and fronts as ever, a shutter
 * down over the door, nobody inside and no counter. */
const staged = new Set<Room>();
export function setStaged(room: Room, on: boolean) {
  if (on) staged.add(room); else staged.delete(room);
  if (room === venus) setPlumaCurtain(on ? 0 : 1);
}
const closed=(r:Room)=>!flags.clubs&&!staged.has(r)&&(r===venus||r===orion);
// Under a room put up where the ground ran uneven, the ground is levelled to the street (regional.ts pads).
for(const r of rooms)if(r.level)region.pads.push({x:r.x,z:r.z,...r.level,level:true});

export function createInteriors(hooks:{ground(x:number,z:number):number;night():number;awayAtMuster():readonly string[]}){
  const group=new T.Group();group.name="Indoor venues";
  // A fixed pool of shadowless lights, always in the scene and moved to the nearest room: the light count never
  // changes, so no material recompiles. Unlit rooms keep them at zero.
  const pool=venueLamps.map(name=>{const l=new T.PointLight(0xffffff,0,8,1.3);l.name=name;group.add(l);return l;});
  const roof=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88});
  const placed=rooms.map(room=>{
    const k=new VenueKit(),lows:Rect[]=[],walls:Rect[]=[],rings:Record<string,T.Mesh>={},wall=k.wall.bind(k);
    // Its walls, outer and inner (the doorways left out of them), for sight and shots to stop at.
    k.wall=(c,x,y,z,w,h,d,f)=>{walls.push({x,z,w,d});wall(c,x,y,z,w,h,d,f);};
    room.build(k,r=>lows.push(r));
    // Closed: a dark shutter fills the doorway in the front wall.
    const shutterRect={x:room.door,z:room.d/2-.15,w:room.wide+.04,d:.34};
    k.inside=false;
    const shutter=room===venus||room===orion?k.custom(new T.BoxGeometry(shutterRect.w,2.62,shutterRect.d),
      new T.MeshStandardMaterial({color:0x24242a,metalness:.55,roughness:.5}),shutterRect.x,1.31,shutterRect.z):undefined;
    if(shutter)shutter.visible=closed(room);
    k.inside=true;
    if(!closed(room))for(const [id,[x,z]] of Object.entries(room.spots))rings[id]=ring(k,{meal:0x4fe36a,stage:0xff4fa8}[id]??0xffb34a,x,z,id==="meal"||id==="dose"?.9:1,.04);
    k.group.name=room.name;
    const fit=k.finish({x:room.x,y:room.y,z:room.z,yaw:room.yaw});
    // Indoors the sky's reflections are mostly shut out.
    k.group.traverse(n=>{const m=(n as T.Mesh).material as T.MeshStandardMaterial|undefined;if(m?.isMeshStandardMaterial&&!m.transparent)m.envMapIntensity=.2;});
    const c=Math.cos(room.yaw),s=Math.sin(room.yaw);
    const local=(x:number,z:number)=>{const dx=x-room.x,dz=z-room.z;return [dx*c-dz*s,dx*s+dz*c];};
    const world=(x:number,z:number)=>({x:room.x+c*x+s*z,z:room.z-s*x+c*z});
    const within=([x,z]:number[])=>Math.abs(x)<room.w/2&&Math.abs(z)<room.d/2;
    // The storeys above: the city's own plain shell on the footprint, from the ground floor's ceiling up.
    const surfaces={walls:[0,1,2,3].map(()=>new Faces()),masonry:new Faces(),glass:new Faces(),display:new Faces(),sign:new Faces()};
    const ring4=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const p=world(a*room.w/2,b*room.d/2);return [p.x,p.z] as [number,number];});
    // A bare room builds its own outside and roof.
    if(!room.bare){
      const top=buildingShell(surfaces,[ring4],"copa",room.seed,room.shell,undefined,()=>room.y+5.05,false);
      surfaces.masonry.tri([ring4[2][0],top,ring4[2][1]],[ring4[1][0],top,ring4[1][1]],[ring4[0][0],top,ring4[0][1]],0xb3aa99);
      surfaces.masonry.tri([ring4[3][0],top,ring4[3][1]],[ring4[2][0],top,ring4[2][1]],[ring4[0][0],top,ring4[0][1]],0xb3aa99);
    }
    const shell=new T.Group();shell.name=room.name+" storeys";
    surfaces.walls.forEach((f,i)=>f.xyz.length&&f.mesh(shell,facadeMaterial(i),"Storeys",true));surfaces.masonry.mesh(shell,roof,"Roof",true);
    group.add(k.group,shell);
    return {room,fit,lows,walls,rings,local,world,within,shell,shutter,shutterRect,inner:k.inner,people:undefined as CastPerson[]|undefined,dark:false};
  });
  const spots:Record<string,Spot>={};
  for(const p of placed)if(!closed(p.room))for(const [id,[x,z]] of Object.entries(p.room.spots))spots[id]=p.world(x,z);
  const near=(p:typeof placed[number],x:number,z:number,r:number)=>Math.hypot(x-p.room.x,z-p.room.z)<Math.hypot(p.room.w,p.room.d)/2+6+r;
  /** The room whose footprint holds this point. */
  const inside=(x:number,z:number)=>placed.find(p=>near(p,x,z,0)&&p.within(p.local(x,z)));

  let away:readonly string[]=[];
  function gather(p:typeof placed[number]){
    const night=hooks.night()>.5;p.dark=night;
    p.people=p.room.guests.filter(g=>!closed(p.room)&&!away.includes(g.id)&&(!g.night||night)).map(g=>{
      const person=new CastPerson(g.id,g.kind,p.fit.group,g.seed),at=p.world(g.x,g.z);
      person.root.position.set(g.x,(p.fit.heightAt(at.x,at.z)??hooks.ground(at.x,at.z))-p.room.y,g.z);person.root.rotation.y=g.yaw;
      if(g.role)person.root.userData.role=g.role;
      if(g.pose)person.pose=g.pose;
      if(g.speaker)rivalFace(person,g.speaker);
      return person;
    });
  }
  // One the street crowd has taken (in a fight, or running) stays the crowd's, as a walker of its own, not the room's.
  function scatter(p:typeof placed[number]){for(const person of p.people??[]){turned.delete(person);if(person.adopted)person.home=undefined;else person.dispose();}p.people=undefined;}
  /** A tipped dancer turns to the player for a few seconds, then back to the room. */
  const turned=new Map<CastPerson,{left:number;yaw:number}>();
  let time=0;
  function wallSpan(ax:number,az:number,bx:number,bz:number){
    let first:{enter:number;exit:number}|undefined;
    // Where the segment enters a rectangle in the room's frame, as a share of the way (0 when it starts inside).
    const enter=(x0:number,z0:number,dx:number,dz:number,q:Rect)=>{
      let t0=0,t1=1;
      for(const [o,v,c,e] of [[x0,dx,q.x,q.w/2],[z0,dz,q.z,q.d/2]]){
        if(!v){if(Math.abs(o-c)>e)return;continue;}
        const a=(c-e-o)/v,b=(c+e-o)/v;t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));
        if(t0>t1)return;
      }
      return {enter:t0,exit:t1};
    };
    for(const p of placed){
      const [x0,z0]=p.local(ax,az),[x1,z1]=p.local(bx,bz),dx=x1-x0,dz=z1-z0;
      if(enter(x0,z0,dx,dz,{x:0,z:0,w:p.room.w,d:p.room.d})===undefined)continue;
      for(const q of p.shutter&&closed(p.room)?[...p.walls,p.shutterRect]:p.walls){const t=enter(x0,z0,dx,dz,q);if(t!==undefined&&(first===undefined||t.enter<first.enter))first=t;}
    }
    return first;
  }
  return {
    group,spots,
    /** Radar dots, one per room. */
    dots:placed.map(p=>({...p.world(0,0),color:p.room.dot,size:4.5})),
    /** Someone with a part to play there (`duda`), while the room's people are out. */
    who:(role:string)=>placed.flatMap(p=>p.people??[]).find(q=>q.root.userData.role===role),
    inside:(x:number,z:number)=>!!inside(x,z),
    /** A tip: the nearest dancer still on her stage turns to the one who gave it. */
    tip(s:Spot){
      const far=(q:CastPerson)=>Math.hypot(q.position.x-s.x,q.position.z-s.z);
      const q=placed.flatMap(p=>p.people??[]).filter(q=>q.root.userData.role==="dancer"&&q.health>0&&!q.adopted).sort((a,b)=>far(a)-far(b))[0];
      if(q)turned.set(q,{left:5,yaw:turned.get(q)?.yaw??q.root.rotation.y});
    },
    /** Where a room's soundsystem plays from, while its people are there. */
    party:()=>{for(const p of placed)if(p.people&&p.room.music&&!staged.has(p.room))return p.world(...p.room.music);},
    /** Under a roof: the helicopter cannot see or shoot in. */
    roofed:(x:number,z:number)=>!!inside(x,z),
    heightAt:(x:number,z:number)=>{for(const p of placed)if(near(p,x,z,0)){const h=p.fit.heightAt(x,z);if(h!==undefined)return h;}},
    /**
     * Walls stop everything; `low` adds the furniture, which stops people but not shots or sight. Nothing car-sized
     * (a respawn's circle) fits in a room; a car driven at a doorway asks `inside` as well (main.ts).
     */
    blocks:(x:number,z:number,r:number,low=false)=>placed.some(p=>{
      if(!near(p,x,z,r))return false;
      const at=p.local(x,z),shut=closed(p.room);
      const touches=(q:Rect)=>{
        const dx=Math.max(Math.abs(at[0]-q.x)-q.w/2,0),dz=Math.max(Math.abs(at[1]-q.z)-q.d/2,0);
        return dx*dx+dz*dz<=r*r;
      };
      return p.fit.blocks(x,z,r)||(r>=1||shut)&&p.within(at)||
        !!p.shutter&&shut&&touches(p.shutterRect)||low&&p.lows.some(touches);
    }),
    /**
     * Where someone at `f` going for `t` should head when one is inside a room and the other is not: the point just
     * outside the doorway, then once lined up with it the point just inside (or the other way round). Undefined when
     * the straight way is the way.
     */
    route(fx:number,fz:number,tx:number,tz:number):Spot|undefined{
      // Through a doorway at x in a wall across the room at z: lined up with it and close, the far side; else the near.
      const pass=(p:typeof placed[number],a:number[],x:number,z:number,wide:number,ahead:boolean)=>{
        const lined=Math.abs(a[0]-x)<wide/2-.45,depth=a[1]-z;
        return p.world(x,z+(ahead?lined&&depth<1.8?-1.6:1.6:lined&&depth>-1.8?1.6:-1.6));
      };
      for(const p of placed){
        if(!near(p,fx,fz,8)&&!near(p,tx,tz,8))continue;
        const a=p.local(fx,fz),from=p.within(a),to=p.within(p.local(tx,tz));
        // Inside, first through the nearest doorway between here and there; one going out heads for the front door's inside.
        const b=from&&!to?[p.room.door,p.room.d/2-1.6]:p.local(tx,tz);
        const gate=from?(p.room.gates??[]).filter(([,z])=>a[1]>z!==b[1]>z).sort((g,h)=>Math.abs(a[1]-g[1])-Math.abs(a[1]-h[1]))[0]:undefined;
        if(gate)return pass(p,a,gate[0],gate[1],gate[2],b[1]<gate[1]);
        if(from!==to)return pass(p,a,p.room.door,p.room.d/2,p.room.wide,to);
      }
    },
    wallSpan,
    cut:(ax:number,az:number,bx:number,bz:number)=>wallSpan(ax,az,bx,bz)?.enter,
    update(dt:number,s:Spot,quiet:boolean,view:Spot=s){
      time+=dt;
      const previousAway=away;away=hooks.awayAtMuster();
      let best:typeof placed[number]|undefined,bestD=120;
      for(const p of placed){
        const d=Math.hypot(s.x-p.room.x,s.z-p.room.z);
        // In a district, shown until its distant massing (regional-skyline.ts) takes over, which draws it there; in
        // the regional city, while its cell is one of the near ones (regional-city.ts), whose massing is then hidden.
        const z=p.room.zone,o=z&&region.offset(z),cell=(v:number)=>Math.floor(v/region.cellSize);
        p.fit.group.visible=p.shell.visible=z&&o?Math.max(Math.abs(s.x-o.x),Math.abs(s.z-o.z))-getDistrict(z).map.extent<470:
          p.room.cell?Math.max(Math.abs(cell(s.x)-cell(p.room.x)),Math.abs(cell(s.z)-cell(p.room.z)))<=2:d<1500;
        // Its furnishings only from as near as its people are about, past which walls, blinds and glass hide them.
        p.inner.visible=d<120;
        if(d<120)p.room.tick?.(dt,s);
        if(p.people&&away!==previousAway&&p.room.guests.some(g=>away.includes(g.id)!==previousAway.includes(g.id)))scatter(p);
        if(p.shutter)p.shutter.visible=closed(p.room);
        const empty=quiet||closed(p.room)||staged.has(p.room);
        if(!empty&&!p.people&&d<120)gather(p);
        else if(p.people&&(empty||d>160||(hooks.night()>.5)!==p.dark&&d>60))scatter(p);
        if(d<bestD){best=p;bestD=d;}
        const pulse=1+.08*Math.sin(time*3.2);
        for(const r of Object.values(p.rings))r.scale.set(pulse,1,pulse);
      }
      if(best)for(const [q,turn] of turned){
        const [x,z]=best.local(s.x,s.z);
        const e=((turn.left-=dt)>0?Math.atan2(x-q.root.position.x,z-q.root.position.z):turn.yaw)-q.root.rotation.y;
        q.root.rotation.y+=Math.atan2(Math.sin(e),Math.cos(e))*Math.min(1,dt*4);
        if(turn.left<-1)turned.delete(q);
      }
      // The lights come up from 120 m to full at 90, as the furnishings come in.
      const back=best?.room.back,behind=!!back&&best!.local(view.x,view.z)[1]<back[0],fade=Math.min(1,(120-bestD)/30);
      pool.forEach((l,i)=>{
        if(l.userData.borrowed)return; // On loan to a streamed room.
        const at=(behind&&back[1][i])||best?.room.lights[i];l.intensity=at?at[4]*fade:0;
        if(at&&best){best.fit.group.localToWorld(l.position.set(at[0],at[1],at[2]));l.color.setHex(at[3]);l.distance=at[5];}
      });
    },
    dispose(){for(const p of placed){scatter(p);p.fit.dispose();p.shell.traverse(n=>(n as T.Mesh).geometry?.dispose());}group.removeFromParent();},
  };
}
