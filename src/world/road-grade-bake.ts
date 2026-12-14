// The road grade's solved heights, baked at build time (base64 text, src/world/data/road-grade.b64) so a boot reads them instead of solving them (about a second of
// main-thread work). The bake carries a fingerprint of everything the solve reads; a bake whose fingerprint does not
// match the map data is ignored, so a stale bake can only make a boot slower, never change the roads.
import bake from "./data/road-grade.b64?raw";

/** FNV-1a over the solve's inputs: node positions, natural heights, held points, the edge count, and the per-edge
 *  arrays the class tables produce (stiffness, climb rise, standing). Hashing the derived arrays rather than the
 *  CLIMB/RANK/REACH tables themselves covers every table edit, every ?? default, and a value swapped between two
 *  classes — none of which change the inputs above. */
export function gradeFingerprint(X:number[],Z:number[],raw:Float64Array,held:Uint8Array,edges:number,
  stiffness:number[],rise:number[],rank:number[],structures:number[],widths:number[]){
  let h=0x811c9dc5;
  const mix=(v:number)=>{h=Math.imul(h^v,0x01000193)>>>0;};
  const words=(a:Float64Array)=>{const u=new Uint32Array(a.buffer,a.byteOffset,a.length*2);for(let i=0;i<u.length;i++)mix(u[i]);};
  const loose=(a:number[])=>{const f=Float64Array.from(a);words(f);};
  words(Float64Array.from(X));words(Float64Array.from(Z));words(raw);
  for(let i=0;i<held.length;i++)mix(held[i]);
  mix(edges);
  loose(stiffness);loose(rise);loose(widths);
  for(let i=0;i<edges;i++){mix(rank[i]);mix(structures[i]);}
  return h;
}

/** Format: u32 fingerprint, u32 node count, u32 edge count, f32 heights[nodes], u8 level[edges]. */
export function bakedGrade(print:number,nodes:number,edges:number){
  if((globalThis as {__solveRoadGrade?:boolean}).__solveRoadGrade)return undefined;
  const bin=atob(bake.trim()),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  if(bytes.length<12)return undefined;
  const head=new DataView(bytes.buffer);
  if(head.getUint32(0,true)!==print||head.getUint32(4,true)!==nodes||head.getUint32(8,true)!==edges||bytes.length!==12+nodes*4+edges){
    console.warn("Road grade bake is stale: solving at boot. Run make bake-road-grade.");
    return undefined;
  }
  const h=Float64Array.from(new Float32Array(bytes.buffer.slice(12,12+nodes*4)));
  return {h,level:bytes.slice(12+nodes*4)};
}

export function encodeGrade(print:number,h:Float64Array,level:Uint8Array){
  const out=new Uint8Array(12+h.length*4+level.length),head=new DataView(out.buffer);
  head.setUint32(0,print,true);head.setUint32(4,h.length,true);head.setUint32(8,level.length,true);
  out.set(new Uint8Array(Float32Array.from(h).buffer),12);out.set(level,12+h.length*4);
  return out;
}
