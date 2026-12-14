import type {Road} from "./geography";
import {bakedGrade,gradeFingerprint} from "./road-grade-bake";

/** Flat ground kept beside the asphalt, and the widest band over which a cut or fill returns to the natural slope. */
export const SHOULDER=6,BLEND=24;
/** Minimum clearance used by the grade bake and natural cover needed to close a cut. */
export const BORE=5.7,COVER=7;
/** The roof fits below the 6.7 m hood. Keep the same paved shoulder on the
 * car mesh, visible lining, apron and terrain cut. */
export const VAULT_HEIGHT=6.2,BORE_SHOULDER=1.8,APRON=9;
/** Overlap at the end of a deck panel. Enough to close the outside of the
 * Real Grandeza bend, including the 1.35 m sidewalk beyond its traffic lanes. */
export const DECK_LAP=1.1;
// How far a road averages the ground it crosses, by class. A racing line needs a longer view than a service lane.
const REACH:Record<string,number>={motorway:50,trunk:50,primary:40,secondary:32,tertiary:26,service:14};
// The steepest a road of each class may climb. Where the surveyed ground is steeper, the road is cut into it.
const CLIMB:Record<string,number>={motorway:.06,trunk:.07,primary:.09,secondary:.11,tertiary:.13,residential:.13,living_street:.13,unclassified:.15,cycleway:.10,service:.17};
// A side street may not lift the main road it joins: only a road of equal or higher standing sets a junction's height.
const RANK:Record<string,number>={motorway:4,trunk:4,primary:3,secondary:3,tertiary:2,residential:1,living_street:1,unclassified:1,cycleway:0,service:0};
const STEP=12,CELL=32;
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};

/** A stretch of road no longer than 12 m. kind 0 rests on graded ground, 1 is a bored tunnel, 2 an elevated deck,
 * 3 a tunnel mapped on top of a longer one: it rides in that bore and has no lining, mouth or ground of its own. */
export interface Piece {
  ax:number;az:number;ux:number;uz:number;len:number;half:number;ha:number;hb:number;kind:0|1|2|3;
  /** Extra half-width of the bore at each end, where it also holds a tunnel mapped on top of it. */
  wideA:number;wideB:number;
  /** The bore opens to daylight at this end. */
  portalA:boolean;portalB:boolean;road:Road;
  /** The portal this open stretch leads into: a point and the direction into the bore. Its cut stops there. */
  gate?:{x:number;z:number;ux:number;uz:number};
  loweredApproach?:boolean;
  /** Only the first 40 m of an access street can share the gallery's
   * excavation. Its grade correction can continue farther uphill. */
  sharedApproach?:boolean;
}
interface Profile {at:Float64Array;h:Float64Array;pieces:Piece[]}

/**
 * One height for every point of the drivable network. Each road follows the ground it crosses, averaged over its
 * reach, and every road that shares a vertex shares its height there. Tunnels and viaducts carry one grade from
 * portal to portal across however many source ways they were mapped as.
 */
