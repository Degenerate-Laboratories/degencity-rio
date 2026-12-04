// Aircraft coordinates are metres. Nose -Z, starboard +X, tyres on Y=-1.36.
// Static fittings share one colour/roughness/metalness atlas and one opaque draw.
import * as T from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {CastPerson} from "../../cast-person";
import skinUrl from "./skin.jpg?url";
import finishUrl from "./finish.png?url";
import wakeUrl from "./rotor-wake.png?url";

type Point = [number, number, number];
type Patch = [Point, Point, Point, Point];
const [ivory,navy,steel,tread,lettering,serial,badge,exhaust,glazing,webbing,rubber,mesh,dials,caution,stripe,carbon] =
  Array.from({length:16},(_,i)=>i);
const vector=(p:Point)=>new T.Vector3(...p);
const point=(v:T.Vector3):Point=>[v.x,v.y,v.z];
const lerp=(a:Point,b:Point,t:number)=>point(vector(a).lerp(vector(b),t));

// Atlas each part before merging. Index all source geometry alike and retain smooth
// vertex normals on the rolled cowls, tyres and hydraulic cylinders.
class Batch {
  private pieces:T.BufferGeometry[]=[];
  constructor(readonly group:T.Group,readonly material:T.Material){}
  part(geometry:T.BufferGeometry,tile:number,at:Point=[0,0,0],angles:Point=[0,0,0]){
    geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles)));
    geometry.translate(...at);
    const uv=geometry.getAttribute("uv");
    for(let i=0;i<uv.count;i++)uv.setXY(i,(tile%4+.02+.96*uv.getX(i))/4,(3-Math.floor(tile/4)+.02+.96*uv.getY(i))/4);
    const flat=geometry.index?geometry.toNonIndexed():geometry;
    this.pieces.push(flat);
    if(flat!==geometry)geometry.dispose();
  }
  quad(tile:number,pts:Patch,flipUV=false,normals?:Point[]){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pts.flat(),3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(flipUV?[1,0,0,0,0,1,1,1]:[0,0,1,0,1,1,0,1],2));
    geo.setIndex([0,1,2,0,2,3]);
    if(normals)geo.setAttribute("normal",new T.Float32BufferAttribute(normals.flat(),3));else geo.computeVertexNormals();
    this.part(geo,tile);
  }
  box(tile:number,at:Point,size:Point,angles:Point=[0,0,0]){
    this.part(new T.BoxGeometry(...size),tile,at,angles);
  }
  rod(tile:number,start:Point,end:Point,r:number,rEnd=r,segments=8){
    const a=vector(start),b=vector(end),axis=b.clone().sub(a);
    const geo=new T.CylinderGeometry(rEnd,r,axis.length(),segments);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    this.part(geo,tile,point(a.lerp(b,.5)));
  }
  finish(name:string){
    if(!this.pieces.length)return;
    const geometry=mergeGeometries(this.pieces)!;
    this.pieces.forEach(p=>p.dispose());this.pieces=[];
    const result=new T.Mesh(geometry,this.material);
    result.name=name;result.castShadow=!this.material.transparent;result.receiveShadow=true;this.group.add(result);
  }
}

