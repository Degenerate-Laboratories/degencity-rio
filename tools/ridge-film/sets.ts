import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

const size=512;
type Finish="plaster"|"concrete"|"wood"|"tile"|"cloth";
function surface(finish:Finish,paint:string){
  let seed=97213;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d")!;
  ctx.fillStyle=paint;
  ctx.fillRect(0,0,size,size);
  const base=ctx.getImageData(0,0,size,size);
  const dry=finish==="plaster"||finish==="concrete";
  const strength=dry?30:finish==="wood"?18:finish==="cloth"?15:5;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=(y*size+x)*4;
    const cloud=Math.sin(x*.076+Math.sin(y*.043)*3.6)*Math.cos(y*.057+x*.018);
    const grain=finish==="wood"?Math.sin(y*.68+Math.sin(x*.025)*1.6+Math.sin(y*.04)*3.9):
      finish==="cloth"?((x%4===0||y%4===0)?.85:-.48):cloud*.24;
    const value=(random()-.5)*strength+grain*strength*.75;
    for(let i=0;i<3;i++)base.data[a+i]+=value;
  }
  ctx.putImageData(base,0,0);
  if(dry){
    for(let i=0;i<320;i++){
      const x=random()*size,y=random()*size,r=2+random()**2*36;
      const stain=ctx.createRadialGradient(x,y,0,x,y,r);
      stain.addColorStop(0,i%2?"#493d2924":"#e7d4af28");
      stain.addColorStop(1,"#28190d00");ctx.fillStyle=stain;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<11;i++){
      let x=random()*size,y=random()*size;
      ctx.beginPath();ctx.moveTo(x,y);ctx.strokeStyle=i%2?"#261b1a32":"#e1d4ae27";
      ctx.lineWidth=.5+random()*.8;
      for(let j=1;j<6;j++){x+=(random()-.45)*17;y+=random()*20;ctx.lineTo(x,y);}
      ctx.stroke();
    }
  }
  if(finish==="tile"){
    ctx.fillStyle="#65675d";ctx.fillRect(0,0,size,5);ctx.fillRect(0,0,5,size);
    ctx.fillStyle="#deddd077";ctx.fillRect(5,5,size-5,3);ctx.fillRect(5,5,3,size-5);
    ctx.fillStyle="#77847d55";ctx.fillRect(0,size-4,size,4);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=8;
  return map;
}
const standard=(color:number,roughness=.8,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
function textured(finish:Finish,paint:string,roughness=.85){
  return new T.MeshStandardMaterial({map:surface(finish,paint),roughness});
}
function mesh(group:T.Object3D,geo:T.BufferGeometry,material:T.Material,x:number,y:number,z:number){
  const piece=new T.Mesh(geo,material);
  piece.position.set(x,y,z);piece.castShadow=piece.receiveShadow=true;group.add(piece);
  return piece;
}
function box(group:T.Object3D,material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0){
  return mesh(group,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),material,x,y,z);
}
function tube(group:T.Object3D,material:T.Material,from:T.Vector3,to:T.Vector3,r:number){
  const end=to.clone().sub(from),mid=from.clone().lerp(to,.5);
  const piece=mesh(group,new T.CylinderGeometry(r,r,end.length(),12),material,mid.x,mid.y,mid.z);
  piece.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.normalize());
  return piece;
}
function panel(group:T.Object3D,material:T.MeshStandardMaterial,x:number,y:number,z:number,w:number,h:number,repeatX:number,repeatY:number){
  const geo=new T.PlaneGeometry(w,h);
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*repeatX,uv.getY(i)*repeatY);
  return mesh(group,geo,material,x,y,z);
}
function floor(group:T.Object3D,material:T.MeshStandardMaterial,w:number,d:number,repeat:number){
  const p=panel(group,material,0,0,0,w,d,w/repeat,d/repeat);
  p.rotation.x=-Math.PI/2;p.castShadow=false;
}
function lettering(group:T.Object3D,lines:string[],x:number,y:number,z:number,w:number,h:number,bg:string,ink:string){
  const paper=document.createElement("canvas");
  paper.width=768;paper.height=Math.round(paper.width*h/w);
  const ctx=paper.getContext("2d")!;
  ctx.fillStyle=bg;ctx.fillRect(0,0,paper.width,paper.height);
  ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.strokeRect(9,9,paper.width-18,paper.height-18);
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=ink;
  lines.forEach((line,i)=>{
    ctx.font=(i?"500 ":"bold ")+Math.min(paper.height/(lines.length+1),paper.width/Math.max(13,line.length)*1.2)+"px Arial";
    ctx.fillText(line,paper.width/2,paper.height*(i+1)/(lines.length+1),paper.width-32);
  });
  const map=new T.CanvasTexture(paper);map.colorSpace=T.SRGBColorSpace;
  return panel(group,new T.MeshStandardMaterial({map,roughness:.64}),x,y,z,w,h,1,1);
}
function light(group:T.Object3D,color:number,intensity:number,at:number[],aim:number[],angle=.66,shadow=false){
  const spot=new T.SpotLight(color,intensity,13,angle,.58,2);
  spot.position.fromArray(at);spot.target.position.fromArray(aim);spot.castShadow=shadow;
  spot.shadow.mapSize.set(2048,2048);spot.shadow.bias=-.00035;spot.shadow.normalBias=.018;
  group.add(spot,spot.target);return spot;
}
function point(group:T.Object3D,color:number,intensity:number,x:number,y:number,z:number){
  const lamp=new T.PointLight(color,intensity,12,2);
  lamp.position.set(x,y,z);group.add(lamp);
}
function ambient(group:T.Object3D,sky:number,ground:number,intensity:number){
  group.add(new T.HemisphereLight(sky,ground,intensity));
}

