import {noCivilianWalks} from "./base-zones";
import {Group} from "three";
import {CastPerson,civilianId} from "../client/cast-person";
import type { DrivingSurface } from "./driving";
import type { getDistrict } from "./geography";

import {buildStreetWalks, walkPosition, type WalkPath} from "./pedestrian-routes";

type District = ReturnType<typeof getDistrict>;
type Anchor = { id: string; x: number; y: number; z: number };
type Route = { x: number; z: number; dx: number; dz: number; length: number; yaw: number; social: boolean; walk?: WalkPath };
function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function streetRoutes(district: District, surface: DrivingSurface): Route[] {
  return buildStreetWalks(district.roads, surface, district.spawn).map(walk => {
    const {x,z,yaw} = walkPosition(walk, 0);
    return {x,z,yaw,dx:Math.sin(yaw),dz:Math.cos(yaw),length:walk.length,social:false,walk};
  });
}

function plazaRoutes(district:District):Route[] {
  if(district.id!=="lapa")return [];
  // Pedestrian desire lines across the paved square run tangential to the arcades.
  const pairs=[[-49,-263,-75,-280],[-60,-245,-70,-237],[-71,-258,-62,-280],
    [-47,-280,-30,-293],[-77,-266,-82,-247],[-65,-230,-42,-229],[-60,-249,-46,-267]];
  return pairs.map(([x,z,ex,ez])=>{
    const length=Math.hypot(ex-x,ez-z),dx=(ex-x)/length,dz=(ez-z)/length;
    return {x,z,dx,dz,length,yaw:Math.atan2(dx,dz),social:false};
  });
}

function stairRoutes(anchors: Anchor[], surface: DrivingSurface): Route[] {
  const foot = anchors.find(anchor => anchor.id === "lapa.steps.foot");
  const top = anchors.find(anchor => anchor.id === "lapa.steps.overlook");
  if (!foot || !top) return [];
  const span = Math.hypot(top.x-foot.x, top.z-foot.z);
  const dx = (top.x-foot.x)/span, dz = (top.z-foot.z)/span;
  const routes: Route[] = [];
  // Keep the center clear while locals climb between adjacent landings.
  for (const [start, length, offset] of [[3.5,8,-1.45],[13,12,1.2],[28,8,-.95]]) {
    const x = foot.x + dx*start - dz*offset, z = foot.z + dz*start + dx*offset;
    let clear = true;
    for (let d=0; d<=length; d+=.5) {
      if (!surface.canMove(x+dx*d,z+dz*d,.23,false)) { clear=false; break; }
    }
    if (clear) routes.push({x,z,dx,dz,length,yaw:Math.atan2(dx,dz),social:false});
  }
  return routes;
}

function partyRoutes(anchors: Anchor[], surface: DrivingSurface) {
  const result: Route[] = [];
  for (const anchor of anchors) {
    if (!["marina.yacht.reception","marina.yacht.salon","estate.terrace","estate.reception"].includes(anchor.id)) continue;
    const random = seeded(hash(anchor.id));
    const target = anchor.id.startsWith("estate") ? 6 : 4;
    const people: Route[] = [];
    for (let attempt = 0; attempt < 70 && people.length < target; attempt++) {
      const angle = random() * Math.PI * 2, r = 1 + random() * 2.5;
      const x = anchor.x + r * Math.sin(angle), z = anchor.z + r * Math.cos(angle);
      if (!surface.canMove(x,z,.28,false) || Math.abs(surface.groundHeight(x,z) - anchor.y) > .35 ||
          people.some(other => Math.hypot(x-other.x,z-other.z) < .82)) continue;
      people.push({x,z,dx:0,dz:0,length:0,yaw:angle+Math.PI,social:true});
    }
    result.push(...people);
  }
  return result;
}

export function createPopulation(district:District,surface:DrivingSurface,anchors:Anchor[],origin:{x:number;z:number}) {
  const group=new Group();
  group.name="District residents";
  const routes=[...stairRoutes(anchors,surface),...partyRoutes(anchors,surface),...plazaRoutes(district),...streetRoutes(district,surface)];
  const actors=routes.map((route,index)=>{
    const seed=hash(district.id+":"+index),random=seeded(seed);
    const person=new CastPerson(civilianId(seed,route.social?"cast":undefined),"district",group,seed);
    return {person,route,pace:.75+random()*.62,offset:random()*(route.length||8)};
  });
  const streetUsers=actors.filter(a=>a.route.walk).map(a=>a.person.root.position);
  let clock=0;
  function update(dt:number){
    clock+=Math.min(.15,dt);
    for(const actor of actors){
      if(actor.person.health<=0||actor.person.adopted)continue;
      const {pace,offset,route}=actor,root=actor.person.root;
      const legTime = route.length / pace, cycle = 2 * (legTime + 1.7);
      const time = (clock + offset / pace) % cycle;
      const returning = time > legTime + 1.7;
      const leg = returning ? time - legTime - 1.7 : time;
      const moving = !route.social && leg < legTime;
      actor.person.pose=moving?"walk":"idle";
      actor.person.speed=moving?pace/1.25:1;
      const distance = route.social ? 0 : returning ? route.length - Math.min(route.length,leg*pace) : Math.min(route.length,leg*pace);
      const at = route.walk ? walkPosition(route.walk, distance) : {
        x:route.x+route.dx*distance, z:route.z+route.dz*distance, yaw:route.yaw,
      };
      const {x,z} = at;
      root.visible=!noCivilianWalks(x+origin.x,z+origin.z);
      const yaw = at.yaw + (returning ? Math.PI : 0);
      const turning = moving || route.social ? 0 : Math.min(1,(leg-legTime)/1.7);
      root.rotation.y = route.social ? route.yaw : yaw + turning*Math.PI;
      root.position.set(x,surface.groundHeight(x,z),z);
    }
  }
  update(0);
  return {group,streetUsers,update,dispose(){actors.forEach(a=>a.person.adopted||a.person.dispose());group.removeFromParent();}};
}
