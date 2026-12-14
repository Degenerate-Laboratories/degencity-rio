import {beteSite,lidoKerb,sabiaSite,workplaceMark} from "../world/copa-workplaces";
import {region,segmentProjection,type Segment} from "../world/regional";
import {isSurfaceStreet} from "../world/street-plan";
import {eastApproach,siteDistance} from "../world/coruja-site";
import {barParking,nearBoteco} from "./rival-places";
import {boreYaw,tunnel,tunnelMark} from "./rival-ambush";
import type {Place} from "./types";

/** Keep the starter car on a street outside the arrival shot. A foot
 * destination may be on sand, inside a building or well off the road. */
export function arrivalParking(at:Place,bike?:{x:number;z:number},heading=at.arrivalHeading){
  const nearby=new Set<Segment>();
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    for(const seg of region.segmentsAt(at.x+i*48,at.z+j*48))nearby.add(seg);
  }
  let best:{x:number;z:number;yaw:number}|undefined,score=Infinity;
  for(const seg of nearby){
    if(!isSurfaceStreet(seg.road)||seg.road.width<5.5||seg.length<6||seg.road.kind==="motorway")continue;
    const {t}=segmentProjection(at.x,at.z,seg);
    const dx=(seg.b[0]-seg.a[0])/seg.length,dz=(seg.b[1]-seg.a[1])/seg.length;
    const side=((at.x-seg.a[0])*dz-(at.z-seg.a[1])*dx>=0?1:-1)*(seg.road.width/2-1.25);
    for(const shift of [0,24,-24]){
      const along=Math.max(3,Math.min(seg.length-3,t*seg.length+shift));
      const x=seg.a[0]+along*dx+dz*side,z=seg.a[1]+along*dz-dx*side;
      const d=Math.hypot(x-at.x,z-at.z);
      const ahead=heading!==undefined&&(x-at.x)*Math.sin(heading)-(z-at.z)*Math.cos(heading)>d*.5;
      const cost=Math.abs(d-26)+(ahead?20:0);
      if(d<15||cost>=score||bike&&Math.hypot(x-bike.x,z-bike.z)<6)continue;
      if(!region.canMove(x,z,1.1,true)||region.isOcean(x,z))continue;
      best={x,z,yaw:Math.atan2(dx,-dz)};score=cost;
    }
  }
  return best;
}

/** Park parallel to the kerb on the visitor's side. Leave room to dismount at a shop or a meeting. */
export function kerbParking(at:Place){
  const road=region.nearbyRoad(at.x,at.z,true),seg=road.s;
  if(!seg)return;
  const dx=(seg.b[0]-seg.a[0])/seg.length,dz=(seg.b[1]-seg.a[1])/seg.length;
  const x=seg.a[0]+dx*road.t*seg.length,z=seg.a[1]+dz*road.t*seg.length;
  const side=((at.x-x)*dz-(at.z-z)*dx>=0?1:-1)*Math.max(0,seg.road.width/2-.65);
  const parked={x:x+dz*side,z:z-dx*side,yaw:Math.atan2(dx,-dz)};
  if(Math.hypot(parked.x-at.x,parked.z-at.z)<4){
    const along=road.t<.5?4:-4;
    parked.x+=along*dx;parked.z+=along*dz;
  }
  return parked;
}

export const eastKerb={x:eastApproach.x+3.4,z:eastApproach.z-2,yaw:1.48};

export function rivalParking(at:Place,step:number){
  if(Math.hypot(at.x-lidoKerb.x,at.z-lidoKerb.z)<2)return {...lidoKerb,yaw:-2};
  // Park along the kerb beyond the window so the dismount clears both the front door and the dispatch bay.
  for(const site of [sabiaSite,beteSite]){
    if(Math.hypot(at.x-site.x,at.z-site.z)<9)return kerbParking(workplaceMark(site,site.w/2+2,site.d/2,"Shop kerb"));
  }
  if(nearBoteco(at.x,at.z))return barParking;
  if(Math.hypot(at.x-tunnel.x,at.z-tunnel.z)<20)
    return {...tunnelMark(2,-11,"Tunnel kerb"),yaw:-boreYaw};
  if(step>=9&&siteDistance(at.x,at.z)<12)return eastKerb;
  return kerbParking(at);
}
