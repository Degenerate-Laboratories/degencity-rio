import {marinaGarage} from "./marina-garage-plan";
import {sabiaSite,beteSite} from "./copa-workplaces";
import {berthPoint, berthLocal, charterBerth, marinaLandHeight, marinaQuayBlocks} from "./marina-shore";
import {plazaGround} from "./regional-landmark-ground";
import {HillsideGrade} from "./hillside-grade";
import {beachElevation,isPromenadeFacility,seaFloor} from "./beach-ground";
import {districtData as raw} from "./map-data";
import clearance from "./data/district-clearance.json";
import sourceURL from "./data/districts.json?url";

export type DistrictId = "lapa" | "hillside" | "copa" | "marina" | "estate" | "airport";
export type Point = [number, number];
export const collapsedFootprints=new WeakSet<Point[][]>();
export type Pose = { x: number; z: number; yaw: number };
export interface Road { id: string; name: string; kind: string; width: number; points: Point[]; oneway?: 1|-1; lanes?: number; layer?: number; bridge?: boolean; tunnel?: boolean }
export interface Building { id: string; rings: Point[][]; height: number; type: string; edges?:number[] }
interface Data {
  origin: Point; extent: number; roads: Road[]; buildings: Building[];
  water: Point[][][]; greens: Point[][][]; sands: Point[][][]; skyline: number[];
  terrain: {size: number; values: number[]};
}
export const worldDataUrl = sourceURL;
export const districtNames: Record<DistrictId, string> = {
  lapa: "Lapa", hillside: "Santa Marta", copa: "Copacabana",
  marina: "Marina da Glória", estate: "Santa Teresa", airport: "Santos Dumont",
};
const data = raw as unknown as Record<DistrictId, Data>;
/** Mapped buildings an authored venue stands in place of: neither drawn nor solid, in a district
 * (way ids) or the regional city (row ids). */
// The mapped house at the top of Santa Marta whose place Léo and Luana's room takes (interiors.ts `casa`).
// The Tabajaras survey houses the gang compound's wings stand in place of (campaign/gang-compound.ts): the party laje's
// house, the rehearsal roof's, Bar do Jurandir, the stash house, and two sheds on the beco to the party laje. Dropped by
// id so the slope under them keeps its survey heights; a forecourt pad would cut a terrace into a 1:1 hillside.
export const gangOpened = ["-971167","-973385","-964159","-2134005","-982658","-991229","-2133530","-964160","-994221","-987922","-2133478","-972755","-991166","-991168",
  // The back route (S1) through the houses: its new beco and the stair landings.
  "-984148","-2133485","-971166","-984135","-985774","-991073","-988469"];
export const opened = new Set(["way/1047144243/0","1046905675","way/1019888803/0","94053123",sabiaSite.way,beteSite.way,marinaGarage.id,...gangOpened]);
const copaX=(data.copa.origin[0]-data.lapa.origin[0])*111320*Math.cos(data.lapa.origin[1]*Math.PI/180);
const copaZ=(data.lapa.origin[1]-data.copa.origin[1])*110760;
for(const building of data.copa.buildings){
  if(isPromenadeFacility(building.rings[0],copaX,copaZ))opened.add(building.id);
}
/** Aurélio's crew yard: a level, drivable terrace cut at road height into the slope west of the top hairpin of the
 * Ladeira dos Tabajaras (campaign/rival-places.ts). A forecourt pad (regional.ts) levels it and keeps houses off. */
export const tabajarasYard={x:-1309.5,z:5160,r:12,y:58.1};
/** Os Marimbondos' compound on the Copacabana face of the Tabajaras (docs/GANG-ROUTE.md §3, campaign/gang-places.ts).
 * The boca sits on the Ladeira's first bend, its frame along the road uphill. The quadra is a 28 × 16 m court cut into
 * the slope beside the quadra bend, its long side on the road (local −z), levelled to the gate. The Casa do Neblina is
 * a four-storey house at the top of stair 535846712, its front to the south. Every place is over 365 m from
 * Bar do Aurélio (tabajarasYard). */