function barGate(group:T.Object3D,iron:T.Material,x:number,z:number,w:number,yaw=0){
  const gate=new T.Group();gate.position.set(x,0,z);gate.rotation.y=yaw;group.add(gate);
  for(let left=-w/2;left<=w/2+.001;left+=w/18)box(gate,iron,left,1.36,0,.042,2.66,.064,.006);
  for(const y of [.1,1.18,2.57])box(gate,iron,0,y,0,w,.086,.09,.008);
  return gate;
}

export function entranceSet(){
  const group=new T.Group(),stone=textured("plaster","#898570"),asphalt=textured("concrete","#514f4e");
  const iron=standard(0x344046,.64,.45),dark=standard(0x33382c),brass=standard(0xb89b5f,.36,.48);
  floor(group,asphalt,22,22,3.7);
  for(const x of [-4.6,4.6]){
    box(group,stone,x,1.63,-1.86,6.68,3.26,.46);
    box(group,dark,x,3.28,-1.86,6.68,.13,.59,.015);
    box(group,dark,x,.12,-1.85,6.67,.24,.48);
  }
  box(group,stone,0,2.97,-1.84,3.2,.62,.47);
  lettering(group,["ALTO DA CORUJA"],0,2.96,-1.594,2.75,.39,"#34382f","#ead8ac");
  barGate(group,iron,-1.29,-1.64,1.42,-1.44);barGate(group,iron,1.29,-1.64,1.42,1.44);
  box(group,brass,1.47,1.21,-1.6,.15,.24,.067,.02);
  const rear=textured("plaster","#6d7162");
  for(const x of [-2.65,2.65]){
    const wall=panel(group,rear,x,1.62,-4.65,6,3.24,2.2,1.2);wall.rotation.y=x<0?Math.PI/2:-Math.PI/2;
  }
  box(group,stone,0,1.65,-7.65,6,3.3,.35);
  box(group,dark,0,1.05,-7.43,1.3,2.10,.13);
  for(const x of [-1.58,1.58]){
    box(group,iron,x,2.55,-1.52,.27,.29,.16,.012);
    box(group,new T.MeshBasicMaterial({color:0xffce80}),x,2.51,-1.43,.19,.13,.026,.01);
    light(group,0xffbf75,100,[x,2.67,-1.48],[x*.65,.25,1],.98,x>0);
  }
  ambient(group,0x94b4d9,0x4f3a27,1.4);
  light(group,0xadc7ff,110,[-2,4,3],[0,.6,0],.80);
  light(group,0xf5c986,150,[.8,2.7,-5],[0,1,-1],.75,true);
  point(group,0xf4b568,20,0,2.3,-6.8);
  return group;
}

