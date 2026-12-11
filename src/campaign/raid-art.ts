// Static raid props. All measurements and sockets are local metres, +Z towards the street ahead.
import * as T from "three/webgpu";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {dimensions} from "../world/traffic-fleet";

type P=[number,number,number];
type Pair=[number,number];
type Coat="satin"|"dry"|"glass"|"window";
const zero:P=[0,0,0], half=Math.PI/2;
const navy=0x233d55, ink=0x24282b, rubber=0x252627, steel=0x697073, ivory=0xe7e3ce;
const olive=0x607052, shade=0x454e3e, ash=0x373536, rust=0x955335;
function group(parent:T.Group,name:string,at:P=zero){
  const g=new T.Group();g.name=name;g.position.set(...at);parent.add(g);return g;
}

// Keep articulated/local parts independent. Everything else of the same finish goes into one draw.
class Kit {
  root=new T.Group();
  private pieces=new Map<T.Group,Map<Coat,T.BufferGeometry[]>>();
  add(geo:T.BufferGeometry,color:number,at:P=zero,rot:P=zero,part=this.root,coat:Coat="dry"){
    geo.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...at);
    const g=geo.index?geo.toNonIndexed():geo;
    if(g!==geo)geo.dispose();
    g.clearGroups();g.deleteAttribute("uv");
    const c=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
    g.setAttribute("color",new T.BufferAttribute(rgb,3));
    let bucket=this.pieces.get(part);if(!bucket)this.pieces.set(part,bucket=new Map());
    let list=bucket.get(coat);if(!list)bucket.set(coat,list=[]);list.push(g);
  }
  box(color:number,at:P,size:P,rot:P=zero,part=this.root,coat:Coat="dry"){
    this.add(new T.BoxGeometry(...size),color,at,rot,part,coat);
  }
  beam(color:number,a:P,b:P,r:number,part=this.root,segments=8){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,dir.length(),segments);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    this.add(g,color,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],zero,part);
  }
  // A surface of revolution. Profile pairs are [radius, axial position].
  turn(color:number,at:P,profile:Pair[],rot:P=zero,part=this.root,n=20,coat:Coat="dry"){
    this.add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),n),color,at,rot,part,coat);
  }
  face(color:number,points:P[],part=this.root,coat:Coat="dry"){
    const vertices:number[]=[];
    for(let i=1;i<points.length-1;i++)vertices.push(...points[0],...points[i],...points[i+1]);
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();this.add(g,color,zero,zero,part,coat);
  }
  // Pressed side sheet. The outline is drawn in longitudinal Z and vertical Y.
  sheet(color:number,x:number,path:Pair[],depth:number,part=this.root,coat:Coat="dry",holes:Pair[][]=[]){
    const line=(pts:Pair[])=>pts.map(([z,y])=>new T.Vector2(z,y));
    const shape=new T.Shape(line(path));for(const h of holes)shape.holes.push(new T.Path(line(h)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
    this.add(g,color,[x+depth/2,0,0],[0,-half,0],part,coat);
  }
  finish(name:string){
    const {root}=this;root.name=name;
    const mats=new Map<Coat,T.MeshStandardMaterial>(),geos:T.BufferGeometry[]=[];
    for(const [part,buckets] of this.pieces)for(const [coat,parts] of buckets){
      let mat=mats.get(coat);
      if(!mat){
        mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
          transparent:coat==="window",opacity:coat==="window"?.76:1,depthWrite:coat!=="window",forceSinglePass:true,
          roughness:coat==="dry"?.87:coat==="satin"?.42:.15,metalness:coat==="dry"?.12:coat==="satin"?.38:.22});
        mats.set(coat,mat);
      }
      const g=mergeGeometries(parts)!;geos.push(g);for(const p of parts)p.dispose();
      const mesh=new T.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=true;part.add(mesh);
    }
    this.pieces.clear();
    return {root,dispose(){root.removeFromParent();for(const g of geos)g.dispose();geos.length=0;for(const m of mats.values())m.dispose();mats.clear();}};
  }
}

