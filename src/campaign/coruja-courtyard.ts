import {furnishCorujaHouse} from "./coruja-house";
import {fillPool,poolRim} from "./courtyard-water";
import {eastStair,eastWicket,kennelLanding,parcelHeight,poolLanding,officeLanding,annexLanding} from "../world/coruja-site";
// Built in site metres. The street enters through the south arch, the loggia
// turns onto the water, and the west stair rises to the bedroom gallery.
import * as T from "three/webgpu";
import {Skins,surfaces,wall as cutWall,waterTank,dish,washing,wire,rebar,woodChair,turned} from "../client/casa-kit";
import {VenueKit,random} from "../world/venue-kit";
import {streetTexture} from "../world/street-detail-materials";
import {surfaceColor} from "../world/surfaces";

const timber=0x785339,iron=0x384944,cream=0xd2bd9b;
type Materials=ReturnType<typeof surfaces>;
function earthRoof(k:VenueKit,x:number,y:number,z:number,w:number,d:number){
  // Interlocking barrel tiles. A ripple in a single mesh casts the scalloped eave.
  const pitch=.22,rows=Math.ceil(d/.39),ribs=Math.ceil(w/.235),geo=new T.PlaneGeometry(w,d,ribs*4,rows*2);
  geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,colors:number[]=[];
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getZ(i),rib=(u+w/2)/w*ribs,row=Math.round((v+d/2)/d*rows*2);
    p.setY(i,pitch*(d/2-v)+.053*(1-Math.cos(rib*Math.PI*2))+(row%2?.026:0));
    const c=new T.Color().setHSL(.052+.009*Math.sin(rib*13),.36,.39+.055*Math.sin(Math.floor(rib+.01)*23+row*.3));
    colors.push(c.r,c.g,c.b);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  const roof=k.custom(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide}),x,y,z);roof.castShadow=true;
  for(let a=-w/2+.4;a<w/2;a+=1.1)k.beam(timber,[x+a,y-.08,z+d/2],[x+a,y+pitch*d-.08,z-d/2],.07,"paint");
}
function foliage(k:VenueKit,x:number,y:number,z:number,scale:number,seed:number){
  const rand=random(seed),xyz:number[]=[],rgb:number[]=[];
  const tri=(a:T.Vector3,b:T.Vector3,c:T.Vector3,shade:T.Color)=>{
    xyz.push(...a.toArray(),...b.toArray(),...c.toArray());for(let j=0;j<3;j++)rgb.push(shade.r,shade.g,shade.b);
  };
  for(let i=0;i<13;i++){
    const angle=i*2.399+rand()*.25,len=scale*(.68+rand()*.47),base=scale*.76,spread=.36+rand()*.55;
    const point=(t:number,s:number)=>{
      const out=t*len*spread,w=Math.pow(Math.sin(Math.PI*t),.80)*len*.115*s;
      return new T.Vector3(Math.sin(angle)*out+Math.cos(angle)*w,base+len*(1.25*t-.66*t*t)-Math.abs(w)*.46,
        Math.cos(angle)*out-Math.sin(angle)*w);
    };
    const color=new T.Color().setHSL(.24+rand()*.05,.29+rand()*.18,.22+rand()*.13);
    if(!i)k.beam(0x66754b,[x,y,z],[x,y+base,z],scale*.023,"leaf");
    for(let j=0;j<12;j++){
      const a=j/12,b=(j+1)/12;
      for(const sign of [-1,1]){
        const v=point(a,0),w=point(b,0),q=point(a,sign),r=point(b,sign*(j%5===3?.83:1));
        const face=color.clone().multiplyScalar(sign===1?1.12:.84);
        tri(v,w,r,face);tri(v,r,q,face);
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
  k.custom(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82}),x,y,z).castShadow=true;
}
function arch(k:VenueKit,x:number,y:number,z:number,span:number,shoulder:number,top:number,thick:number,material:T.Material,first=true,pierOffset=0){
  const r=span/2,shape=new T.Shape();
  shape.moveTo(-r,top);shape.lineTo(-r,shoulder);
  shape.absellipse(0,shoulder,r,r*.72,Math.PI,0,true,0);
  shape.lineTo(r,top);shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false,curveSegments:22});
  const m=k.custom(g,material,x,y,z-thick/2);m.castShadow=true;
  for(const s of first?[-1,1]:[1]){
    k.box(cream,x+s*r,y+shoulder*.5,z+pierOffset,.40,shoulder,thick+.06);
    k.wall(0xa28f76,x+s*r,y+.17,z+pierOffset,.55,.34,thick+.15);
    k.box(cream,x+s*r,y+shoulder-.07,z+pierOffset,.57,.14,thick+.22);
  }
}
function windows(k:VenueKit,x:number,y:number,z:number,w=1.45){
  k.box(0xcfc8ab,x,y,z,w+.19,1.66,.16);
  k.box(0x354442,x,y,z+.098,w,1.48,.06);
  for(const side of [-1,1]){
    k.box(side===1?0x61736d:0x87938a,x+side*w*.23,y+.12,z+.14,w*.42,1.07,.036,"glass");
    for(let j=0;j<6;j++)k.box(0x687b74,x+side*w*.31,y-.55+j*.14,z+.18,w*.29,.082,.045);
  }
  k.box(0xc9c5aa,x,y,z+.17,.047,1.52,.055);k.box(0x9f9e86,x,y-.84,z+.11,w+.32,.12,.37);
}
function stackedHouse(k:VenueKit,skin:Skins,m:Materials,x:number,z:number,w:number,d:number,h:number,paint:T.Material,seed:number){
  const front=z+d/2;
  k.block(x,z,w,d);
  skin.block(paint,x,-1.2,z,w,h+1.2,d,m.laje);
  const bays=Math.max(2,Math.round(w/3.3));
  for(let j=0;j<Math.floor(h/2.75);j++){
    const fy=j*2.8;
    for(let i=0;i<bays;i++){
      const bx=x-w/2+(i+.5)*w/bays;
      if(!j&&i===0){
        skin.block(m.ochre,bx,0,front+.03,1.36,2.45,.14);
        k.box(0x534541,bx,1.15,front+.14,1.09,2.3,.085,"paint");
        for(let q=0;q<7;q++)k.box(timber,bx-.45+q*.15,1.13,front+.195,.115,2.13,.04);
      }else windows(k,bx,fy+1.45,front+.03,Math.min(1.55,w/bays-.52));
    }
    if(j){
      skin.block(m.cement,x,fy-.16,front+.47,w+.23,.19,1.24,m.cement);
      for(let q=0;q<=bays*2;q++)k.box(timber,x-w/2+q*w/(bays*2),fy+.5,front+1.06,.078,1,.09);
      for(const dy of [.43,.94])k.box(timber,x,fy+dy,front+1.06,w+.14,.085,.11);
    }
  }
  if(seed%2)earthRoof(k,x,h+.15,z,w+.65,d+.65);
  else {skin.block(m.cement,x,h,z,w+.3,.16,d+.35,m.cement);waterTank(k,x+w*.27,h+.16,z-.6,.83);dish(k,x-w*.25,h+.18,z+.8,seed);}
  if(seed%3===0)washing(k,[x-w*.42,h-.55,front+1],[x+w*.43,h-.67,front+1.3],seed,5);
  k.box(0x77776c,x+w*.47,h/2,front+.13,.09,h,.11,"metal");
}

