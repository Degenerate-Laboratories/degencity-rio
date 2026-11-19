import * as T from "three/webgpu";
import type {HillsideDoor} from "./hillside-grade";
import {doorDimensions} from "./hillside-buildings";
import {createHillsideLanes} from "./hillside-lanes";
import { District, hash, pedestrianRoads } from "./geography";
import { VenueKit } from "./venue-kit";
import { inOpenPlaza } from "./street-detail-plaza";
import { FacadePanels, shopSignAtlas, streetTexture } from "./street-detail-materials";

export interface StreetFrontage {x:number;z:number;nx:number;nz:number;width:number;ground:number;seed:number;roof:number;centerX:number;centerZ:number;door?:HillsideDoor}
function hillsideDoor(k:VenueKit,windows:FacadePanels,signs:FacadePanels,d:HillsideDoor,seed:number){
  const {x,z,nx,nz,y}=d,rx=nz,rz=-nx,yaw=Math.atan2(nx,nz);
  const {width:w,height:h,shop}=doorDimensions(d,seed);
  const palette=[0x476660,0x7a6750,0x566c76,0x63784d,0x765842];
  const fit=(side:number,out:number,up:number,wide:number,high:number,deep:number,color:number,finish:"paint"|"metal"|"mineral"|"glass"="paint")=>
    k.part("box",finish,color,x+rx*side+nx*out,y+up,z+rz*side+nz*out,wide,high,deep,0,yaw);
  // The measured footprint terminates at the opening. A recess, two reveals and
  // a door plane give it depth from both sides of the narrow pedestrian lane.
  for(const sign of [-1,1]){
    fit(sign*(w/2-.045),-.13,h/2,.09,h,.30,0xbcad94,"mineral");
    fit(sign*(w/2+.052),.022,h/2,.10,h+.08,.085,0xc1b29b,"mineral");
  }
  fit(0,-.12,h-.045,w,.09,.30,0xb1a18b,"mineral");
  fit(0,-.12,.042,w,.084,.29,0x9b9582,"mineral");
  if(shop){
    windows.panel(x-nx*.282,y+.15,z-nz*.282,nx,nz,w-.16,h-.24,[.591,.63,.339,.287]);
    fit(0,.0,.79,w-.05,.11,.47,0xa89068);
    signs.panel(x+nx*.064,y+h+.1,z+nz*.064,nx,nz,Math.min(w+.22,2.63),.31,
      [(seed%2)*.5+.004,.75-Math.floor((seed%8)/2)*.25+.003,.492,.243]);
    fit(0,.29,h+.01,w+.20,.095,.74,palette[seed%5]);
    for(let i=0;i<7;i++)fit((i-3)*.14,.10,.967,.096,.23,.088,[0x6c8863,0xa67b48,0xc9a75b][i%3],"glass");
  }else{
    const color=palette[seed%5];
    fit(0,-.219,h*.5,w-.13,h-.2,.058,color);
    if(seed%3){
      for(const yy of [.55,1.53])fit(0,-.182,yy,w*.76,.74,.039,color);
      fit(w*.29,-.13,.97,.035,.16,.075,0x99978a,"metal");
    }else{
      fit(0,-.177,h*.71,w*.68,.67,.044,0x50676a,"glass");
      for(let i=0;i<6;i++)fit(0,-.134,h*.60+i*.101,w*.7,.026,.053,color);
    }
    if(seed%5===2){
      fit(-w*.34,.045,h+.29,.19,.23,.16,0x5a6663,"metal");
      fit(-w*.34,.124,h+.27,.122,.122,.033,0xcac4a0,"glass");
    }
  }
  if(seed%7===0 && d.width>1.9)k.plant(x+rx*d.width*.36+nx*.31,y,z+rz*d.width*.36+nz*.31,.54+(seed%5)*.08,seed);
  if(seed%8===4){
    const endY=y+h+.95;
    k.beam(0x898777,[x-rx*w*.62+nx*.06,y+.19,z-rz*w*.62+nz*.06],[x-rx*w*.62+nx*.06,endY,z-rz*w*.62+nz*.06],.029);
  }
}
function streetFronts(k:VenueKit,d:District,fronts:StreetFrontage[]) {
  if(!d.hillside)return;
  const windows=new FacadePanels(),signs=new FacadePanels();
  for(const {seed,roof,centerX,centerZ,door} of fronts){
    if(Number.isFinite(roof) && seed%3===0) {
      const size=.78+(seed%11)*.036,tx=centerX,tz=centerZ;
      k.part("column","paint",0x465d71,tx,roof+size*.52,tz,size*1.36,size,size*1.36);
      for(const t of [.13,.41,.68,.99])k.part("column","paint",0x364d61,tx,roof+size*t,tz,size*1.41,.036,size*1.41);
      k.part("ball","paint",0x516778,tx,roof+size*1.03,tz,size*1.47,size*.32,size*1.47);
      k.beam(0xaaa38d,[tx+size*.6,roof+.16,tz],[tx+size*.88,roof+.16,tz],.034);
    }
    if(Number.isFinite(roof) && seed%8===1) {
      const tx=centerX,tz=centerZ;
      k.beam(0x5c5d55,[tx,roof,tz],[tx+.13,roof+2.37,tz],.022);
      for(const h of [1.64,1.78,2.12,2.25])k.beam(0x848b83,[tx-.51,roof+h,tz],[tx+.74,roof+h,tz],.014);
    }
    if(door)hillsideDoor(k,windows,signs,door,seed);
  }
  if(windows.xyz.length) k.custom(windows.geometry(),new T.MeshStandardMaterial({map:streetTexture("storefront"),roughness:.81}));
  if(signs.xyz.length) k.custom(signs.geometry(),new T.MeshStandardMaterial({map:shopSignAtlas(),roughness:.82}));
}