function plateRing(w:number,back:number,front:number,y:number,clip:number):P[]{
  return [[-w,y,back+clip],[-w+clip,y,back],[w-clip,y,back],[w,y,back+clip],
    [w,y,front-clip],[w-clip,y,front],[-w+clip,y,front],[-w,y,front-clip]];
}
function shell(k:Kit,rings:P[][],colors:number[],part=k.root,coat:Coat="dry"){
  k.face(colors[0],rings[0],part,coat);
  for(let j=1;j<rings.length;j++){
    const a=rings[j-1],b=rings[j];
    for(let i=0;i<a.length;i++){const n=(i+1)%a.length;k.face(colors[(j-1)%colors.length],[a[i],b[i],b[n],a[n]],part,coat);}
  }
  k.face(colors[colors.length-1],[...rings[rings.length-1]].reverse(),part,coat);
}
// Painted stencil strokes are geometry so live and wrecked models need no image or browser canvas.
const glyphs:Record<string,string[]>={
  "1":["010","110","010","010","111"],"2":["111","001","111","100","111"],"4":["101","101","111","001","001"],
  "7":["111","001","010","010","010"],A:["010","101","111","101","101"],D:["110","101","101","101","110"],
  H:["101","101","111","101","101"],L:["100","100","100","100","111"],O:["111","101","101","101","111"],
  P:["110","101","110","100","100"],R:["110","101","110","101","101"],T:["111","010","010","010","010"],U:["101","101","101","101","111"]
};
function stencil(k:Kit,word:string,unit:number,point:(u:number,v:number)=>P,color:number,part=k.root){
  for(let i=0;i<word.length;i++)glyphs[word[i]]?.forEach((line,row)=>{
    for(const match of line.matchAll(/1+/g)){
      const a=(i*4+match.index!-(word.length*4-1)/2)*unit,b=a+match[0].length*unit;
      const y=(2.5-row)*unit;k.face(color,[point(a,y-unit),point(b,y-unit),point(b,y),point(a,y)],part);
    }
  });
}
const wheelAxis:P=[0,0,-half],forwardAxis:P=[half,0,0];
function disc(k:Kit,c:number,at:P,r:number,h:number,rot:P=zero,part=k.root,n=20){
  k.add(new T.CylinderGeometry(r,r,h,n),c,at,rot,part);
}
function tracked(wreck:boolean){
  const k=new Kit(),{root}=k;
  const trackRuns=group(root,"trackRuns"),roadWheels=group(root,"roadWheels"),hatches=group(root,"hatches");
  const stowage=group(root,"stowage"),hullNumber=group(root,"hullNumber");
  const turret=group(root,"turret",[0,1.34,-.11]),barrel=group(turret,"barrel",[0,.43,.95]);
  const muzzle=new T.Object3D();muzzle.name="muzzle";muzzle.position.z=3.17;barrel.add(muzzle);
  const paint=wreck?0x48463f:olive,edge=wreck?0x625447:0x798368,dark=wreck?ash:shade;
  shell(k,[plateRing(.98,-2.69,2.65,.34,.31),plateRing(1.35,-3.04,3.05,1.02,.28),
    plateRing(1.24,-2.79,2.38,1.42,.27)],[dark,paint,edge]);
  const path:Pair[]=[[-2.35,.0425],[2.24,.0425],[2.92,.62],[2.92,.89],[2.61,1.08],[-2.62,1.08],[-2.96,.86],[-2.96,.63]];
  const inner:Pair[]=path.map(([z,y])=>[z*.954,.58+(y-.58)*.74]);
  for(const s of [-1,1]){
    const x=s*1.14;
    k.sheet(0x31312e,x,path,.44,trackRuns,"dry",[inner]);
    for(let j=0;j<path.length;j++){
      const [z,y]=path[j],[zz,yy]=path[(j+1)%path.length],len=Math.hypot(zz-z,yy-y),n=Math.ceil(len/.22);
      for(let i=0;i<n;i++){
        const t=(i+.5)/n;
        k.box(wreck?0x574c42:0x55574e,[x,y+(yy-y)*t,z+(zz-z)*t],[.50,.085,len/n*.76],
          [-Math.atan2(yy-y,zz-z),0,0],trackRuns);
      }
    }
    for(let j=0;j<8;j++){
      const end=j===0||j===7,z=end?(j===0?-2.59:2.56):(j-3.5)*.79,r=end?.285:.387,y=end?.70:.505;
      disc(k,rubber,[x,y,z],r,.38,wheelAxis,roadWheels,20);
      k.turn(wreck?0x65564a:0x768066,[x+s*.191,y,z],[[r*.94,0],[r*.87,.027],[r*.68,.031],[r*.54,.010],[r*.31,.061],[0,.061]],
        [0,0,-s*half],roadWheels,20);
      for(let h=0;h<5;h++){
        const a=h*Math.PI*.4;disc(k,dark,[x+s*.222,y+Math.sin(a)*r*.68,z+Math.cos(a)*r*.68],r*.105,.009,wheelAxis,roadWheels,6);
      }
    }
    // Overlapping side armour on the upper return run, with separate hanging end flaps.
    for(let i=0;i<5;i++){
      const z=-2.62+i*1.045,torn=wreck&&s<0&&i===3;
      const skirt:Pair[]=torn?[[z,.81],[z+.14,.76],[z+.24,.98],[z+.33,.91],[z+.50,1.08],[z+.68,1.02],[z+1.02,1.07]]:
        [[z,.79],[z+.83,.75],[z+1.02,.88]];
      k.sheet(i%2?dark:paint,s*1.40,[...skirt,[z+1.02,1.22],[z+.09,1.23],[z,1.15]],.085);
      if(wreck){
        for(let j=0;j<4;j++){
          const near=z+.14+j*.19,xx=s*1.444,drop=torn?.075:.17+.07*Math.sin(near*9);
          k.face(j%2?0x352f2e:0x7b5742,[[xx,1.217,near],[xx,1.217,near+.07],[xx,1.18-drop,near+.018]]);
        }
      }
    }
    stencil(k,"47",.065,(u,v)=>[s*1.445,.993+v,1.97-s*u],wreck?0x8b8170:ivory,hullNumber);
    // Tubular tow eyes on the sloping nose.
    k.add(new T.TorusGeometry(.083,.022,7,12),dark,[s*.83,1.045,2.99],[0,half,0]);
    k.box(wreck?ink:0xe8d5a0,[s*.98,1.30,2.52],[.25,.10,.08],[-.35,0,0]);
  }
  // Rear engine deck and packed canvas bundles held under webbing.
  for(let i=0;i<12;i++)k.box(ink,[0,1.43,-2.54+i*.080],[1.31,.044,.045],zero,stowage);
  for(const s of [-1,1]){
    const x=s*.94;
    k.turn(wreck?0x584835:0x8b8560,[x,1.56,-1.97],[[0,-.57],[.15,-.55],[.19,-.46],[.18,.46],[.14,.55],[0,.56]],forwardAxis,stowage,12);
    for(const z of [-2.30,-1.65])disc(k,dark,[x,1.56,z],.19,.065,forwardAxis,stowage,12);
  }
  disc(k,ink,[0,.06,0],.90,.16,zero,turret);
  shell(k,[plateRing(.82,-1.34,1.03,.11,.35),plateRing(1.07,-1.18,1.05,.40,.32),
    plateRing(.79,-.98,.79,.76,.31)],[dark,paint,edge],turret);
  for(let i=0;i<6;i++)k.box(dark,[-.58+i*.23,.43,-1.26],[.13,.26,.19],[.13,0,0],turret);
  stencil(k,"DOPA",.058,(u,v)=>[u,.762,.40-v],wreck?0x958571:ivory,turret);
  const hatch=(part:T.Group,x:number,y:number,z:number,r:number,open:number)=>{
    disc(k,ink,[x,y,z],r,.055,zero,part);
    disc(k,edge,[x,y+.046+Math.sin(open)*r,z-Math.sin(open)*r*.75],r*.94,.065,[open,0,0],part);
  };
  hatch(hatches,-.56,1.44,1.64,.30,wreck?1.1:0);
  hatch(turret,.21,.79,-.42,.32,wreck?1.34:0);
  for(const s of [-1,1])k.box(0x293d40,[s*.54,.79,-.05],[.18,.084,.21],zero,turret);
  k.turn(paint,zero,[[0,-.26],[.30,-.22],[.30,.05],[.21,.30],[.16,.35],[.115,.57],[.105,2.49],[.14,2.52],[.14,2.67],[.10,2.71],[.097,3.10],[.124,3.11],[.124,3.17],[.075,3.17],[.075,3.02]],forwardAxis,barrel);
  disc(k,ink,[0,0,3.017],.077,.008,forwardAxis,barrel);
  if(wreck){
    // A peeled-up engine cover exposes the louvres, leaving a sooted rim and two folded steel corners.
    k.face(0x755d4d,[[-.72,1.44,-2.68],[-.30,1.45,-2.61],[-.27,1.68,-2.24],[-.68,1.79,-1.97]],stowage);
    k.face(0x363334,[[-.68,1.79,-1.97],[-.27,1.68,-2.24],[-.05,1.57,-2.05],[-.36,1.73,-1.85]],stowage);
    turret.rotation.set(-.10,-.72,.14);turret.position.x=.18;barrel.rotation.x=.13;
  }
  return {...k.finish(wreck?"raidTankWreck":"raidTank"),turret,barrel,muzzle,trackRuns,roadWheels,hatches,stowage,hullNumber};
}
export const raidTank=()=>tracked(false);
export const raidTankWreck=()=>tracked(true);

