import {BoxGeometry,BufferGeometry,CanvasTexture,CatmullRomCurve3,Color,DoubleSide,Float32BufferAttribute,
  Mesh,MeshBasicMaterial,MeshStandardMaterial,PlaneGeometry,SphereGeometry,SRGBColorSpace,TubeGeometry,Vector3} from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {CastPerson} from "../client/cast-person";
import {dressWound,reach} from "./gang-wounds";
import {VenueKit,type Point} from "../world/venue-kit";
import {frameMark} from "./gang-places";
import {hospital} from "./ridge-warning";
import type {CampaignContext} from "./types";

const frame={...hospital,yaw:Math.PI-hospital.yaw};
// Rua Gustavo Sampaio, on the hospital side of the graded carriageway.
export const clinicExit={x:640,z:5403.2,name:hospital.name,yaw:-1.97};

export function clinicSign(c:CampaignContext){
  const k=new VenueKit(),x=642.2,z=5405.9,y=c.ground(x,z);
  k.box(0xdbe6e1,0,1.4,.06,3.5,2.8,.17,"paint");
  k.box(0x486362,0,1.05,.16,1.48,2.1,.07,"glass");
  k.box(0xdbe6e1,0,1.05,.215,.035,2.1,.06,"metal");
  k.box(0x174448,0,2.54,.45,3.55,.24,.84,"paint");
  k.label("HOSPITAL DO LEME",0,2.42,.885,3.26,.37,"#174448","#f1f8f5",true);
  const sign=k.finish({x,y,z,yaw:Math.PI+.4});
  c.scene.add(sign.group);
  return sign;
}

const browPad=new BoxGeometry(.063,.023,.009);
const browTape=new MeshStandardMaterial({color:0xe4ded0,roughness:1});

/** Small gauze dressing after the batismo, following the head in either camera. */
export function dressClinicBrow(person:CastPerson){
  const before=person.perform;
  let rig:CastPerson["actor"];
  person.perform=(actor,dt)=>{
    before?.(actor,dt);
    if(rig===actor)return;
    rig=actor;
    const head=actor.bone("head");
    if(!head)return;
    const pad=new Mesh(browPad,browTape);
    pad.position.set(.041,.111,.091);pad.rotation.z=-.25;
    actor.root.localToWorld(pad.position);
    const base=head.getWorldPosition(new Vector3());
    pad.position.add(base).sub(actor.root.getWorldPosition(new Vector3()));
    pad.quaternion.premultiply(actor.root.getWorldQuaternion(pad.quaternion.clone()));
    head.attach(pad);
  };
}

const steel=0xbac9cb,green=0x236a68,white=0xe5eae1;

