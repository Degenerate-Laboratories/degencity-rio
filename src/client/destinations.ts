import type { DistrictId } from "../world/geography";
import { region } from "../world/regional";
import { raceStarts } from "../world/circuits";
import { rooms, clubs } from "./interiors";
import { flags } from "../content/flags";
import { sites, tint } from "./venues";

export const destinations: { id: DistrictId; name: string; description: string }[] = [
  { id: "lapa", name: "Lapa", description: "Climb the tiled stairway from the Lapa street front toward Santa Teresa." },
  { id: "hillside", name: "Santa Marta", description: "Follow the pedestrian lanes and changes of level on the Botafogo hillside." },
  { id: "copa", name: "Copacabana", description: "Drive the avenue beside the beach, then turn inland between the apartment façades." },
  { id: "marina", name: "Marina da Glória", description: "Walk out along the dock and step aboard the charter yacht." },
  { id: "estate", name: "Hillside estate", description: "Explore the reception and terraces of a fictional party house." },
  { id: "airport", name: "Santos Dumont", description: "Arrive at the public terminal forecourt by the bay." },
];

/** Race start venues appear on the map as their own stops: "race-" and the circuit id. */
export const raceStops = raceStarts.map(r => ({id: ("race-" + r.id) as `race-${string}`, name: "Race · " + r.name, description: r.blurb + " The cars line up under the gantry beside Posto Onda."}));
export const raceAt = (id: string) => raceStarts.find(r => "race-" + r.id === id);

type Pose={x:number;z:number;yaw:number};
/** A point in a venue's own frame (+z out of its front), in the world. */
const frame=(o:Pose,x:number,z:number)=>({x:o.x+Math.cos(o.yaw)*x+Math.sin(o.yaw)*z,z:o.z-Math.sin(o.yaw)*x+Math.cos(o.yaw)*z});
/** The car at the near kerb of the nearest drivable road, pointing the way the traffic on that side runs. */
export function kerb(p:{x:number;z:number}):Pose|undefined{
  const {s,t}=region.nearbyRoad(p.x,p.z,true);if(!s)return;
  const [ax,az]=s.a,[bx,bz]=s.b,qx=ax+(bx-ax)*t,qz=az+(bz-az)*t,l=Math.hypot(p.x-qx,p.z-qz)||1,nx=(p.x-qx)/l,nz=(p.z-qz)/l,off=s.road.width/2-1.3;
  let yaw=Math.atan2(bx-ax,az-bz);
  if(s.road.oneway?s.road.oneway<0:Math.cos(yaw)*nx+Math.sin(yaw)*nz<0)yaw+=Math.PI;
  return {x:qx+nx*off,z:qz+nz*off,yaw};
}
/** Arriving at a venue: at x, z in its frame facing tx, tz (its door or its ring), the car at the kerb unless given. */
function arrive(o:Pose,[x,z]:number[],[tx,tz]:number[],car?:Pose){
  const at=frame(o,x,z),to=frame(o,tx,tz);
  return {at:{...at,yaw:Math.atan2(to.x-at.x,at.z-to.z)},car:car??kerb(at)};
}
const [farol]=rooms,{venus,orion}=clubs,hex=(c:number)=>"#"+c.toString(16).padStart(6,"0");
/** The money venues (venues.ts, interiors.ts) as map stops, each pinned in its radar dot's colour. */
export const venueStops=[
  {id:"gun-shop" as const,name:"Armaria Tiro Certo",dot:hex(tint.gun),description:"Walk up to the counter window of the gun kiosk on the Joaquim Silva plaza. Guns, and magazines for those you own, for cash.",...arrive(sites.gun,[0,6.5],[0,3.3])},
  {id:"paint-shop" as const,name:"Pintura Rápida Copa",dot:hex(tint.paint),description:"The car waits in the paint booth over Xavier da Silveira. A new colour from R$ 500 loses the police once they cannot see you.",
    ...arrive(sites.paint,[2.6,0],[0,0],{...frame(sites.paint,0,0),yaw:-sites.paint.yaw})},
  {id:"farol" as const,name:farol.name,dot:farol.dot,description:"Walk in from the beach side of the bar on the Lido corner. A prato feito at the counter is R$ 15; Gerente Duda at the pass has deliveries.",...arrive(farol,[farol.door,13],[farol.door,farol.d/2])},
  // The clubs only with flags.clubs.
  ...(flags.clubs?[
  {id:"venus" as const,name:venus.name,dot:venus.dot,description:"Climb the steps off Avenida Atlântica past the doorman into the club. The dancers on the stage take R$ 20 tips.",...arrive(venus,[venus.door,14.5],[venus.door,venus.d/2])},
  {id:"orion" as const,name:orion.name,dot:orion.dot,description:"Find the bronze door of the lounge on a short Arpoador street. The bar pours whisky at R$ 50 a dose.",...arrive(orion,[orion.door,16.5],[orion.door,orion.d/2])},
  ]:[]),
];
export const venueAt=(id:string)=>venueStops.find(v=>v.id===id);

export const landmarks = [
  ...destinations,
  ...raceStops,
  {id:"beach" as const,name:"Copacabana Beach",description:"Step onto Copacabana sand beside the Atlantic surf. Avenida Atlântica and its striped promenade run behind the beach."},
  {id:"arches" as const,name:"Arcos da Lapa",description:"Enter Praça Cardeal Câmara beside the two arcades of the Carioca Aqueduct. Walk through the openings beneath the Santa Teresa tram line."},
  ...venueStops.map(({id,name,description})=>({id,name,description})),
];
export type MapStop = (typeof landmarks)[number]["id"];

export const stopDistrict=(id:MapStop):DistrictId=>{
  const race=raceAt(id),venue=venueAt(id)?.at;
  if(venue)return region.districtAt(venue.x,venue.z)??region.nearestDistrict(venue.x,venue.z);
  return race?region.nearestDistrict(race.x,race.z):id==="arches"?"lapa":id==="beach"?"copa":id as DistrictId;
};
