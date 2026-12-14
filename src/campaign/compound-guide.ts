import {corujaSite as site,eastApproach,eastStair,siteDistance} from "../world/coruja-site";
import {eastGate} from "./coruja-set";
import {bedroomEntry,bedroomStair} from "./raid-checkpoint";
import {escortPath} from "./raid-squad";

type Point=[number,number];
type Spot={x:number;z:number};
const point=(p:Spot):Point=>[p.x,p.z];
const local=(x:number,z:number):Point=>[site.x+x,site.z+z];
const same=(a:Spot,b:Spot)=>a.x===b.x&&a.z===b.z;

// The street graph ends at the walls. Keep the guide on the same walkable
// landings as the escort and use the stair centreline before turning upstairs.
export function compoundGuide(from:Spot,to:Spot):Point[]|undefined{
  if(siteDistance(from.x,from.z)>6)return;
  if(same(to,eastGate))return [point(eastApproach),local(eastStair.x,eastStair.landingZ),point(eastGate)];
  if(same(to,bedroomStair))return escortPath();
  const tx=to.x-site.x,tz=to.z-site.z;
  if(tx<=-35||tx>=-20||tz<=-27||tz>=-12.6)return;
  const x=from.x-site.x,z=from.z-site.z;
  if(x< -19.5&&z< -12.6)return [point(from),point(to)];
  const path:Point[]=[];
  if(z> -3.55&&x< -23)path.push(local(-29,27),local(-29,-3.55));
  path.push(point(bedroomStair),point(bedroomEntry));
  if(!same(to,bedroomEntry))path.push(point(to));
  return path;
}