function roomMap(w:number,h:number,draw:(g:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;draw(canvas.getContext("2d")!);
  const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;map.anisotropy=4;
  return map;
}

function contact(g:CanvasRenderingContext2D,x:number,z:number,w:number,d:number,a:number){
  g.save();g.translate(x,z);g.scale(w/2,d/2);
  const fade=g.createRadialGradient(0,0,.23,0,0,1);
  fade.addColorStop(0,"rgba(21,37,46,"+a+")");fade.addColorStop(1,"rgba(21,37,46,0)");
  g.fillStyle=fade;g.fillRect(-1,-1,2,2);g.restore();
}

/** The floor is a single sheet. Bake the shade where the wheels, feet and curtain meet it. */
function ward(k:VenueKit){
  const floor=roomMap(512,640,g=>{
    g.fillStyle="#a0b4ac";g.fillRect(0,0,512,640);
    for(let i=0;i<8;i++)for(let j=0;j<10;j++){
      g.fillStyle=(i+j)%2?"#c5d2c8":"#c8d4cd";g.fillRect(i*64,j*64,63,63);
    }
    for(const [angle,edge] of [[0,320],[Math.PI/2,256],[Math.PI,320],[-Math.PI/2,256]]){
      g.save();g.translate(256,320);g.rotate(angle);
      const skirting=g.createLinearGradient(0,edge-45,0,edge-5);
      skirting.addColorStop(0,"rgba(10,40,45,0)");skirting.addColorStop(1,"rgba(10,40,45,.52)");
      g.fillStyle=skirting;g.fillRect(-320,edge-45,640,45);g.restore();
    }
    g.translate(256,320);g.scale(128,128);
    contact(g,0,-.65,1.97,3.9,.64);contact(g,1.1,-1.92,1.28,1.48,.59);
    contact(g,-1.08,-.5,.96,4.8,.33);contact(g,.79,-.48,.81,1,.28);
    for(const x of [-.33,.33])for(const z of [-1.48,.18])contact(g,x,z,.4,.44,.67);
    for(const x of [.876,1.324])for(const z of [-2.103,-1.737])contact(g,x,z,.16,.16,.56);
    for(const z of [-.64,-.32])contact(g,.8,z,.48,.21,.7);
  });
  k.custom(new PlaneGeometry(4,5).rotateX(-Math.PI/2),new MeshStandardMaterial({map:floor,roughness:.52}));
  k.box(white,0,2.6,0,4.08,.12,5.08);
  // Eggshell above the wipe-clean sea-green dado, with a bumper rail at trolley height.
  for(const s of [-1,1]){
    k.box(0xeeeade,2*s,1.3,0,.1,2.6,5);
    k.box(0xeeeade,0,1.3,2.5*s,4,2.6,.1);
    for(const [y,h,depth,color] of [[.54,1.08,.014,0x8bbeb5],[.06,.12,.025,green],[.85,.106,.06,0x4a827e],
      [.901,.009,.066,0xd6ddce],[1.076,.025,.024,white],[2.5,.085,.064,white]]){
      k.box(color,(1.95-depth/2)*s,y,0,depth,h,4.9);
      k.box(color,0,y,(2.45-depth/2)*s,3.9,h,depth);
    }
  }
  // The wash from the wall lamp stays on the plaster, independent of city lights.
  const plaster=roomMap(512,192,g=>{
    const glow=g.createRadialGradient(235,80,18,235,80,274);
    glow.addColorStop(0,"#fff9de");glow.addColorStop(.37,"#e6e1ce");glow.addColorStop(1,"#a5b0a7");
    g.fillStyle=glow;g.fillRect(0,0,512,192);
    g.shadowBlur=8;g.shadowOffsetY=3;g.shadowColor="rgba(51,49,41,.67)";
    for(const [x,y,w,h] of [[151,66,172,12],[317,108,171,24],[163,145,186,18]])g.fillRect(x,y,w,h);
  });
  k.custom(new PlaneGeometry(3.9,1.43),new MeshStandardMaterial({map:plaster,roughness:.92,emissive:0xffedd8,
    emissiveMap:plaster,emissiveIntensity:.17}),0,1.796,-2.444);
  // Frosted, louvred window in the gap between two drawn-back curtains.
  k.box(green,-1.924,1.68,-.39,.052,1.25,2.36);
  const glass=roomMap(8,128,g=>{
    const sky=g.createLinearGradient(0,0,0,128);
    sky.addColorStop(0,"#94cbe6");sky.addColorStop(.59,"#fdf9e9");sky.addColorStop(1,"#afc8b1");
    g.fillStyle=sky;g.fillRect(0,0,8,128);
  });
  k.custom(new PlaneGeometry(2.24,1.14).rotateY(Math.PI/2),new MeshBasicMaterial({map:glass}),-1.893,1.68,-.39);
  for(const z of [-1.52,-.39,.74])k.box(white,-1.873,1.68,z,.053,1.16,.046);
  for(let i=0;i<6;i++)k.part("box","mineral",white,-1.82,2.23-i*.076,-.39,.116,.012,2.32,0,0,-.26);
  k.box(white,-1.825,1.066,-.39,.25,.05,2.45);
  k.box(white,0,1.33,-2.382,1.48,.21,.135,"paint");
  k.box(green,0,1.397,-2.309,1.45,.018,.018,"paint");
  for(const [i,color] of [0x257b65,0xe0af47,0x627f99].entries()){
    const x=-.08+i*.18;
    k.part("column","metal",steel,x,1.3,-2.303,.108,.045,.108,Math.PI/2);
    k.part("column","metal",color,x,1.3,-2.275,.084,.018,.084,Math.PI/2);
    k.part("column","metal",0x1f4044,x,1.3,-2.263,.037,.014,.037,Math.PI/2);
  }
  k.box(0x5e7776,-.14,1.98,-2.356,1.43,.123,.19,"paint");
  k.box(0xfffbeb,-.14,1.974,-2.253,1.36,.077,.025,"light");
  k.box(white,1.153,1.652,-2.405,1.415,.29,.084,"paint");
  k.label("HOSPITAL DO LEME",1.153,1.652,-2.359,1.354,.229,"#166060","#f8f7e9",true);
  k.box(white,1.37,2.52,-.16,.74,.045,.52,"light");
}

/** Pleats hang from the runners and broaden toward the stitched lower edge. */
function curtains(k:VenueKit){
  const x=-1.08;
  k.box(steel,x,2.46,-.5,.058,.056,3.85,"metal");
  for(const z of [-2.32,-.5,1.31])k.box(steel,x,2.512,z,.084,.066,.12,"metal");
  const panels:BufferGeometry[]=[];
  for(const [start,folds] of [[-2.26,10],[.235,6]]){
    const panel=new PlaneGeometry(1,1,folds*6,10);
    const pos=panel.attributes.position,colors:number[]=[],color=new Color();
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)+.5,v=.5-pos.getY(i),a=u*folds*2*Math.PI;
      const z=start+u*folds*.145+.024*v*Math.cos(a*.5)+Math.sign(start)*.046*Math.sin(Math.PI*v);
      pos.setXYZ(i,x+(.043+v*.029)*Math.cos(a)+.023*v*Math.sin(z*4+v*3),2.324-v*2.135+.014*v*Math.sin(a),z);
      color.setHex(0x72b6b7).multiplyScalar((.77+.22*Math.cos(a))*(1-.38*v*v));
      colors.push(color.r,color.g,color.b);
    }
    panel.setAttribute("color",new Float32BufferAttribute(colors,3));panel.computeVertexNormals();panels.push(panel);
    for(let i=0;i<=folds;i++)k.beam(steel,[x,2.44,start+i*.145],[x+.045,2.3,start+i*.145],.009);
  }
  const stripe=roomMap(8,256,g=>{
    g.fillStyle="#ffffff";g.fillRect(0,0,8,256);
    g.fillStyle="#aac5c8";for(const [y,h] of [[0,7],[25,2],[30,1],[217,1],[221,4],[250,6]])g.fillRect(0,y,8,h);
  });
  k.custom(mergeGeometries(panels),new MeshStandardMaterial({vertexColors:true,map:stripe,roughness:1,side:DoubleSide}));
  panels.forEach(p=>p.dispose());
}

