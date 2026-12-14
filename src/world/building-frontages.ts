import {insideShape, type DistrictId, type Point} from "./geography";
import {frontageData} from "./map-data";
import {roadLevel,walkLevel} from "./street-plan";

// Each row in the offline bake holds the OSM id, decimetre height and a list of
// (outer edge, number of bays, exposed bay bitmask). The compiler clears bays
// against roads, adjacent lots, the lot's own concavities, and interior courts.
// Zero bays identify a shared party wall, which must remain blind.
const plans = frontageData as Record<string, number[][]>;
export function frontagePlan(cell: string, index: number, way: number, edges?:number[]) {
  const row = plans[cell]?.[index];
  if(row?.[0]!==way)return undefined;
  if(!edges)return row;
  const trimmed=row.slice(0,2);
  edges.forEach((old,edge)=>{
    for(let i=2;i<row.length;i+=3)if(row[i]===old)trimmed.push(edge,row[i+1],row[i+2]);
  });
  return trimmed;
}

type Vertex = [number,number,number];
export interface FaceBatch {
  tri(a:Vertex,b:Vertex,c:Vertex,color:number,uv?:number[]):void;
}
/** The street a frontage faces, where the caller knows it. `kerb` is the distance from a façade point straight out to
 * the kerb, when paving runs the whole way and nothing stands in it; `height` is the drawn street surface. */
export interface FrontageStreet {
  kerb(x:number,z:number,nx:number,nz:number):number|undefined;
  height(x:number,z:number,layer:"road"|"walk"):number|undefined;
}
export interface BuildingSurfaces {
  walls: FaceBatch[];
  masonry: FaceBatch;
  glass: FaceBatch;
  display: FaceBatch;
  sign: FaceBatch;
}
const stone=[0xe9dbc3,0xe4e7dc,0xc8d6d0,0xe5c8b0,0xd5d6bf,0xeacfb9,0xdfddca];
// Copacabana plaster as it reads from above in the reference frames: warm whites, creams, peach, salmon and ochre.
const copaPlaster=[0xffffff,0xfff1dc,0xffdcc0,0xf6c3ad,0xf5d9a3,0xf3cfc6,0xeadbc2];
const hillsidePaint=[0xd2c5af,0xbd8971,0xe3d5bc,0xb6c0aa,0xbcb8b1,0xd6b47a,0x9bb3ac];
const trim=[0xeee6d7,0xe5dece,0xd6d9ce,0xe5dbc4];
const shopColors=[0x345953,0x685341,0x445c65,0x7c5945,0x75534f];
const glazing=[0xdfddd1,0xd2dcd7,0xe4e0d9,0xc7d5d7];
/** The palette colour of a building's plaster, a little lighter or darker and warmer or cooler by its seed. */
function wallTint(hex:number,seed:number){
  const light=.9+((seed>>>9)%13)/100,warm=((seed>>>13)%9-4)*.012;
  const channel=(shift:number,scale:number)=>Math.min(255,Math.round((hex>>>shift&255)*light*scale));
  return channel(16,1+warm)<<16|channel(8,1)<<8|channel(0,1-warm);
}
function quad(batch:FaceBatch,a:Vertex,b:Vertex,c:Vertex,d:Vertex,tint:number,
    u0=0,v0=0,u1=1,v1=1){
  batch.tri(a,b,c,tint,[u0,v0,u1,v0,u1,v1]);
  batch.tri(a,c,d,tint,[u0,v0,u1,v1,u0,v1]);
}
function signedArea(ring:Point[]){
  let area=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    area+=a[0]*b[1]-b[0]*a[1];
  }
  return area*.5;
}

/** A rooftop addition fits inside the nearest solid roof boundary in every
 * direction, including inner courts and concave corners. */