function streetSigns(k:VenueKit,d:District) {
  const used=new Set<string>(), panels=new FacadePanels(), names:string[]=[];
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=1024;
  const brush=canvas.getContext("2d")!;
  for(const road of d.roads) {
    if(!road.name || pedestrianRoads.has(road.kind) || !road.points.length || names.length===32 || used.has(road.name))continue;
    for(let i=1;i<road.points.length;i++) {
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<8)continue;
      const nx=dz/len,nz=-dx/len,x=a[0]+dx*.27+nx*(road.width*.5+.84),z=a[1]+dz*.27+nz*(road.width*.5+.84);
      if(d.isReserved(x,z) || (d.id==="lapa" && inOpenPlaza(x,z,1.5)) || !d.canMove(x,z,.26) || d.isWater(x,z)) continue;
      const name=road.name,slot=names.length,col=slot%4,row=Math.floor(slot/4),y=d.groundHeight(x,z);
      k.beam(0x7e8880,[x,y,z],[x,y+2.67,z],.038);
      brush.fillStyle="#365a77";brush.fillRect(col*256,row*128,256,128);brush.lineWidth=3;
      brush.strokeStyle="#d9e5df";brush.strokeRect(col*256+4,row*128+4,248,120);
      brush.fillStyle="#e7ece3";brush.textAlign="center";brush.textBaseline="middle";
      brush.font="bold 28px sans-serif";brush.fillText(name,col*256+128,row*128+58,237);
      brush.font="16px sans-serif";brush.fillText(d.name,col*256+128,row*128+94,230);
      for(const sign of [-1,1]) panels.panel(x+nx*.06*sign,y+2.18,z+nz*.06*sign,nx*sign,nz*sign,1.48,.52,[col*.25+.001,1-(row+1)/8+.001,.248,.123]);
      names.push(name);used.add(name);break;
    }
  }
  if(!names.length)return;
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  k.custom(panels.geometry(),new T.MeshStandardMaterial({map:tex,roughness:.55,metalness:.12}));
}