export const gangCompound={
  boca:{x:-812,z:5636,yaw:2.232},
  quadra:{x:-1038.2,z:5463.7,yaw:2.7506,y:29.9,w:28,d:16},
  casa:{x:-945,z:5397,yaw:0,y:99.8,w:10,d:10},
  // The wings (S2). Each `y` is the walking surface: a roof flush with the beco on its uphill edge, or a floor at its door.
  /** The party laje: a 14 × 11 m roof on the face's east edge, its north edge flush with the beco from stair 535846712. */
  party:{x:-905,z:5452,yaw:0,y:77,w:14,d:11},
  /** The rehearsal roof: a bare 9 × 8 m laje west of stair 535846712, flush with the beco on its east edge. */
  rehearsal:{x:-975,z:5470,yaw:0,y:57.5,w:9,d:8},
  /** Bar do Jurandir: on the downhill side of the Ladeira's east-facing run, its front (local −z) to the road. */
  jurandir:{x:-999,z:5504.9,yaw:-.4942,y:36,w:8,d:6},
  /** The stash and armory house at the top of stair 535846702, its steel door on the stair (local +x). */
  stash:{x:-1046.6,z:5410,yaw:0,y:72.8,w:5,d:7},
  /** The lookout: a plank platform on a boulder at the forest edge, above the Casa. */
  lookout:{x:-880,z:5375,yaw:0,y:134.8,w:3.2,d:3.2},
};
/** Building clearances include the mapped platform footprint and overhanging crowns. */
export const clearings=[{x:-1580.06,z:3400.59,r:13},
  {x:tabajarasYard.x,z:tabajarasYard.z,r:tabajarasYard.r+4}, // the crew yard and the bank behind its walls
  {x:gangCompound.quadra.x,z:gangCompound.quadra.z,r:19},{x:gangCompound.casa.x,z:gangCompound.casa.z,r:12},
  {x:gangCompound.party.x,z:gangCompound.party.z,r:12},{x:gangCompound.rehearsal.x,z:gangCompound.rehearsal.z,r:9},
  {x:gangCompound.jurandir.x,z:gangCompound.jurandir.z,r:8},{x:gangCompound.stash.x,z:gangCompound.stash.z,r:8},
  {x:gangCompound.lookout.x,z:gangCompound.lookout.z,r:7},
  {x:1240.7,z:4480.1,r:24},{x:1437,z:4034.6,r:24},
  {x:1585.6,z:3972.7,r:24},{x:2297.1,z:3797.7,r:24}];
export const pedestrianRoads = new Set(["footway","steps","pedestrian","path","cycleway"]);
export const stairYaw = 2.0523;
const stairDir = { x: -Math.sin(stairYaw), z: -Math.cos(stairYaw) };

