// Each fictional shop is fitted to one mapped lot along the G8 drive. An
// impact removes the stall and cuts the street wall into a recessed room.
import * as T from "three/webgpu";
import {insideShape,type Point} from "../world/geography";
import {region} from "../world/regional";
import {createFrontageDamage} from "../world/frontage-damage";
import {PropMesh} from "../world/prop-mesh";
import type {CampaignContext,Point3} from "./types";
import type {RaidPath} from "./raid-run";

const soot=0x282629,cream=0xf3cf89,iron=0x44474d,brick=0xa95937;
const paints=[0x34958e,0xba5a47,0xd79b38,0x38719b];
function kiosk(paint:number){
  const g=new PropMesh();
  g.part("box",soot,[0,1.23,.085],[3.22,2.62,.13]);
  g.part("box",0x716453,[0,-.16,.48],[3.24,.5,1.08]);
  g.part("box",0x49392c,[0,1.12,.24],[2.21,1.95,.09]);
  for(const y of [.39,1.04,1.63]){
    g.part("box",0x957052,[0,y,.44],[2.22,.056,.39]);
    for(let i=-3;i<=3;i++){
      const h=.16+((i+3)%3)*.07;
      g.part("box",[0xb46136,0xd9b368,0x578476,0x795030][(i+4)%4],[i*.292,y+.03+h/2,.48],[.224,h,.2]);
    }
  }
  for(const s of [-1,1]){
    g.part("box",paint,[s*1.42,1.22,.47],[.36,2.72,1.09]);
    g.part("box",cream,[s*1.36,1.22,1.036],[.069,2.68,.055]);
    g.part("box",iron,[s*1.23,1.21,.94],[.085,2.48,.17]);
    g.part("box",0x574437,[s*1.35,.033,.63],[.55,.33,.93]);
  }
  g.part("box",paint,[0,2.67,.48],[3.34,.51,1.3]);
  g.part("box",cream,[0,2.87,1.147],[3.35,.055,.046]);
  for(let i=-5;i<=5;i++){
    const c=i%2?cream:paint;
    g.part("box",c,[i*.306,2.51,1.24],[.309,.042,.7],[.21,0,0]);
    g.part("box",c,[i*.306,2.384,1.573],[.309,.13,.04]);
  }
  return g.finish("Leme · shutter stall");
}
function shutter(){
  const g=new PropMesh();
  g.part("box",iron,[0,1.21,.84],[2.47,2.36,.096]);
  for(let i=0;i<19;i++){
    const tint=i===8||i===10?cream:i<3?0x485059:0x738286;
    g.part("box",tint,[0,.154+i*.12,.923],[2.42,.106,.079],[.14,0,0]);
  }
  g.part("box",soot,[0,.133,.963],[2.4,.091,.08]);
  return g.finish("Leme · steel slats");
}
function drum(){
  const g=new PropMesh();
  g.part("pole",0xae251b,[0,.45,0],[.65,.9,.65]);
  for(const y of [.035,.265,.645,.875]){
    g.part("pole",0x562428,[0,y,0],[.684,.048,.684]);
    g.part("pole",0xe45534,[0,y+.017,0],[.686,.014,.686]);
  }
  g.part("pole",cream,[0,.46,0],[.657,.154,.657]);
  g.part("pole",0xd43822,[0,.893,0],[.62,.032,.62]);
  g.part("pole",iron,[-.16,.922,0],[.084,.041,.084]);
  return g.finish("Leme · painted drum");
}
// A roughly four-metre-wide room. The back, returns, floor and lintel
// physically reach behind the cut. Darken the corners, then expose the bricks
// from behind the pale render and let the remaining awning hang from one end.
function ruins(upper:boolean){
  const g=new PropMesh(),ash=0x60554f,concrete=0x938777;
  g.part("box",0x382f2b,[0,1.74,-1.8],[4.32,3.85,.18]);
  g.part("box",0x504841,[0,-.06,-.55],[4.28,.33,2.96]);
  // The paving can bank up against the lot. The rear shelving has toppled onto
  // the slope and two broken floor slabs lean up against the back wall.
  g.part("box",ash,[.69,.44,-.92],[2.27,.21,1.86],[.52,0,.16]);
  g.part("box",0x47443d,[-.93,.27,-.83],[1.56,.22,1.79],[.3,-.1,-.13]);
  g.part("box",0x473f3b,[0,3.54,-.63],[4.26,.19,2.47]);
  g.part("box",0x161518,[-.71,1.16,-1.67],[1.26,2.32,.06]);
  for(const x of [-1.4,-.04])g.part("box",0x675144,[x,1.18,-1.61],[.11,2.38,.15]);
  g.part("box",0x5e4b3f,[-.72,2.43,-1.59],[1.47,.13,.19]);
  for(const y of [.6,1.02,1.46]){
    g.part("box",0x8e6849,[.96,y,-1.32],[1.6,.09,.69],[.06,0,.19]);
    for(let i=0;i<3;i++)g.part("pole",[0x434843,0x9b5d43,0x947c59][i],[.45+i*.18,y+.08+i*.04,-1.31],[.16,.28,.16],[0,0,.16]);
  }
  for(const s of [-1,1]){
    g.part("box",ash,[s*2.03,1.72,-.75],[.23,3.82,2.32]);
    for(let i=0;i<14;i++){
      const w=.21+((i*17+s*3+32)%7)*.065+(i>10?(i-10)*.14:0);
      g.part("box",i%3?brick:0x895035,[s*(2.15-w*.49),.16+i*.253,.14],[w,.236,.54+.16*Math.cos(i)],[0,.05*s,.065*s]);
      g.part("box",i%4===0?ash:concrete,[s*2.06,.16+i*.253,.394],[.17+(i%4)*.06,.265,.156],[.08,0,.07*s]);
    }
    for(let i=0;i<13;i++){
      const a=i/13;
      g.part("box",[brick,ash,concrete,soot][i%4],[s*(.24+(i*7%13)*.132),.11+.1*(i%4),.45+a*1.31],
        [.49,.26,.33],[i*.54,a,.42]);
    }
    g.part("box",iron,[s*1.53,1.15,.76],[.12,2.31,.16],[.32,.1,-s*.37]);
  }
  for(let i=0;i<10;i++){
    const x=-1.88+i*.417;
    g.part("box",i%2?concrete:ash,[x,3.46,.13],[.45,.19+.11*(i%4),.91],[.11*i,.13,.07*i]);
    if(i%3)g.beam([x,3.49,.32],[x+.16,2.6+.19*(i%4),.55],.027,iron);
  }
  for(let i=0;i<6;i++)g.part("box",i%2?iron:ash,[0,.18+i*.053,1.11],[2.14,.08,.19],[i*.17,i*.11-.35,i*.07-.1]);
  for(let i=0;i<5;i++)g.part("box",i%2?0x366c68:0xbda177,
    [-1.91+.21*i,2.93-.2*i,.79],[.31,.063,1.11],[.31,.09,-.76]);
  g.beam([-1.88,2.99,-.24],[-1.83,2.84,1.29],.045,iron);
  g.beam([-1.83,2.84,1.29],[-1.02,2.03,1.3],.042,iron);
  g.part("pole",0x672925,[1.11,.38,1.35],[.69,.73,.48],[1.44,.15,-.53]);
  if(upper){
    // At street speed the broken sunshade and the missing section of the
    // upstairs window are visible even behind the truck's leading edge.
    g.part("box",0x222026,[0,4.27,-1.24],[4.19,1.92,.29]);
    g.part("box",0x332e29,[0,4.01,-.66],[3.96,1.06,.71]);
    g.part("box",0x19181b,[0,5.08,-.53],[1.36,.28,1.43]);
    for(const s of [-1,1]){
      g.part("box",ash,[s*1.18,4.35,-.69],[2.45,.3,1.57],[0,0,-s*.76]);
      for(let i=0;i<8;i++){
        g.part("box",i%3?0x884433:ash,[s*(1.94-.21*i),3.61+.2*i,.08],
          [.21+(i%3)*.09,.28,.5+(i%4)*.14],[i*.15,0,-s*.24]);
      }
    }
    g.beam([1.7,3.63,.48],[.02,4.09,.27],.043,iron);
    g.beam([.02,4.09,.27],[-.32,3.85,.59],.043,iron);
    g.beam([-.96,4.68,.55],[-.65,3.01,.67],.038,iron);
  }
  return g.finish("Leme · missing wall and collapsed stall");
}

