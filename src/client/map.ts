import { getDistrict, opened, type District, type Point } from "../world/geography";
import { beachView } from "../world/coastal-sites";
import type { ControllerState } from "../world/controller";
import {uiText} from "./ui-text";
import {galeao,referenceLandmarks} from "./map-landmarks";
import {runways,links,exits} from "../world/runways";
import {privateRunway} from "./private-airstrip";
import {mapPointer,type MapView} from "./map-viewport";

const charts = new WeakMap<District,HTMLCanvasElement>();

function chart(district: District) {
  const cached = charts.get(district);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 960;
  const ctx = tile.getContext("2d")!;
  ctx.fillStyle = "#233d33";
  ctx.fillRect(0,0,tile.width,tile.height);
  const factor = tile.width/(2*district.map.extent);
  ctx.translate(tile.width/2,tile.height/2);
  ctx.scale(factor,factor);
  function area(rings:Point[][],color:string) {
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach(([x,z],i)=>i===0 ? ctx.moveTo(x,z) : ctx.lineTo(x,z));
      ctx.closePath();
    }
    ctx.fillStyle=color;
    ctx.fill("evenodd");
  }
  for (const rings of district.map.greens) area(rings,"#36553a");
  for (const rings of district.map.sands) area(rings,"#bcb087");
  for (const rings of district.map.water) area(rings,"#224b57");
  for (const building of district.map.buildings) if(!opened.has(building.id))area(building.rings,"#526457");
  ctx.lineCap="round"; ctx.lineJoin="round";
  for (const road of district.roads) {
    ctx.beginPath();
    road.points.forEach(([x,z],i)=> i===0 ? ctx.moveTo(x,z) : ctx.lineTo(x,z));
    ctx.strokeStyle=road.width<4 ? "#a4ad8b" : "#d2d4ba";
    ctx.lineWidth=Math.max(.7,road.width*.5);
    ctx.stroke();
  }
  charts.set(district,tile);
  return tile;
}

import {region} from "../world/regional";
import {archesView} from "../world/lapa-aqueduct";
import {landmarks,raceAt,venueAt,type MapStop} from "./destinations";
import {circuits,circuitCourse} from "../world/circuits";
import type {DistrictId} from "../world/geography";
/** Where a traveller arrives. At a race start that is on the forecourt side of the road, level with the line. */
export const stopPose=(id:MapStop)=>{
  const race=raceAt(id);
  if(race)return {x:race.x-race.fz*race.side*(race.half+3),z:race.z+race.fx*race.side*(race.half+3),yaw:race.yaw};
  const venue=venueAt(id);if(venue)return venue.at;
  return id==="arches"?archesView:id==="beach"?beachView:region.spawn(id as DistrictId);
};