export function holdingSet(){
  const group=new T.Group();
  const wall=textured("plaster","#77796b"),concrete=textured("concrete","#58564e");
  const block=standard(0x585e4d),wood=textured("wood","#775038",.78),legs=standard(0x343930,.88);
  const steel=standard(0x55595a,.48,.62),rust=standard(0x76523d,.9,.12),lamp=standard(0x393b2c,.63,.35);
  const w=5.6,d=5.4,h=2.9;
  floor(group,concrete,w,d,1.6);
  panel(group,wall,0,h/2,-d/2,w,h,2.2,1.06);
  for(const x of [-w/2,w/2]){
    const side=panel(group,wall,x,h/2,0,d,h,2.2,1.06);
    side.rotation.y=x<0?Math.PI/2:-Math.PI/2;
  }
  box(group,wall,0,h+.06,0,w,.12,d);
  box(group,block,0,.16,-d/2+.035,w,.32,.07);
  for(const x of [-w/2+.035,w/2-.035])box(group,block,x,.16,0,.07,.32,d);
  // Low painted dado, electrical conduit and a damp patch below the old vent.
  const wash=textured("plaster","#5a675d",.96);
  panel(group,wash,0,.58,-d/2+.002,w,1.16,2.8,.75);
  for(const x of [-w/2+.003,w/2-.003]){
    const side=panel(group,wash,x,.58,0,d,1.16,2.5,.75);
    side.rotation.y=x<0?Math.PI/2:-Math.PI/2;
  }
  tube(group,rust,new T.Vector3(-2.42,.28,-2.62),new T.Vector3(-2.42,2.73,-2.62),.023);
  tube(group,rust,new T.Vector3(-2.42,2.71,-2.62),new T.Vector3(-.06,2.71,-2.62),.023);
  tube(group,rust,new T.Vector3(-.06,2.71,-2.62),new T.Vector3(-.06,2.71,.1),.023);
  box(group,legs,-2.42,1.98,-2.59,.16,.2,.115,.014);
  const canvas=document.createElement("canvas");canvas.width=192;canvas.height=384;
  const ctx=canvas.getContext("2d")!,fade=ctx.createLinearGradient(0,0,0,384);
  fade.addColorStop(0,"#303e35b0");fade.addColorStop(.72,"#433b3150");fade.addColorStop(1,"#131e1900");
  for(let i=0;i<28;i++){ctx.fillStyle=fade;ctx.fillRect(i*6,0,3+(i*97%13),152+(i*67%225));}
  const drip=new T.CanvasTexture(canvas);drip.colorSpace=T.SRGBColorSpace;
  const damp=mesh(group,new T.PlaneGeometry(1.36,1.7),new T.MeshBasicMaterial({map:drip,transparent:true,depthWrite:false}),1.48,1.28,-2.695);
  damp.castShadow=false;
  box(group,legs,1.52,2.18,-2.655,1.03,.48,.11,.014);
  for(let i=0;i<6;i++){
    box(group,steel,1.52,1.99+i*.075,-2.579,.95,.037,.074,.007).rotation.x=.34;
  }
  box(group,legs,-1.77,1.08,-2.59,1.1,2.16,.15,.016);
  box(group,standard(0x464840),-1.76,1.05,-2.49,.91,2.02,.07,.023);
  box(group,steel,-1.42,1.02,-2.425,.125,.066,.076,.013);
  const fixture=mesh(group,new T.CylinderGeometry(.084,.28,.16,28),lamp,-.06,2.58,.1);
  fixture.castShadow=false;
  tube(group,lamp,new T.Vector3(-.06,2.66,.1),new T.Vector3(-.06,2.88,.1),.017);
  const lens=mesh(group,new T.SphereGeometry(1,24,12),new T.MeshBasicMaterial({color:0xffdfad}),-.06,2.50,.1);
  lens.scale.set(.208,.044,.208);lens.castShadow=false;
  light(group,0xffd3a0,58,[-.06,2.46,.10],[-.10,.74,-.16],1.05,true);
  light(group,0xc1d5e8,42,[2.30,2.32,-1.94],[-.72,1.1,.64],.6);
  point(group,0xe3b492,13,-1.55,1.47,1.66);
  ambient(group,0xadbcc9,0x746452,.86);

  // Separate planks, exposed bolts and worn corners read in the table insert.
  for(let i=0;i<4;i++)box(group,wood,-.35,.765,-.06+i*.177,1.56,.065,.175,.008);
  for(const x of [-1.028,.328])for(const z of [-.036,.447]){
    box(group,legs,x,.371,z,.077,.736,.074,.009);
    mesh(group,new T.CylinderGeometry(.013,.013,.008,8),steel,x,.80,z);
  }
  for(const z of [-.035,.457])box(group,wood,-.35,.692,z,1.50,.093,.058,.003);
  for(const x of [-.46,.04])for(const z of [-1.20,-.79])box(group,legs,x,.23,z,.044,.46,.044,.005);
  box(group,wood,-.21,.455,-1.00,.53,.067,.48,.024);
  for(const x of [-.46,.04])box(group,legs,x,.73,-1.20,.043,.99,.043,.005);
  for(const y of [.83,1.02])box(group,wood,-.21,y,-1.203,.51,.13,.04,.01);

  const hammer=new T.Group();group.add(hammer);
  const handleMat=textured("wood","#8e6038",.55);
  mesh(hammer,new T.CylinderGeometry(.016,.023,.285,24),handleMat,0,.144,0).scale.z=.76;
  const head=standard(0x747875,.46,.68);
  box(hammer,head,0,.29,0,.102,.043,.046,.009);
  mesh(hammer,new T.CylinderGeometry(.022,.023,.024,28),head,-.056,.29,0).rotation.z=Math.PI/2;
  const peen=box(hammer,head,.054,.286,0,.049,.025,.038,.008);peen.rotation.z=-.24;
  box(hammer,rust,.007,.312,0,.025,.004,.018,.001);
  for(let i=0;i<12;i++)box(hammer,standard(0x575b55,.72,.45),-.058+i*.008,.311,.018-i*.002,.027,.001,.001).rotation.y=.42;
  return {group,hammer};
}

