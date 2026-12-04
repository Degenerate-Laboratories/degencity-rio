import {gateOpening,siteDistance} from "./coruja-site";
import * as T from "three/webgpu";
import {pathSurface,pathVertex,type HillsideGrade,type HillsideSection} from "./hillside-grade";
import {type District,hash} from "./geography";
import {VenueKit,type Point} from "./venue-kit";
import {pbrSurface} from "./surfaces";
import {streetTexture} from "./street-detail-materials";

class Strip {
  private xyz:number[]=[];private uv:number[]=[];private index:number[]=[];
  face(a:Point,b:Point,c:Point,d:Point,uv:number[]){
    const first=this.xyz.length/3;
    for(const v of [a,b,c,d])this.xyz.push(...v);
    this.uv.push(...uv);this.index.push(first,first+1,first+2,first,first+2,first+3);
  }
  wall(a:Point,b:Point,c:Point,d:Point,u:number,v:number,w:number,h:number){
    this.face(a,b,c,d,[u,v,u+w,v,u+w,v+h,u,v+h]);
  }
  install(k:VenueKit,mat:T.MeshStandardMaterial,label:string){
    if(!this.index.length){mat.dispose();return;}
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3));g.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));g.setIndex(this.index);g.computeVertexNormals();
    const mesh=k.custom(g,mat);mesh.name=label;mesh.castShadow=true;
  }
}

function vertex(s:HillsideSection,station:number,side:number,y:number):Point{
  const [x,z]=pathVertex(s,station,side);return [x,y,z];
}
function translated(p:Point,dy:number):Point {return [p[0],p[1]+dy,p[2]];}

/** Cross-sections follow the street's centreline elevation. A retaining face
 * and gutter take up the difference to the original ground on either side. */
