import {babilonia} from "../world/babilonia";
import { getDistrict, type District, type Point } from "../world/geography";
import { beachView } from "../world/coastal-sites";
import type { ControllerState } from "../world/controller";
import {uiText} from "./ui-text";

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
  for (const building of district.map.buildings) area(building.rings,"#526457");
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
  for(const road of region.roads) {
    ctx.beginPath();road.points.forEach(([x,z],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));
    ctx.strokeStyle=road.width>=9?"#e1d5ae":road.width>=4?"#a1ac94":"#738875";
    ctx.lineWidth=Math.max(3,road.width*.88);ctx.stroke();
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

const labelShift:Record<string,Point>={lapa:[-30,-2],arches:[-30,-18],marina:[28,5],airport:[20,-8],hillside:[-26,5],estate:[-33,6],copa:[-24,-12],beach:[26,4],
  "race-tuneis":[-24,8],"race-reboucas":[-24,14],"race-aterro":[26,4],"race-atlantica":[28,-2],"race-lapa":[24,-2],
  "gun-shop":[-30,20],"paint-shop":[24,-20],farol:[22,-6],venus:[-26,6],orion:[32,20]};
const mapPins:{x:number;y:number}[]=[];
export function hitMapPin(canvas:HTMLCanvasElement,event:MouseEvent){
  const rect=canvas.getBoundingClientRect(),x=(event.clientX-rect.left)*canvas.width/rect.width,y=(event.clientY-rect.top)*canvas.height/rect.height;
  let best=16,index=-1;mapPins.forEach((pin,i)=>{const d=Math.hypot(pin.x-x,pin.y-y);if(d<best){best=d;index=i;}});return index;
}
const hits:{id:MapStop;x:number;y:number;r?:number}[]=[];
export function hitStop(canvas:HTMLCanvasElement,event:MouseEvent) {
  const rect=canvas.getBoundingClientRect(),px=(event.clientX-rect.left)*canvas.width/rect.width,py=(event.clientY-rect.top)*canvas.height/rect.height;
  // A venue pin is a ring, hit on the ring: a place's dot inside it wins in the middle.
  const d=(m:typeof hits[number])=>Math.abs(Math.hypot(px-m.x,py-m.y)-(m.r??0));
  return hits.filter(m=>Math.hypot(px-m.x,py-m.y)<20).sort((a,b)=>d(a)-d(b))[0]?.id;
}
/** `blips` mark responders and the helicopter on the radar, in their own colours. */
export function drawRegionMap(canvas:HTMLCanvasElement,state:ControllerState,selected?:MapStop,route:Point[] = [],blips:{x:number;z:number;color:string;size?:number}[]=[],routeColor="#ffbd61",overview=!!selected) {
  const ctx=canvas.getContext("2d")!,w=canvas.width,h=canvas.height;
  const scale=overview?Math.min((w-46)/areaWidth,(h-30)/areaHeight):1.24;
  const x=overview?(bounds.maxX+bounds.minX)/2:state.x,z=overview?(bounds.maxZ+bounds.minZ)/2:state.z;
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
    ctx.lineWidth=3;ctx.lineJoin="round";ctx.strokeStyle="#ffbd61";ctx.stroke();
    hits.length=0;ctx.font="600 15px system-ui";ctx.lineWidth=3;
    // Venues first, so a place's dot stays visible inside a venue ring.
    for(const place of [...landmarks].sort((a,b)=>+!!venueAt(b.id)-+!!venueAt(a.id))) {
      const p=stopPose(place.id),sx=px(p.x),sz=pz(p.z),[dx,dz]=labelShift[place.id]??[22,-10];
      const color=place.id===selected?"#ffcd77":"#f3edd3",dot=venueAt(place.id)?.dot;
      ctx.beginPath();ctx.moveTo(sx,sz);ctx.lineTo(sx+dx,sz+dz);ctx.strokeStyle=dot??color;ctx.lineWidth=1;ctx.stroke();
      // A venue: a hollow ring in its radar dot's colour, edged dark.
      ctx.beginPath();ctx.arc(sx,sz,dot?(place.id===selected?7.5:6):place.id===selected?5:3,0,Math.PI*2);
      if(dot){ctx.strokeStyle="#0b1513";ctx.lineWidth=4.5;ctx.stroke();ctx.strokeStyle=place.id===selected?color:dot;ctx.lineWidth=2.5;ctx.stroke();}
      else{ctx.fillStyle=color;ctx.fill();}
      ctx.fillStyle=color;
      ctx.textAlign=dx<0?"right":"left";ctx.textBaseline="middle";ctx.strokeStyle="#192f2c";ctx.lineWidth=4;
      const tx=sx+dx+(dx<0?-3:3),tz=sz+dz;
      const name=uiText(place.name);
      ctx.strokeText(name,tx,tz);ctx.fillText(name,tx,tz);
      hits.push({id:place.id,x:sx,y:sz,r:dot?6:0},{id:place.id,x:tx+(dx<0?-1:1)*ctx.measureText(name).width/2,y:tz});
    }
    ctx.textAlign="left";ctx.textBaseline="alphabetic";
    const label="Morro da Babilônia",tx=px(babilonia.x)+8,tz=pz(babilonia.z)-18;
    ctx.font="600 13px system-ui";ctx.strokeStyle="#192f2c";ctx.lineWidth=4;ctx.fillStyle="#f3edd3";
    ctx.strokeText(label,tx,tz);ctx.fillText(label,tx,tz);
  }
  if(state.mode!=="drive"){
    ctx.strokeStyle="#8de8ed";ctx.lineWidth=2;ctx.strokeRect(px(state.carX)-3.5,pz(state.carZ)-2.5,7,5);
  }
  if(overview)mapPins.length=0;
  for(const b of blips){
    // Off the edge of the radar a blip sits on the rim, pointing the way.
    const bx=Math.max(5,Math.min(w-5,px(b.x))),bz=Math.max(5,Math.min(h-5,pz(b.z)));
    if(overview)mapPins.push({x:bx,y:bz});
    ctx.beginPath();ctx.arc(bx,bz,b.size??4,0,Math.PI*2);ctx.fillStyle=b.color;ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle="#0b1513";ctx.stroke();
  }
  ctx.save();ctx.translate(px(state.x),pz(state.z));ctx.rotate(state.heading);
  ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,6);ctx.lineTo(0,4);ctx.lineTo(-5,6);ctx.closePath();ctx.fillStyle="#ffca73";ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle="#152d29";ctx.stroke();ctx.restore();
  ctx.fillStyle="#e4e6d4";ctx.font="bold 13px system-ui";ctx.fillText("N",9,18);
  if(overview){const measure=1000*scale;ctx.fillRect(12,h-14,measure,2);ctx.fillText("1 km",12,h-21);}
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
  if(target){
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
