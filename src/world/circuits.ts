import {region,segmentProjection} from "./regional";
import {roadLevel} from "./street-plan";

/** A street race: a start venue beside the road and the waypoints its line passes through, in order. */
export interface Circuit {
  id:string;name:string;blurb:string;
  /** Laps return to the start. A sprint ends at its last waypoint. */
  closed:boolean;
  /** Which side of the road the start venue stands on, seen along the race direction: 1 right, -1 left. */
  side:1|-1;
  /** Points the line passes through. The first is the start line. The road graph supplies everything between. */
  via:[number,number][];
}
export interface CoursePoint {x:number;y:number;z:number;half:number}

export const circuits:Circuit[]=[
  {id:"tuneis",name:"Três Túneis",blurb:"Down the Copacabana beachfront, under the hill by Túnel Velho, round Botafogo bay and home through Pasmado and Túnel Novo.",closed:true,side:1,
    via:[[137,5737],[-466,6153],[-953,5786],[-1199,5069],[-73,3991],[130,4526],[387,5187],[504,5418]]},
  {id:"reboucas",name:"Rebouças",blurb:"Botafogo's main street to the bay, up Laranjeiras to Cosme Velho, then two kilometres of tunnel to the lagoon and back over Humaitá.",closed:true,side:1,
    via:[[-1023,4189],[-335,3500],[-1707,2553],[-2419,2714],[-2607,4860]]},
  {id:"aterro",name:"Aterro",blurb:"Flat out up the park expressway to Santos Dumont, back down the far carriageway and round Botafogo bay.",closed:true,side:1,
    via:[[574,1904],[840,-369],[838,-388],[551,1898],[-285,3495],[-270,3496]]},
  {id:"atlantica",name:"Atlântica",blurb:"A sprint up the beachfront from the fort to Leme with the sea on the right.",closed:false,side:1,
    via:[[-1041,7697],[-1,5849],[1381,5230]]},
  {id:"lapa",name:"Volta da Lapa",blurb:"A lap of Lapa: down Augusto Severo to Largo da Lapa, along Mem de Sá, back up past the stair through Joaquim Silva.",closed:true,side:1,
    via:[[252.8,77.4],[263.4,3.1],[269.1,-49.3],[271.9,-83.8],[224.6,-116.4],[121.2,-139.4],[74.7,-173.2],[53.5,-185.8],[86,-108.3],[95.5,-90.1],[-2.3,-4.4],[20.3,37.4],[54.6,87.5],[150.6,90.2],[204.1,78.4]]},
];

/** Where a race lines up: a point on the road, the direction of travel and the forecourt beside it. */
export interface RaceStart {
  id:string;name:string;blurb:string;x:number;y:number;z:number;
  /** Unit direction of travel, and the same as a clockwise heading from north. */
  fx:number;fz:number;yaw:number;half:number;side:1|-1;
  pad:{x:number;z:number;r:number;y:number};
}
const PAD=17;
export const raceStarts:RaceStart[]=circuits.map(c=>{
  const s=region.nearbyRoad(...c.via[0],true).s!,t=segmentProjection(...c.via[0],s).t,turn=s.road.oneway===-1?-1:1;
  const fx=(s.b[0]-s.a[0])/s.length*turn,fz=(s.b[1]-s.a[1])/s.length*turn,x=s.a[0]+(s.b[0]-s.a[0])*t,z=s.a[1]+(s.b[1]-s.a[1])*t;
  const half=s.road.width/2,ground=region.terrainHeight(x,z),reach=half+PAD+1;
  const pad={x:x-fz*c.side*reach,z:z+fx*c.side*reach,r:PAD,y:ground};
  region.pads.push(pad);
  return {id:c.id,name:c.name,blurb:c.blurb,x,y:ground+roadLevel,z,fx,fz,yaw:Math.atan2(fx,-fz),half,side:c.side,pad};
});

/** The line through a list of waypoints as points about 8 m apart, with road-surface height and half-width at each. */
export function courseThrough(via:[number,number][],closed=false){
  const line:[number,number][]=[];
  const stops=closed?[...via,via[0]]:via;
  for(let i=1;i<stops.length;i++){
    const leg=region.route({x:stops[i-1][0],z:stops[i-1][1]},{x:stops[i][0],z:stops[i][1]});
    if(leg.length<2)throw new Error(`No road from waypoint ${stops[i-1]} to ${stops[i]}`);
    line.push(...leg.slice(line.length?1:0));
  }
  if(closed)line.pop();
  // Even 4 m steps, then a 20 m running mean: junction corners become curves a car can hold.
  const even:[number,number][]=[],n=line.length,at=(i:number)=>line[closed?(i%n+n)%n:Math.max(0,Math.min(n-1,i))];
  for(let i=0;i<(closed?n:n-1);i++){
    const a=at(i),b=at(i+1),steps=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/4));
    for(let j=0;j<steps;j++)even.push([a[0]+(b[0]-a[0])*j/steps,a[1]+(b[1]-a[1])*j/steps]);
  }
  if(!closed)even.push(line[n-1]);
  const m=even.length,pick=(i:number)=>even[closed?(i%m+m)%m:Math.max(0,Math.min(m-1,i))],points:CoursePoint[]=[];
  let last:number|undefined;
  for(let i=0;i<m;i+=2){
    let x=0,z=0;for(let k=-2;k<=2;k++){x+=pick(i+k)[0]/5;z+=pick(i+k)[1]/5;}
    // Where roads cross at different levels, stay on the one the line was already on. A street deck follows the
    // graded ground; a bridge, a tunnel or a stacked road follows its own grade.
    let best:CoursePoint|undefined;const levels:[number,number][]=[];
    for(const s of region.segmentsAt(x,z)){
      if(!region.grade.has(s.road))continue;
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=Math.max(0,Math.min(1,((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz)));
      if(Math.hypot(x-s.a[0]-dx*t,z-s.a[1]-dz*t)>s.road.width/2+3)continue;
      const along=s.along+t*s.length,deck=!region.grade.piece(s.road,along).kind;
      const y=(deck?region.terrainHeight(x,z):region.grade.height(s.road,along))+roadLevel;
      levels.push([y,s.road.width/2]);
      if(!best || (last!==undefined && Math.abs(y-last)<Math.abs(best.y-last)))best={x,y,z,half:s.road.width/2};
    }
    // At a junction the line is as wide as the widest road meeting there on its level, not the side street's width.
    if(best)for(const [y,half] of levels)if(Math.abs(y-best.y)<.3 && half>best.half)best.half=half;
    if(!best)throw new Error(`The line leaves the road at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    points.push(best);last=best.y;
  }
  return points;
}

const plans=new Map<string,{points:CoursePoint[];closed:boolean}>();
/** The racing line of a circuit, worked out once. */
export function circuitCourse(id:string){
  const known=plans.get(id);if(known)return known;
  const c=circuits.find(c=>c.id===id)!,plan={points:courseThrough(c.via,c.closed),closed:c.closed};
  plans.set(id,plan);
  return plan;
}