export function createHillsideLanes(kit:VenueKit,d:Pick<District,"hillside">){
  const hill:HillsideGrade|undefined=d.hillside;if(!hill)return;
  const roads=new Strip(),steps=new Strip(),banks=new Strip(),coping=new Strip(),gutter=new Strip();
  for(const s of hill.sections){
    if(siteDistance((s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2)<.7)continue;
    const seed=hash(s.id),phase=(seed%317)/25;
    const tread=s.treads.length?s.treads:[{from:0,to:s.length,y:s.h0}];
    for(let j=0;j<tread.length;j++){
      const p=tread[j],y0=p.y,y1=s.treads.length?p.y:s.h1;
      const a=vertex(s,p.from,-s.half,y0),b=vertex(s,p.from,s.half,y0);
      const c=vertex(s,p.to,s.half,y1),e=vertex(s,p.to,-s.half,y1);
      const u=(p.from+phase)/1.90,w=(p.to-p.from)/1.90,h=s.half/1.90;
      (s.carriageway?roads:steps).face(a,e,c,b,[u,-h,u+w,-h,u+w,h,u,h]);
      if(j){
        const delta=tread[j-1].y-y0;
        steps.wall(translated(a,delta),translated(b,delta),b,a,phase,p.y/1.90,s.half*2/1.90,Math.abs(delta)/1.90);
      }
    }
    const midStation=s.length*.5;
    const left=vertex(s,midStation,-s.half-.75,0),right=vertex(s,midStation,s.half+.75,0);
    const highSide=hill.natural(left[0],left[2])>hill.natural(right[0],right[2])?-1:1;
    for(const sign of [-1,1]){
      const uphill=sign===highSide;
      const width=uphill?.22:.16,edge=s.half*sign,outer=(s.half+width)*sign;
      const joints=Math.max(1,Math.ceil(s.length/1.60));
      for(let q=0;q<joints;q++){
        const from=q*s.length/joints,to=(q+1)*s.length/joints;
        const [x,z]=pathVertex(s,(from+to)/2,outer);
        if(gateOpening(x,z)||hill.hasEntrance(s,(from+to)/2,sign))continue;
        const h0=pathSurface(s,from,false),h1=pathSurface(s,to,false);
        const ao=vertex(s,from,outer,0),bo=vertex(s,to,outer,0);
        const aTerrain=hill.natural(ao[0]+s.uz*sign*.92,ao[2]-s.ux*sign*.92);
        const bTerrain=hill.natural(bo[0]+s.uz*sign*.92,bo[2]-s.ux*sign*.92);
        const topA=Math.max(h0+.11,Math.min(h0+1.7,aTerrain+.09));
        const topB=Math.max(h1+.11,Math.min(h1+1.7,bTerrain+.09));
        const bottomA=Math.min(h0-.21,aTerrain-.14),bottomB=Math.min(h1-.21,bTerrain-.14);
        const ai=vertex(s,from,edge,topA),bi=vertex(s,to,edge,topB);
        const aoTop:Point=[ao[0],topA,ao[2]],boTop:Point=[bo[0],topB,bo[2]];
        const u0=(from+phase)/2.05,u1=(to+phase)/2.05;
        banks.face([ai[0],bottomA,ai[2]],[bi[0],bottomB,bi[2]],bi,ai,[u0,bottomA/2.05,u1,bottomB/2.05,u1,topB/2.05,u0,topA/2.05]);
        banks.face([ao[0],bottomA,ao[2]],aoTop,boTop,[bo[0],bottomB,bo[2]],[u0,bottomA/2.05,u0,topA/2.05,u1,topB/2.05,u1,bottomB/2.05]);
        coping.wall(ai,bi,boTop,aoTop,u0,phase,u1-u0,width/2);
        if(uphill){
          const lip0=pathSurface(s,from)+.012,lip1=pathSurface(s,to)+.012;
          const p=vertex(s,from,edge-sign*.06,lip0),t=vertex(s,to,edge-sign*.06,lip1);
          gutter.wall(p,t,vertex(s,to,edge-sign*.14,lip1),vertex(s,from,edge-sign*.14,lip0),u0,phase,u1-u0,.05);
        }
      }
    }
    // A galvanised rail follows each steep passage around the same miter as the treads.
    if(s.treads.length && (s.length>1.35||Math.abs(s.h1-s.h0)>.28)){
      const side=-highSide*(s.half-.055),n=Math.ceil(s.length/1.80);
      let previous:Point|undefined;
      for(let i=0;i<=n;i++){
        const at=s.length*i/n,y=pathSurface(s,at),top=pathSurface(s,at,false)+.91;
        const foot=vertex(s,at,side,y),p=vertex(s,at,side,top);
        kit.beam(0x656b62,foot,p,.024);
        if(previous && !hill.hasEntrance(s,at-s.length/(2*n),side))kit.beam(0x85867a,previous,p,.031);
        previous=p;
      }
    }
    if(s.length>6.5 && seed%4===0){
      const start=vertex(s,0,s.half+.86,s.h0+4.05),end=vertex(s,s.length,-s.half-.92,s.h1+4.41);
      const middle:Point=[(start[0]+end[0])/2,(start[1]+end[1])/2-.24,(start[2]+end[2])/2];
      kit.beam(0x403f36,start,middle,.013);kit.beam(0x403f36,middle,end,.013);
    }
  }
  const porch=new Strip();
  for(const d of hill.doors.values()){
    const rx=d.nz,rz=-d.nx;
    const corner=(side:number,along:number):Point=>[d.x+rx*side+d.nx*along,d.y,d.z+rz*side+d.nz*along];
    const a=corner(-d.width/2,-.012),b=corner(d.width/2,-.012),c=corner(d.width/2,d.depth),e=corner(-d.width/2,d.depth);
    porch.wall(a,b,c,e,0,0,d.width/1.72,d.depth/1.72);
    const retain=(a:Point,b:Point)=>{
      const lo:Point=[a[0],hill.natural(a[0],a[2])-.22,a[2]],hi:Point=[b[0],hill.natural(b[0],b[2])-.22,b[2]];
      const len=Math.hypot(a[0]-b[0],a[2]-b[2]);
      banks.face(lo,hi,b,a,[0,lo[1]/2.12,len/2.12,hi[1]/2.12,len/2.12,b[1]/2.12,0,a[1]/2.12]);
    };
    retain(b,c);retain(e,a);retain(c,e);
    if(d.length<.10)continue;
    const v=(station:number,sign:number,h:number):Point=>[
      d.start[0]+d.ux*station+d.uz*sign*.47,h,d.start[1]+d.uz*station-d.ux*sign*.47];
    const run=d.treads.length?d.treads:[{from:0,to:d.length,y:d.y}];
    for(let i=0;i<run.length;i++){
      const t=run[i],y2=d.treads.length?t.y:d.laneY;
      const f=v(t.from,-1,t.y),g=v(t.from,1,t.y),k=v(t.to,1,y2),j=v(t.to,-1,y2);
      steps.wall(f,g,k,j,0,t.from/1.72,.94/1.72,(t.to-t.from)/1.72);
      retain(f,j);retain(g,k);
      if(i)steps.wall(v(t.from,-1,run[i-1].y),v(t.from,1,run[i-1].y),g,f,0,0,.94/1.72,Math.abs(t.y-run[i-1].y)/1.72);
    }
    if(d.length>2.7 && Math.abs(d.y-d.laneY)>.78){
      const f=v(.08,-1,d.y),g=v(d.length-.10,-1,d.laneY),p=translated(f,.79),q=translated(g,.79);
      kit.beam(0x73796c,f,p,.021);kit.beam(0x73796c,g,q,.021);kit.beam(0x898b7b,p,q,.027);
    }
  }
  roads.install(kit,new T.MeshStandardMaterial({map:streetTexture("asphalt"),color:0xa4a09a,roughness:.96,side:T.DoubleSide}),"Babilônia shared asphalt roads");
  const bankMat=pbrSurface("plaster_stone_wall_02",0xe2d8be,.65);bankMat.side=T.DoubleSide;banks.install(kit,bankMat,"Retained stone banks and house foundations");
  for(const [strip,tint,name] of [[steps,0xc3bcb0,"Stair flights and landings"],[porch,0xc8bfa9,"Door landings"],
    [coping,0xb9b4a5,"Retaining wall caps"],[gutter,0x726f61,"Open side gutters"]] as const){
    strip.install(kit,new T.MeshStandardMaterial({map:streetTexture("concrete"),color:tint,roughness:.90,side:T.DoubleSide}),name);
  }
}