export function hash(id: string) {
  let value = 2166136261;
  for (const char of id) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

function insideRing(x: number, z: number, ring: Point[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function insideShape(x: number, z: number, rings: Point[][]) {
  return insideRing(x,z,rings[0]) && !rings.slice(1).some(hole => insideRing(x,z,hole));
}

function distanceSquared(x: number, z: number, a: Point, b: Point) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const t = Math.max(0, Math.min(1, ((x-a[0])*dx + (z-a[1])*dz) / (dx*dx + dz*dz || 1)));
  return (x-a[0]-dx*t)**2 + (z-a[1]-dz*t)**2;
}

class Cells<T> {
  private buckets = new Map<string, T[]>();
  add(item: T, minX:number, minZ:number, maxX:number, maxZ:number) {
    for (let x=Math.floor(minX/18); x<=Math.floor(maxX/18); x++) {
      for (let z=Math.floor(minZ/18); z<=Math.floor(maxZ/18); z++) {
        const key = x+","+z;
        let bucket = this.buckets.get(key);
        if (!bucket) this.buckets.set(key,bucket=[]);
        bucket.push(item);
      }
    }
  }
  at(x:number,z:number) { return this.buckets.get(Math.floor(x/18)+","+Math.floor(z/18)) ?? []; }
}

function fade(value:number) {
  const t = Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

export class District {
  readonly name: string;
  readonly roads: Road[];
  readonly map: Data;
  readonly venue: Pose | null;
  readonly car: Pose;
  readonly spawn: Pose;
  private buildings = new Cells<Building>();
  private segments = new Cells<{road:Road; a:Point; b:Point}>();
  readonly datum: number;
  readonly hillside?: HillsideGrade;
  /** Cuts and fills surveyed ground to the district's graded roads. The region sets it once the roads are solved. */
  cut?: (x:number, z:number, ground:number) => number;

  constructor(readonly id: DistrictId) {
    // Use one outline for rendering, ground collision and rooftop queries.
    // Preserve row order so all the original per-building bakes still line up.
    const trims=clearance as unknown as Record<string,{rings:Point[][];edges:number[]}>;
    this.map = {...data[id],buildings:data[id].buildings.map(b=>{
      const trim=trims[id+"/"+b.id];
      return trim?{...b,...trim}:b;
    })};
    this.name = districtNames[id];
    this.roads = this.map.roads;
    this.datum = this.sample(0,0);
    this.venue = id === "copa" || id === "hillside" ? null : id==="marina" ? charterBerth : { x:id==="lapa"?stairDir.x*4.7:0, z:id==="lapa"?stairDir.z*4.7:0, yaw:id === "lapa" ? stairYaw : 0 };
    for (const b of this.map.buildings) {
      if (opened.has(b.id)) continue;
      const xs = b.rings[0].map(p=>p[0]), zs = b.rings[0].map(p=>p[1]);
      this.buildings.add(b,Math.min(...xs)-3,Math.min(...zs)-3,Math.max(...xs)+3,Math.max(...zs)+3);
    }
    for (const road of this.roads) {
      for (let i=1; i<road.points.length; i++) {
        const a=road.points[i-1], b=road.points[i], pad=road.width/2+8;
        this.segments.add({road,a,b},Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,
          Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad);
      }
    }
    if(id==="hillside")this.hillside=new HillsideGrade(this.roads,this.map.buildings,(x,z)=>this.localRelief(x,z));
    const starts: Record<DistrictId,Point> = {
      lapa:[4,-10], hillside:[-2,125], copa:[-55,12], marina:[5,9], estate:[5,55], airport:[38,29],
    };
    if(id==="marina"){const approach=berthPoint(0,8);starts.marina=[approach.x,approach.z];}
    this.car = id === "lapa" ? {x:15,z:-9.4,yaw:-1.151} : this.findParking(starts[id]);
    if (id === "lapa") this.spawn = { x:14.0,z:-7.5,yaw:-stairYaw };
    else if (id === "hillside") this.spawn = {x:-16.12,z:-1.67,yaw:-1.478};
    else if(id==="marina")this.spawn={...berthPoint(0,8),yaw:-charterBerth.yaw};
    else if (this.venue) this.spawn = {x:0,z:5.5,yaw:0};
    else {
      const side = [1,-1].map(sign=>({
        x:this.car.x+Math.cos(this.car.yaw)*2.5*sign, z:this.car.z+Math.sin(this.car.yaw)*2.5*sign, yaw:this.car.yaw,
      }));
      this.spawn = side.find(p=>this.canMove(p.x,p.z,.34)) ?? {...this.car,z:this.car.z+2.6};
    }
  }

  private sample(x:number,z:number) {
    const {size,values}=this.map.terrain;
    const scale=(size-1)/(2*this.map.extent);
    const u=Math.max(0,Math.min(size-1.00001,(x+this.map.extent)*scale));
    const v=Math.max(0,Math.min(size-1.00001,(z+this.map.extent)*scale));
    const i=Math.floor(u), j=Math.floor(v), tx=u-i, tz=v-j;
    return (values[j*size+i]*(1-tx)+values[j*size+i+1]*tx)*(1-tz)
      +(values[(j+1)*size+i]*(1-tx)+values[(j+1)*size+i+1]*tx)*tz;
  }

  private localRelief(x:number,z:number) {
    const relief=this.sample(x,z)-this.datum;
    if (this.id === "lapa") {
      const t=x*stairDir.x+z*stairDir.z-4.7;
      const side=Math.abs(x*stairDir.z-z*stairDir.x);
      const blend = (1-fade((side-6)/13)) * fade((t+22)/16) * (1-fade((t-45)/22));
      return relief*(1-blend) + (Math.max(0,t)*11.52/45 - .12)*blend;
    }
    if (this.id==="marina")return marinaLandHeight(x,z,relief);
    if (this.venue) return relief*fade((Math.hypot(x,z)-64)/52);
    // Radar captures urban roof canopies. Preserve the shore boulevard's gentle grade.
    return this.id === "copa" ? relief*.18 : relief;
  }

  /** How far the ground here is the elevation survey as it came, which roads are cut and filled into like open
   * land: 1 where it is, 0 where the district shaped the ground and its roads keep to it. Lapa's is the survey
   * everywhere but the stair approach, easing over 20 m around it. */
  surveyed(x:number,z:number) {
    // Only the venue and its apron are levelled by hand. Beyond that the
    // survey includes the slope across the hillside, even on the asphalt.
    if (this.id === "estate" || this.id === "airport") return fade((Math.hypot(x,z)-48)/16);
    if (this.hillside) return this.hillside.surveyed(x,z);
    if (this.id !== "lapa") return 0;
    const t=x*stairDir.x+z*stairDir.z-4.7, side=Math.abs(x*stairDir.z-z*stairDir.x);
    return fade(Math.max(side-19,-22-t,t-67)/20);
  }

  terrainHeight(x:number,z:number) {
    if(!this.hillside)return this.groundHeight(x,z);
    const h=this.hillside.height(x,z,false);
    return this.cut?this.cut(x,z,h):h;
  }

  /** World height of the sea floor where a person may wade and swim off Copacabana beach. */
  private swimFloor(x:number,z:number) {
    if(this.id!=="copa" || !this.isWater(x,z))return undefined;
    return seaFloor(x+copaX,z+copaZ);
  }

  /** Pass graded=false for the ground before any road was cut into it. */
  groundHeight(x:number,z:number,graded=true) {
    let relief=this.hillside?this.hillside.height(x,z,true):this.localRelief(x,z);
    // The solve already uses the plaza's falloff. Applying it a second time
    // to the finished road pulls the climbing streets down toward the piers.
    if(this.id==="lapa")relief=plazaGround(x,z,relief+this.datum)-this.datum;
    const ground=graded && this.cut ? this.cut(x,z,relief) : relief;
    if(this.id==="copa"){
      const floor=this.swimFloor(x,z);
      if(floor!==undefined)return floor-2.6;
      return beachElevation(x+copaX,z+copaZ,ground+2.6)-2.6;
    }
    // Keep the surveyed pier footings and plaza level on the final mesh.
    if(this.id==="lapa"&&graded)return plazaGround(x,z,ground+this.datum,8)-this.datum;
    return ground;
  }

  isReserved(x:number,z:number) {
    if (!this.venue) return false;
    if (this.id === "lapa") {
      const t=x*stairDir.x+z*stairDir.z-4.7;
      return t>=-.4 && t<=45.2 && Math.abs(x*stairDir.z-z*stairDir.x)<6.6;
    }
    if (this.id === "marina") {const p=berthLocal(x,z);return Math.abs(p.x)<4.3 && p.z>=-39 && p.z<1.5;}
    if(this.id==="airport")return Math.abs(x)<34.4 && z>=-14.1 && z<.2;
    return Math.abs(x)<23 && z>=-33 && z<3;
  }

  isWater(x:number,z:number) { return this.map.water.some(rings=>insideShape(x,z,rings)); }

  nearestRoad(x:number,z:number,driving=false) {
    let closest: Road | undefined, dist=Infinity;
    for (const s of this.segments.at(x,z)) {
      if (driving && pedestrianRoads.has(s.road.kind)) continue;
      const d=distanceSquared(x,z,s.a,s.b);
      if (d<dist) { closest=s.road; dist=d; }
    }
    return {road:closest,distance:Math.sqrt(dist)};
  }

  roofAt(x:number,z:number){
    for(const b of this.buildings.at(x,z))if(!collapsedFootprints.has(b.rings)&&insideShape(x,z,b.rings))return this.groundHeight(x,z)+(b.height||7);
  }
  roadName(x:number,z:number) {
    const closest=this.nearestRoad(x,z);
    return closest.distance<16 && closest.road?.name ? closest.road.name : this.name;
  }

  canMove(x:number,z:number,radius=.34,driving=false,continuous=false) {
    if (!Number.isFinite(x+z+radius) || (!continuous && (Math.abs(x)+radius>=this.map.extent-2 || Math.abs(z)+radius>=this.map.extent-2))) return false;
    if(this.id==="marina" && marinaQuayBlocks(x,z,radius))return false;
    const venueApron=this.venue && this.id!=="lapa" && this.id!=="marina" && Math.abs(x)<50 && z>=-60 && z<=14;
    if (!venueApron && this.isWater(x,z)) return !driving && this.swimFloor(x,z)!==undefined;
    for (const b of this.buildings.at(x,z)) {
      if(collapsedFootprints.has(b.rings))continue;
      if (insideShape(x,z,b.rings)) return false;
      for (const ring of b.rings) for (let i=0;i<ring.length;i++) {
        if (distanceSquared(x,z,ring[i],ring[(i+1)%ring.length])<radius*radius) return false;
      }
    }
    if (driving) {
      const road=this.nearestRoad(x,z,true);
      return !!road.road && road.distance<road.road.width/2+1.1 && !this.isReserved(x,z);
    }
    return true;
  }

  private findParking(target:Point):Pose {
    let best:Pose|undefined, bestScore=Infinity;
    for (const road of this.roads) {
      if (pedestrianRoads.has(road.kind)) continue;
      for (let i=1;i<road.points.length;i++) {
        const a=road.points[i-1], b=road.points[i], dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz);
        for (let s=2;s<len-1;s+=4) {
          const x=a[0]+dx*s/len, z=a[1]+dz*s/len, score=(x-target[0])**2+(z-target[1])**2;
          if (score>=bestScore) continue;
          if ([-1.02,0,1.02].every(t=>this.canMove(x+t*dx/len,z+t*dz/len,.87,true))) {
            best={x,z,yaw:Math.atan2(dx,-dz)}; bestScore=score;
          }
        }
      }
    }
    if (!best) throw new Error("No drivable arrival in "+this.id);
    return best;
  }
}

const cache=new Map<DistrictId,District>();
export function getDistrict(id:DistrictId) {
  let district=cache.get(id);
  if (!district) { district=new District(id); cache.set(id,district); }
  return district;
}