let atlas:HTMLCanvasElement|undefined;
const bounds=region.bounds;
const areaWidth=bounds.maxX-bounds.minX, areaHeight=bounds.maxZ-bounds.minZ;
function regionalChart() {
  if(atlas)return atlas;
  atlas=document.createElement("canvas");
  const density=2048/Math.max(areaWidth,areaHeight);
  atlas.width=Math.ceil(areaWidth*density);atlas.height=Math.ceil(areaHeight*density);
  const ctx=atlas.getContext("2d")!;
  ctx.scale(density,density);ctx.translate(-bounds.minX,-bounds.minZ);
  function polygon(rings:Point[][],fill:string) {
    ctx.beginPath();for(const ring of rings){ring.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));ctx.closePath();}
    ctx.fillStyle=fill;ctx.fill("evenodd");
  }
  polygon([region.boundary],"#3d5348");
  for(const p of region.green)polygon(p,"#536d50");
  for(const p of region.water)polygon(p,"#245160");
  // The island is authored separately from the surveyed coastline.
  const {x,z,halfWidth,halfLength}=privateRunway;
  ctx.beginPath();ctx.ellipse(x,z,104,halfLength+66,0,0,Math.PI*2);
  ctx.fillStyle="#536d50";ctx.fill();ctx.strokeStyle="#bcb087";ctx.lineWidth=12;ctx.stroke();
  ctx.fillStyle="#e1d5ae";ctx.fillRect(x-halfWidth,z-halfLength,2*halfWidth,2*halfLength);
  for(const road of region.roads) {
    ctx.beginPath();road.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));
    ctx.strokeStyle=road.width>=9?"#e1d5ae":road.width>=4?"#a1ac94":"#738875";
    ctx.lineWidth=Math.max(3,road.width*.88);ctx.stroke();
  }
  for(const r of runways){
    ctx.save();ctx.translate(r.x,r.z);ctx.rotate(r.heading);
    ctx.fillStyle="#708368";ctx.fillRect(Math.sign(r.taxi)*14-61,-r.length-14,122,r.length+28);
    ctx.fillStyle="#e1d5ae";ctx.fillRect(-r.width/2,-r.length,r.width,r.length);
    ctx.fillRect(r.taxi-9,-r.length+56,18,r.length-112);
    for(const t of exits(r))ctx.fillRect(Math.min(0,r.taxi),-t-8,Math.abs(r.taxi),16);
    ctx.restore();
  }
  ctx.lineWidth=14;ctx.strokeStyle="#aca997";
  for(const l of links){
    ctx.beginPath();ctx.moveTo(l.x,l.z);ctx.lineTo(l.endX,l.endZ);ctx.stroke();
  }
  // Race circuits, each in its own colour.
  circuits.forEach((c,i)=>{
    try{
      const plan=circuitCourse(c.id);
      ctx.beginPath();plan.points.forEach((p,k)=>k?ctx.lineTo(p.x,p.z):ctx.moveTo(p.x,p.z));if(plan.closed)ctx.closePath();
      ctx.strokeStyle=["#ff6b5e","#5ed1ff","#ffd24a","#7dea8b"][i%4];ctx.lineWidth=12;ctx.lineJoin="round";ctx.globalAlpha=.85;ctx.stroke();ctx.globalAlpha=1;
    }catch(error){console.warn("Circuit unavailable",c.id,error);}
  });
  return atlas;
}

export type MapLocation={
  id:string;
  name:string;
  description:string;
  at:{x:number;z:number};
  stop?:MapStop;
  dot?:string;
};
export const mapLocations:MapLocation[]=[
  ...referenceLandmarks,
  ...landmarks.map(place=>({...place,at:stopPose(place.id),stop:place.id,dot:raceAt(place.id)?"#42e3ff":venueAt(place.id)?.dot})),
];

type LabelBox={left:number;right:number;top:number;bottom:number};
const overlaps=(a:LabelBox,b:LabelBox)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const labelOffsets:Point[]=[[11,-9],[-11,-9],[11,13],[-11,13],[11,-25],[-11,-25],[11,30],[-11,30],[11,-43],[-11,-43]];
type Pin={x:number;z:number;color:string;size?:number};
type Hit={place:MapLocation;x:number;y:number;r:number;label?:LabelBox};
const mapPins:{x:number;y:number;index:number}[]=[];
const hits:Hit[]=[];

export function hitMapPin(canvas:HTMLCanvasElement,event:MouseEvent){
  const {x,y}=mapPointer(canvas,event);
  let best=9,index=-1;
  for(const pin of mapPins){
    const distance=Math.hypot(pin.x-x,pin.y-y);
    if(distance<best){best=distance;index=pin.index;}
  }
  return index;
}

export function hitLandmark(canvas:HTMLCanvasElement,event:MouseEvent) {
  const {x,y}=mapPointer(canvas,event);
  const label=hits.find(({label})=>label&&x>=label.left&&x<=label.right&&y>=label.top&&y<=label.bottom);
  if(label)return label.place;
  let best=11,place:MapLocation|undefined;
  for(const hit of hits){
    const distance=Math.abs(Math.hypot(x-hit.x,y-hit.y)-hit.r);
    if(distance<best){best=distance;place=hit.place;}
  }
  return place;
}