// Each station describes width, keel and crown. The nose rises into a split,
// raked windscreen, then the constant-section cabin contracts behind the doors.
const stations=[
  [-5.08,.19,-.38,-.21],[-5.00,.47,-.51,-.12],[-4.85,.74,-.66,-.06],[-4.63,.95,-.78,.07],[-4.46,1.06,-.83,.17],
  [-4.11,1.19,-.91,.38],[-3.15,1.27,-.94,1.30],[-1.70,1.36,-.94,1.46],
  [-1.08,1.38,-.94,1.48],[1.12,1.38,-.94,1.48],[2.24,1.29,-.80,1.42],
  [3.06,1.03,-.43,1.30],[3.85,.68,.02,1.22],[4.36,.49,.37,1.18],
  [6.8,.32,.67,1.28],[8.68,.22,.87,1.40],[9.10,.18,1.00,1.40]
];
const section=[[0,0],[.67,.011],[.91,.055],[.99,.14],[1,.475],[.966,.885],[.78,.982],[0,1]];
function stationPoint(at:number,level:number,side:number):Point{
  const [z,w,low,high]=stations[at],[x,y]=section[level];
  return [side*w*x,low+(high-low)*y,z];
}
function skinNormal(at:number,level:number,side:number):Point{
  const nose=vector(stationPoint(Math.max(0,at-1),level,side)).sub(vector(stationPoint(Math.min(stations.length-1,at+1),level,side)));
  if(level===0||level===7)return point(nose.cross(new T.Vector3(level===0?side:-side,0,0)).normalize());
  const across=vector(stationPoint(at,level+1,side)).sub(vector(stationPoint(at,level-1,side)));
  return point(nose.cross(across).normalize());
}
function inset(q:Patch,u:number,v:number):Point{
  return lerp(lerp(q[0],q[1],u),lerp(q[3],q[2],u),v);
}
function windowPane(shell:Batch,glass:Batch,q:Patch){
  const inner:Patch=[inset(q,.042,.065),inset(q,.958,.065),inset(q,.958,.935),inset(q,.042,.935)];
  for(let j=0;j<4;j++){
    const k=(j+1)%4;shell.quad(rubber,[q[j],q[k],inner[k],inner[j]]);
  }
  glass.quad(glazing,inner);
}
function hull(shell:Batch,glass:Batch,open:boolean){
  for(const side of [-1,1]){
    for(let i=0;i<stations.length-1;i++)for(let j=0;j<section.length-1;j++){
      // Sliding leaves and the short navigator's light fill these two apertures.
      const z=stations[i][0];
      if(z===-1.08&&(j===3||j===4))continue;
      const q:Patch=[stationPoint(i+1,j,side),stationPoint(i,j,side),stationPoint(i,j+1,side),stationPoint(i+1,j+1,side)];
      // The windshield is split down the centre, with one mullion at the cheek.
      if(z===-4.11&&j===6)continue;
      if(z===-4.11&&j===5){q[2]=stationPoint(i,7,side);q[3]=stationPoint(i+1,7,side);}
      const pane=(z===-4.11&&j>=4)||((z===-3.15||z===-1.70)&&j===4);
      if(pane){windowPane(shell,glass,q);continue;}
      const tile=z>=4.36?(j===4?(z===4.36?serial:navy):j<4?navy:ivory)
        :z===-3.15&&j===3?badge:j<4?navy:j===4?stripe:ivory;
      shell.quad(tile,q,side<0,[skinNormal(i+1,j,side),skinNormal(i,j,side),skinNormal(i,j+1,side),skinNormal(i+1,j+1,side)]);
    }
    const aft=open&&side>0?2.23:0;
    const x=side*(open&&side>0?1.44:1.39);
    const wall=(y:number,z:number):Point=>[x-side*.045*Math.max(y,0),y,z+aft];
    const z0=-1.08,z1=1.12;
    shell.quad(lettering,[wall(-.62,z1),wall(-.62,z0),wall(.21,z0),wall(.21,z1)],side<0);
    if(open){
      const lining=(y:number,z:number):Point=>{const v=wall(y,z);v[0]-=side*.052;return v;};
      shell.quad(steel,[lining(-.61,z1),lining(-.61,z0),lining(.20,z0),lining(.20,z1)]);
      for(const z of [-.84,-.28,.28,.84])shell.box(webbing,[x-side*.075,-.20,z+aft],[.05,.52,.43]);
      shell.rod(steel,lining(.13,-.89),lining(.13,-.61),.026);
    }
    // An opaque skin around two windows with clipped corners and raised seals.
    for(const [a,b] of [[z0,.02],[.02,z1]]){
      const border:Patch=[wall(.21,b),wall(.21,a),wall(1.20,a),wall(1.20,b)];
      const corners:Point[]=[[.12,.14],[.85,.14],[.93,.23],[.93,.78],[.84,.88],[.15,.88],[.07,.78],[.07,.23]].map(([u,v])=>inset(border,u,v));
      const outer=corners.map(p=>{const c=inset(border,.5,.5);return lerp(c,p,1.09);});
      const frameCorners=[0,1,1,2,2,3,3,0];
      const center=inset(border,.5,.5);
      for(let j=0;j<8;j++){
        const k=(j+1)%8;
        shell.quad(ivory,[border[frameCorners[j]],border[frameCorners[k]],outer[k],outer[j]]);
        shell.quad(rubber,[outer[j],outer[k],corners[k],corners[j]]);
        glass.quad(glazing,[corners[j],corners[k],center,center]);
      }
    }
    shell.box(steel,[side*1.40,1.23,1.06],[.09,.085,4.55]);
    shell.box(navy,[side*1.375,-.59,1.1],[.075,.06,4.48]);
    for(const z of [z0,z1])shell.rod(steel,wall(-.61,z),wall(1.2,z),.037);
    shell.box(rubber,[x+side*.032,.16,aft-.87],[.052,.09,.25]);
    // The door carriage rides on two rollers above the track.
    for(const z of [-.77,.87]){
      shell.box(navy,[x,1.19,z+aft],[.095,.16,.20]);
      shell.rod(steel,[x-side*.07,1.24,z+aft],[x+side*.035,1.24,z+aft],.052);
    }
    shell.rod(steel,[side*1.33,.08,-1.93],[side*1.34,.09,-2.17],.028);
  }
  for(const i of [0,stations.length-1])for(let j=0;j<section.length-1;j++){
    shell.quad(i===0?navy:steel,[stationPoint(i,j,1),stationPoint(i,j,-1),stationPoint(i,j+1,-1),stationPoint(i,j+1,1)]);
  }
}

