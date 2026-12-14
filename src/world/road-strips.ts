import {region,segmentProjection,type Segment} from "./regional";
import {pedestrianRoads,type Point} from "./geography";
import {isSurfaceStreet,roadLevel} from "./street-plan";
import {APRON,BORE_SHOULDER,DECK_LAP,type Piece} from "./road-grade";
export {APRON};

// Roads the street deck does not carry: bridges, tunnels, stacked roads and footways, cut into pieces by map cell.
const roadCells=new Map<string,Segment[]>(),driveCells=new Map<string,Segment[]>(),portalCells=new Map<string,{piece:Piece;start:boolean}[]>();
function indexRoads(){
  if(roadCells.size)return;
  // An authored district draws the roads wholly inside it. They are still part of the surface a car drives on.
  const add=(seg:Segment,drawn=true)=>{
    const key=Math.floor((seg.a[0]+seg.b[0])*.5/region.cellSize)+"_"+Math.floor((seg.a[1]+seg.b[1])*.5/region.cellSize);
    for(const cells of drawn?[roadCells,driveCells]:[driveCells]){let list=cells.get(key);if(!list)cells.set(key,list=[]);list.push(seg);}
  };
  for(const road of region.roads){
    if(region.grade.has(road)){
      // A street tile cannot represent two levels. Add strips through bores and over bridge approaches.
      // A tunnel's open approach meets the lining on an exact grade boundary.
      let along=0;
      for(const p of region.grade.of(road)){
        if(!isSurfaceStreet(road)||p.kind===1||p.kind===2){
          const a:Point=[p.ax,p.az],b:Point=[p.ax+p.ux*p.len,p.az+p.uz*p.len];
          const district=!isSurfaceStreet(road)&&region.districtAt(...a);
          add({a,b,road,along,length:p.len},!district||district!==region.districtAt(...b));
        }
        along+=p.len;
      }
      continue;
    }
    let along=0;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.03)continue;
      const steps=Math.ceil(len/28);
      for(let j=0;j<steps;j++){
        const t=j/steps,u=(j+1)/steps,p:Point=[a[0]+dx*t,a[1]+dz*t],q:Point=[a[0]+dx*u,a[1]+dz*u];
        // Local detail owns streets wholly inside a core. Keep crossing segments to stitch the seam.
        const id=region.districtAt(...p);
        add({a:p,b:q,road,along:along+len*t,length:len/steps},!(id && id===region.districtAt(...q)));
      }
      along+=len;
    }
  }
  for(const piece of region.grade.pieces)for(const start of [true,false])if(start?piece.portalA:piece.portalB){
    const x=piece.ax+(start?0:piece.ux*piece.len),z=piece.az+(start?0:piece.uz*piece.len);
    const key=Math.floor(x/region.cellSize)+"_"+Math.floor(z/region.cellSize);
    let list=portalCells.get(key);if(!list)portalCells.set(key,list=[]);list.push({piece,start});
  }
}
/** The pieces of off-deck road to draw in one map cell. */
export function roadSegments(key:string){indexRoads();return roadCells.get(key);}
/** The tunnel mouths in one map cell. */
export function portalsIn(key:string){indexRoads();return portalCells.get(key);}
/** Short service ramps often bend across a steep cut. Sample them more
 * closely on both the visible road and the collider. */
export function stripSteps(s:Segment){
  return Math.ceil(s.length/(s.road.kind==="service"?1.5:6));
}
/** Half-width at a lining joint. A merged tube can taper across a panel. */
export function boreHalf(s:Segment,f:number){
  return s.road.width/2+BORE_SHOULDER+region.grade.wide(s.road,s.along+s.length*f);
}
/** A panel retains the level it starts on at the joint between a bore and open ground. */
export function stripHeight(s:Segment,f:number,x:number,z:number,kind:Piece["kind"]){
  if(s.road.bridge&&region.grade.has(s.road)){
    // Keep the approach on the terrain through its overlap with a deck.
    // At the abutment a level outer corner can protrude across a climbing
    // side street. Let that cross-section follow the bank where they meet.
    if(!kind)return region.terrainHeight(x,z);
    if(kind===2&&(f===0||f===1)){
      const along=s.along+s.length*f;
      if(!region.grade.piece(s.road,along+(f===0?-.1:.1)).kind){
        const bank=region.terrainHeight(x,z),deck=region.grade.height(s.road,along);
        if(Math.abs(bank-deck)<1)return bank;
      }
    }
  }
  if(kind)return region.grade.height(s.road,s.along+s.length*f);
  if(s.road.tunnel&&s.road.kind==="service")return region.terrainHeight(x,z);
  return region.roadHeight(s,f,x,z);
}
/** A short lap at each kerb closes the outside of a turn. Taper it to the
 * centre so a wheel crossing the join does not meet a flat overhang. */