/** Both the crop and the off-map landmark share the same north-up metre grid. */
function drawLocator(ctx:CanvasRenderingContext2D,box:LabelBox,selected:boolean) {
  const {left,right,top,bottom}=box;
  const scale=(bottom-top-42)/(bounds.maxZ-galeao.at.z);
  const x=left+16,y=top+23;
  const cityX=x+(bounds.minX-galeao.at.x)*scale,cityY=y+(bounds.minZ-galeao.at.z)*scale;
  const accent=selected?"#ffcd77":"#bde8dc";
  ctx.save();
  ctx.fillStyle="#102321";ctx.fillRect(left,top,right-left,bottom-top);
  ctx.strokeStyle=selected?accent:"#51726a";ctx.lineWidth=1;
  ctx.strokeRect(left+.5,top+.5,right-left-1,bottom-top-1);
  ctx.drawImage(regionalChart(),cityX,cityY,areaWidth*scale,areaHeight*scale);
  ctx.beginPath();
  for(const [wx,wz] of region.boundary)ctx.lineTo(x+(wx-galeao.at.x)*scale,y+(wz-galeao.at.z)*scale);
  ctx.closePath();ctx.strokeStyle="#94af9b";ctx.stroke();
  ctx.fillStyle=accent;
  ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();
  ctx.font="bold 15px system-ui";ctx.fillText("Galeão · BAGL",x+13,y+4);
  ctx.font="600 13px system-ui";ctx.fillStyle="#e4e6d4";
  ctx.fillText(uiText("Landmark only"),x+13,y+22,right-x-20);
  ctx.fillText(uiText("Play area"),cityX+areaWidth*scale+8,cityY+areaHeight*scale/2+4,right-cityX-areaWidth*scale-14);
  ctx.restore();
  hits.push({place:galeao,x,y,r:0,label:box});
}

function drawLandmarks(ctx:CanvasRenderingContext2D,px:(x:number)=>number,pz:(z:number)=>number,selected:string|undefined,measure:number,fullMap:boolean){
  const {width,height}=ctx.canvas;
  hits.length=0;
  const labels:LabelBox[]=[
    {left:0,right:24,top:0,bottom:24},
    {left:0,right:12+Math.max(measure,35),top:height-34,bottom:height},
  ];
  const locator={left:width-198,right:width-12,top:12,bottom:158};
  if(fullMap)labels.push(locator);
  const places=[...mapLocations].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
  for(const place of places){
    const x=px(place.at.x),y=pz(place.at.z);
    if(x>=4&&x<=width-4&&y>=4&&y<=height-4)hits.push({place,x,y,r:place.dot?6:0});
  }
  const dots=hits.map(({x,y})=>({left:x-5,right:x+5,top:y-5,bottom:y+5}));
  ctx.font="600 14px system-ui";ctx.textBaseline="middle";
  for(const hit of hits){
    const {place,x,y}=hit,isSelected=place.id===selected;
    const color=isSelected?"#ffcd77":place.stop?"#f3edd3":"#bde8dc";
    const name=uiText(place.name),textWidth=ctx.measureText(name).width;
    for(const [dx,dy] of labelOffsets){
      const left=dx>0?x+dx:x+dx-textWidth,top=y+dy-8;
      const box={left:left-2,right:left+textWidth+2,top,bottom:top+16};
      if(box.left<2||box.right>width-2||top<0||box.bottom>height||labels.some(b=>overlaps(b,box))||(!isSelected&&dots.some(b=>overlaps(b,box))))continue;
      labels.push(box);hit.label=box;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);
      ctx.strokeStyle=place.dot??color;ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle=color;ctx.textAlign="left";ctx.strokeStyle="#192f2c";ctx.lineWidth=4;
      ctx.strokeText(name,left,y+dy);ctx.fillText(name,left,y+dy);
      break;
    }
  }
  // Draw rings before solid dots so two venues sharing a point are still visible.
  for(const {place,x,y,r} of [...hits].sort((a,b)=>b.r-a.r)){
    const isSelected=place.id===selected;
    const color=isSelected?"#ffcd77":place.stop?"#f3edd3":"#bde8dc";
    ctx.beginPath();ctx.arc(x,y,r?(isSelected?7.5:r):isSelected?5:3,0,Math.PI*2);
    if(place.dot){
      ctx.strokeStyle="#0b1513";ctx.lineWidth=4.5;ctx.stroke();
      ctx.strokeStyle=isSelected?color:place.dot;ctx.lineWidth=2.5;ctx.stroke();
    }else{ctx.fillStyle=color;ctx.fill();}
  }
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  if(fullMap)drawLocator(ctx,locator,selected===galeao.id);
}