// The stamping follows each tyre over the axle, leaving open air between the arch lip and the tread.
function arch(axle:number,height:number,r:number):Pair[]{
  return Array.from({length:13},(_,i)=>{
    const a=Math.PI*(1-i/12);return [axle+Math.cos(a)*r,height+Math.sin(a)*r];
  });
}
function tyre(k:Kit,at:P,r:number,width:number,rot:P,part=k.root){
  const w=width/2;
  k.turn(rubber,at,[[r*.59,-w*.83],[r*.67,-w],[r*.86,-w],[r*.97,-w*.74],[r,-w*.48],
    [r,w*.48],[r*.97,w*.74],[r*.86,w],[r*.67,w],[r*.59,w*.83],[r*.59,-w*.83]],rot,part,24);
}
function rim(k:Kit,at:P,r:number,w:number,s:number,burned:boolean,part=k.root){
  const rot:P=[0,0,-half*s],c=burned?0x66564b:0xa2a7a4;
  k.turn(c,at,[[r*.86,-w/2],[r,-w/2],[r,w/2],[r*.87,w/2],[r*.81,w*.31],[r*.41,w*.21],[r*.28,w*.47],[0,w*.47]],rot,part,24);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;disc(k,ink,[at[0]+s*w*.187,at[1]+Math.sin(a)*r*.63,at[2]+Math.cos(a)*r*.63],r*.15,w*.23,wheelAxis,part,8);
  }
}
export function raidPickup(crew?:"lead"|"gun"){
  const k=new Kit(),bedFloor=group(k.root,"bedFloor"),benches=group(k.root,"benches");
  const paint=crew==="lead"?0x424b38:crew==="gun"?0x48393a:navy;
  const w=.947,back=-2.58,front=2.58,axles=[-1.61,1.59],r=.37;
  k.box(ink,[0,.56,0],[1.39,.27,4.77]);
  const outline:Pair[]=[[back,.61],[back+.08,.39],...arch(axles[0],.39,.43),...arch(axles[1],.39,.43),
    [front-.10,.39],[front,.58],[front,.95],[front-.22,1.12],[1.39,1.24],[.28,1.23],
    [.18,1.42],[back+.10,1.42],[back,1.30]];
  for(const s of [-1,1]){
    k.sheet(paint,s*w,outline,.076,k.root,"satin");
    for(const z of axles){
      const outside=arch(z,.39,.468),inside=arch(z,.39,.432).reverse();
      k.sheet(ink,s*(w+.043),[...outside,...inside],.044);
      tyre(k,[s*.861,r,z],r,.247,wheelAxis);rim(k,[s*.87,r,z],r*.63,.227,s,false);
    }
    k.box(ivory,[s*.987,1.035,-.12],[.008,.09,4.62],zero,k.root,"satin");
    // The off-white stripe jogs up over the rear lamp.
    k.face(ivory,[[s*.991,.99,-2.43],[s*.991,1.08,-2.43],[s*.991,1.24,-2.56],[s*.991,1.15,-2.56]],k.root,"satin");
    if(!crew)stencil(k,"PATRULHA 12",.032,(u,v)=>[s*.989,1.144+v,.86-s*u],ivory);
    k.box(ink,[s*.993,1.159,.31],[.025,.036,.145]);
    // Bench and bed heights match police-world's seat pose. Side rails leave the upper bodies clear.
    k.box(0x434b50,[s*.66,1.325,-1.23],[.40,.08,2.39],zero,benches);
    for(const z of [-2.24,-.23])k.beam(steel,[s*.70,.93,z],[s*.70,1.29,z],.032,benches);
    k.box(0x353e44,[s*.865,1.44,-1.24],[.08,.18,2.36],[0,0,-s*.10],benches);
    k.beam(steel,[s*.872,1.41,.12],[s*.83,1.92,.12],.045);
    k.beam(steel,[s*.83,1.92,.12],[s*.73,2.03,.12],.045);
    k.beam(steel,[s*.85,1.89,.13],[s*.90,1.40,-.49],.04);
  }
  k.beam(steel,[-.73,2.03,.12],[.73,2.03,.12],.045);
  k.box(0x454b4c,[0,.895,-1.23],[1.83,.07,2.66],zero,bedFloor);
  for(let i=-4;i<=4;i++)k.box(steel,[i*.17,.934,-1.24],[.048,.009,2.51],zero,bedFloor);
  k.box(paint,[0,1.15,back+.036],[1.86,.51,.076],zero,k.root,"satin");
  k.box(ink,[0,1.34,back-.006],[.23,.042,.018]);
  if(!crew)stencil(k,"12",.041,(u,v)=>[-u,1.18+v,back-.008],ivory);
  for(const s of [-1,1]){
    k.box(0xb43d38,[s*.83,1.18,back-.012],[.17,.30,.036],zero,k.root,"glass");
    k.box(0xe3bb84,[s*.83,1.105,back-.036],[.16,.046,.014],zero,k.root,"glass");
  }
  // Folded bonnet with a raised crown and raked nose.
  shell(k,[plateRing(.86,1.26,2.57,.83,.12),plateRing(.944,1.24,2.49,1.04,.13),
    plateRing(.82,1.22,2.33,1.206,.14)],[paint,paint,0x314d64],k.root,"satin");
  k.box(ink,[0,.805,2.575],[1.31,.24,.036]);
  for(let i=0;i<3;i++)k.box(steel,[0,.737+i*.072,2.60],[1.23,.022,.033]);
  for(const s of [-1,1])k.box(0xe7dcc2,[s*.752,.955,2.558],[.29,.15,.04],[-.12,s*.15,0],k.root,"glass");
  k.box(0x494e51,[0,.55,2.52],[1.88,.15,.21]);
  k.box(0x494e51,[0,.49,-2.55],[1.88,.13,.18]);
  // Window belt and roof are different sections. Glass sits inside the painted pillars.
  shell(k,[plateRing(.91,.17,1.65,.95,.10),plateRing(.92,.16,1.61,1.24,.11)],[paint,paint],k.root,"satin");
  const glass=0x68878e;
  for(const s of [-1,1]){
    const bottom:P=[s*.904,1.25,1.55],top:P=[s*.751,1.922,1.19],rear:P=[s*.91,1.25,.205],cap:P=[s*.771,1.922,.285];
    k.face(glass,[bottom,top,cap,rear],k.root,"window");
    k.beam(paint,bottom,top,.052);k.beam(paint,rear,cap,.056);
    k.beam(ink,[s*.898,1.26,.54],[s*.758,1.918,.55],.023);
    k.beam(ink,[s*.907,1.39,1.54],[s*1.045,1.45,1.46],.025);
    k.box(paint,[s*1.07,1.46,1.43],[.13,.10,.18],[0,s*.23,0],k.root,"satin");
    k.box(0x4e5454,[s*.43,1.41,.58],[.47,.51,.15],[-.12,0,0]);
  }
  k.face(glass,[[-.904,1.25,1.55],[.904,1.25,1.55],[.751,1.922,1.19],[-.751,1.922,1.19]],k.root,"window");
  k.face(glass,[[.91,1.25,.205],[-.91,1.25,.205],[-.771,1.922,.285],[.771,1.922,.285]],k.root,"window");
  shell(k,[plateRing(.81,.211,1.275,1.913,.08),plateRing(.765,.248,1.231,1.991,.10)],[navy,0x3e5869],k.root,"satin");
  if(!crew){
    for(const x of [-.35,.35])k.box(ink,[x,2.029,.78],[.105,.081,.14]);
    k.box(ink,[0,2.09,.78],[1.17,.085,.22]);
    for(const side of [-1,1])k.box(side<0?0x3568bb:0xc44842,[side*.334,2.15,.78],[.48,.09,.202],zero,k.root,"glass");
    stencil(k,"12",.075,(u,v)=>[u,1.994,.78-v-.34],ivory);
  }else if(crew==="lead"){
    k.box(steel,[0,.88,2.65],[1.43,.58,.10]);
    for(const x of [-.6,.6])for(const y of [.68,1.08])k.box(ink,[x,y,2.71],[.065,.065,.035]);
  }else{
    benches.visible=false;
    k.box(ink,[0,1.46,-1.20],[.16,1.03,.16]);
    k.box(steel,[0,.98,-1.20],[.64,.08,.55]);
  }
  return k.finish("raidPickup");
}

