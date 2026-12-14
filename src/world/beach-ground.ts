import raw from "./data/waterfront.json";
import {walkLevel} from "./street-plan";

// The calçadão and cycle path cover the city's generic sidewalk, including its crossing aprons.
export const promenadeLevel=walkLevel+.035;

type Point = [number, number];
type Segment = { x: number; z: number; dx: number; dz: number; length: number };
const stride = 96;

/** Local metre queries against the curved waterline and cycle/pedestrian corridor. */
class LineIndex {
  private cells = new Map<string, Segment[]>();
  constructor(lines: number[][][], radius: number) {
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const [x,z] = line[i-1], [nx,nz] = line[i];
      const dx = nx-x, dz = nz-z, length = Math.hypot(dx,dz);
      if (!length) continue;
      const segment = {x,z,dx,dz,length};
      for (let a = Math.floor((Math.min(x,nx)-radius)/stride); a <= Math.floor((Math.max(x,nx)+radius)/stride); a++)
        for (let b = Math.floor((Math.min(z,nz)-radius)/stride); b <= Math.floor((Math.max(z,nz)+radius)/stride); b++) {
          const key = a + "," + b;
          const entries = this.cells.get(key);
          if (entries) entries.push(segment);
          else this.cells.set(key,[segment]);
        }
    }
  }
  at(x: number,z: number) {
    let nearest: Segment | undefined, distance2 = Infinity;
    for (const s of this.cells.get(Math.floor(x/stride)+","+Math.floor(z/stride)) ?? []) {
      const t = Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)/(s.length*s.length)));
      const d2 = (x-s.x-s.dx*t)**2 + (z-s.z-s.dz*t)**2;
      if (d2 < distance2) { nearest=s; distance2=d2; }
    }
    return {segment:nearest,distance:Math.sqrt(distance2)};
  }
}
const shoreline = new LineIndex(raw.shore,240);
const promenade = new LineIndex(raw.walks.map(w=>w.points),210);
const inBeachBounds=(x:number,z:number)=>x>=-1230&&x<=1660&&z>=5050&&z<=7990;

/** The two mapped walks run from Leme to the fort. Use their direction to find
 * the strip between the paving and the beach, including gaps in the sand polygon. */
export function onPromenadeBeach(x:number,z:number) {
  if(!inBeachBounds(x,z))return false;
  const {segment:s,distance}=promenade.at(x,z);
  return !!s&&distance<=18&&(x-s.x)*s.dz>(z-s.z)*s.dx;
}

/** Concessions and lifeguard facilities use their own models and collisions in
 * waterfront.ts. Test the outline because the distant skyline has no OSM ids. */
export function isPromenadeFacility(ring:Point[],ox=0,oz=0) {
  if(!ring.length||!inBeachBounds(ring[0][0]+ox,ring[0][1]+oz))return false;
  let x=0,z=0;
  for(const [a,b] of ring){x+=a;z+=b;}
  return onPromenadeBeach(x/ring.length+ox,z/ring.length+oz);
}

const polygons = raw.beach as Point[][][];
const rowEdges = new Map<number,[Point,Point][]>();
for (const rings of polygons) for (const ring of rings) for (let i=0;i<ring.length;i++) {
  const a=ring[i],b=ring[(i+1)%ring.length];
  for (let row=Math.floor(Math.min(a[1],b[1])/32);row<=Math.floor(Math.max(a[1],b[1])/32);row++) {
    const edges=rowEdges.get(row);if(edges) edges.push([a,b]);else rowEdges.set(row,[[a,b]]);
  }
}
export function isBeach(x:number,z:number) {
  let inside=false;
  for(const [a,b] of rowEdges.get(Math.floor(z/32))??[]) {
    if((a[1]>z)!==(b[1]>z) && x<a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside;
  }
  return inside;
}
export function walkDirection(x:number,z:number) {
  const s=promenade.at(x,z).segment;
  return s?Math.atan2(s.dx,s.dz):0;
}
export function beachWaterline(x:number,z:number) { return shoreline.at(x,z).distance; }

export function sandElevation(shore:number) {
  return Math.min(3.55,shore*.049) + .12*Math.exp(-(((shore-33)/12)**2));
}

/** Sea floor off the Atlantic beach, out to 300 m, where a person may wade and swim. Undefined elsewhere.
 * The slope matches the nearshore shelf the ocean draws. The caller checks the point is water. */
export function seaFloor(x:number,z:number) {
  if (!inBeachBounds(x,z)) return undefined;
  const shore=shoreline.at(x,z).distance;
  return Number.isFinite(shore) && shore<300 ? -shore*.065-.06 : undefined;
}

export function beachElevation(x:number,z:number,fallback:number) {
  if (!inBeachBounds(x,z)) return fallback;
  const path=promenade.at(x,z);
  if (!path.segment || path.distance>195) return fallback;
  const sand=isBeach(x,z);

  const s=path.segment, inland=((x-s.x)*s.dz-(z-s.z)*s.dx)/s.length;

  const shore=shoreline.at(x,z).distance;
  if (!Number.isFinite(shore)) return fallback;
  const profile=sandElevation(shore);
  if (sand || inland>=0 && shore<3) return profile;
  if (path.distance>70 || inland>16) return fallback;
  const t=Math.max(0,Math.min(1,(path.distance-6)/63));
  return profile+(fallback-profile)*t*t*(3-2*t);
}