/** `blips` mark responders and the helicopter on the radar, in their own colours. */
export function drawRegionMap(canvas:HTMLCanvasElement,state:ControllerState,selected?:string,route:Point[] = [],blips:Pin[]=[],routeColor="#ffbd61",overview?:MapView) {
  const ctx=canvas.getContext("2d")!,w=canvas.width,h=canvas.height;
  const {x,z,scale}=overview??{x:state.x,z:state.z,scale:1.24};
  const px=(wx:number)=>w/2+(wx-x)*scale,pz=(wz:number)=>h/2+(wz-z)*scale;
  ctx.fillStyle="#192f2c";ctx.fillRect(0,0,w,h);
  ctx.drawImage(regionalChart(),px(bounds.minX),pz(bounds.minZ),areaWidth*scale,areaHeight*scale);
  if(!overview){
    const id=region.districtAt(x,z);
    if(id){const off=region.offset(id),district=getDistrict(id),ext=district.map.extent;
      ctx.drawImage(chart(district),px(off.x-ext),pz(off.z-ext),2*ext*scale,2*ext*scale);}
    else {
      const seen=new Set();
      ctx.strokeStyle="#c1c6ad";ctx.lineCap="round";
      for(let rx=x-110;rx<=x+150;rx+=45)for(let rz=z-85;rz<=z+130;rz+=45)for(const seg of region.segmentsAt(rx,rz)){
        if(seen.has(seg))continue;seen.add(seg);
        ctx.lineWidth=Math.max(1.5,seg.road.width*.6*scale);ctx.beginPath();ctx.moveTo(px(seg.a[0]),pz(seg.a[1]));ctx.lineTo(px(seg.b[0]),pz(seg.b[1]));ctx.stroke();
      }
    }
    // A job's route, over the streets.
    if(route.length){ctx.beginPath();route.forEach(([a,b],i)=>i?ctx.lineTo(px(a),pz(b)):ctx.moveTo(px(a),pz(b)));ctx.lineWidth=4;ctx.lineJoin="round";ctx.lineCap="round";ctx.strokeStyle=routeColor;ctx.stroke();}
  }else{
    ctx.beginPath();route.forEach(([a,b],i)=>i?ctx.lineTo(px(a),pz(b)):ctx.moveTo(px(a),pz(b)));
    ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeStyle=routeColor;ctx.stroke();
  }
  const metres=[1000,500,200,100,50].find(distance=>distance*scale<=105)??50;
  if(overview)drawLandmarks(ctx,px,pz,selected,metres*scale,overview.zoom===1);
  if(state.mode!=="drive"){
    ctx.strokeStyle="#8de8ed";ctx.lineWidth=2;ctx.strokeRect(px(state.carX)-3.5,pz(state.carZ)-2.5,7,5);
  }
  if(overview)mapPins.length=0;
  for(const [index,b] of blips.entries()){
    const sx=px(b.x),sz=pz(b.z);
    if(overview&&(sx<0||sz<0||sx>w||sz>h))continue;
    // Off the edge of the radar a blip sits on the rim, pointing the way.
    const bx=Math.max(5,Math.min(w-5,sx)),bz=Math.max(5,Math.min(h-5,sz));
    if(overview)mapPins.push({x:bx,y:bz,index});
    ctx.beginPath();ctx.arc(bx,bz,b.size??4,0,Math.PI*2);ctx.fillStyle=b.color;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle="#0b1513";ctx.stroke();
  }
  ctx.save();ctx.translate(px(state.x),pz(state.z));ctx.rotate(state.heading);
  ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,6);ctx.lineTo(0,4);ctx.lineTo(-5,6);ctx.closePath();ctx.fillStyle="#ffca73";ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle="#152d29";ctx.stroke();ctx.restore();
  ctx.fillStyle="#e4e6d4";ctx.font="bold 13px system-ui";ctx.fillText("N",9,18);
  if(overview){ctx.fillRect(12,h-14,metres*scale,2);ctx.fillText(metres===1000?"1 km":metres+" m",12,h-21);}
}