// Exterior game props only. The contrasting nose and shoulder wrap carry the silhouette above the street.
function roundNose(k:Kit,at:P,part:T.Group){
  k.turn(0xbca768,at,[[.050,0],[.084,.035],[.095,.085],[.088,.131],[.055,.208],[.011,.267],[0,.273]],forwardAxis,part);
  disc(k,0xe9cd84,[at[0],at[1],at[2]+.055],.091,.031,forwardAxis,part);
}
export function raidLauncher(){
  const k=new Kit(),tube=k.root;
  tube.position.set(-.235,1.495,0);
  k.turn(0x495b51,zero,[[.073,-.51],[.124,-.54],[.129,-.50],[.089,-.36],[.081,.29],[.099,.32],[.10,.37],[.071,.37]],forwardAxis,tube);
  disc(k,ink,[0,0,-.498],.087,.012,forwardAxis,tube);
  k.turn(0xab7550,zero,[[.083,-.27],[.10,-.255],[.102,-.045],[.086,-.022]],forwardAxis,tube,16);
  for(const z of [-.268,-.185,-.094,-.016,.235])disc(k,ink,[0,0,z],.104,.023,forwardAxis,tube,16);
  k.box(ink,[0,-.118,.14],[.071,.161,.093],[-.2,0,0],tube);
  k.beam(0x9e997d,[0,-.059,.26],[0,-.155,.22],.017,tube);
  k.beam(0x9e997d,[0,-.155,.22],[0,-.157,.15],.017,tube);
  k.box(ink,[-.05,.109,.15],[.05,.088,.08],zero,tube);
  // A faded fabric sling hangs on the outside of the figure's shoulder.
  const strap:P[]=[[-.089,-.018,-.33],[-.13,-.184,-.22],[-.15,-.207,-.038],[-.10,-.083,.13]];
  for(let i=1;i<strap.length;i++){
    const a=strap[i-1],b=strap[i];
    k.face(0x83575d,[a,b,[b[0],b[1]-.024,b[2]+.018],[a[0],a[1]-.024,a[2]+.018]],tube);
  }
  roundNose(k,[0,0,.34],tube);return k.finish("raidLauncher");
}
export function raidRocket(){
  const k=new Kit(),y=.092;
  k.turn(0x59665f,[0,y,0],[[0,-.35],[.043,-.35],[.046,-.28],[.041,-.21],[.045,.095],[.054,.105]],forwardAxis);
  for(let i=0;i<4;i++){
    const a=i*half+Math.PI/4,corner=(r:number,z:number):P=>[Math.cos(a)*r,y+Math.sin(a)*r,z];
    k.face(0xaf9161,[corner(.039,-.324),corner(.12,-.331),corner(.118,-.269),corner(.04,-.157)]);
  }
  roundNose(k,[0,y,.08],k.root);return k.finish("raidRocket");
}