export function roofTerrace(rings:Point[][]) {
  const ring=rings[0],xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  const minX=Math.min(...xs),minZ=Math.min(...zs),width=Math.max(...xs)-minX,depth=Math.max(...zs)-minZ;
  let best=0,x=0,z=0;
  for(const fx of [.31,.5,.69])for(const fz of [.31,.5,.69]){
    const px=minX+width*fx,pz=minZ+depth*fz;
    if(!insideShape(px,pz,rings))continue;
    let clearance=Infinity;
    for(const boundary of rings)for(let i=0;i<boundary.length;i++){
      const a=boundary[i],b=boundary[(i+1)%boundary.length],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((px-a[0])*dx+(pz-a[1])*dz)/(dx*dx+dz*dz||1)));
      clearance=Math.min(clearance,Math.hypot(px-a[0]-t*dx,pz-a[1]-t*dz));
    }
    if(clearance>best){best=clearance;x=px;z=pz;}
  }
  if(best<3.15)return;
  let longest=0,ux=1,uz=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len>longest){longest=len;ux=(b[0]-a[0])/len;uz=(b[1]-a[1])/len;}
  }
  const hw=Math.min(8,best*.73),hd=Math.min(4.3,best*.44);
  return [[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([w,d]):Point=>[x+ux*w-uz*d,z+uz*w+ux*d]);
}

/** Build a watertight frontage from its source edge. Doors and glass are recessed
 * into the occupied footprint; only surveyed clear bays receive projections. */