// Revolved skins with varying stations, including open annular lips at both ends.
function pod(b:Batch,tile:number,x:number,profile:number[][],segments:number){
  const pos:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let i=0;i<profile.length;i++){
    const [z,y,rx,ry]=profile[i];
    for(let n=0;n<=segments;n++){
      const a=n/segments*2*Math.PI;pos.push(x+rx*Math.cos(a),y+ry*Math.sin(a),z);uv.push(n/segments,i/(profile.length-1));
      const p=i*(segments+1)+n;
      if(i&&n)indices.push(p-segments-2,p-segments-1,p,p-segments-2,p,p-1);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();b.part(geo,tile);
}
function foil(b:Batch,tile:number,lower:Patch,upper:Patch){
  b.quad(tile,lower);b.quad(tile,upper);
  for(let i=0;i<4;i++){const j=(i+1)%4;b.quad(tile,[lower[i],lower[j],upper[j],upper[i]]);}
}
function machinery(b:Batch,far:boolean){
  const n=far?8:20;
  pod(b,ivory,0,[[-1.9,1.30,.27,.09],[-1.23,1.58,.61,.35],[-.42,1.62,.70,.47],[.80,1.53,.64,.39],[2.23,1.38,.38,.16]],n);
  for(const s of [-1,1]){
    const x=s*.79;
    pod(b,ivory,x,[[-1.77,1.60,.39,.31],[-1.69,1.61,.49,.40],[-1.30,1.66,.53,.45],[-.5,1.68,.52,.46],[.83,1.67,.50,.42],[1.68,1.63,.43,.37],[2.07,1.60,.34,.31]],n);
    pod(b,exhaust,x,[[-1.58,1.60,.28,.215],[-1.78,1.60,.35,.27],[-1.77,1.60,.39,.31]],n);
    b.rod(mesh,[x,1.6,-1.57],[x,1.6,-1.55],.30,.30,n);
    pod(b,exhaust,x,[[1.83,1.61,.35,.30],[2.33,1.68,.41,.36],[2.49,1.72,.405,.36],[2.50,1.72,.34,.30],[2.12,1.64,.26,.22]],n);
    b.rod(rubber,[x,1.66,2.13],[x,1.66,2.15],.30,.30,n);
    // Main-gear fairings taper into the load-bearing lower longerons.
    pod(b,navy,s*1.18,[[-2.95,-.50,.06,.035],[-2.42,-.43,.32,.21],[-1.72,-.42,.46,.31],[-1.26,-.45,.41,.29],[-.79,-.53,.20,.14],[-.57,-.55,.02,.025]],n);
    if(!far){
      for(const [z,y,rx,ry] of [[-1.30,1.66,.536,.456],[-.50,1.68,.526,.466],[.83,1.67,.506,.426]])
        pod(b,steel,x,[[z-.012,y,rx,ry],[z+.012,y,rx,ry]],n);
      // A perforated access door conforms to the outboard side of the nacelle.
      for(let i=0;i<4;i++){
        const patch=(a:number,z:number):Point=>[x+s*.52*Math.cos(a),1.67+.441*Math.sin(a),z];
        const a=-.40+i*.22;
        b.quad(mesh,[patch(a,1.1),patch(a,.14),patch(a+.22,.14),patch(a+.22,1.1)]);
      }
      b.rod(steel,[x-.29,1.61,-1.78],[x+.29,1.61,-1.78],.02);
      b.rod(steel,[x,1.36,-1.78],[x,1.86,-1.78],.021);
      // Wipers lie on the two raked windscreens.
      b.rod(rubber,[s*.24,.43,-4.00],[s*.77,.78,-3.55],.016);
      b.rod(steel,[s*.60,.67,-3.70],[s*.96,.90,-3.45],.019);
    }
  }
  if(!far){
    // Under-nose lamp in a recessed bezel and an offset equipment blister.
    b.part(new T.SphereGeometry(1,18,10).scale(.32,.22,.43),navy,[.48,-.65,-4.27]);
    b.rod(rubber,[.48,-.65,-4.57],[.48,-.66,-4.63],.17,.147,20);
    b.rod(glazing,[.48,-.66,-4.63],[.48,-.66,-4.64],.118,.116,20);
    b.rod(steel,[-.80,-.25,-4.67],[-.80,-.21,-5.16],.022,.012);
    b.rod(rubber,[-.43,1.36,2.43],[-.43,1.97,2.62],.038,.014);
    b.rod(rubber,[.20,-.54,2.49],[.20,-.92,2.65],.038,.018);
  }
  // Swept vertical pylon and tapered, dihedral tailplane.
  const fin:Patch=[[0,1.13,8.26],[0,1.15,9.09],[0,2.73,9.85],[0,2.91,9.32]];
  const skin=(s:number):Patch=>fin.map(([x,y,z])=>[x+s*(.20-(y-1.1)*.052),y,z]) as Patch;
  foil(b,ivory,skin(-1),skin(1));
  for(const s of [-1,1]){
    const stab:Patch=[[s*.12,.99,8.11],[s*2.15,1.17,8.41],[s*2.19,1.13,8.91],[s*.12,.93,9.08]];
    foil(b,navy,stab,stab.map(([x,y,z])=>[x,y+.072,z]) as Patch);
  }
}
function wheels(b:Batch,far:boolean){
  for(const [x,z,r] of [[-1.72,-1.87,.405],[1.72,-1.87,.405],[0,5.38,.30]]){
    const side=Math.sign(x),y=-1.36+r;
    const axle:Point=[x,y,z];
    if(side){
      b.rod(steel,[side*1.16,-.24,z+.30],axle,.085,.067);
      b.rod(ivory,[side*1.40,-.46,z-.09],[side*1.62,-.80,z-.03],.105,.09);
      b.rod(steel,[side*1.23,-.46,z+.79],axle,.063,.048);
    }else{
      for(const s of [-1,1]){
        b.rod(steel,[s*.12,.62,4.89],[s*.13,y,z],.068,.05);
        b.rod(navy,[s*.13,.65,5.83],[s*.13,-.62,5.26],.052);
      }
    }
    const ring=new T.TorusGeometry(r*.71,r*.29,far?5:10,far?12:32).rotateY(Math.PI/2);
    b.part(ring,rubber,axle);
    b.rod(steel,[x-r*.22,y,z],[x+r*.22,y,z],r*.54,r*.54,far?10:24);
    if(!far)for(const s of [-1,1]){
      const face=x+s*r*.235;
      b.rod(navy,[face,y,z],[face+s*.023,y,z],r*.24);
      for(let k=0;k<6;k++){
        const angle=k*Math.PI/3,hy=y+Math.cos(angle)*r*.375,hz=z+Math.sin(angle)*r*.375;
        b.rod(rubber,[face,hy,hz],[face+s*.008,hy,hz],r*.063);
      }
    }
  }
}

function cabin(b:Batch){
  b.box(tread,[0,-.66,.29],[2.68,.12,4.22]);
  b.box(tread,[0,-.66,-2.45],[2.21,.12,1.28]);
  // Shoulder panels meet the roof liner outside the bows.
  for(const s of [-1,1])b.quad(webbing,[[s*1.34,1.07,2.53],[s*1.34,1.07,-1.76],[s*1.08,1.15,-1.76],[s*1.08,1.15,2.53]]);
  b.box(webbing,[0,1.18,.395],[2.23,.065,4.31]);
  b.box(webbing,[0,.30,2.59],[2.04,1.82,.095]);
  for(const z of [-1.68,-1.08,1.12,2.19]){
    for(const s of [-1,1]){
      b.rod(steel,[s*1.35,-.61,z],[s*1.32,1.08,z],.046);
      b.rod(steel,[s*1.32,1.08,z],[s*.98,1.14,z],.048);
    }
    b.box(steel,[0,1.125,z],[2.25,.052,.075]);
  }
  for(const z of [-.56,.50,1.76]){
    b.box(steel,[.43,1.131,z],[.26,.03,.20]);
    b.box(ivory,[.43,1.106,z],[.20,.022,.14]);
    for(const x of [-.32,.79]){
      b.part(new T.TorusGeometry(.065,.012,6,14).rotateX(Math.PI/2),steel,[x,-.57,z]);
    }
  }
  for(const x of [-.91,-.42,.42,.91])b.box(steel,[x,-.585,-.02],[.033,.021,4.9]);
  b.box(steel,[1.37,-.60,.01],[.16,.09,2.25]);
  // Recessed side step and three visible ties into the sill.
  b.rod(steel,[1.68,-.84,-1.10],[1.68,-.84,1.10],.042);
  for(const z of [-1.02,0,1.02])b.rod(steel,[1.33,-.60,z],[1.68,-.84,z],.037);
  b.box(caution,[1.42,-.55,-.85],[.13,.035,.38]);
  // Floor base and fork below the mission's pivot at (1.24,-.08,-.09).
  b.box(steel,[1.20,-.56,-.09],[.39,.095,.42]);
  for(const z of [-.24,.06])b.rod(steel,[1.07,-.53,z],[1.24,-.21,-.09],.048);
  b.rod(exhaust,[1.24,-.18,-.09],[1.24,-.12,-.09],.113);
  // Folding canvas troop seats backed by crossed restraint webbing.
  for(const z of [-.60,.08,.76]){
    // Canvas slings have a shallow loaded centre and roll over the front tube.
    for(let i=0;i<6;i++){
      const seat=(u:number,v:number):Point=>[-1.12+u*.56,-.105-.055*Math.sin(u*Math.PI),z+v*.27];
      const back=(u:number,v:number):Point=>[-1.12+.055*Math.sin(u*Math.PI)-u*.04,-.11+.78*u,z+v*.27];
      const lo=i/6,hi=(i+1)/6;
      for(const surface of [seat,back])b.quad(webbing,[surface(lo,-1),surface(lo,1),surface(hi,1),surface(hi,-1)]);
    }
    b.rod(webbing,[-.56,-.112,z-.27],[-.56,-.112,z+.27],.033);
    for(const f of [-.245,.245]){
      b.rod(steel,[-1.15,.66,z+f],[-1.13,-.18,z+f],.022);
      b.rod(steel,[-1.13,-.18,z+f],[-.58,-.18,z+f],.023);
      b.rod(steel,[-1.10,-.57,z+f],[-.60,-.19,z+f],.02);
      b.quad(rubber,[[-1.085,.61,z+f-.024],[-1.085,.61,z+f+.024],[-1.015,-.035,z-f*.22+.024],[-1.015,-.035,z-f*.22-.024]]);
      b.box(steel,[-1.053,.23,z+f*.48],[.018,.05,.072]);
    }
  }
  // Two separate cockpit seats. The open aisle runs from doors to instrument panel.
  for(const x of [-.59,.59]){
    b.box(steel,[x,-.40,-2.34],[.37,.36,.49]);
    const cushion=(at:Point,size:Point,angle=0)=>b.part(new RoundedBoxGeometry(...size,1,.055),webbing,at,[angle,0,0]);
    cushion([x,-.15,-2.40],[.61,.16,.60]);
    cushion([x,.23,-2.11],[.60,.72,.15],-.095);
    cushion([x,.63,-2.05],[.40,.21,.16]);
    for(const s of [-1,1]){
      b.rod(steel,[x+s*.3,-.19,-2.13],[x+s*.29,.59,-2.04],.032);
      b.box(rubber,[x+s*.29,.14,-2.38],[.075,.07,.36]);
    }
  }
  b.box(steel,[0,-.32,-2.81],[.32,.50,1.19]);
  b.box(rubber,[0,.04,-3.52],[2.13,.73,.40],[-.15,0,0]);
  for(const x of [-.54,.54]){
    const panel:Patch=[[x-.47,-.21,-3.26],[x+.47,-.21,-3.26],[x+.47,.37,-3.37],[x-.47,.37,-3.37]];
    b.quad(dials,panel);
    b.rod(steel,[x,-.51,-2.84],[x,.02,-2.80],.026);
    b.rod(rubber,[x,.02,-2.80],[x,.11,-2.75],.038);
  }
  b.box(rubber,[0,.40,-3.49],[2.20,.10,.51],[-.13,0,0]);
}

function blades(b:Batch,radius:number,tailRotor:boolean,far:boolean){
  const n=far?6:12;
  if(tailRotor)b.rod(steel,[-.08,0,0],[.10,0,0],.16,.11,n);
  else b.rod(steel,[0,-.07,0],[0,.11,0],radius*.055,radius*.047,n);
  for(let k=0;k<4;k++){
    const angle=k*Math.PI/2;
    const radial=(r:number,y:number,chord:number):Point=>{
      const a=radius*(r*Math.cos(angle)-chord*Math.sin(angle)),c=radius*(r*Math.sin(angle)+chord*Math.cos(angle));
      return tailRotor?[y*radius,a,c]:[a,y*radius,c];
    };
    const bladeSection=(r:number,y:number,lead:number,trail:number)=>[
      radial(r,y,lead),radial(r,y+.004,(lead+trail)*.5),radial(r,y,trail)
    ];
    const sections=[bladeSection(.13,0,-.014,.012),bladeSection(.23,.005,-.025,.029),
      bladeSection(.84,.012,-.024,.029),bladeSection(.955,.012,-.016,.037),bladeSection(1,.005,.006,.043)];
    for(let i=0;i<sections.length-1;i++){
      const a=sections[i],c=sections[i+1];
      for(let j=0;j<2;j++)b.quad(i===3?ivory:carbon,[a[j],c[j],c[j+1],a[j+1]]);
      if(!far)b.quad(i===3?ivory:rubber,[a[2],c[2],c[0],a[0]]);
    }
    b.rod(steel,radial(.02,0,0),radial(.16,0,0),radius*.018,radius*.009,n);
    if(!far&&!tailRotor){
      b.rod(steel,radial(.084,-.008,0),radial(.084,.016,0),.082,.078);
      b.rod(exhaust,radial(.075,-.018,.03),radial(.15,0,.019),.026);
      b.rod(steel,radial(.065,-.022,-.019),radial(.11,.01,-.011),.024);
    }
  }
}

export function airframe(openDoor=false,distant=false){
  const g=new T.Group();g.name=distant?"DOPA patrol helicopter":"DOPA utility helicopter";
  const loader=new T.TextureLoader();
  const paint=loader.load(skinUrl),finish=loader.load(finishUrl),wake=loader.load(wakeUrl);
  paint.colorSpace=wake.colorSpace=T.SRGBColorSpace;paint.anisotropy=finish.anisotropy=4;
  const alloy=new T.MeshStandardMaterial({map:paint,roughnessMap:finish,metalnessMap:finish,roughness:1,metalness:1,side:T.DoubleSide});
  const glass=new T.MeshStandardMaterial({color:0x799497,map:paint,roughness:.13,metalness:.35,
    envMapIntensity:1.65,transparent:!distant,opacity:distant?1:.59,side:T.DoubleSide,depthWrite:distant});
  glass.forceSinglePass=true;
  const mount=new T.MeshStandardMaterial({color:0x43494a,metalness:.62,roughness:.49});
  const blur=new T.MeshBasicMaterial({map:wake,transparent:true,depthWrite:false,side:T.DoubleSide});
  blur.forceSinglePass=true;
  const b=new Batch(g,alloy),windows=new Batch(g,glass);
  hull(b,windows,openDoor);machinery(b,distant);wheels(b,distant);
  if(!distant)cabin(b);
  b.rod(steel,[0,1.88,-.51],[0,2.63,-.51],.125,.106,14);
  b.rod(exhaust,[0,2.04,-.51],[0,2.22,-.51],.28,.24,14);
  b.rod(steel,[0,2.28,-.51],[0,2.34,-.51],.29,.29,14);
  const rotor=new T.Group(),tail=new T.Group(),cant=new T.Group();
  rotor.name="MainRotor";tail.name="TailRotor";
  rotor.position.set(0,2.64,-.51);cant.position.set(.27,2.28,9.54);cant.rotation.z=.32;
  g.add(rotor,cant);cant.add(tail);
  const bladeFinish=alloy.clone();bladeFinish.transparent=true;bladeFinish.forceSinglePass=true;
  const mainBlades=new Batch(rotor,bladeFinish),tailBlades=new Batch(tail,bladeFinish);
  blades(mainBlades,8.2,false,distant);blades(tailBlades,1.58,true,distant);
  mainBlades.finish("Main rotor blades and grips");tailBlades.finish("Tail rotor blades and grips");
  function disc(parent:T.Group,r:number,isTail:boolean){
    const geo=new T.PlaneGeometry(r*2,r*2);
    if(isTail)geo.rotateY(Math.PI/2);else geo.rotateX(-Math.PI/2);
    const m=new T.Mesh(geo,blur);m.name="Rotor wake";m.visible=false;parent.add(m);return m;
  }
  const mainWake=disc(rotor,8.2,false),tailWake=disc(tail,1.58,true);
  const lamps=[0xff343b,0x468fff].map(color=>new T.MeshBasicMaterial({color,toneMapped:false}));
  const beacons=lamps.map((mat,i)=>{
    const s=i?1:-1;
    b.box(steel,[s*1.46,-.33,-2.15],[.20,.12,.30]);
    const lamp=new T.Mesh(new T.SphereGeometry(.091,8,5).scale(.68,.73,1.3),mat);
    lamp.position.set(s*1.55,-.31,-2.15);g.add(lamp);return lamp;
  });
  b.finish("Airframe and fittings");windows.finish("Cockpit and cabin glazing");
  const crew:CastPerson[]=[];
  if(!distant){
    const pilot=new CastPerson("police-1","passenger",g,12);
    pilot.pose="seat";pilot.root.position.set(-.59,-.53,-2.40);pilot.root.rotation.y=Math.PI;crew.push(pilot);
    if(openDoor){
      const observer=new CastPerson("police-2","passenger",g,17);observer.table=true;
      observer.pose="seat";observer.root.position.set(-.89,-.51,.74);observer.root.rotation.y=Math.PI/2;crew.push(observer);
    }
  }
  const parts=[alloy,glass,mount,blur,bladeFinish,...lamps];
  function rotorBlur(speed:number){
    mainWake.visible=tailWake.visible=speed>.16;blur.opacity=T.MathUtils.smoothstep(speed,.16,.8);
    bladeFinish.opacity=1-blur.opacity*.60;
  }
  // Fit the three-wheel plane to the surveyed surface while the pilot lifts off.
  // Positive pitch raises the nose (-Z). Positive roll raises the starboard wheel.
  function restOnGear(ground:(x:number,z:number)=>number){
    const {x,y,z}=g.position,yaw=g.rotation.y,s=Math.sin(yaw),c=Math.cos(yaw);
    const surface=ground(x,z),weight=1-T.MathUtils.smoothstep(y-surface,1.36,2.0);
    g.rotation.x=g.rotation.z=0;
    if(!weight)return;
    const height=(u:number,v:number)=>ground(x+u*c+v*s,z-u*s+v*c);
    const left=height(-1.72,-1.87),right=height(1.72,-1.87),front=(left+right)/2,back=height(0,5.38);
    const slope=(back-front)/7.25;
    g.rotation.order="YXZ";
    g.rotation.x=-Math.atan(slope)*weight;g.rotation.z=Math.atan((right-left)/3.44)*weight;
    g.position.y+=(front+1.87*slope-surface)*weight;
  }
  function blocksWalker(x:number,z:number,r:number){
    const dx=x-g.position.x,dz=z-g.position.z;
    if(dx*dx+dz*dz>(5.5+r)**2)return false;
    const c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y);
    const along=dx*s+dz*c,across=Math.abs(dx*c-dz*s);
    if(along<stations[0][0]-r||along>3.85+r)return false;
    for(let i=1;i<stations.length;i++){
      const [end,w1]=stations[i];
      if(along>end)continue;
      const [start,w0]=stations[i-1];
      return across<r+w0+(w1-w0)*T.MathUtils.clamp((along-start)/(end-start),0,1);
    }
    return false;
  }
  const stops=openDoor?[-3.8,-1.1,1.7,4.4].flatMap(z=>[-1,1].map(x=>new T.Vector3(x,-1,z))):[];
  const streetStops=stops.map(p=>p.clone());
  function roadUsers(out:Pick<T.Vector3,"x"|"y"|"z">[]){
    for(let i=0;i<stops.length;i++)out.push(streetStops[i].copy(stops[i]).applyMatrix4(g.matrixWorld));
  }
  function dispose(){
    crew.forEach(p=>p.dispose());g.removeFromParent();
    g.traverse(n=>(n as T.Mesh).geometry?.dispose());parts.forEach(m=>m.dispose());
    for(const t of [paint,finish,wake])t.dispose();
  }
  return {g,rotor,tail,beacons,parts,rotorBlur,restOnGear,blocksWalker,roadUsers,dispose};
}