type WreckKind="hatch"|"sedan"|"van";
function noise(seed:number){
  let state=seed;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
export function burntCar(kind:WreckKind){
  const k=new Kit(),d=dimensions[kind],van=kind==="van",sedan=kind==="sedan";
  const w=d.width/2-.033,l=d.length/2,ax=d.axles/2,r=d.radius*.64,belt=van?.94:.79;
  const rearRoof=van?-l+.18:sedan?-l+.98:-l+.40,frontRoof=van?.90:.61;
  const rearGlass=van?-l+.08:sedan?-l+.53:-l+.13,frontGlass=van?1.47:1.17;
  const h=d.height-(van?.19:.12),rnd=noise(van?91:sedan?152:73);
  const skins=van?[0x4d5553,0x726859,0x3e3e3c]:sedan?[0x594846,0x796155,0x464142]:[0x525856,0x71695c,0x423f3b];
  k.box(0x302d2b,[0,.231,0],[w*1.63,.17,l*1.77]);
  const jamb=.72,doorEnd=-.47;
  for(const s of [-1,1]){
    k.sheet(skins[0],s*w,[[-l,.37],[-l+.09,.23],...arch(-ax,r,d.radius*1.05),[doorEnd,.22],[doorEnd,belt],[-l+.07,belt-.04],[-l,belt-.16]],.068);
    k.sheet(skins[1],s*w,[[jamb,.22],...arch(ax,r,d.radius*1.05),[l-.11,.24],[l,.38],[l,.60],[l-.21,belt-.035],[jamb,belt]],.068);
    k.sheet(ash,s*w,[[doorEnd,.22],[jamb,.22],[jamb,.34],[doorEnd,.33]],.067);
    for(const z of [-ax,ax]){
      if(z===ax&&s===-1){
        disc(k,rust,[s*(w-.08),r+.015,z],r*.62,.12,wheelAxis);
        disc(k,ink,[s*(w-.008),r+.015,z],.062,.06,wheelAxis);
      }else rim(k,[s*(w-.078),r,z],r,.186,s,true);
    }
    // Long triangular remnants of topcoat and oxide drips under the seam.
    for(let i=0;i<28;i++){
      const z=(rnd()*2-1)*(l-.16),x=s*(w+.035);
      if(z>doorEnd-.04&&z<jamb+.04)continue;
      const y=belt-.09-rnd()*.12,thick=.008+rnd()*.035;
      k.face(i%3?0x6b493a:0xa17c5c,[[x,y,z],[x,y+.012,z+thick],[x,y-.044-rnd()*.14,z+thick*.3]]);
    }
    const door=group(k.root,s<0?"openDoor":"passengerDoor",[s*w,0,jamb]);
    door.rotation.y=-s*(s<0?.43:.14);door.rotation.z=s*.032;
    const length=jamb-doorEnd-.012;
    k.sheet(skins[1],0,[[-length,.35],[-.95,.305],[-.08,.32],[0,.39],[0,belt],[-length,belt-.02]],.058,door);
    k.beam(ash,[0,belt,-length],[-s*.09,h-.11,-length+.08],.028,door);
    k.beam(skins[1],[-s*.09,h-.11,-length+.08],[-s*.082,h-.09,-.13],.028,door);
    k.beam(ash,[-s*.082,h-.09,-.13],[0,belt,0],.029,door);
    k.box(ink,[s*.041,belt-.073,-length+.14],[.028,.033,.16],zero,door);
    for(let i=0;i<12;i++){
      const z=-rnd()*(length-.09)-.06,x=s*.031,y=belt-.035-rnd()*.16;
      k.face(i%3?0x77503d:0x494544,[[x,y,z],[x,y+.006,z+.025],[x,y-.051-rnd()*.19,z+.008]],door);
    }
    // Exposed pillars. Rear frames on the van enclose broad scorched steel panels.
    k.beam(skins[1],[s*w,belt,frontGlass],[s*w*.835,h+.02,frontRoof],.042);
    k.beam(skins[0],[s*w,belt,rearGlass],[s*w*.81,h-.02,rearRoof],van?.067:.055);
    k.beam(ash,[s*w,belt,-.56],[s*w*.83,h-.064,-.49],.036);
    if(van){
      k.face(skins[0],[[s*w,belt,-l+.17],[s*w,belt,-.71],[s*w*.84,h-.08,-.73],[s*w*.81,h-.04,rearRoof]]);
      for(let i=0;i<4;i++){const z=rearRoof+.21+i*.24;k.beam(0x60594f,[s*w,belt+.06,z],[s*w*.847,h-.16,z],.023);}
    }
  }
  // The exposed interior and rear shelf are visible through the missing glass.
  for(const x of [-.37,.37]){
    k.box(0x37332d,[x,.43,.04],[.44,.13,.45],[-.08,0,0]);
    k.box(0x423b34,[x,.61,-.14],[.43,.42,.10],[-.23,0,x*.13]);
    k.beam(0x837b67,[x-.15,.44,.24],[x-.16,.39,-.21],.019);
  }
  k.box(ink,[0,belt-.09,frontGlass-.08],[w*1.83,.15,.27],[-.13,0,0]);
  k.add(new T.TorusGeometry(.144,.016,6,16),0x5f574a,[-.36,belt-.03,frontGlass-.24],[-.60,.06,0]);
  // Depressed roof crown: a buckled sheet with a diagonal fold, oxidised high spots and burned-through edges.
  const roofPoint=(u:number,t:number):P=>{
    const fold=Math.max(0,1-Math.abs(t-.50-u*.18)*2)*Math.max(0,1-Math.abs(u)*.85);
    return [u*w*(.81+.025*t),h+.048*(1-u*u)-.23*fold+(t-.5)*.04,rearRoof+(frontRoof-rearRoof)*t];
  };
  const soot=new T.Color(skins[2]),burnish=new T.Color(skins[1]);
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    const u=i/3-1,t=j/5;
    const a=roofPoint(u,t),b=roofPoint(u+1/3,t),c=roofPoint(u+1/3,t+.2),e=roofPoint(u,t+.2);
    const oxidation=T.MathUtils.clamp(.18+Math.abs(u+.08)*.23+.33*Math.sin(t*5+u*.8)+rnd()*.11,0,1);
    k.face(soot.clone().lerp(burnish,oxidation).getHex(),[a,e,c,b]);
    if(i===0||i===5){const p=i===0?a:b,q=i===0?e:c;k.beam(skins[1],p,q,.026);}
  }
  for(const t of [0,1])k.beam(skins[1],roofPoint(-1,t),roofPoint(1,t),.035);
  shell(k,[plateRing(w*.89,frontGlass-.05,l,.37,.13),plateRing(w,frontGlass-.06,l-.01,.63,.12),
    plateRing(w*.955,frontGlass-.035,l-.22,belt-.018,.10)],[skins[2],skins[0],skins[1]]);
  // Peeling paint on the bonnet follows a single shallow plane.
  for(let i=0;i<24;i++){
    const x=(rnd()*2-1)*w*.70,z=frontGlass+.04+rnd()*Math.max(.12,l-.51-frontGlass),y=belt-.016;
    k.face(i%4?skins[0]:rust,[[x,y,z],[x-.04-rnd()*.07,y,z+.09],[x+.03,y,z+.18],[x+.065,y,z+.024]]);
  }
  shell(k,[plateRing(w*.89,-l,rearGlass+.04,.33,.09),plateRing(w*.97,-l+.012,rearGlass+.05,belt-.045,.10)],[skins[2],skins[0]]);
  k.box(ash,[0,.455,l+.004],[w*1.52,.20,.032]);
  for(const s of [-1,1]){
    k.box(0x242425,[s*w*.77,.61,l-.016],[.23,.12,.042],[0,s*.15,0]);
    k.box(0x514139,[s*w*.78,belt-.17,-l+.002],[.18,.105,.036]);
  }
  // One stripped rim lies face-up beside its empty hub.
  k.turn(0x67594b,[-w-.055,.073,ax+.39],[[r*.77,-.073],[r,-.069],[r,.072],[r*.83,.073],[r*.62,.018],[.04,.012]],zero,k.root,20);
  return k.finish("burntCar-"+kind);
}