type Spot={m:number;root:T.Group;shell:T.Mesh;panel:T.Mesh;drums:T.Mesh[];sin:number;cos:number;broken:boolean;
  lot:Point[][];half:number;height:number};
const start=65,step=13,lookAhead=152,keep=46;
const offsets=[-.92,-.21];

/** Resolve the wall plane from three probes across a shop window. Skip gaps,
 * corners, steep changes in the paving and any spot too close to the convoy. */
function shopSite(ctx:CampaignContext,path:RaidPath,m:number,side:number){
  if(!ctx.streetBlocked)return;
  const p=path.at(m),rx=side*Math.cos(p.yaw),rz=-side*Math.sin(p.yaw);
  const probe=(along:number)=>{
    const x=p.x-rz*along,z=p.z+rx*along;
    for(let d=3.25;d<23;d+=.5){
      if(!ctx.streetBlocked!(x+rx*d,z+rz*d,.13))continue;
      return ctx.streetBlocked!(x+rx*(d-.25),z+rz*(d-.25),.13)?d-.25:d;
    }
  };
  const d=probe(0);
  if(!d||d<5.5)return;
  const a=probe(-1.32),b=probe(1.32);
  if(!a||!b||Math.abs(a-b)>2.1||Math.abs((a+b)/2-d)>.38)return;
  const yaw=Math.atan2(-rx,-rz)+Math.atan2(b-a,2.64),sin=Math.sin(yaw),cos=Math.cos(yaw);
  const x=p.x+rx*(d-.28),z=p.z+rz*(d-.28);
  const grade=(u:number,v:number)=>ctx.ground(x+u*cos+v*sin,z-u*sin+v*cos);
  const y=grade(0,1.08);
  if(Math.abs(grade(1.5,1)-y)>.35||Math.abs(grade(-1.5,1)-y)>.35)return;
  // A tree, roadside wall or the compound perimeter isn't a building.
  // Require actual interior space behind both edges of the break.
  const lot=region.buildingAt(x-.73*sin,z-.73*cos);
  if(!lot)return;
  const room=(u:number,v:number)=>insideShape(x+u*cos-v*sin,z-u*sin-v*cos,lot);
  const half=[2.05,1.76,1.46].find(w=>[-w,w].every(u=>room(u,.64)&&room(u,1.91)));
  if(!half)return;
  const ceiling=region.flightFloor(x-.73*sin,z-.73*cos)-1-y;
  const height=ceiling>=5.6?5.12:Number.isFinite(ceiling)?Math.min(3.54,ceiling-.24):3.54;
  if(height<2.4)return;
  return {x,y,z,yaw,sin,cos,grade,lot,half,height};
}