function shoreKiosk(d:District):T.Group | undefined {
  const road=d.roads.find(r=>r.name.includes("Calçadão") && r.points.length>=2);
  if(!road)return;
  const targetX=d.spawn.x+Math.sin(d.spawn.yaw)*29, targetZ=d.spawn.z-Math.cos(d.spawn.yaw)*29;
  let hit:{x:number;z:number;yaw:number}|undefined, best=Infinity;
  for(let i=1;i<road.points.length;i++) {
    const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;
    if(l2<1)continue;
    const t=Math.max(0,Math.min(1,((targetX-a[0])*dx+(targetZ-a[1])*dz)/l2));
    const l=Math.sqrt(l2),sign=dz>=0?1:-1,nx=sign*dz/l,nz=-sign*dx/l;
    const x=a[0]+dx*t+nx*6.7,z=a[1]+dz*t+nz*6.7,dist=Math.hypot(x-targetX,z-targetZ);
    if(dist>best||!d.canMove(x,z,.35)||d.isWater(x,z))continue;
    best=dist;hit={x,z,yaw:Math.atan2(-nx,-nz)};
  }
  if(!hit)return;
  const k=new VenueKit(),p=new FacadePanels();
  k.box(0x847d68,0,.12,0,5.45,.22,4.25);
  k.wall(0xd2c8b0,0,1.26,0,4.35,2.36,2.7);
  p.store(0,.22,1.363,0,1,3.93,2.15,0);
  k.custom(p.geometry(),new T.MeshStandardMaterial({map:streetTexture("storefront"),roughness:.82}));
  for(const side of [-1,1]){
    for(let i=0;i<12;i++)k.box(i%2?0xd5c4a2:0x927d62,side*2.19,1.35,-1.23+i*.22,.065,2,.16);
    k.beam(0x76776b,[side*2.7,.25,1.94],[side*2.7,2.91,1.94],.051);
  }
  k.part("column","mineral",0xd8d2bb,0,2.93,0,6.7,.25,5.05);
  k.part("column","paint",0x557466,0,2.81,0,6.64,.10,5);
  k.box(0x8c8069,0,1.13,1.62,4.5,.105,.57);
  k.label("COCO  •  SUCOS",0,2.48,1.383,3.1,.40,"#41665b","#f0e1b8");
  for(let i=0;i<9;i++) k.part("ball","paint",[0x92a153,0xadac5c,0x829550][i%3],.65+(i%3)*.22,1.26+Math.floor(i/6)*.12,1.61+Math.floor(i/3)%2*.15,.25,.26,.25);
  for(const x of [-1.77,-.87,-.02]) {
    k.part("column","metal",0x888579,x,.48,2.17,.08,.62,.08);
    k.part("column","paint",0xa57a4d,x,.81,2.17,.49,.085,.49);
  }
  return k.finish({x:hit.x,y:d.groundHeight(hit.x,hit.z),z:hit.z,yaw:hit.yaw}).group;
}

function plazaEdge(kit:VenueKit,d:District) {
  // The eastern boundary of way 1051292313 runs parallel to the footway.
  const alongX=.29,alongZ=.957, yaw=-Math.atan2(alongZ,alongX);
  for(const [x,z] of [[-10.2,-308],[-8.4,-302.1]]) {
    const near=d.nearestRoad(x,z,true);
    if(!inOpenPlaza(x,z) || (near.road && near.distance<near.road.width*.5+1))continue;
    const y=d.groundHeight(x,z)+.12;
    const part=(along:number,across:number,h:number,w:number,rise:number,depth:number,color:number)=>{
      kit.part("box","mineral",color,x+alongX*along-alongZ*across,y+h,z+alongZ*along+alongX*across,w,rise,depth,0,yaw);
    };
    for(const side of [-.74,.74])part(side,0,.22,.19,.42,.49,0x858278);
    for(let slat=0;slat<5;slat++)part(0,-.22+slat*.106,.46,1.98,.074,.083,slat%2?0x7f684e:0x89765d);
    for(const side of [-.77,.77])part(side,-.23,.68,.055,.51,.055,0x50584f);
    for(const h of [.68,.82])part(0,-.24,h,1.98,.104,.059,0x88725b);
  }
}

export function createStreetDetails(d:District, fronts:StreetFrontage[]) {
  const kit=new VenueKit();
  streetFronts(kit,d,fronts);streetSigns(kit,d);
  if(d.id==="hillside")createHillsideLanes(kit,d);
  if(d.id==="lapa")plazaEdge(kit,d);
  const group=kit.finish({x:0,y:0,z:0,yaw:0}).group;
  group.name=d.name+" local street fittings";
  if(d.id==="copa"){
    const kiosk=shoreKiosk(d);
    if(kiosk)group.add(kiosk);
  }
  return group;
}