// Chipped masonry uses uneven upper and lower footprints so the broken ends catch light.
function shard(k:Kit,at:P,size:P,angle:number,color:number,rnd:()=>number){
  const [w,h,d]=size,points:Pair[]=[[-.52,-.27],[-.28,-.51],[.39,-.46],[.53,-.16],[.42,.47],[-.35,.52]];
  const ring=(upper:boolean):P[]=>points.map(([px,pz])=>{
    const factor=upper?.69+rnd()*.30:1,x=px*w*factor,z=pz*d*factor;
    return [at[0]+x*Math.cos(angle)+z*Math.sin(angle),at[1]+(upper?h*(.78+rnd()*.22):0),at[2]+z*Math.cos(angle)-x*Math.sin(angle)];
  });
  shell(k,[ring(false),ring(true)],[color,color]);
}
const masonry=[0x9a513b,0xbd6a4a,0x8a4936,0xcf8060,0x847c6d,0xac9f88,0x706b61];
function debris(k:Kit,width:number,depth:number,fan:boolean){
  const rnd=noise(65883),baseZ=fan?0:-depth/2;
  // A low dust bed links the large pieces. Small chips feather the perimeter.
  const ring:P[]=[];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,s=.81+.17*rnd();ring.push([Math.sin(a)*width*.47*s,.009,baseZ+depth*(.47+Math.cos(a)*.46*s)]);
  }
  const crest:P=[-.035*width,.14*Math.min(width,3),baseZ+depth*(fan?.19:.48)];
  for(let i=0;i<ring.length;i++)k.face(i%3?0x827365:0x938373,[ring[i],ring[(i+1)%ring.length],crest]);
  function bedHeight(x:number,z:number){
    // The dust bed is a triangle fan. Seat each fragment on the actual sloping face beneath it.
    const px=x-crest[0],pz=z-crest[2];
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];
      const ax=a[0]-crest[0],az=a[2]-crest[2],bx=b[0]-crest[0],bz=b[2]-crest[2];
      const det=ax*bz-bx*az,u=(px*bz-bx*pz)/det,v=(ax*pz-px*az)/det;
      if(u>=0&&v>=0&&u+v<=1)return crest[1]+(a[1]-crest[1])*u+(b[1]-crest[1])*v;
    }
    return 0;
  }
  for(let i=0;i<78;i++){
    const a=rnd()*Math.PI*2,t=Math.sqrt(rnd()),x=Math.cos(a)*t*width*.46;
    const z=baseZ+depth*(.49+.46*t*Math.sin(a)),scale=width*(.028+rnd()*.065)*(1.06-t*.48);
    const dy=Math.max(0,bedHeight(x,z)-scale*.16);
    shard(k,[x,dy,z],[scale*1.74,scale*(.62+rnd()*.51),scale],rnd()*Math.PI,masonry[i%7],rnd);
  }
  for(let i=0;i<7;i++){
    const z=baseZ+depth*(.19+.10*i),x=(rnd()-.5)*width*.72;
    shard(k,[x,Math.max(0,bedHeight(x,z)-width*.009),z],[width*.118,width*.037,width*.085],rnd()*Math.PI,masonry[(2*i)%7],rnd);
  }
}
export function rubblePile(size:number){
  const k=new Kit();debris(k,size,size*.82,false);return k.finish("rubblePile");
}
export function wallBreach(width:number){
  const w=T.MathUtils.clamp(width,2.6,4),k=new Kit(),rnd=noise(2249),course=.195;
  // Staggered broken courses. The dark back sits just ahead of the uncut city wall.
  const rows:Pair[]=[[-.40,.37],[-.43,.39],[-.45,.45],[-.42,.47],[-.47,.41],[-.43,.43],
    [-.46,.38],[-.39,.405],[-.41,.35],[-.35,.31],[-.30,.34],[-.27,.23],[-.18,.17],[-.09,.095]];
  const rise=Math.min(1.08,.88+.10*(w-2.6));
  const ch=course*rise;
  for(let i=0;i<rows.length;i++){
    const [lo,hi]=rows[i],y=i*ch,top=y+ch;
    k.face(i%4===3?0x292724:0x242423,[[lo*w,y,.012],[hi*w,y,.012],[hi*w,top,.012],[lo*w,top,.012]]);
    for(const s of [-1,1]){
      const x=(s<0?lo:hi)*w,outer=x+s*(.13+rnd()*.065),nose=x-s*(.07+rnd()*.13);
      k.face(0x54453b,[[outer,y,.018],[nose,y,.22],[nose,top,.21],[outer,top,.018]]);
      const brick=pointsForBrick(outer,nose,y+.006,top-.012,.085+rnd()*.085);
      shell(k,brick,[masonry[(i+(s<0?2:4))%4],masonry[(i+1)%4]]);
      // Exposed perforations of hollow clay brick at alternating sheared ends.
      if(i%3!==1)for(const u of [.28,.66]){
        const xx=nose+(outer-nose)*u,zz=brick[1][2][2]+.002;
        k.face(0x543a30,[[xx-.015,y+.047,zz],[xx+.015,y+.047,zz],[xx+.015,y+.098,zz],[xx-.015,y+.098,zz]]);
      }
    }
  }
  function pointsForBrick(a:number,b:number,y:number,top:number,z:number):P[][]{
    const left=Math.min(a,b),right=Math.max(a,b),n=.017;
    const ring=(yy:number):P[]=>[[left+n,yy,.028],[right,yy,.025],[right-n,yy,z],[left,yy,z]];
    return [ring(y),ring(top)];
  }
  // Torn lintel chunks cover the stepped top of each exposed course.
  for(let i=0;i<rows.length;i++){
    const y=(i+1)*ch,next=rows[i+1]??[0,0];
    for(const side of [0,1]){
      const a=rows[i][side]*w,b=next[side]*w;
      if((side===0?b-a:a-b)<.09)continue;
      shard(k,[(a+b)/2,y,.095],[Math.abs(a-b)+.08,.12,.18],0,masonry[(i+3)%7],rnd);
    }
  }
  for(const [side,row,lean] of [[0,12,.12],[1,13,-.12],[1,10,-.20]]){
    const x=rows[row][side]*w,y=row*ch;
    k.beam(0x604b3d,[x,y+.09,.11],[x+lean,y-.37,.19],.014);
    k.beam(0x735645,[x+lean,y-.37,.19],[x+lean*.73,y-.69,.26],.014);
  }
  debris(k,w*1.16,2.08,true);return k.finish("wallBreach");
}