export function createRaidFronts(ctx:CampaignContext,path:RaidPath,onBreak:(at:Point3)=>void){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
  const walls=paints.map(kiosk),slats=shutter(),barrel=drum(),rubble=ruins(false),upper=ruins(true);
  const spots:Spot[]=[];
  const wallsCut=createFrontageDamage(),holes:Spot[]=[];
  let next=0,broken=0,bursts=0,trianglesCut=0;
  function stage(i:number,m:number){
    const side=i%2?-1:1;
    const place=shopSite(ctx,path,m,side)??shopSite(ctx,path,m,-side);
    if(!place||spots.some(s=>Math.hypot(s.root.position.x-place.x,s.root.position.z-place.z)<5))return;
    const {x,y,z,yaw,sin,cos,grade,lot,half,height}=place;
    const root=new T.Group(),shell=new T.Mesh(walls[i%walls.length],material),panel=new T.Mesh(slats,material);
    root.name="Leme · kiosk "+i;root.position.set(x,y,z);root.rotation.y=yaw;
    const drums=offsets.map(u=>{
      const mesh=new T.Mesh(barrel,material);
      mesh.position.set(u,grade(u,1.46)-y,1.46);
      return mesh;
    });
    root.add(shell,panel,...drums);ctx.scene.add(root);
    spots.push({m,root,shell,panel,drums,sin,cos,lot,half,height,broken:false});
  }

  // One reusable draw for tumbling chips. The larger bent slats stay on the ground.
  const chips=new T.InstancedMesh(new T.BoxGeometry(),material,56);
  const particles=Array.from({length:chips.count},()=>({age:2,at:new T.Vector3(),v:new T.Vector3(),floor:0}));
  chips.frustumCulled=false;chips.count=0;chips.visible=false;ctx.scene.add(chips);
  const chip=new T.Object3D(),colors=[soot,brick,0x855345,iron,0xaa3623].map(c=>new T.Color(c));
  let cursor=0;
  function shatter(s:Spot,at:Point3){
    const cut=wallsCut.open(s.lot,s.root.position,s.sin,s.cos,s.half,s.height);
    trianglesCut+=cut;
    if(cut)holes.push(s);
    s.shell.removeFromParent();
    s.panel.geometry=s.height>3.54?upper:rubble;
    s.panel.scale.set((Math.round(s.m/step)%2?1:-1)*s.half/2.05,Math.min(1,s.height/3.54),1);
    s.broken=true;broken++;
    for(const d of s.drums)d.removeFromParent();
    bursts+=s.drums.length;
    for(let i=0;i<28;i++){
      const piece=particles[cursor++%particles.length],angle=i*2.4+s.m,side=Math.sin(angle)*3.3,up=1.8+i%5;
      const u=(i%7-3)*.54;
      piece.at.copy(s.root.position);
      piece.at.x+=u*s.cos+s.sin*.5;piece.at.z+=-u*s.sin+s.cos*.5;
      piece.at.y+=(.18+Math.floor(i/7)*.24)*s.height;
      piece.age=0;piece.floor=s.root.position.y;
      piece.v.set(side*s.cos+(i%4)*s.sin,up,-side*s.sin+(i%4)*s.cos);
    }
    onBreak(at);
  }
  function update(m:number,dt:number){
    for(let i=spots.length-1;i>=0;i--)if(!spots[i].broken&&m-spots[i].m>keep){spots[i].root.removeFromParent();spots.splice(i,1);}
    next=Math.max(next,Math.floor((m-start-keep)/step));
    // Spread wall sampling over frames during a checkpoint load.
    for(let i=0;i<2;i++){
      const at=start+next*step;
      if(at>=path.gate-23||at>m+lookAhead)break;
      stage(next++,at);
    }
    let count=0;
    for(const [i,p] of particles.entries()){
      if(p.age>=1.4)continue;
      p.age+=dt;p.v.y-=10*dt;p.at.addScaledVector(p.v,dt);
      if(p.at.y<p.floor){p.age=2;continue;}
      chip.position.copy(p.at);chip.rotation.set(i+p.age*7,p.age*6,i-p.age*8);
      chip.scale.set(.12+i%4*.086,.066,.12);chip.updateMatrix();
      chips.setColorAt(count,colors[i%colors.length]);chips.setMatrixAt(count++,chip.matrix);
    }
    chips.visible=!!count;chips.count=count;
    if(count){chips.instanceMatrix.needsUpdate=true;chips.instanceColor!.needsUpdate=true;}
  }
  const local=new T.Ray(),point=new T.Vector3();
  const shutterBox=new T.Box3(new T.Vector3(-1.22,.045,.8),new T.Vector3(1.22,2.39,.975));
  const drumBox=new T.Box3(new T.Vector3(-.326,0,-.326),new T.Vector3(.326,.914,.326));
  function trace(origin:Point3,direction:Point3,limit:number){
    let nearest=limit;
    for(const s of spots){
      if(s.broken)continue;
      const p=s.root.position,dx=origin.x-p.x,dz=origin.z-p.z;
      if(dx*dx+dz*dz>(nearest+3)**2)continue;
      const x=s.cos*dx-s.sin*dz,z=s.sin*dx+s.cos*dz,y=origin.y-p.y;
      local.direction.set(s.cos*direction.x-s.sin*direction.z,direction.y,s.sin*direction.x+s.cos*direction.z);
      local.origin.set(x,y,z);
      if(local.intersectBox(shutterBox,point))nearest=Math.min(nearest,point.distanceTo(local.origin));
      for(const d of s.drums){
        local.origin.set(x,y,z).sub(d.position);
        if(local.intersectBox(drumBox,point))nearest=Math.min(nearest,point.distanceTo(local.origin));
      }
    }
    return nearest<limit?nearest:undefined;
  }
  function impact(at:Point3){
    for(const s of spots){
      const p=s.root.position,dx=at.x-p.x,dz=at.z-p.z;
      if(s.broken||dx*dx+dz*dz>8)continue;
      point.set(s.cos*dx-s.sin*dz,at.y-p.y,s.sin*dx+s.cos*dz);
      if(shutterBox.distanceToPoint(point)<.1||s.drums.some(d=>drumBox.distanceToPoint(local.origin.copy(point).sub(d.position))<.1)){
        shatter(s,at);return;
      }
    }
  }
  function opening(x:number,y:number,z:number){
    for(const s of holes){
      const p=s.root.position,dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)>3||Math.abs(dz)>3||y<p.y+.12||y>p.y+s.height-.15)continue;
      const depth=dx*s.sin+dz*s.cos;
      if(depth> -1.69&&depth<1.22&&Math.abs(dx*s.cos-dz*s.sin)<s.half-.2&&y<p.y+3.35)return true;
    }
    return false;
  }
  function nearestShop(m:number){
    let nearest:Spot|undefined;
    for(const s of spots)if(!s.broken&&Math.abs(s.m-m)<=32&&(!nearest||Math.abs(s.m-m)<Math.abs(nearest.m-m)))nearest=s;
    return nearest?.root.position;
  }
  return {update,trace,impact,opening,nearestShop,dispose(){
    wallsCut.dispose();holes.length=0;
    for(const s of spots)s.root.removeFromParent();
    spots.length=0;chips.removeFromParent();chips.dispose();chips.geometry.dispose();
    for(const g of [...walls,slats,barrel,rubble,upper])g.dispose();
    material.dispose();
  },stats(){
    const targets=spots.flatMap(s=>{
      if(s.broken)return [];
      const target=(kind:string,x:number,y:number,z:number)=>({kind,m:s.m,x:s.root.position.x+x*s.cos+z*s.sin,y:s.root.position.y+y,z:s.root.position.z-x*s.sin+z*s.cos});
      return [target("front",0,1.32,.92),...s.drums.map(d=>target("barrel",d.position.x,d.position.y+.45,d.position.z))];
    });
    return {fronts:spots.length,barrels:targets.length*2/3,broken,bursts,openings:holes.length,trianglesCut,targets};
  }};
}