export function deckFraction(s:Segment,f:number,side:number){
  const reach=DECK_LAP*Math.abs(side)/(s.road.width/2+1.35)/s.length;
  return f===0?-reach:f===1?1+reach:f;
}
/** Cross-sections of the floor in front of a tunnel mouth, from the mouth outward: centre point, across direction
 * and half-width. The floor follows the approach road's ground, so it meets the street deck without a step. */
export function apron({piece:p,start}:{piece:Piece;start:boolean}){
  const px=p.ax+(start?0:p.ux*p.len),pz=p.az+(start?0:p.uz*p.len),ux=start?p.ux:-p.ux,uz=start?p.uz:-p.uz,half=p.half+(start?p.wideA:p.wideB)+BORE_SHOULDER;
  return [0,-3,-6,-APRON].map(back=>{
    const x=px+ux*back,z=pz+uz*back;
    // The floor runs straight out from the bore, but takes its height from the road that leads into it, at the
    // nearest point of that road's centre line: an approach may curve away, or be a viaduct over lower ground.
    // Only the bore's own road and the stretches that end at this mouth count, not a street that passes beside it.
    const floor=start?p.ha:p.hb;
    let y=floor,nearest=p.half+12;
    if(back)for(const s of region.segmentsAt(x,z)){
      if(!region.grade.has(s.road))continue;
      const at=segmentProjection(x,z,s),d=Math.sqrt(at.d2),along=s.along+at.t*s.length,piece=region.grade.piece(s.road,along);
      const leads=s.road===p.road || !!piece.gate && Math.hypot(piece.gate.x-px,piece.gate.z-pz)<.5;
      if(!leads || d>=nearest)continue;
      nearest=d;
      y=piece.kind?region.grade.height(s.road,along):region.terrainHeight(s.a[0]+(s.b[0]-s.a[0])*at.t,s.a[1]+(s.b[1]-s.a[1])*at.t);
    }
    return {x,z,y:y+roadLevel+.02,nx:-uz,nz:ux,half};
  });
}

/** The surface a car drives on where the street deck has none: every bridge, tunnel and stacked road in one map
 * cell, as the game draws it. World-space positions (x, y, z) and triangle indices, ready for a collider. */
export function structureStrips(key:string){
  const positions:number[]=[],indices:number[]=[];
  indexRoads();
  for(const mouth of portalCells.get(key)??[]){
    const rows=apron(mouth);
    for(let i=1;i<rows.length;i++){
      const first=positions.length/3;
      for(const [r,side] of [[rows[i-1],-1],[rows[i],-1],[rows[i],1],[rows[i-1],1]] as const)positions.push(r.x+r.nx*r.half*side,r.y,r.z+r.nz*r.half*side);
      indices.push(first,first+1,first+2,first,first+2,first+3,first,first+2,first+1,first,first+3,first+2);
    }
  }
  for(const s of driveCells.get(key)??[]){
    if(pedestrianRoads.has(s.road.kind) || !region.grade.has(s.road))continue;
    const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],L=s.length,nx=-dz/L,nz=dx/L,steps=stripSteps(s);
    for(let i=0;i<steps;i++){
      const t=i/steps,u=(i+1)/steps,kind=region.grade.piece(s.road,s.along+L*(t+u)/2).kind,bored=kind===1;
      // A tunnel mapped on top of a longer one rides on that bore's floor.
      if(kind===3 || isSurfaceStreet(s.road) && !kind)continue;
      // A road on the ground is sampled at its centre line too, so a wide strip follows the ground across its width.
      const w=s.road.width/2;
      // Each strip reaches a little past its segment, so no wedge opens on the outside of a bend.
      const lap=kind===2?0:bored?.8:.6;
      const f0=i?t:-lap/L,f1=i<steps-1?u:1+lap/L;
      // The middle station sits a little off the centre line, so a ray cast straight down the centre line of the
      // road meets the inside of a triangle and not the edge two of them share.
      const a=bored?boreHalf(s,f0):w,b=bored?boreHalf(s,f1):w;
      for(const corners of [[[f0,-a],[f1,-b],[f1,.3],[f0,.3]],[[f0,.3],[f1,.3],[f1,b],[f0,a]]]){
        const first=positions.length/3;
        for(const [f,side] of corners){
          const along=kind===2?deckFraction(s,f,side):f;
          const x=s.a[0]+dx*along+nx*side,z=s.a[1]+dz*along+nz*side;
          positions.push(x,stripHeight(s,f,x,z,kind)+.1,z);
        }
        indices.push(first,first+2,first+1,first,first+3,first+2);
      }
    }
  }
  return {positions,indices};
}