export class RoadGrade {
  /** The last grade solved or read, for the bake script. */
  static solved:{print:number;h:Float64Array;level:Uint8Array}|undefined;
  private cells=new Map<number,Piece[]>();
  private profiles=new Map<Road,Profile>();
  readonly pieces:Piece[]=[];
  /** How fully the last apply() call brought its point to a road: 1 on a carriageway and its shoulder, 0 clear of roads. */
  amount=0;
  /** How fully a road that carries on past the last apply() point holds the ground there. An approach that ends
   * at a tunnel mouth does not count behind that mouth, where the ground closes over the bore. */
  through=0;
  constructor(roads:Road[],natural:(x:number,z:number)=>number,fixed:(x:number,z:number)=>boolean){
    const ids=new Map<string,number>(),X:number[]=[],Z:number[]=[];
    const node=(x:number,z:number,shared:boolean)=>{
      const key=Math.round(x*10)+","+Math.round(z*10);let i=shared?ids.get(key):undefined;
      if(i===undefined){i=X.length;X.push(x);Z.push(z);if(shared)ids.set(key,i);}
      return i;
    };
    const ea:number[]=[],eb:number[]=[],el:number[]=[],ek:number[]=[],es:number[]=[],rise:number[]=[],er:number[]=[];
    const plans:{road:Road;nodes:number[];at:number[]}[]=[],way:number[]=[];
    for(const road of roads){
      const reach=REACH[road.kind]??20,structure=road.tunnel?1:road.bridge?2:0;
      const nodes=[node(...road.points[0],true)],at=[0];let along=0;
      for(let i=1;i<road.points.length;i++){
        const a=road.points[i-1],b=road.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)continue;
        const n=Math.ceil(len/STEP);
        for(let j=1;j<=n;j++){
          const next=j===n?node(...b,true):node(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n,false);
          ea.push(nodes.at(-1)!);eb.push(next);el.push(len/n);ek.push(reach*reach/(len/n));es.push(structure);rise.push((CLIMB[road.kind]??.15)*len/n);er.push(RANK[road.kind]??1);way.push(plans.length);
          nodes.push(next);at.push(along+len*j/n);
        }
        along+=len;
      }
      plans.push({road,nodes,at});
    }
    const n=X.length,raw=new Float64Array(n),held=new Uint8Array(n),mass=new Float64Array(n),open=new Float64Array(n),degree=new Uint8Array(n),built=new Uint8Array(n);
    for(let e=0;e<ea.length;e++)for(const i of [ea[e],eb[e]]){
      degree[i]++;
      if(es[e])built[i]=1;else open[i]+=el[e]/2;
      mass[i]+=el[e]/2;
    }
    for(let i=0;i<n;i++){
      held[i]=+fixed(X[i],Z[i]);
      // No road runs below the top of the shore bank, whatever the survey says of the ground under it.
      raw[i]=held[i]?natural(X[i],Z[i]):Math.max(natural(X[i],Z[i]),1.7);
      // Authored districts keep their own ground. A portal follows its approach road more than the hillside above it.
      // Inside a structure nothing holds the road to the ground. Where the map cuts one off, the cut end is held
      // only lightly, so a stub of tunnel follows the bore beside it rather than the hill above.
      mass[i]=held[i]?1e7:!built[i]?mass[i]:open[i]?open[i]*.2:degree[i]<2?mass[i]*.02:1e-4;
    }
    // The solve below depends only on the map data, so the build bakes its result (src/world/data/road-grade.b64,
    // `make bake-road-grade`). A bake made from other data is ignored and the solve runs here as before.
    // Unlayered service ramps often share a cut with a driveway. Keep
    // explicitly stacked roads and full tunnel bores out of this constraint.
    const widths=plans.map(({road:r})=>r.bridge||r.layer||(r.tunnel&&r.kind!=="service")?0:r.width);
    const print=gradeFingerprint(X,Z,raw,held,ea.length,ek,rise,er,es,widths);
    const {h,level}=bakedGrade(print,n,ea.length)??(()=>{
    // Roads keep to the low ground: no point stands higher than its neighbours allow at the steepest grade.
    const low=Float64Array.from(raw);
    for(let sweep=0,changed=true;changed && sweep<400;sweep++){
      changed=false;
      for(let k=0;k<ea.length;k++){
        const e=sweep&1?ea.length-1-k:k,a=ea[e],b=eb[e];
        if(!held[a] && low[a]>low[b]+rise[e]+1e-6){low[a]=low[b]+rise[e];changed=true;}
        if(!held[b] && low[b]>low[a]+rise[e]+1e-6){low[b]=low[a]+rise[e];changed=true;}
      }
    }
    // Beside an authored district the road must also meet that district's ground: it may not drop away from it
    // faster than its steepest grade either. A held point is never lifted off its own ground by a higher one,
    // or the road outside would be led to a height the district's edge does not have.
    const meet=Float64Array.from(raw,(h,i)=>held[i]?h:-Infinity),rank=new Uint8Array(n);
    for(let e=0;e<ea.length;e++){rank[ea[e]]=Math.max(rank[ea[e]],er[e]);rank[eb[e]]=Math.max(rank[eb[e]],er[e]);}
    for(let sweep=0,changed=true;changed && sweep<400;sweep++){
      changed=false;
      for(let k=0;k<ea.length;k++){
        const e=sweep&1?ea.length-1-k:k,a=ea[e],b=eb[e];
        if(!held[a] && rank[a]<=er[e] && meet[a]<meet[b]-rise[e]-1e-6){meet[a]=meet[b]-rise[e];changed=true;}
        if(!held[b] && rank[b]<=er[e] && meet[b]<meet[a]-rise[e]-1e-6){meet[b]=meet[a]-rise[e];changed=true;}
      }
    }
    for(let i=0;i<n;i++)if(meet[i]>low[i])low[i]=meet[i];
    // Least squares: stay near the ground, change height slowly. Conjugate gradients with a diagonal preconditioner.
    const h=Float64Array.from(low);
    const settle=()=>{
      const diag=Float64Array.from(mass),r=new Float64Array(n),p=new Float64Array(n),q=new Float64Array(n),y=new Float64Array(n);
      for(let e=0;e<ea.length;e++){diag[ea[e]]+=ek[e];diag[eb[e]]+=ek[e];}
      const apply=(v:Float64Array,out:Float64Array)=>{
        for(let i=0;i<n;i++)out[i]=mass[i]*v[i];
        for(let e=0;e<ea.length;e++){const d=ek[e]*(v[ea[e]]-v[eb[e]]);out[ea[e]]+=d;out[eb[e]]-=d;}
      };
      apply(h,q);
      let rho=0;
      for(let i=0;i<n;i++){r[i]=mass[i]*low[i]-q[i];p[i]=y[i]=r[i]/diag[i];rho+=r[i]*y[i];}
      for(let step=0;step<3000 && rho>1e-7;step++){
        apply(p,q);
        let pq=0;for(let i=0;i<n;i++)pq+=p[i]*q[i];
        const alpha=rho/pq;let next=0;
        for(let i=0;i<n;i++){h[i]+=alpha*p[i];r[i]-=alpha*q[i];y[i]=r[i]/diag[i];next+=r[i]*y[i];}
        const beta=next/rho;rho=next;
        for(let i=0;i<n;i++)p[i]=y[i]+beta*p[i];
      }
    };
    settle();
    // Two roads that cross on the map without a shared vertex, and without the room for one to pass over the
    // other, cross on the ground. Tie their heights there and settle again, so neither is a step in the other.
    const edges=ea.length,cells=new Map<number,number[]>(),level=new Uint8Array(edges),tied=new Set<number>();
    for(let e=0;e<edges;e++){
      const k=(Math.floor((X[ea[e]]+X[eb[e]])/2/CELL)+4096)*8192+Math.floor((Z[ea[e]]+Z[eb[e]])/2/CELL)+4096,list=cells.get(k);
      if(list)list.push(e);else cells.set(k,[e]);
    }
    for(let e=0;e<edges;e++){
      const a=ea[e],b=eb[e],ci=Math.floor((X[a]+X[b])/2/CELL),cj=Math.floor((Z[a]+Z[b])/2/CELL);
      for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++)for(const f of cells.get((i+4096)*8192+j+4096)??[]){
        const c=ea[f],d=eb[f];
        if(f<=e || a===c || a===d || b===c || b===d || (es[e]&&es[f]&&es[e]!==es[f]))continue;
        const rx=X[b]-X[a],rz=Z[b]-Z[a],sx=X[d]-X[c],sz=Z[d]-Z[c],det=rx*sz-rz*sx;
        const t=Math.abs(det)<1e-9?-1:((X[c]-X[a])*sz-(Z[c]-Z[a])*sx)/det,u=Math.abs(det)<1e-9?-1:((X[c]-X[a])*rz-(Z[c]-Z[a])*rx)/det;
        const crossing=t>=0&&t<=1&&u>=0&&u<=1,built=es[e]||es[f];
        if(crossing && way[f]!==way[e]){
          const apart=Math.abs(h[a]+(h[b]-h[a])*t-h[c]-(h[d]-h[c])*u);
          if(built && apart>=(built===1?BORE+1.3:4.5))continue;
          ea.push(t<.5?a:b);eb.push(u<.5?c:d);ek.push(600);
          // Two tunnels, or two bridges, that meet become one structure. Anything else meets on the ground.
          if(!(es[e]&&es[f])){level[e]=level[f]=1;tied.add(ea.at(-1)!);tied.add(eb.at(-1)!);}
        }else if(widths[way[e]] && widths[way[f]] && !(es[e]&&es[f])){
          // Two carriageways can share asphalt for an entire bend without
          // their centrelines crossing. Settle overlapping edges together
          // before cutting the ground, or they bank sharply into one another.
          const reach=(widths[way[e]]+widths[way[f]])/2+1;
          const join=(k:number,p:number,q:number)=>{
            const dx=X[q]-X[p],dz=Z[q]-Z[p];
            const v=clamp(((X[k]-X[p])*dx+(Z[k]-Z[p])*dz)/(dx*dx+dz*dz));
            const distance=Math.hypot(X[k]-X[p]-dx*v,Z[k]-Z[p]-dz*v);
            if(distance>=reach || Math.abs(h[k]-h[p]-(h[q]-h[p])*v)<.8)return;
            const weight=800*smooth((reach-distance)/1.5);
            ea.push(k,k);eb.push(p,q);ek.push(weight*(1-v),weight*v);
          };
          join(a,c,d);join(b,c,d);join(c,a,b);join(d,a,b);
        }else if(es[e]===1 && es[f]===1 && way[e]!==way[f]){
          // Two bores mapped closer than their linings allow are one bore. Each vertex of one is held to the floor
          // of the other beside it, so every road that joins either of them meets one level.
          const reach=(plans[way[e]].road.width+plans[way[f]].road.width)/2+1.5;
          const hold=(k:number,p:number,q:number)=>{
            const dx=X[q]-X[p],dz=Z[q]-Z[p],v=((X[k]-X[p])*dx+(Z[k]-Z[p])*dz)/(dx*dx+dz*dz);
            if(v<0||v>1||Math.hypot(X[k]-X[p]-dx*v,Z[k]-Z[p]-dz*v)>=reach)return;
            ea.push(k,k);eb.push(p,q);ek.push(4e4*(1-v)+1,4e4*v+1);
          };
          hold(a,c,d);hold(b,c,d);hold(c,a,b);hold(d,a,b);
        }
      }
    }
    // A tunnel is dug deep enough to pass under the streets above it. Where a street on the ground overlaps a bore
    // with too little room for the vault, the bore's floor is held lower there.
    let deepened=false;
    for(let e=0;e<edges;e++){
      if(es[e]!==1)continue;
      const a=ea[e],b=eb[e],mx=(X[a]+X[b])/2,mz=(Z[a]+Z[b])/2,ci=Math.floor(mx/CELL),cj=Math.floor(mz/CELL),floor=(h[a]+h[b])/2;
      for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++)for(const f of cells.get((i+4096)*8192+j+4096)??[]){
        if(es[f]||way[f]===way[e])continue;
        // Only a street that is nearly high enough counts: one a few metres up beside a mouth is a low crossing.
        const c=ea[f],d=eb[f],sx=X[d]-X[c],sz=Z[d]-Z[c],v=clamp(((mx-X[c])*sx+(mz-Z[c])*sz)/(sx*sx+sz*sz));
        if(Math.hypot(mx-X[c]-sx*v,mz-Z[c]-sz*v)>=(plans[way[e]].road.width+plans[way[f]].road.width)/2+.75)continue;
        const street=h[c]+(h[d]-h[c])*v,room=street-floor;
        if(room<BORE-.7 || room>=BORE+1.8)continue;
        for(const k of [a,b])if(built[k] && !open[k] && !held[k]){low[k]=Math.min(low[k],street-BORE-1.8);mass[k]=Math.max(mass[k],300);deepened=true;}
      }
    }
    if(ea.length>edges||deepened)settle();
    // The settled heights can still change grade sharply from one 12 m piece to the next, which throws a fast car.
    // Ease every vertex that simply joins two pieces toward the line between its neighbours, across way ends too.
    const beside:number[][]=Array.from({length:n},()=>[]);
    for(let e=0;e<edges;e++){beside[ea[e]].push(eb[e],el[e]);beside[eb[e]].push(ea[e],el[e]);}
    for(let pass=0;pass<12;pass++)for(let k=0;k<n;k++){
      const b=beside[k];
      if(b.length!==4 || held[k] || tied.has(k))continue;
      h[k]+=.5*((h[b[0]]/b[1]+h[b[2]]/b[3])/(1/b[1]+1/b[3])-h[k]);
    }
    // A tunnel floor is one easy curve between its junctions and the roads it meets on the ground, whatever pulled
    // at single points of it above.
    for(const {road,nodes} of plans){
      if(!road.tunnel)continue;
      for(let pass=0;pass<40;pass++)for(let i=1;i<nodes.length-1;i++){
        const k=nodes[i];
        if(degree[k]===2 && !held[k] && !tied.has(k))h[k]=(h[nodes[i-1]]+2*h[k]+h[nodes[i+1]])/4;
      }
    }
    return {h,level};
    })();
    RoadGrade.solved={print,h,level};
    let made=0;const flat=new Set<Piece>();
    for(const {road,nodes,at} of plans){
      const pieces:Piece[]=[];
      for(let i=1;i<nodes.length;i++){
        const a=nodes[i-1],b=nodes[i],len=at[i]-at[i-1];
        // A tunnel under thin cover is an open cut. A bridge that the ground reaches is a road on a bank.
        // A road held to a district's ground lies on that ground, as the district draws it.
        const kind=level[made++]||(held[a]&&held[b])?0:road.tunnel?(Math.min(raw[a]-h[a],raw[b]-h[b])>=COVER?1:0):road.bridge?(Math.max(h[a]-raw[a],h[b]-raw[b])>=1.2?2:0):0;
        pieces.push({ax:X[a],az:Z[a],ux:(X[b]-X[a])/len,uz:(Z[b]-Z[a])/len,len,half:road.width/2,ha:h[a],hb:h[b],kind,wideA:0,wideB:0,portalA:false,portalB:false,road});
        if(held[a]&&held[b])flat.add(pieces.at(-1)!);
      }
      this.profiles.set(road,{at:Float64Array.from(at),h:Float64Array.from(nodes,i=>h[i]),pieces});
      this.pieces.push(...pieces);
    }
    const key=(x:number,z:number)=>Math.round(x*10)+","+Math.round(z*10);
    const ends=(p:Piece)=>[key(p.ax,p.az),key(p.ax+p.ux*p.len,p.az+p.uz*p.len)];
    const joined=new Map<string,Piece[]>(),coarse=new Map<string,Piece[]>();
    const add=(map:Map<string,Piece[]>,k:string,p:Piece)=>{const list=map.get(k);if(list)list.push(p);else map.set(k,[p]);};
    for(const p of this.pieces){
      for(const k of ends(p))add(joined,k,p);
      add(coarse,Math.floor((p.ax+p.ux*p.len/2)/64)+","+Math.floor((p.az+p.uz*p.len/2)/64),p);
    }
    // Does another road on graded ground overlap this stretch in plan, at a height difference that passes the test?
    const overlaps=(q:Piece,reach:number,test:(above:number)=>boolean,only:(r:Piece)=>boolean=()=>true)=>{
      const mx=q.ax+q.ux*q.len/2,mz=q.az+q.uz*q.len/2,cx=Math.floor(mx/64),cz=Math.floor(mz/64);
      for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)for(const r of coarse.get(i+","+j)??[]){
        if(r.kind||r.road===q.road||!only(r))continue;
        for(const f of [0,.5,1]){
          const x=q.ax+q.ux*q.len*f,z=q.az+q.uz*q.len*f,t=clamp(((x-r.ax)*r.ux+(z-r.az)*r.uz)/r.len);
          if(Math.hypot(x-r.ax-r.ux*t*r.len,z-r.az-r.uz*t*r.len)<r.half+q.half+reach && test(r.ha+(r.hb-r.ha)*t-(q.ha+(q.hb-q.ha)*f)))return true;
        }
      }
      return false;
    };
    // A higher road stands on the ground this stretch would need: the stretch must pass beneath it.
    const crossed=(q:Piece)=>overlaps(q,2.25,above=>above>=BORE+1.3);
    // A bridge that passes over another road is a deck, even where the surveyed ground would bury it.
    for(const q of this.pieces)if(q.road.bridge && !q.kind && !flat.has(q) && overlaps(q,1,above=>above<=-3))q.kind=2;
    // Two tunnels mapped with overlapping linings are one bore. The shorter rides in the longer: it takes that
    // floor, and the longer is drawn wide enough for both.
    const span=new Map<Road,number>();
    for(const [road,f] of this.profiles)if(road.tunnel)span.set(road,f.pieces.reduce((sum,p)=>sum+p.len,0));
    const wide=new Map<Piece,number>(),sharedHost=new Map<Piece,Piece>(),start=new Map<Piece,number>();
    for(const f of this.profiles.values())f.pieces.forEach((q,n)=>start.set(q,f.at[n]));
    // The host's floor beside a point, read along the host road so it holds past the ends of one piece.
    const floorAt=(r:Piece,x:number,z:number)=>this.height(r.road,start.get(r)!+(x-r.ax)*r.ux+(z-r.az)*r.uz);
    for(const [road,f] of this.profiles){
      if(!road.tunnel)continue;
      f.pieces.forEach((q,n)=>{
        if(flat.has(q))return;
        const mx=q.ax+q.ux*q.len/2,mz=q.az+q.uz*q.len/2,cx=Math.floor(mx/64),cz=Math.floor(mz/64);
        for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)for(const r of coarse.get(i+","+j)??[]){
          if(r.road===q.road||!r.road.tunnel||span.get(r.road)!<=span.get(road)!||q.kind===3)continue;
          const along=(mx-r.ax)*r.ux+(mz-r.az)*r.uz,aside=Math.abs((mx-r.ax)*r.uz-(mz-r.az)*r.ux);
          if(along<0||along>r.len||aside>=q.half+r.half+1.5)continue;
          q.kind=3;sharedHost.set(q,r);wide.set(r,Math.max(wide.get(r)??0,aside+q.half-r.half));
          f.h[n]=floorAt(r,q.ax,q.az);f.h[n+1]=floorAt(r,q.ax+q.ux*q.len,q.az+q.uz*q.len);
        }
      });
      f.pieces.forEach((q,n)=>{q.ha=f.h[n];q.hb=f.h[n+1];});
    }
    for(const f of this.profiles.values())f.pieces.forEach((q,n)=>{
      const at=(k:number)=>f.pieces[k]?wide.get(f.pieces[k])??0:0;
      q.wideA=Math.max(at(n-1),at(n));q.wideB=Math.max(at(n),at(n+1));
    });
    // Widening a gallery also moved the floor at the shared way's ends. Carry that floor
    // into the connecting streets until their original elevations are reachable at road grade.
    const ramp:{key:string;y:number}[]=[];
    for(const [piece] of sharedHost){
      const [a,b]=ends(piece);
      for(const [k,x,z,y] of [[a,piece.ax,piece.az,piece.ha],[b,piece.ax+piece.ux*piece.len,piece.az+piece.uz*piece.len,piece.hb]] as const){
        for(const q of joined.get(k)!){
          if(q.road.tunnel||q.road.bridge)continue;
          ramp.push({key:k,y});
          for(const p of this.of(q.road))if(Math.hypot(p.ax+p.ux*p.len*.5-x,p.az+p.uz*p.len*.5-z)<40)p.loweredApproach=p.sharedApproach=true;
        }
      }
    }
    for(let i=0;i<ramp.length;i++){
      const {key:k,y}=ramp[i];
      for(const q of joined.get(k)!){
        if(q.road.tunnel||q.road.bridge||flat.has(q))continue;
        const [a,b]=ends(q),atA=a===k,near=atA?q.ha:q.hb,far=atA?q.hb:q.ha;
        if(near<=y+.001)continue;
        const next=Math.min(far,y+(CLIMB[q.road.kind]??.15)*q.len);
        q.loweredApproach=true;
        if(atA){q.ha=y;q.hb=next;}else{q.hb=y;q.ha=next;}
        const {f,i:n}=this.locate(q.road,start.get(q)!+q.len*.5);
        f.h[n]=q.ha;f.h[n+1]=q.hb;
        if(Math.abs(next-far)>.001)ramp.push({key:atA?b:a,y:next});
      }
    }
    // A tunnel has one mouth at each end and is bored all the way between them. A street that runs low over the
    // first or last stretch, with no room for the vault, moves that mouth further in; a street high above holds it.
    const shallow=(q:Piece)=>!crossed(q) && overlaps(q,5.25,above=>above<BORE+1.3 && above>-3,r=>!r.road.tunnel);
    const carries=(q:Piece,k:string)=>joined.get(k)!.some(r=>r!==q && r.road!==q.road && r.kind===1);
    for(const [road,{pieces}] of this.profiles){
      if(!road.tunnel)continue;
      const bored=pieces.map((q,i)=>q.kind===1?i:-1).filter(i=>i>=0);if(!bored.length)continue;
      // Service ramps sometimes trace an ordinary driveway that is also
      // mapped at ground level. With no headroom, they share an open cut.
      if(road.kind==="service"&&!pieces.some(crossed)&&pieces.some(shallow)){
        for(const p of pieces)if(p.kind===1)p.kind=0;
        continue;
      }
      let first=bored[0],last=bored.at(-1)!;
      for(let i=first;i<=last;i++)if(!pieces[i].kind && !flat.has(pieces[i]))pieces[i].kind=1;
      while(first<=last && pieces[first].kind===1 && !carries(pieces[first],ends(pieces[first])[0]) && shallow(pieces[first]))pieces[first++].kind=0;
      while(last>=first && pieces[last].kind===1 && !carries(pieces[last],ends(pieces[last])[1]) && shallow(pieces[last]))pieces[last--].kind=0;
      if(first>last)continue;
      // A bore shorter than 40 m would be all mouth. Open it, unless a street stands on the ground above.
      const run=pieces.slice(first,last+1);
      if(run.reduce((sum,q)=>sum+q.len,0)<40 && !run.some(crossed) && !carries(pieces[first],ends(pieces[first])[0]) && !carries(pieces[last],ends(pieces[last])[1]))
        for(const q of run)if(q.kind===1)q.kind=0;
    }
    // Where a bore ends, and no other bore carries on from the same point, it meets daylight.
    const portals=()=>{
      const bored=new Map<string,number>(),open:{k:string;p:Piece;a:boolean}[]=[];
      for(const p of this.pieces)if(p.kind===1)for(const k of ends(p))bored.set(k,(bored.get(k)??0)+1);
      for(const p of this.pieces)if(p.kind===1){
        const [a,b]=ends(p);p.portalA=bored.get(a)===1;p.portalB=bored.get(b)===1;
        if(p.portalA)open.push({k:a,p,a:true});if(p.portalB)open.push({k:b,p,a:false});
      }
      return open;
    };
    // A street that crosses right above a tunnel mouth cannot share its ground. The bore starts before the crossing.
    for(let pass=0;pass<6;pass++){
      let changed=false;
      for(const {k} of portals())for(const q of joined.get(k)!)if(!q.kind && crossed(q)){q.kind=1;changed=true;}
      if(!changed)break;
    }
    // Velho's two mapped galleries share a middle section. At the southern fork the
    // deeper carriageway continues under Rua Henrique Oswald while its neighbour climbs
    // into Praça Vereador Rocha Leão. Both need daylight at that fork and the north join.
    for(const [road,{pieces,h}] of this.profiles)if(road.id==="way/14520437/0"){
      const first=pieces.findIndex(p=>wide.has(p)),last=pieces.findLastIndex(p=>wide.has(p));
      if(first>=0)for(let i=0;i<pieces.length;i++){
        const p=pieces[i];
        if(p.kind===1&&(i>last||i<=first&&p.az<5336)){
          // A provisional portal on the open approach would draw its roof
          // across the road above and add a second floor to the exit.
          p.kind=0;p.portalA=p.portalB=false;
        }
      }
      // The split starts at the end of the combined lining. Dip the lower
      // carriageway under the returning branch, then ease back to its old
      // profile before the next mouth. The upper road climbs at 11%.
      for(let i=0;i<first;i++){
        const p=pieces[i];
        const dz=p.az-5329;
        h[i]-=3.55*Math.max(0,1-Math.abs(dz)/(dz<0?26.8:51));
        p.ha=h[i];
        if(i)pieces[i-1].hb=h[i];
      }
    }
    for(const [lane,host] of sharedHost)if(host.kind!==1)lane.kind=0;
    for(const {k,p,a} of portals()){
      const gate={x:a?p.ax:p.ax+p.ux*p.len,z:a?p.az:p.az+p.uz*p.len,ux:a?p.ux:-p.ux,uz:a?p.uz:-p.uz};
      const walk=(k:string,left:number)=>{
        for(const q of joined.get(k)!){
          if(q.kind||q.gate)continue;
          q.gate=gate;
          if(left>q.len)for(const e of ends(q))if(e!==k)walk(e,left-q.len);
        }
      };
      walk(k,36);
    }
    for(const p of this.pieces){
      const pad=p.half+(p.kind===1?Math.max(p.wideA,p.wideB)+13:p.kind?0:SHOULDER+BLEND),bx=p.ax+p.ux*p.len,bz=p.az+p.uz*p.len;
      if(p.kind>1)continue;
      for(let i=Math.floor((Math.min(p.ax,bx)-pad)/CELL);i<=Math.floor((Math.max(p.ax,bx)+pad)/CELL);i++)
        for(let j=Math.floor((Math.min(p.az,bz)-pad)/CELL);j<=Math.floor((Math.max(p.az,bz)+pad)/CELL);j++){
          const k=(i+4096)*8192+j+4096;let list=this.cells.get(k);if(!list)this.cells.set(k,list=[]);list.push(p);
        }
    }
    // A tunnel cut can outlast the mapped bridge above it. Keep the bank
    // in the terrain index, and carry the upper road across on its own grade.
    // Inspect only the neighbourhood of a cut, never the whole road grid.
    for(const p of this.pieces){
      if(p.kind||p.road.kind==="service"||!(p.road.tunnel||p.sharedApproach))continue;
      const mx=p.ax+p.ux*p.len/2,mz=p.az+p.uz*p.len/2;
      for(const q of this.near(mx,mz)??[]){
        if(q.kind||q.road.tunnel||q.road.layer||q.road.bridge||flat.has(q))continue;
        for(const f of [0,.5,1]){
          const x=q.ax+q.ux*q.len*f,z=q.az+q.uz*q.len*f,h=q.ha+(q.hb-q.ha)*f;
          const along=clamp((x-p.ax)*p.ux+(z-p.az)*p.uz,0,p.len);
          const clearance=h-p.ha-(p.hb-p.ha)*along/p.len;
          if(clearance<1.5)continue;
          const beside=Math.hypot(x-p.ax-p.ux*along,z-p.az-p.uz*along);
          if(beside>p.half+SHOULDER&&!joined.get(key(x,z))?.some(r=>r.road.bridge))continue;
          // Retain a crossing deck to its bank, even where a corner of
          // the abutment still lies over the lower carriageway.
          if(h-this.apply(x,z,natural(x,z))>(clearance>4.5?.8:1.5)){q.kind=2;break;}
        }
      }
    }
    // A split ramp carries on above a bore until the road clears its hood.
    for(const p of this.pieces)if(!p.kind&&p.loweredApproach&&!p.road.tunnel&&!p.road.layer){
      const hood=this.hood(p.ax,p.az);
      if(hood&&p.ha>hood.floor+BORE)p.kind=2;
      // Start the split at the last level join, before its outer edge
      // climbs out of the common cut and becomes a bank across the fork.
      for(const k of ends(p))if(joined.get(k)?.some(q=>q.kind===2&&q.road===p.road)){
        const x=p.ax+p.ux*p.len,z=p.az+p.uz*p.len;
        if(p.ha-this.apply(p.ax,p.az,natural(p.ax,p.az))>.6||p.hb-this.apply(x,z,natural(x,z))>.6)p.kind=2;
      }
    }
    // Converting a road into a deck preserves the route above a cut but
    // does not guarantee headroom below it. At Novo both carriageways
    // cross under the same low street. Lift its interior joints, keeping
    // the abutments and the climbing forks parallel to the cut in place.
    for(const {pieces,h} of this.profiles.values())for(let i=1;i<pieces.length;i++){
      const q=pieces[i],prev=pieces[i-1];
      if(q.kind!==2||prev.kind!==2||q.road.bridge||q.loweredApproach)continue;
      for(const p of this.near(q.ax,q.az)??[]){
        if(p.kind||!(p.road.tunnel||p.gate)||Math.abs(p.ux*q.ux+p.uz*q.uz)>.6)continue;
        const dx=q.ax-p.ax,dz=q.az-p.az,t=clamp(dx*p.ux+dz*p.uz,0,p.len);
        if(Math.hypot(dx-p.ux*t,dz-p.uz*t)>p.half+7)continue;
        const y=p.ha+(p.hb-p.ha)*t/p.len;
        if(q.ha>y+1.5&&q.ha<y+4.6)prev.hb=q.ha=h[i]=y+4.6;
      }
    }
  }
  has(road:Road){return this.profiles.has(road);}
  private locate(road:Road,along:number){
    const f=this.profiles.get(road)!,at=f.at;
    let lo=0,hi=at.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(at[mid]<=along)lo=mid;else hi=mid;}
    return {f,i:lo,t:clamp((along-at[lo])/(at[hi]-at[lo]||1))};
  }
  /** Height of the road surface at a distance along a road. */
  height(road:Road,along:number){
    const {f,i,t}=this.locate(road,along);
    return f.h[i]+(f.h[i+1]-f.h[i])*t;
  }
  piece(road:Road,along:number){const {f,i}=this.locate(road,along);return f.pieces[i];}
  of(road:Road){return this.profiles.get(road)!.pieces;}
  private near(x:number,z:number){return this.cells.get((Math.floor(x/CELL)+4096)*8192+Math.floor(z/CELL)+4096);}
  /** The ground at a point, cut or filled to the roads beside it. */
  apply(x:number,z:number,raw:number){
    this.amount=this.through=0;
    const list=this.near(x,z);if(!list)return raw;
    let sum=0,total=0,amount=0,cut=Infinity;
    for(const p of list){
      if(p.kind===1)continue;
      const t=clamp(((x-p.ax)*p.ux+(z-p.az)*p.uz)/p.len),d=Math.hypot(x-p.ax-p.ux*t*p.len,z-p.az-p.uz*t*p.len);
      const e=d-p.half-SHOULDER;if(e>=BLEND)continue;
      const target=p.ha+(p.hb-p.ha)*t;
      // A deep cut or a high bank takes a wider slope to return to the hillside.
      let a=e<=0?1:1-smooth(e/clamp(Math.abs(raw-target)*1.2,10,BLEND));
      // An approach cut ends at its portal: within a few metres behind it the hillside is whole again.
      let ends=false;
      if(p.gate){const s=(x-p.gate.x)*p.gate.ux+(z-p.gate.z)*p.gate.uz;if(s>0){a*=1-smooth(s/8);ends=true;}}
      if(a<=0)continue;
      // Leave a shoulder wide enough for the 4 m terrain triangles. A corner sampled on
      // an adjacent hillside otherwise puts a sloping face through the open lane.
      // The second carriageway of a shared gallery has its own access road
      // but no portal of its own. It needs the same cut under an overpass.
      if(!ends&&p.road.kind!=="service"&&(p.road.tunnel||p.gate||p.sharedApproach&&!p.kind)&&d<p.half+SHOULDER){
        // Ease into the adjoining lane beyond the asphalt. A perfectly
        // flat shelf here pulls parallel streets down to the tunnel grade.
        const offset=Math.max(0,d-p.half),shelf=p.road.tunnel&&!p.gate?2.5:3;
        const bank=offset*(p.road.tunnel?.12:.11)+Math.max(0,offset-shelf)**2;
        cut=Math.min(cut,target+bank);
      }
      if(!ends && a>this.through)this.through=a;
      // Nearer centre lines count for more, and the middle of a carriageway answers to its own road alone,
      // so asphalt stays level across its width and two roads at different heights meet in a smooth bank.
      const w=a/(Math.max(0,d-p.half*.6)**2+2.25)**2;
      sum+=w*target;total+=w;if(a>amount)amount=a;
    }
    this.amount=amount;
    return Math.min(cut,total?raw+(sum/total-raw)*amount:raw);
  }
  /** Extra half-width of the bore at a distance along a road, where it also holds a tunnel mapped on top of it. */
  wide(road:Road,along:number){
    const {f,i,t}=this.locate(road,along),p=f.pieces[i];
    return p.wideA+(p.wideB-p.wideA)*t;
  }
  /** Floor height of a bored tunnel whose lining, widened by a margin, passes under this point. */
  bore(x:number,z:number,margin=0,except?:Road){
    for(const p of this.near(x,z)??[]){
      if(p.kind!==1||p.road===except)continue;
      const s=(x-p.ax)*p.ux+(z-p.az)*p.uz;
      if(s<(p.portalA?0:-3) || s>p.len+(p.portalB?0:3))continue;
      const t=clamp(s/p.len);
      if(Math.abs((x-p.ax)*p.uz-(z-p.az)*p.ux)<=p.half+p.wideA+(p.wideB-p.wideA)*t+BORE_SHOULDER+margin)return p.ha+(p.hb-p.ha)*t;
    }
    return undefined;
  }
  /** The ground closed over a bore: its floor, and how fully the ground is raised here. `cover` is full over the
   * lining and 1.5 m beside it, easing to nothing 6 m further out, so the sides are an earth bank and not a cliff.
   * `tight` is full over the lining alone and gone 3 m beside it: no ground may hang inside the vault. */
  hood(x:number,z:number){
    let best:{floor:number;cover:number;tight:number}|undefined;
    for(const p of this.near(x,z)??[]){
      if(p.kind!==1)continue;
      const s=(x-p.ax)*p.ux+(z-p.az)*p.uz;
      if(s<(p.portalA?0:-3) || s>p.len+(p.portalB?0:3))continue;
      const t=clamp(s/p.len),beside=Math.abs((x-p.ax)*p.uz-(z-p.az)*p.ux)-(p.half+p.wideA+(p.wideB-p.wideA)*t+BORE_SHOULDER+1.5);
      if(beside>=6)continue;
      const cover=1-smooth(beside/6);
      if(!best||cover>best.cover)best={floor:p.ha+(p.hb-p.ha)*t,cover,tight:1-smooth((beside+1.85)/3)};
    }
    return best;
  }
  /** The apron in front of a portal. When placing sidewalk details also
   * reserve open tunnel cuts and shared approach lanes under the bridge. */
  mouth(x:number,z:number,margin=0,includeCuts=false){
    for(const p of this.near(x,z)??[]){
      if(includeCuts&&!p.kind&&(p.road.tunnel||p.sharedApproach||p.gate)&&p.road.kind!=="service"){
        const d=clamp((x-p.ax)*p.ux+(z-p.az)*p.uz,0,p.len);
        if((x-p.ax-p.ux*d)**2+(z-p.az-p.uz*d)**2<(p.half+1)**2)return true;
      }
      if(p.kind!==1 || !(p.portalA||p.portalB))continue;
      const s=(x-p.ax)*p.ux+(z-p.az)*p.uz,beside=Math.abs((x-p.ax)*p.uz-(z-p.az)*p.ux);
      if(p.portalA && s<0 && s>=-APRON && beside<=p.half+p.wideA+BORE_SHOULDER+margin)return true;
      if(p.portalB && s>p.len && s<=p.len+APRON && beside<=p.half+p.wideB+BORE_SHOULDER+margin)return true;
    }
    return false;
  }
}