function bedside(k:VenueKit){
  const x=1.10,z=-1.92;
  for(const a of [-.224,.224])for(const b of [-.183,.183])k.beam(steel,[x+a,0,z+b],[x+a,.145,z+b],.024);
  k.box(0x658682,x,.454,z,.585,.683,.52,"paint");
  for(const [y,h,color] of [[.38,.438,0xb7d2c9],[.698,.163,white]]){
    k.box(color,x,y,z+.27,.548,h,.031,"paint");
    k.box(steel,x,y+h/2-.065,z+.307,.194,.024,.046,"metal");
  }
  k.part("rounded","paint",white,x,.827,z,.64,.068,.575);
  // Lidded water carafe, its cup and the observation chart.
  k.beam(0x4c9396,[x+.127,.86,z],[x+.127,1.081,z],.078,"paint");
  k.box(0x4c9396,x+.239,.98,z,.023,.124,.027,"paint");
  for(const y of [.927,1.03])k.box(0x4c9396,x+.217,y,z,.066,.022,.027,"paint");
  k.beam(white,[x+.127,1.081,z],[x+.127,1.11,z],.084,"paint");
  k.beam(white,[x+.127,1.11,z],[x+.127,1.134,z],.023,"paint");
  k.beam(white,[x+.067,.862,z+.159],[x+.067,.956,z+.159],.042,"paint");
  k.beam(0x426361,[x+.067,.956,z+.159],[x+.067,.958,z+.159],.034,"paint");
  k.box(0xad7549,x-.132,.873,z+.02,.222,.02,.309,"paint");
  k.box(0xfff9e8,x-.132,.886,z+.02,.202,.007,.276);
  for(let i=0;i<5;i++)k.box(0x7a958e,x-.132,.89,z-.05+i*.029,.163,.003,.005);
  k.box(steel,x-.132,.895,z-.114,.09,.012,.04,"metal");
}