// A north-up crop of the same streets as the radar. Keep its pins independent of
// the hit targets on the expanded map. A nearby lead can share Léo's position.
type ChartPoint={x:number;z:number};
export function drawPhoneMap(canvas:HTMLCanvasElement,from:ChartPoint,leads:(ChartPoint|undefined)[],active:number,route:Point[],waypoint?:ChartPoint){
  const ctx=canvas.getContext("2d")!,w=canvas.width,h=canvas.height;
  const xs=[from.x],zs=[from.z];
  for(const p of [...leads,waypoint])if(p){xs.push(p.x);zs.push(p.z);}
  for(const [x,z] of route){xs.push(x);zs.push(z);}
  const x=Math.min(...xs),z=Math.min(...zs),width=Math.max(...xs)-x,height=Math.max(...zs)-z;
  const scale=Math.min((w-100)/Math.max(350,width),(h-94)/Math.max(220,height));
  const px=(a:number)=>w/2+(a-x-width/2)*scale,pz=(b:number)=>h/2+(b-z-height/2)*scale;
  ctx.fillStyle="#192f2c";ctx.fillRect(0,0,w,h);
  ctx.drawImage(regionalChart(),px(bounds.minX),pz(bounds.minZ),areaWidth*scale,areaHeight*scale);
  ctx.fillStyle="#07181935";ctx.fillRect(0,0,w,h);
  const gold="#ffce54",ink="#152121",target=waypoint??leads[active];
  if(target&&route.length){
    ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(px(from.x),pz(from.z));
    for(const [a,b] of route)ctx.lineTo(px(a),pz(b));
    ctx.lineTo(px(target.x),pz(target.z));
    ctx.strokeStyle=ink;ctx.lineWidth=10;ctx.stroke();ctx.strokeStyle=waypoint?"#ff7290":gold;ctx.lineWidth=6;ctx.stroke();
  }
  function dot(x:number,y:number,r:number,color:string,outline:string){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=4;ctx.strokeStyle=outline;ctx.stroke();
  }
  const occupied=[[px(from.x),pz(from.z)]],markers:{x:number;z:number;i:number}[]=[];
  dot(px(from.x),pz(from.z),11,"#409fff","#fff");
  if(waypoint)dot(px(waypoint.x),pz(waypoint.z),10,"#ff7290",ink);
  ctx.font="bold 25px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
  leads.forEach((at,i)=>{
    if(!at)return;
    const a=px(at.x),b=pz(at.z);
    let u=a,v=b;
    // Offset a label, never the destination, when two stops are close.
    for(let k=0;k<12&&occupied.some(([l,t])=>Math.hypot(u-l,v-t)<44);k++){
      u=Math.max(24,Math.min(w-24,a+Math.cos(k*Math.PI/4)*(49+Math.floor(k/8)*45)));
      v=Math.max(24,Math.min(h-24,b+Math.sin(k*Math.PI/4)*(49+Math.floor(k/8)*45)));
    }
    occupied.push([u,v]);markers.push({x:u,z:v,i});
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(u,v);ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
    dot(u,v,21,i===active?gold:"#abe4db",ink);
    ctx.fillStyle=ink;ctx.fillText(String(i+1),u,v+1);
  });
  return (e:MouseEvent)=>{
    const bounds=canvas.getBoundingClientRect();
    const u=(e.clientX-bounds.left)*w/bounds.width,v=(e.clientY-bounds.top)*h/bounds.height;
    return markers.find(m=>Math.hypot(u-m.x,v-m.z)<=25)?.i;
  };
}