export function hospitalSet(){
  const group=new T.Group();
  const wall=textured("cloth","#c2cbc5"),tile=textured("tile","#d5d9cb",.39),floorTile=textured("tile","#a3b5af",.42);
  const metal=standard(0xa5b1a7,.44,.25),frame=standard(0x537671,.64,.15),blue=standard(0x2b696c);
  const linen=textured("cloth","#cfdeda"),sheet=textured("cloth","#769798");
  floor(group,floorTile,7.2,6.2,.42);
  panel(group,wall,0,1.96,-2.68,7.2,2,2.7,.9);
  panel(group,tile,0,.57,-2.675,7.2,1.14,18,3);
  box(group,frame,0,1.15,-2.655,7.2,.062,.042,.008);
  const side=panel(group,wall,-3.52,1.46,0,5.4,2.92,2,.98);side.rotation.y=Math.PI/2;
  box(group,frame,1.83,1.04,-2.59,1.18,2.11,.115,.012);
  for(const x of [1.23,2.43])box(group,metal,x,1.062,-2.52,.074,2.12,.10,.012);
  box(group,metal,1.83,2.10,-2.52,1.28,.087,.1,.012);
  box(group,standard(0x92b6b4,.22,.09),1.82,1.53,-2.522,.72,.61,.04,.028);
  box(group,metal,1.38,1.03,-2.455,.22,.045,.089,.012);
  lettering(group,["HOSPITAL DO LEME","OBSERVAÇÃO"],-.38,1.83,-2.638,1.66,.43,"#234e50","#e4efea");
  const window=standard(0x99b8bb,.29,.06);
  box(group,frame,-2.31,1.95,-2.61,1.35,.89,.11,.012);
  box(group,window,-2.31,1.95,-2.544,1.22,.76,.04,.006);
  for(const y of [1.65,1.73,1.81,1.89,1.97,2.05,2.13,2.21,2.29])
    box(group,linen,-2.31,y,-2.513,1.19,.034,.04,.004).rotation.x=.35;
  box(group,linen,-.2,2.89,-.56,1.3,.068,.24,.015);
  box(group,new T.MeshBasicMaterial({color:0xeaf8ff}),-.2,2.847,-.56,1.21,.015,.178,.006);
  ambient(group,0xe0f2ff,0x859b91,1.25);
  light(group,0xe5f8ff,70,[-.35,2.82,-.5],[-.32,.85,-.43],1.1,true);
  light(group,0xffeedb,36,[-2.7,2.3,1],[-.18,1,-.33],1.12);
  point(group,0xcbe7ff,17,1.5,1.8,.45);
  // Observation cot with a raised back, welded frame, a mattress seam and a folded cover.
  for(const x of [-.83,.26])for(const z of [-1.78,.31]){
    tube(group,metal,new T.Vector3(x,.07,z),new T.Vector3(x,.43,z),.025);
    mesh(group,new T.CylinderGeometry(.072,.072,.035,18),frame,x,.076,z).rotation.z=Math.PI/2;
  }
  for(const x of [-.83,.26]){
    tube(group,metal,new T.Vector3(x,.21,-1.78),new T.Vector3(x,.21,.32),.018);
    tube(group,metal,new T.Vector3(x,.39,-1.55),new T.Vector3(x,.39,.46),.022);
  }
  box(group,sheet,-.28,.42,-.47,1.12,.10,2.14,.042);
  box(group,linen,-.28,.518,-.48,1.08,.14,2.10,.062);
  box(group,sheet,-.28,.605,-.38,1.04,.046,1.33,.026);
  box(group,sheet,-.80,.538,-.35,.065,.137,1.28,.024);
  box(group,linen,-.28,.66,-1.26,.63,.16,.43,.071).rotation.x=.2;
  box(group,blue,-.83,.59,-1.46,.028,.36,.57,.013).rotation.x=.30;
  // Wheels, pole and bedside monitor form silhouettes in the medium shot.
  box(group,frame,.78,.36,-1.14,.70,.7,.59,.026);
  box(group,metal,.78,.72,-1.14,.73,.059,.61,.018);
  box(group,blue,.78,.99,-1.23,.54,.37,.28,.034);
  box(group,standard(0x1f3738,.47),.78,1,-1.079,.45,.27,.023,.021);
  const waveform=new T.Line(new T.BufferGeometry().setFromPoints(
    [[.612,1],[.69,1],[.72,1.05],[.75,.957],[.78,1.091],[.82,1],[.94,1]].map(([x,y])=>new T.Vector3(x,y,-1.062))),
    new T.LineBasicMaterial({color:0x84dec5}));
  group.add(waveform);
  tube(group,metal,new T.Vector3(-1.3,.08,-1.23),new T.Vector3(-1.3,2.15,-1.23),.016);
  const bag=box(group,standard(0xa0bdbc,.31),-1.3,1.92,-1.22,.129,.215,.053,.022);
  bag.rotation.z=.07;
  return group;
}