function bed(k:VenueKit){
  // The captured sit has its thigh centres at 56 cm. Put the sheet just under
  // them, with the patient side open and a fixed rail on the far side.
  const pipes:BufferGeometry[]=[];
  function bend(points:Point[],radius=.017){
    pipes.push(new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p))),points.length*4,radius,7));
  }
  for(const x of [-.33,.33]){
    for(const z of [-1.48,.18]){
      k.part("column","metal",0x364345,x,.064,z,.128,.058,.128,0,0,Math.PI/2);
      k.part("column","metal",steel,x,.064,z,.068,.067,.068,0,0,Math.PI/2);
      k.beam(steel,[x,.09,z],[x,.327,z],.032);
    }
    k.beam(steel,[x,.172,-1.48],[x,.172,.18],.025);
  }
  k.box(0x456c70,0,.324,-.65,.952,.072,2.07,"paint");
  for(const [z,y] of [[-1.704,.927],[.404,.692]]){
    bend([[-.43,.315,z],[-.43,y-.075,z],[-.403,y-.022,z],[-.35,y,z],[.35,y,z],[.403,y-.022,z],[.43,y-.075,z],[.43,.315,z]]);
    k.part("rounded","paint",0x90b8b5,0,(y+.297)/2,z,.849,y-.421,.04);
    k.box(green,0,y-.119,z,.809,.031,.046,"paint");
  }
  bend([[-.495,.311,-1.32],[-.495,.723,-1.32],[-.495,.79,-1.299],[-.495,.82,-1.23],[-.495,.82,.132],[-.495,.79,.209],[-.495,.723,.231],[-.495,.311,.231]]);
  k.box(steel,-.479,.317,-.54,.06,.056,1.621,"metal");
  for(const z of [-.935,-.548,-.16])k.beam(steel,[-.495,.31,z],[-.495,.817,z],.014);
  // The IV pole clamps to the chassis. Its line hangs on the hook after discharge.
  const x=.51,z=-1.35;
  k.box(green,x-.025,.317,z,.128,.105,.115,"paint");
  k.beam(steel,[x,.32,z],[x,1.975,z],.014);
  k.beam(green,[x,1.123,z],[x,1.206,z],.023,"paint");
  bend([[x-.145,1.911,z],[x-.139,1.96,z],[x-.096,1.976,z],[x+.168,1.976,z],[x+.204,1.959,z],[x+.21,1.912,z]],.008);
  k.beam(steel,[x-.145,1.92,z],[x-.145,1.867,z],.009);
  k.part("rounded","mineral",0xc0e1df,x-.145,1.766,z,.138,.234,.064);
  k.box(white,x-.145,1.773,z+.033,.119,.111,.008);
  for(const y of [1.747,1.766,1.798])k.box(green,x-.145,y,z+.038,.096,.007,.005);
  k.beam(white,[x-.145,1.648,z],[x-.145,1.583,z],.015,"paint");
  bend([[x-.145,1.59,z],[x-.122,1.1,z],[x-.067,.929,z],[x+.02,.874,z],[x+.132,.9,z],[x+.152,.983,z],[x+.018,1.17,z]],.0045);
  k.custom(mergeGeometries(pipes),new MeshStandardMaterial({color:steel,metalness:.61,roughness:.36}));
  pipes.forEach(p=>p.dispose());
}