function basin(k:VenueKit,m:Materials){
  const ring=poolRim,update=fillPool(k,m.ceramic);
  // Offset the outline at its mitres, so adjacent runs meet even at the clipped corners.
  const normal=(a:number[],b:number[])=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    return [dz/len,-dx/len];
  };
  const mitres=ring.map((p,i)=>{
    const a=normal(ring[(i+ring.length-1)%ring.length],p),b=normal(p,ring[(i+1)%ring.length]);
    const dot=1+a[0]*b[0]+a[1]*b[1];return [(a[0]+b[0])/dot,(a[1]+b[1])/dot];
  });
  const xyz:number[]=[],uv:number[]=[],colors:number[]=[];
  const profile=[[-.16,.08],[-.16,.168],[-.14,.19],[.20,.19],[.22,.171],[.22,.076]];
  for(let i=0;i<ring.length;i++){
    const next=(i+1)%ring.length,[x,z]=ring[i],[ex,ez]=ring[next],len=Math.hypot(ex-x,ez-z),n=Math.ceil(len/.72);
    for(let j=0;j<n;j++){
      const shade=new T.Color([0xe0d0af,0xe5d9c3,0xddceb8,0xe3d4bd][(i+j)%4]);
      for(let p=0;p<profile.length-1;p++)for(const [end,side] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const t=(j+end)/n+(end?-.004:.004)/len,[offset,y]=profile[p+side];
        const px=x+(ex-x)*t+offset*((1-t)*mitres[i][0]+t*mitres[next][0]);
        const pz=z+(ez-z)*t+offset*((1-t)*mitres[i][1]+t*mitres[next][1]);
        xyz.push(px,y,pz);uv.push((len*t)/2.4,(offset+y)/2.4);colors.push(shade.r,shade.g,shade.b);
      }
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const stone=new T.MeshStandardMaterial({map:m.cement.map,vertexColors:true,roughness:.76});
  k.custom(geo,stone).name="Honed coping with eased drip edge";
  // Bent stainless ladder anchored through the south coping, with three submerged rungs.
  for(const x of [-10.6,-10.06]){
    k.part("column","metal",0x929e9b,x,.201,-4.62,.112,.022,.112);
    k.beam(0xb2bfbd,[x,.20,-4.62],[x,.63,-4.62],.027);
    for(let i=0;i<8;i++){
      const bend=(j:number):[number,number,number]=>[x,.63+.24*Math.sin(j*Math.PI/8),-4.86+.24*Math.cos(j*Math.PI/8)];
      k.beam(0xb2bfbd,bend(i),bend(i+1),.027);
    }
    k.beam(0xb2bfbd,[x,.63,-5.10],[x,-1.04,-5.10],.027);
  }
  for(const h of [-.18,-.48,-.78])k.box(0x879796,-10.33,h,-5.10,.54,.036,.095,"metal");
  // Pool and terrain live on a common platform; wading depth is outside the player route.
  for(let z=-21.9;z< -4.8;z+=.32){
    const crosses:number[]=[];
    for(let i=0;i<ring.length;i++){
      const [x,a]=ring[i],[next,b]=ring[(i+1)%ring.length];if((a>z)===(b>z))continue;
      crosses.push(x+(next-x)*(z-a)/(b-a));
    }
    if(crosses.length===2){crosses.sort((a,b)=>a-b);k.block((crosses[0]+crosses[1])/2,z,crosses[1]-crosses[0],.33);}
  }
  return update;
}
export function buildCourtyard(k:VenueKit){
  const skin=new Skins(),m=surfaces(streetTexture("tiles"),streetTexture("brick"));
  const stone=new T.MeshStandardMaterial({map:surfaceColor("plaster_stone_wall_02"),color:0xbab29b,roughness:.94});stone.map!.userData.metres=2.5;
  const deck=new T.MeshStandardMaterial({map:surfaceColor("granite_tile_02"),color:0xc5b9a1,roughness:.89});deck.map!.userData.metres=3.1;
  const level=(y:number)=>{k.elevation=y;skin.elevation=y;};
  // Triangulate the paving in real metres. Each end of a lane can meet a
  // different contour while the buildings have rigid, level foundations.
  const pavement=new T.PlaneGeometry(72.8,61.65,146,124);
  pavement.rotateX(-Math.PI/2);pavement.translate(0,0,-2.375);
  const pos=pavement.attributes.position,uv=pavement.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    pos.setY(i,parcelHeight(x,z));uv.setXY(i,x/3.1,-z/3.1);
  }
  // The separate tiled apron overlaps this opening and ends exactly at the coping.
  const faces=pavement.index!,kept:number[]=[];
  for(let j=0;j<faces.count;j+=3){
    const a=faces.getX(j),b=faces.getX(j+1),c=faces.getX(j+2);
    const x=(pos.getX(a)+pos.getX(b)+pos.getX(c))/3,z=(pos.getZ(a)+pos.getZ(b)+pos.getZ(c))/3;
    if(x>-17.6&&x<-4.5&&z>-23.1&&z<-3.95)continue;
    kept.push(a,b,c);
  }
  pavement.setIndex(kept);
  pavement.computeVertexNormals();k.custom(pavement,deck).name="Courtyard contour paving";
  k.floor(0,-2.375,72.8,61.65,parcelHeight);
  // A stair beside the western houses connects the street, middle landing
  // and pool. Its top tread and collision are sampled from the same rise.
  for(const [from,to] of [[20,14],[11,-3]]){
    const lo=parcelHeight(-29,from),hi=parcelHeight(-29,to),n=Math.ceil((hi-lo)/.17);
    const run=(from-to)/n;
    for(let i=0;i<n;i++){
      const z=from-(i+.5)*run,y=lo+(hi-lo)*(i+1)/n+.022;
      skin.block(m.cement,-29,y-.24,z,3.25,.24,run,m.cement);
      k.floor(-29,z,3.25,run+.001,y);
    }
    for(const side of [-1,1]){
      const x=-29+side*1.64;
      k.beam(iron,[x,lo+.94,from],[x,hi+.94,to],.034);
      for(let j=0;j<=4;j++){
        const z=from+(to-from)*j/4,y=parcelHeight(x,z);
        k.beam(iron,[x,y,z],[x,y+.94,z],.028);
      }
    }
  }
  const edge=(x:number,z:number,w:number,d:number,h:number)=>{
    const n=Math.ceil(Math.max(w,d)/2);
    for(let i=0;i<n;i++){
      const dx=w>d?w/n:w,dz=d>w?d/n:d;
      const px=x+(w>d?(i+.5)*dx-w/2:0),pz=z+(d>w?(i+.5)*dz-d/2:0);
      level(parcelHeight(px,pz));
      skin.block(stone,px,-2,pz,dx,h+2,dz,m.cement);
      skin.block(m.cream,px,h-.04,pz,dx+.035,.14,dz+.035,m.cement);
    }
    k.block(x,z,w,d);
  };
  edge(-36,0,.48,56,2.45);
  edge(36,-12,.43,32,2.2);edge(36,18,.43,20,2.0);
  edge(-35,28,2,.44,2.64);edge(5.6,28,61,.44,2.5);
  level(0);
  // Masonry closes the contour cut behind the wicket and returns along the
  // lower flight. The flank sits behind the hinge so the open leaf has room.
  const {x:gateX,northZ}=eastWicket,stairLeft=eastStair.x-eastStair.width/2;
  const bankBase=kennelLanding-1.45,bankTop=officeLanding+.14;
  for(const [x,z,w,d] of [
    [gateX-2.62,northZ+.18,5.62,.58],
    [gateX+.27,northZ-.28,.38,.52],
    [(gateX+.36+stairLeft)/2,northZ-1.08,stairLeft-gateX-.36,2.02],
  ]){
    skin.block(stone,x,bankBase,z,w,bankTop-bankBase,d,m.cement);
    skin.block(m.cream,x,bankTop-.04,z,w+.045,.11,d+.045,m.cement);
    k.block(x,z,w,d);
  }
  arch(k,-29.5,0,28,9.0,2.9,6.5,.64,m.ochre);earthRoof(k,-29.5,6.49,28,10.05,2.0);
  stackedHouse(k,skin,m,-18.4,24.8,10.4,5.5,6.15,m.aqua,12);
  stackedHouse(k,skin,m,-6.0,24.16,12.4,6.58,8.85,m.brick,7);
  level(parcelHeight(5,25));
  stackedHouse(k,skin,m,5.0,24.8,9.15,5.6,5.85,m.rose,8);
  stackedHouse(k,skin,m,19.3,22.7,9.4,7.3,8.6,m.ochre,9);
  // Former tower silhouette becomes occupied stacked housing with the owl pennant on the rooftop.
  stackedHouse(k,skin,m,31.25,23.0,7.4,7.0,8.45,m.brick,4);
  skin.block(m.white,32,8.6,23,4.5,2.22,4.5,m.cement);
  windows(k,32,9.72,25.27);waterTank(k,32.8,10.82,22.1,1.1);
  for(const dx of [-1.8,1.8])rebar(k,32+dx,10.82,24.5,Math.floor(dx*5));
  // Open three-bay gallery with an interior office tucked into its eastern end.
  level(officeLanding);
  const inner={skins:skin,coat:m.cream},outer={skins:skin,coat:m.ochre};
  cutWall(k,"x",-8.54,3.4,10,.24,3.65,[],outer,inner);
  cutWall(k,"z",3.4,-8.54,1.3,.24,3.65,[[-5.9,-3.6,0,2.7]],inner,outer);
  cutWall(k,"z",10,-8.54,1.3,.24,3.65,[[-5,-2.9,1,2.7]],inner,outer);
  cutWall(k,"x",1.3,3.4,10,.24,3.65,[[4.4,6.4,0,2.7],[7.6,9.1,.95,2.5]],outer,inner);
  skin.floor(m.ceramic,3.4,-8.54,10,1.3,.035);
  for(let i=0;i<3;i++)arch(k,1.4+i*4.15,0,4.2,4.15,2.35,4.12,.49,m.ochre,i===0);
  skin.block(m.laje,5.55,4.10,-.85,12.85,.23,10.8,m.cement);
  stackedHouse(k,skin,m,17.0,-2.0,8.2,6.4,6.1,m.aqua,21);
  earthRoof(k,5.55,4.4,-.85,13.55,10.85);
  for(const x of [1.4,5.55,9.7]){
    k.beam(iron,[x,3.59,2.76],[x,4.10,2.76],.014);
    k.part("column","paint",iron,x,3.57,2.76,.32,.072,.32);
    k.part("ball","light",0xffe6ae,x,3.49,2.76,.225,.165,.225);
  }
  skin.room(m.edge,3.6,-8.32,9.8,1.08,.044,3.62,.58);
  // Guest annex with exposed masonry above the painted lower gallery.
  level(annexLanding);
  cutWall(k,"x",-17,10,18,.26,3.3,[],outer,inner);
  for(const x of [10,18])cutWall(k,"z",x,-17,-11.58,.26,3.3,[],outer,inner);
  cutWall(k,"x",-11.58,10,18,.25,3.3,[[12.95,15.05,0,2.5],[10.7,12.0,.9,2.3]],outer,inner);
  skin.block(m.laje,14,3.29,-14,8.5,.22,6.6,m.cement);
  skin.block(m.brick,14,3.54,-14.7,7.8,2.7,4.4,m.cement);
  windows(k,12.15,4.92,-12.43);windows(k,15.8,4.92,-12.43);
  earthRoof(k,14,6.24,-14.2,8.65,6.1);
  // Shaded, furnished kitchen veranda opposite the pool.
  level(poolLanding);
  for(const x of [-18.1,-13.65,-9.2,-4.75,-.3,4.15,8.6,13.05])
    arch(k,x,0,-24.75,4.45,2.18,4.25,.42,m.cream,x===-18.1,-.18);
  earthRoof(k,-2.5,4.22,-26.05,36.4,3.35);
  const updateWater=basin(k,m);
  // A single planted seat defines the edge of the lower yard beside the four squad marks.
  const px=-14.75,pz=9.72;
  level(parcelHeight(px,pz));skin.block(stone,px,-.6,pz,6.5,1.28,.90,m.cement);
  k.block(px,pz,6.60,.98);
  skin.block(m.cream,px,.68,pz,6.60,.084,.98,m.cement);
  k.box(0x604c37,px,.769,pz,6.12,.025,.55);
  for(const [i,dx] of [-2.24,0,2.24].entries())foliage(k,px+dx,.77,pz,.82,i+31);
  // Recessed counter and stools under the veranda leave its pool-facing walk open.
  level(poolLanding);
  skin.block(m.azulejo,5.7,0,-26.78,4.35,.91,.64,m.cement);
  skin.block(m.cement,5.7,.91,-26.74,4.45,.058,.77,m.cement);k.block(5.7,-26.74,4.45,.77);
  for(const x of [4.45,6.95]){woodChair(turned(k,x,-26.01,Math.PI),x,-26.01);k.block(x,-26.01,.41,.41);}
  level(0);
  for(const x of [-23,-7,9,24])wire(k,[x,parcelHeight(x,25)+7.1,25],[x+9,parcelHeight(x+9,3)+6.25,3],1.05,.016);
  // A louvred timber service chest replaces the drinks crates beside the upper pair's marks.
  const cx=-10.64,cz=18.8;
  level(parcelHeight(cx,cz));
  skin.block(m.cement,cx,-.52,cz,2.46,.65,.60,m.cement);
  k.wall(timber,cx,.49,cz,2.52,.72,.65,"paint");
  for(const dx of [-.61,.61])for(let j=0;j<5;j++)
    k.part("box","paint",0x986e4e,cx+dx,.25+j*.108,cz+.337,1.12,.082,.052,.14);
  k.box(iron,cx,.882,cz,2.62,.065,.72,"metal");
  level(0);furnishCorujaHouse(k,skin,m);level(0);skin.flush(k,true);
  return updateWater;
}