export function buildingShell(surfaces:BuildingSurfaces, rings:Point[][], zone:DistrictId, seed:number,
    sourceHeight:number, plan:number[]|undefined, grade:(x:number,z:number)=>number, close:boolean, use="yes", street?:FrontageStreet) {
  const outline=rings[0], footprint=Math.abs(signedArea(outline));
  const inferred=Math.max(3.3,Math.min(zone==="copa"?43:24,Math.sqrt(footprint)*(zone==="copa"?1.36:.70)));
  const height=Math.max(2.4,sourceHeight || (plan?.[1]??0)/10 || inferred);
  const ground=outline.map(p=>grade(...p));
  const crown=Math.max(Math.max(...ground)+.7,ground.reduce((a,b)=>a+b,0)/ground.length+height);
  const terrace=height>18 && footprint>90 && seed%5!==0 ? roofTerrace(rings):undefined;
  const top=terrace?crown-Math.min(2.65,height*.08):crown;
  const tall=height>=17;
  const hillside=use==="hillside";
  const style=hillside?(seed%5<2?2:seed%4):zone==="copa"?(seed%7===0?1:seed%3===0?3:0):zone==="estate"?(seed%3===0?2:1):seed%4;
  const body=surfaces.walls[style], light=trim[(seed>>>5)%trim.length],baseTint=wallTint((hillside?hillsidePaint:zone==="copa"?copaPlaster:stone)[seed%stone.length],seed);
  const floors=Math.max(1,Math.round(height/(tall?3.02:3.23)));
  // Façade u counts bays and v storeys from the street; each building starts at its own whole bay, so the window
  // shader draws different rooms on neighbouring walls.
  const shift=(seed>>>4)%32;
  const type=(seed>>>8)%4;
  const retail=use==="retail" || use==="commercial";
  const privateUse=(hillside&&seed%12!==0) || use==="house" || use==="residential" || use==="church" || use==="university" || use==="carport" || use==="ruins";
  const apartments=use==="apartments" || use==="hotel" || zone==="estate" || ((seed>>>2)%5===0 && !retail);
  const bayWidth=tall?[4.9,6.7,5.4,7.1][type]:[4.6,5.4,5.9,5.1][type];
  const outerSign=signedArea(outline)>0?1:-1;
  let spanCursor=2,garaged=false;
  for(const [ringIndex,ring] of rings.entries()){
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1];
      const len=Math.hypot(dx,dz);
      if(len<.02)continue;
      const ux=dx/len, uz=dz/len,nx=uz*outerSign,nz=-ux*outerSign;
      const point=(t:number,y:number,out=0):Vertex=>[a[0]+ux*t+nx*out,y,a[1]+uz*t+nz*out];
      const ga=ringIndex?grade(...a):ground[i], gb=ringIndex?grade(...b):ground[(i+1)%ground.length];
      const repeat=Math.max(1,Math.round(len/bayWidth));
      const front=ringIndex===0 && plan && plan[spanCursor]===i;
      if(!front){
        quad(body,point(0,ga-.65),point(len,gb-.65),point(len,top),point(0,top),baseTint,shift,0,shift+repeat,floors);
        continue;
      }
      const count=plan[spanCursor+1], mask=plan[spanCursor+2];spanCursor+=3;
      if(count===0){
        const stucco=[0xc6b7a0,0xb6b6a7,0xcbb9a7,0xb5b4ad][seed%4];
        quad(surfaces.masonry,point(0,ga-.65),point(len,gb-.65),point(len,top),point(0,top),stucco);
        continue;
      }
      const pitch=len/count;
      const face=(batch:FaceBatch,l:number,r:number,bottom:number,head:number,out:number,tint:number)=>
        quad(batch,point(l,bottom,out),point(r,bottom,out),point(r,head,out),point(l,head,out),tint);
      function ledge(l:number,r:number,y:number,out:number,thickness:number,tint:number){
        const m=surfaces.masonry;
        quad(m,point(l,y,out),point(r,y,out),point(r,y+thickness,out),point(l,y+thickness,out),tint);
        quad(m,point(l,y),point(l,y,out),point(l,y+thickness,out),point(l,y+thickness),tint);
        quad(m,point(r,y,out),point(r,y),point(r,y+thickness),point(r,y+thickness,out),tint);
        quad(m,point(l,y+thickness),point(l,y+thickness,out),point(r,y+thickness,out),point(r,y+thickness),tint);
        quad(m,point(l,y),point(r,y),point(r,y,out),point(l,y,out),0xb4aca0);
      }
      for(let bay=0;bay<count;bay++){
        const start=bay*pitch,end=start+pitch;
        const leftY=ga+(gb-ga)*bay/count,rightY=ga+(gb-ga)*(bay+1)/count;
        const entryY=grade(a[0]+ux*(start+pitch*.5),a[1]+uz*(start+pitch*.5));
        const fasciaY=Math.min(top-.18,entryY+(tall?3.35:2.91));
        const left=start+.25,right=end-.25,width=right-left;
        if(!(mask&(1<<bay)) || fasciaY-entryY<2.2 || width<2.2){
          quad(body,point(start,leftY-.65),point(end,rightY-.65),point(end,top),point(start,top),baseTint,
            shift+start/len*repeat,0,shift+end/len*repeat,floors);
          continue;
        }
        const floor=Math.min(leftY,rightY,entryY)-.66;
        const kind=(seed+bay*17+i*7)>>>0;
        const tint=shopColors[kind%shopColors.length];
        // The shell has a real hole up to its lintel. The deep shop window,
        // glazed door, threshold and two returns seal the occupied volume.
        const reveal=.51,back=surfaces.display, m=surfaces.masonry;
        quad(m,point(start,floor),point(left,floor),point(left,fasciaY),point(start,fasciaY),light);
        quad(m,point(right,floor),point(end,floor),point(end,fasciaY),point(right,fasciaY),light);
        quad(m,point(left,floor,-reveal),point(left,floor),point(left,fasciaY),point(left,fasciaY,-reveal),0xb6ac98);
        quad(m,point(right,floor),point(right,floor,-reveal),point(right,fasciaY,-reveal),point(right,fasciaY),0xb6ac98);
        quad(m,point(left,fasciaY),point(right,fasciaY),point(right,fasciaY,-reveal),point(left,fasciaY,-reveal),0xc8beaf);
        quad(m,point(left,entryY+.07),point(left,entryY+.07,-reveal),point(right,entryY+.07,-reveal),point(right,entryY+.07),0x938e85);
        face(m,left,right,floor,entryY+.07,-reveal,0x817e75);
        const displayHeight=Math.min(2.68,fasciaY-entryY-.27),h=entryY+displayHeight;
        const shop=kind%4, u=(shop%2)*.5+.003,v=.5-Math.floor(shop/2)*.5+.003;
        const business=retail || (!privateUse && (apartments ? (kind%7===0 && zone!=="estate") : shop!==2));
        if(business){
          quad(back,point(left,entryY+.065,-reveal),point(right,entryY+.065,-reveal),
          point(right,h,-reveal),point(left,h,-reveal),0xe8e4d8,u,v,u+.494,v+.494);
        }else{
          // Apartment lobbies and homes have a solid breast wall, a front door
          // and shaded, framed glazing rather than a whole bay of shop display.
          face(m,left,right,entryY+.065,h,-reveal,baseTint);
          const doorW=Math.min(1.30,width*.31), door=left+.16, mid=(left+right)/2, paved=entryY+walkLevel;
          // A box from the façade's footing up to a level top: front, both cheeks and the tread.
          const block=(l:number,r:number,y:number,inner:number,out:number,tint:number)=>{
            face(m,l,r,floor,y,out,tint);
            quad(m,point(l,floor,inner),point(l,floor,out),point(l,y,out),point(l,y,inner),tint);
            quad(m,point(r,floor,out),point(r,floor,inner),point(r,y,inner),point(r,y,out),tint);
            quad(m,point(l,y,inner),point(l,y,out),point(r,y,out),point(r,y,inner),tint);
          };
          // One garage a building, on an apartment block's first free bay that is not its lobby: a roller door, a
          // concrete driveway across the sidewalk, a yellow dropped kerb and a wedge in the gutter.
          const reach=!garaged && street && bay%3!==0 && width>=3.3 && (tall||apartments) && !hillside
            ? street.kerb(a[0]+ux*mid,a[1]+uz*mid,nx,nz):undefined;
          if(reach!==undefined && street){
            garaged=true;
            const gl=mid-1.5,gr=mid+1.5,head=Math.min(h-.12,entryY+2.6);
            face(m,gl,gr,entryY+.065,head,-.48,0x70767a);
            for(let y=entryY+.32;y<head-.06;y+=.26)face(m,gl,gr,y,y+.028,-.474,0x555b5f);
            face(m,gl-.09,gl,entryY+.065,head+.09,-.46,light);face(m,gr,gr+.09,entryY+.065,head+.09,-.46,light);
            face(m,gl-.09,gr+.09,head,head+.09,-.46,light);
            const at=(t:number,out:number,layer:"road"|"walk",lift:number):Vertex=>{
              const x=a[0]+ux*t+nx*out,z=a[1]+uz*t+nz*out;
              return [x,(street.height(x,z,layer)??grade(x,z)+(layer==="walk"?walkLevel:roadLevel))+lift,z];
            };
            const strip=(o0:number,o1:number,layer:"road"|"walk",lift:number,tint:number)=>
              quad(m,at(gl,o0,layer,lift),at(gl,o1,layer,lift),at(gr,o1,layer,lift),at(gr,o0,layer,lift),tint);
            // The recess floor rises to the paving, then the driveway runs out in 1.5 m pieces that follow the sidewalk.
            quad(m,point(gl,paved+.008,-reveal),point(gl,paved+.008),point(gr,paved+.008),point(gr,paved+.008,-reveal),0x8b8982);
            const kerbIn=reach-.18,pieces=Math.max(1,Math.ceil(kerbIn/1.5));
            for(let k=0;k<pieces;k++)strip(kerbIn*k/pieces,kerbIn*(k+1)/pieces,"walk",.008,0x8b8982);
            strip(kerbIn,reach-.01,"walk",.012,0xd2a92f);
            // The wedge: from the kerb's top edge down to the asphalt 0.4 m out, with a triangle closing each end.
            const top=[at(gl,reach-.01,"walk",.012),at(gr,reach-.01,"walk",.012)],toe=[at(gl,reach+.4,"road",.01),at(gr,reach+.4,"road",.01)];
            const heel=[at(gl,reach+.02,"road",.01),at(gr,reach+.02,"road",.01)];
            quad(m,top[0],toe[0],toe[1],top[1],0x8b8982);
            quad(m,heel[0],toe[0],top[0],top[0],0x7c7a74);quad(m,toe[1],heel[1],top[1],top[1],0x7c7a74);
          }else{
          // A lobby door stands one or two dark granite steps above the sidewalk on most buildings: the first step reaches
          // 0.3 m onto the paving, the second is the landing inside the reveal.
          const steps=bay%3===0?[2,1,2,1,0][(kind>>>3)%5]:0,sill=steps?paved+.17*steps:entryY+.08;
          if(steps){
            const l=Math.max(left,door-.2),r=Math.min(right,door+doorW+.2);
            block(l,r,paved+.17,-.47,.3,0x6f6c67);
            if(steps>1)block(l+.04,r-.04,paved+.34,-.47,0,0x7b7873);
          }
          if(bay%3===0)face(m,door,door+doorW,sill,Math.min(h-.05,sill+2.08),-.47,0x515954);
          const winL=bay%3===0?door+doorW+.14:left+.26,winR=right-.22;
          if(winR>winL+.45){
            const v0=entryY+.75,v1=h-.16,offset=kind%8/8;
            quad(surfaces.glass,point(winL,v0,-.45),point(winR,v0,-.45),point(winR,v1,-.45),point(winL,v1,-.45),
              glazing[kind%4],offset,0,offset+(winR-winL)/14,1);
            face(m,winL-.07,winR+.07,v0-.09,v0,-.31,light);
          }
          }
        }
        face(m,left,right,h,fasciaY,-reveal,tint);
        if(width>3.2){
          const post=left+width*(kind%2?.28:.67);
          face(m,post-.045,post+.045,entryY+.07,h,-.095,0x51595a);
          // A second plane at the glazing line keeps the counter visibly in
          // front of its photographed interior when viewed at an oblique angle.
          if(close && business)face(m,left+.1,right-.08,entryY+.67,entryY+.78,-.17,0x8d8472);
        }
        if(business && width>2.8){
          const slot=kind%8,sw=Math.min(width*.90,4.8),cx=(left+right)*.5;
          const u=(slot%2)*.5+.003,v=(3-Math.floor(slot/2))*.25+.003;
          // Seen from outside, a ring of positive signed area runs right to left along its edges: lay the lettering back.
          const [u0,u1]=outerSign>0?[u+.494,u]:[u,u+.494];
          quad(surfaces.sign,point(cx-sw/2,h+.015,-.10),point(cx+sw/2,h+.015,-.10),
            point(cx+sw/2,fasciaY-.025,-.10),point(cx-sw/2,fasciaY-.025,-.10),0xf8f0df,u0,v,u1,v+.244);
        }
        if(top>fasciaY+.01){
          quad(body,point(start,fasciaY),point(end,fasciaY),point(end,top),point(start,top),baseTint,
            shift+start/len*repeat,1,shift+end/len*repeat,1+Math.max(1,floors-1));
        }
        // Join awnings and balcony slabs across consecutive clear bays. Their
        // full projection lies in the compiler-tested one-metre clear strip.
        if(bay>0 && mask&(1<<(bay-1)))continue;
        let last=bay;
        while(last+1<count && mask&(1<<(last+1)))last++;
        const l=left,r=(last+1)*pitch-.25;
        // Each bay can have a different threshold on a slope; horizontal
        // projecting elements start clear of the highest end of the run.
        const maxGrade=Math.max(ga+(gb-ga)*l/len,ga+(gb-ga)*r/len,entryY);
        const canopyY=maxGrade+(tall?3.4:2.96);
        if(canopyY<top-.20)ledge(l,r,canopyY,business?.88:.47,.21,business?tint:light);
        if(!tall)continue;
        ledge(l,r,top-.22,.27,.29,light);
        const step=(top-canopyY)/Math.max(1,floors-1);
        const stride=close?(type===1?2:1):3;
        for(let f=1;f<floors-1;f+=stride){
          const y=canopyY+step*f;
          if(type===2){
            const offset=((seed+f*3)%8)/8, end=offset+(r-l)/16;
            quad(surfaces.glass,point(l,y+.16,.055),point(r,y+.16,.055),
              point(r,y+step*.64,.055),point(l,y+step*.64,.055),glazing[seed%4],offset,0,end,1);
          }
          ledge(l,r,y,type===3?.43:.72,.14,light);
          if(type===0 && close){
            // Open balustrades admit the original window and wall behind them.
            face(m,l,r,y+.78,y+.85,.69,0x62665e);
            for(let t=l+.1;t<r-.1;t+=Math.max(1.6,pitch/2)){
              face(m,t-.035,t+.035,y+.13,y+.8,.69,0x6b6b64);
            }
          }
        }
        if(type===1 && close){
          for(let t=l+.4;t<r-.3;t+=Math.max(3.2,pitch/2)) {
            face(m,t-.08,t+.08,canopyY+.18,top,.34,light);
            quad(m,point(t+.08,canopyY+.18),point(t+.08,canopyY+.18,.34),point(t+.08,top,.34),point(t+.08,top),0xb9b0a0);
          }
        }
      }
    }
  }
  if(terrace){
    const m=surfaces.masonry;
    const at=(i:number,y:number):Vertex=>[terrace[i][0],y,terrace[i][1]];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(m,at(i,top),at(j,top),at(j,crown-.19),at(i,crown-.19),baseTint);
      quad(m,at(i,crown-.19),at(j,crown-.19),at(j,crown),at(i,crown),light);
    }
    quad(m,at(3,crown),at(2,crown),at(1,crown),at(0,crown),0xa8a699);
  }
  return top;
}
