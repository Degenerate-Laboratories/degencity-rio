import {beteSite,lidoKerb,sabiaSite,workplaceMark} from "../world/copa-workplaces";
import {region} from "../world/regional";
import {eastApproach,siteDistance} from "../world/coruja-site";
import {barParking,nearBoteco} from "./rival-places";
import {boreYaw,tunnel,tunnelMark} from "./rival-ambush";
import type {Place} from "./types";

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
