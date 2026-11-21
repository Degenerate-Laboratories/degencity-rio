import type { Road } from "./geography";

type TrafficRoad = Road & { oneway?: 1 | -1; lanes?:number; layer?:number };
interface Junction { x:number; z:number; exits:Lane[]; arms:Set<Junction>; owner:number; until:number }
export interface Lane {
  start:Junction; end:Junction; road:TrafficRoad; dx:number; dz:number; length:number; offset:number; forward:boolean;
  x:number; z:number; endX:number; endZ:number; limit:number; layer:number;
}
export interface Turn { next:Lane; length:number; x1:number; z1:number; x2:number; z2:number }
const speeds:Record<string,number> = {
  residential:8.7, living_street:5.2, service:4.7, tertiary:10, secondary:11.8, primary:13,
  unclassified:8.8, trunk:15.5, primary_link:8, secondary_link:8, tertiary_link:7.5, trunk_link:9, motorway:17.5, motorway_link:10.3,
};
const tile = 96;
const key = (x:number,z:number) => Math.floor(x/tile)+"/"+Math.floor(z/tile);

export function makeNetwork(roads:readonly TrafficRoad[]) {
  const nodes = new Map<string,Junction>(), occupied = new Set<string>();
  const areas = new Map<string,Lane[]>();
  // OSM splits a road at each tunnel mouth or bridge end. Join the exact
  // shared survey vertex there while keeping interior overpasses on separate levels.
  const portals=new Set<string>();
  for(const road of roads) {
    if(!road.layer || !road.points.length || !(road.kind in speeds))continue;
    for(const p of [road.points[0],road.points[road.points.length-1]])portals.add(p.join("/"));
  }
  function node(x:number,z:number,layer:number,endpoint:boolean) {
    const xy=x+"/"+z;
    const level=(endpoint || layer===0) && portals.has(xy) ? "portal" : layer;
    const id = Math.round(x*2)+"/"+Math.round(z*2)+"/"+level;
    let result = nodes.get(id);
    if (!result) { result={x,z,exits:[],arms:new Set(),owner:-1,until:0}; nodes.set(id,result); }
    return result;
  }
  function link(road:TrafficRoad,a:Junction,b:Junction,forward:boolean) {
    const vx=b.x-a.x, vz=b.z-a.z, length=Math.hypot(vx,vz);
    if(length<.75) return;
    const unique = [a.x,a.z,b.x,b.z,road.layer??0].join("/");
    if(occupied.has(unique)) return;
    occupied.add(unique);
    const dx=vx/length, dz=vz/length;
    const offset=road.oneway && (road.lanes??1)===1 ? Math.min(.65,road.width*.12) : Math.min(2.4,road.width*.23);
    const trim=Math.min(length*.22,road.width*.39,4.2);
    const lane:Lane={start:a,end:b,road,dx,dz,forward,length:length-2*trim,offset,layer:road.layer??0,
      x:a.x+dx*trim-dz*offset,z:a.z+dz*trim+dx*offset,
      endX:b.x-dx*trim-dz*offset,endZ:b.z-dz*trim+dx*offset,
      limit:speeds[road.kind]};
    a.exits.push(lane); a.arms.add(b); b.arms.add(a);
    const bins=new Set<string>(), steps=Math.max(1,Math.ceil(length/(tile*.6)));
    for(let i=0;i<=steps;i++) bins.add(key(a.x+vx*i/steps,a.z+vz*i/steps));
    for(const k of bins) { if(!areas.has(k)) areas.set(k,[]); areas.get(k)!.push(lane); }
  }
  for(const road of roads) {
    if(!(road.kind in speeds) || road.width<2.9 || road.points.length<2)continue;
    let previous=node(...road.points[0],road.layer??0,true);
    for(let i=1;i<road.points.length;i++) {
      const next=node(...road.points[i],road.layer??0,i===road.points.length-1);
      if(road.oneway!==-1) link(road,previous,next,true);
      if(road.oneway!==1) link(road,next,previous,false);
      previous=next;
    }
  }
  return {
    nearby(x:number,z:number,radius:number) {
      const found=new Set<Lane>();
      for(let i=Math.floor((x-radius)/tile);i<=Math.floor((x+radius)/tile);i++) {
        for(let j=Math.floor((z-radius)/tile);j<=Math.floor((z+radius)/tile);j++) {
          for(const lane of areas.get(i+"/"+j)??[]) found.add(lane);
        }
      }
      return Array.from(found);
    },
    clearReservations() { for (const n of nodes.values()) { n.owner=-1; n.until=0; } },
  };
}

export function busRoad(lane:Lane) {
  return lane.road.width>=6.5 && /^(primary|secondary|tertiary|trunk|motorway)/.test(lane.road.kind);
}

export function planTurn(current:Lane,random:()=>number,bus=false,toward?:{x:number;z:number}):Turn|undefined {
  const exits=bus?current.end.exits.filter(e=>busRoad(e)&&current.dx*e.dx+current.dz*e.dz>-.50):current.end.exits;
  const options=exits.filter(e=>e.end!==current.start);
  const choices=options.length?options:bus?[]:exits;
  if(!choices.length) return;
  const weights=choices.map(e=>{
    const dot=current.dx*e.dx+current.dz*e.dz;
    const priority=e.road.kind==="service"&&current.road.kind!=="service" ? .23 : 1;
    // A driver heading somewhere takes the exit that points most nearly at it.
    if(toward){
      const tx=toward.x-current.endX,tz=toward.z-current.endZ,far=Math.hypot(tx,tz)||1;
      return Math.exp(5*(e.dx*tx+e.dz*tz)/far);
    }
    return priority*(.38+Math.max(0,dot)*1.4+(current.road.name&&current.road.name===e.road.name?1:0));
  });
  let sample=random()*weights.reduce((a,b)=>a+b,0),i=0;
  while(i<weights.length-1 && sample>weights[i]) sample-=weights[i++];
  const next=choices[i];
  const chord=Math.hypot(next.x-current.endX,next.z-current.endZ);
  const handle=Math.min(5.4,Math.max(.30,chord*.55));
  const turn={next,length:0,x1:current.endX+current.dx*handle,z1:current.endZ+current.dz*handle,
              x2:next.x-next.dx*handle,z2:next.z-next.dz*handle};
  let x=current.endX,z=current.endZ;
  for(let j=1;j<=5;j++){
    const p=turnPose(current,turn,j/5);
    turn.length+=Math.hypot(p.x-x,p.z-z);x=p.x;z=p.z;
  }
  turn.length=Math.max(.08,turn.length);
  return turn;
}

export function turnPose(lane:Lane, turn:Turn, t:number) {
  const u=1-t, a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;
  const x=a*lane.endX+b*turn.x1+c*turn.x2+d*turn.next.x;
  const z=a*lane.endZ+b*turn.z1+c*turn.z2+d*turn.next.z;
  const tx=u*u*(turn.x1-lane.endX)+2*u*t*(turn.x2-turn.x1)+t*t*(turn.next.x-turn.x2);
  const tz=u*u*(turn.z1-lane.endZ)+2*u*t*(turn.z2-turn.z1)+t*t*(turn.next.z-turn.z2);
  return {x,z,yaw:Math.atan2(tx,-tz)};
}