function linen(k:VenueKit){
  // Project contact marks for the sitter, pillow and blanket onto the sheet.
  const sheet=roomMap(128,256,g=>{
    g.fillStyle="#e5eae1";g.fillRect(0,0,128,256);
    contact(g,64,36,128,87,.44);contact(g,115,149,93,72,.43);contact(g,117,149,62,53,.66);
    g.shadowColor="rgba(42,62,69,.42)";g.shadowBlur=12;g.fillStyle="#9eafac";g.fillRect(0,197,128,58);
  });
  const mattress=new RoundedBoxGeometry(.954,.135,2.06,2,.049);
  const {position,uv}=mattress.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/.954+.5,.5-position.getZ(i)/2.06);
  k.custom(mattress,new MeshStandardMaterial({map:sheet,roughness:.91}),0,.416,-.65);
  const pillow=new SphereGeometry(1,24,12),pos=pillow.attributes.position;
  const puff=(x:number)=>Math.sign(x)*Math.pow(Math.abs(x),.53);
  for(let i=0;i<pos.count;i++){
    const x=puff(pos.getX(i)),y=pos.getY(i),z=puff(pos.getZ(i));
    const pleat=.016*Math.cos(x*17+z*3)*z*z;
    pos.setXYZ(i,x*.384,.011*x+.11*y+pleat,z*.248);
  }
  pillow.computeVertexNormals();
  k.custom(pillow,new MeshStandardMaterial({color:0xf7f7eb,roughness:.98}),0,.569,-1.384).rotation.set(.13,-.095,0);
  const cover=new PlaneGeometry(1.36,.51,34,16).rotateX(-Math.PI/2),p=cover.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getZ(i),edge=Math.max(0,Math.abs(a)-.445);
    const turn=Math.min(1,edge/.063)*Math.PI/2;
    const fold=.011*Math.sin(a*24+b*4)+.008*Math.cos(b*38+a*9);
    const hem=.024*Math.exp(-((b+.213)**2)/.001);
    const wrap=a+Math.sign(a)*(.051*Math.sin(turn)-edge+.09*Math.max(0,edge-.063));
    p.setXYZ(i,wrap,.51+fold+hem-.041*(1-Math.cos(turn))-Math.max(0,edge-.063),b+.079+.012*Math.cos(a*13));
  }
  cover.computeVertexNormals();
  const hem=roomMap(64,128,g=>{
    g.fillStyle="#518a9c";g.fillRect(0,0,64,128);
    g.fillStyle="#ecf1db";for(const [y,h] of [[6,2],[11,4],[19,1],[110,3],[116,2]])g.fillRect(0,y,64,h);
    g.fillStyle="rgba(20,58,70,.12)";for(let x=0;x<64;x+=3)g.fillRect(x,0,1,128);
  });
  k.custom(cover,new MeshStandardMaterial({map:hem,roughness:1,side:DoubleSide}));
}

/** A brief bedside view. Control returns at the signed clinic exit. */
export function clinicWake(c:CampaignContext){
  const k=new VenueKit(),y=c.ground(hospital.x,hospital.z)+36;
  ward(k);curtains(k);bedside(k);bed(k);linen(k);
  const room=k.finish({...frame,y});
  c.scene.add(room.group);
  const leo=new CastPerson("leo","campaign",room.group,403);
  leo.root.position.set(.39,.01,-.48);leo.root.rotation.y=Math.PI/2;
  leo.forced=true;leo.pose="seat";leo.gesture="hospital";
  const hands=[new Vector3(.15,.8,.26),new Vector3(-.15,.8,.26)];
  let dressed:CastPerson["actor"];
  leo.perform=actor=>{
    // Keep the warm bounce local to this performance. Adding a light for 2.6 s
    // recompiles the city's materials on WebGL when the room opens and closes.
    if(actor!==dressed){
      dressed=actor;
      actor.root.traverse(node=>{
        if(!(node instanceof Mesh)||!(node.material instanceof MeshStandardMaterial)||!node.material.map)return;
        const before=node.material,lit=before.clone();
        lit.emissive.setHex(0xffe2c7);lit.emissiveMap=lit.map;lit.emissiveIntensity=.23;
        node.material=lit;actor.onDispose(()=>{node.material=before;lit.dispose();});
      });
    }
    reach(actor,"left",leo.root.localToWorld(hands[0].clone()));
    reach(actor,"right",leo.root.localToWorld(hands[1].clone()));
  };
  dressClinicBrow(leo);
  dressWound(leo,"shoulder",()=>!!c.state.flags.gangShoulder);
  c.shot?.({...frameMark(frame,1.66,.85,""),y:y+1.45},{...frameMark(frame,.3,-.63,""),y:y+1.15},2.6,undefined,true);
  return {dispose(){leo.dispose();room.dispose();}};
}