export function barricade(){
  const k=new Kit(),rnd=noise(981);
  // Two stacks of discarded tyres. The lips, hollow centres and alternating tread bars survive a low sightline.
  for(const [x,z,n,r] of [[-1.28,.06,3,.43],[-.66,-.22,2,.38],[.35,-.23,2,.39]]){
    for(let i=0;i<n;i++){
      const y=(i+.5)*.209,cx=x+Math.sin(i*2)*.036,cz=z+i*.016;
      tyre(k,[cx,y,cz],r,.21,zero);
      for(let j=0;j<22;j++){
        const a=(j+i*.39)*Math.PI/11;
        k.box(0x343435,[cx+r*Math.sin(a),y,cz+r*Math.cos(a)],[.043,.132,.014],[0,a,(j%2?.16:-.16)]);
      }
    }
  }
  const drum=group(k.root,"drum",[.99,0,-.11]);
  k.turn(0x985e43,zero,[[0,.005],[.265,.005],[.29,.031],[.283,.10],[.286,.28],[.297,.31],[.287,.34],
    [.28,.60],[.295,.63],[.287,.66],[.278,.862],[.289,.879],[.288,.902],[.265,.904],[.26,.875],[0,.875]],zero,drum,28);
  for(const y of [.031,.31,.632,.891])k.turn(0x674e40,[0,y,0],[[.287,-.011],[.299,-.006],[.299,.007],[.287,.013]],zero,drum,28);
  disc(k,0x4a4037,[.12,.882,-.105],.040,.012,zero,drum,10);
  for(let i=0;i<20;i++){
    const a=rnd()*Math.PI*2,y=.34+rnd()*.24;
    const pt=(off:number,dy:number):P=>[Math.sin(a+off)*.287,y+dy,Math.cos(a+off)*.287];
    k.face(i%3?0x71503d:0xbb8060,[pt(0,0),pt(.07,.018),pt(.105,-.027),pt(.031,-.04-rnd()*.15)],drum);
  }
  // A salvaged painted door leans back into the tyres, sawn short, with recessed timber panels.
  const door=group(k.root,"door",[-.31,.067,.42]);door.rotation.set(-.33,0,-.15);
  const faded=0x547b73;
  k.box(0x715a45,[0,.76,0],[.83,1.52,.053],zero,door);
  for(const x of [-.355,.355])k.box(faded,[x,.76,.023],[.118,1.52,.047],zero,door);
  for(const [y,h] of [[.07,.14],[.72,.13],[1.46,.12]])k.box(faded,[0,y,.024],[.60,h,.045],zero,door);
  k.box(faded,[0,.77,.029],[.066,1.35,.038],zero,door);
  for(const x of [-.163,.163])for(const [y,h] of [[.402,.45],[1.091,.54]]){
    k.box(0x395b58,[x,y,.028],[.241,h,.024],zero,door);
    k.box(0x69877a,[x,y,.042],[.204,h-.053,.021],zero,door);
  }
  k.box(0x878177,[.34,.80,.056],[.063,.137,.017],zero,door);
  k.beam(0x4b4741,[.34,.808,.08],[.257,.808,.08],.018,door);
  for(let i=0;i<16;i++){
    const x=-.405+rnd()*.096,y=rnd()*1.29;
    k.face(0xaa9679,[[x,y,.048],[x+.012,y+.09,.048],[x+.007,y+.121,.048]],door);
  }
  // Hollow breeze blocks, cast with two real cores. Their broken stack holds down the toe of the door.
  function block(x:number,y:number,z:number,angle:number,c:number){
    const outline=(w:number,d:number,cx=0)=>new T.Path([
      new T.Vector2(cx-w/2,-d/2),new T.Vector2(cx+w/2,-d/2),new T.Vector2(cx+w/2,d/2),new T.Vector2(cx-w/2,d/2)]);
    const shape=new T.Shape(outline(.51,.24).getPoints());
    for(const cx of [-.122,.122])shape.holes.push(outline(.176,.151,cx));
    const g=new T.ExtrudeGeometry(shape,{depth:.20,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1});
    k.add(g,c,[x,y+.008,z],[-half,angle,0]);
  }
  block(1.43,0,.24,-.15,0x999588);block(.93,0,.35,-.24,0x88857c);block(1.27,.216,.29,.05,0xb2ab99);
  block(.335,0,.40,.14,0xa6a093);
  return k.finish("barricade");
}
