import * as T from "three";
import {loadStreetActor} from "../../src/client/street-actor";
import {entranceSet,holdingSet,hospitalSet} from "./sets";

type Actor=Awaited<ReturnType<typeof loadStreetActor>>;
type Mark=[number,number,number];
const cue=(a:number,b:number,t:number)=>T.MathUtils.smoothstep(t,a,b);
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const width=1280,height=720;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(width,height,false);
renderer.setClearColor(0x0a1218);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,width/height,.027,35);
const entrance=entranceSet(),holding=holdingSet(),hospital=hospitalSet();
scene.add(entrance,holding.group,hospital);
const signal=new AbortController().signal;
const [leo,big,rider,tome]=await Promise.all([
  loadStreetActor("leo",signal,true),loadStreetActor("coruja-big",signal),
  loadStreetActor("coruja-rider",signal),loadStreetActor("tome",signal,true),
]);
const cast=[leo,big,rider,tome];
for(const actor of cast)scene.add(actor.root);

const bandage=new T.Group();
const gauze=new T.MeshStandardMaterial({color:0xffffff,roughness:1,vertexColors:true});
const cloth=new T.Color(0xe2ddcd),edge=new T.Color(0xb6b4a4),red=new T.Color(0x9d4640);
for(let i=0;i<10;i++){
  const geo=new T.TorusGeometry(.041,.006,9,44).rotateY(Math.PI/2);
  const ink=[];
  for(let j=0;j<geo.attributes.position.count;j++){
    const {position}=geo.attributes;
    const y=position.getY(j),z=position.getZ(j);
    const angle=Math.max(z*.93+y*.44,-y*.96+z*.28,-z*.96+y*.20);
    const patch=Math.max(0,1-Math.abs(i-5)/2.6)*T.MathUtils.smoothstep(angle,.019,.043);
    const color=(i===0||i===9?edge:cloth).clone().lerp(red,patch*.91);
    ink.push(color.r,color.g,color.b);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(ink,3));
  const wrap=new T.Mesh(geo,gauze);
  wrap.position.x=-.017+i*.010;
  wrap.scale.set(1,.79,1.07);wrap.rotation.y=.08;
  bandage.add(wrap);
}
scene.add(bandage);

const previousBones=new Map<T.Object3D,T.Quaternion>();
const remember=(bone:T.Object3D)=>{if(!previousBones.has(bone))previousBones.set(bone,bone.quaternion.clone());};
function pose(actor:Actor,clip:string,t:number,x:number,y:number,z:number,yaw=0,tilt=0){
  actor.root.visible=true;
  actor.root.position.set(x,y,z);actor.root.rotation.set(tilt,yaw,0,"YXZ");
  actor.poseAt(clip,t);actor.root.updateWorldMatrix(true,true);
}
function joint(actor:Actor,name:string){return actor.bone(name)!.getWorldPosition(new T.Vector3());}
function head(actor:Actor,pitch:number,yaw:number,roll=0){
  const bone=actor.bone("head")!;remember(bone);bone.rotateX(pitch);bone.rotateY(yaw);bone.rotateZ(roll);
}
function aimBone(bone:T.Object3D,end:T.Object3D,target:T.Vector3){
  remember(bone);
  const origin=bone.getWorldPosition(new T.Vector3());
  const axis=end.getWorldPosition(new T.Vector3()).sub(origin).normalize();
  const world=bone.getWorldQuaternion(new T.Quaternion());
  const rotation=new T.Quaternion().setFromUnitVectors(axis,target.clone().sub(origin).normalize());
  bone.quaternion.copy(rotation.multiply(world).premultiply(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert()));
  bone.updateWorldMatrix(false,true);
}
function limb(upper:T.Object3D,lower:T.Object3D,end:T.Object3D,target:T.Vector3,pole:T.Vector3){
  const origin=upper.getWorldPosition(new T.Vector3()),elbow=lower.getWorldPosition(new T.Vector3());
  const a=origin.distanceTo(elbow),b=elbow.distanceTo(end.getWorldPosition(new T.Vector3()));
  const axis=target.clone().sub(origin);
  const d=T.MathUtils.clamp(axis.length(),Math.abs(a-b)+.004,a+b-.006);
  axis.normalize();
  const along=(a*a-b*b+d*d)/(2*d),lift=Math.sqrt(Math.max(0,a*a-along*along));
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const want=origin.clone().addScaledVector(axis,along).addScaledVector(pole,lift);
  aimBone(upper,lower,want);
  aimBone(lower,end,origin.addScaledVector(axis,d));
}
function reach(actor:Actor,side:"left"|"right",target:T.Vector3,pole:T.Vector3){
  limb(actor.bone(side+"UpperArm")!,actor.bone(side+"LowerArm")!,actor.bone(side+"Hand")!,target,pole);
}
function stepTo(actor:Actor,side:"left"|"right",target:T.Vector3,pole:T.Vector3){
  limb(actor.bone(side+"UpperLeg")!,actor.bone(side+"LowerLeg")!,actor.bone(side+"Foot")!,target,pole);
}
function lowerBody(actor:Actor,drop:number){
  const left=joint(actor,"leftFoot"),right=joint(actor,"rightFoot");
  actor.root.position.y-=drop;
  actor.root.updateWorldMatrix(true,true);
  stepTo(actor,"left",left,v(.08,0,1));stepTo(actor,"right",right,v(-.08,0,1));
}
function expression(actor:Actor,t:number,mouth=0,angry=0,pain=0){
  const face=actor.vrm?.expressionManager;
  if(!face)return;
  const blink=Math.max(0,1-Math.abs(t%4.17-3.72)/.095);
  for(const [name,value] of Object.entries({aa:mouth,oh:mouth*.38,blink,angry,sad:pain})){
    if(face.getExpression(name))face.setValue(name,value);
  }
  face.update();
}
function cameraAt(from:Mark,aim:Mark,fov:number,roll=0){
  camera.fov=fov;camera.updateProjectionMatrix();
  camera.position.fromArray(from);camera.lookAt(...aim);camera.rotateZ(roll);
}
type VoiceRun={at:number;levels:number[]};
const mouth=(window as Window & {ridgeMouth?:Record<string,VoiceRun[]>}).ridgeMouth??{};
function speech(id:string,time:number){
  for(const run of mouth[id]??[]){
    const frame=(time-run.at)*30,i=Math.floor(frame);
    if(i>=0&&i<run.levels.length)return T.MathUtils.lerp(run.levels[i],run.levels[i+1]??0,frame-i);
  }
  return 0;
}
const fadePlane=new T.Scene(),fadeCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
fadeCamera.position.z=1;
const fadeMaterial=new T.MeshBasicMaterial({color:0,transparent:true,depthTest:false,depthWrite:false});
fadePlane.add(new T.Mesh(new T.PlaneGeometry(2,2),fadeMaterial));

function render(t:number){
  for(const [bone,q] of previousBones)bone.quaternion.copy(q);
  previousBones.clear();
  for(const actor of cast)actor.root.visible=false;
  entrance.visible=t<4.75;holding.group.visible=t>=4.75&&t<19.25;hospital.visible=t>=19.25;
  bandage.visible=hospital.visible;
  let fade=0;
  if(t<1.22){
    pose(leo,"idle",t,0,0,1.14,Math.PI);
    pose(big,t>.39?"hookR":"walk",t>.39?t-.39:.15+t*.52,-.34,0,2.27-t*.85,Math.PI);
    pose(rider,"walk",.72+t*.6,.53,0,2.67-t,Math.PI);
    head(leo,-.02,.11*cue(.38,.72,t));
    cameraAt([.90,1.50,3.18-.34*t],[0,1.48,1.04],42,.035);
    fade=Math.max(1-cue(0,.16,t),cue(.68,.83,t));
  }else if(t<4.75){
    const p=T.MathUtils.clamp((t-1.22)/3.53,0,1),z=1.31-4.22*p,step=(t-1.22)*1.36;
    pose(big,"walk",1.9-step,-.34,-.13,z+.03,.07,-.08);
    pose(rider,"walk",2.26-step,.37,-.12,z-.07,-.11,-.09);
    lowerBody(big,.24);lowerBody(rider,.19);
    pose(leo,"idle",t*.14,0,.29,z+.76,0,-1.15);
    const hips=joint(leo,"hips");
    leo.root.position.add(v(0,.229+.013*Math.sin(step*5),z+.76).sub(hips));
    leo.root.updateWorldMatrix(true,true);
    stepTo(leo,"left",v(.14,.09,z+1.52),v(.2,1,0));
    stepTo(leo,"right",v(-.17,.079,z+1.48),v(-.3,1,0));
    reach(leo,"right",v(-.36,.795,z+.18),v(-.8,-1,.5));
    reach(leo,"left",v(.30,.765,z+.19),v(.8,-1,.5));
    reach(big,"right",joint(leo,"rightHand"),v(.2,.3,-1));
    reach(rider,"left",joint(leo,"leftHand"),v(-.2,.3,-1));
    big.fist(true);rider.fist(true);
    cameraAt([1.12+.16*p,.78+.14*p,3.76-2.13*p],[0,.91,z+.16],45);
    fade=Math.max(1-cue(1.22,1.49,t),cue(4.43,4.73,t));
  }else if(t<19.25){
    pose(leo,"chair",0,-.21,0,-.96);
    pose(tome,"idle",t*.53,.89,0,-.61,-.56);
    const pain=cue(12.12,12.25,t)*(1-cue(12.6,12.94,t))+cue(13.62,13.73,t)*(1-cue(14.14,14.87,t));
    head(leo,.24-.34*pain,.12+.22*pain,-.11);
    head(tome,.1,-.12+.13*cue(7,10,t));
    reach(leo,"right",v(-.38,.663+.07*pain,-.66-.07*pain),v(-.6,-1,.2));
    reach(leo,"left",v(-.022,.664+.045*pain,-.66-.04*pain),v(.7,-1,.26));
    expression(leo,t,speech("leo",t),.08,.5+.45*pain);
    expression(tome,t,speech("tome",t),.28);
    holding.hammer.position.set(.077,.822,.170);
    holding.hammer.rotation.set(Math.PI/2,0,-.72);
    if(t>=10.55&&t<12.12){
      const lower=cue(10.56,11.23,t),lift=cue(11.25,12.12,t);
      pose(tome,"idle",t*.53,.59,-.065*lower,-.27,-.63,-.2*lower);
      const rest=joint(tome,"rightHand");
      holding.hammer.position.add(v(-.045*lift,.33*lift,-.04*lift));
      holding.hammer.rotation.set(Math.PI/2-lift*.94,0,-.72+lift*.55);
      const grip=v(0,.075,0).applyQuaternion(holding.hammer.quaternion).add(holding.hammer.position);
      reach(tome,"right",rest.lerp(grip,lower),v(.7,.1,-1));
      if(t>=11.23){
        const handle=v(0,.075,0).applyQuaternion(holding.hammer.quaternion);
        const inHand=joint(tome,"rightHand").sub(handle);
        holding.hammer.position.lerp(inHand,cue(11.23,11.34,t));
      }
    }
    holding.hammer.visible=t<12.12;
    if(t<6.15){
      cameraAt([1.81,1.69,2.09-.26*cue(4.75,6.15,t)],[-.05,1.16,-.76],40);
      fade=1-cue(4.75,5.12,t);
    }else if(t<10.55){
      const p=cue(6.15,10.55,t);
      cameraAt([.10-.12*p,1.54+.025*p,.98-.25*p],[.76,1.49,-.69],31);
    }else if(t<12.12){
      const p=cue(11.18,12.11,t);
      cameraAt([-.71,1.17+.14*p,.78-.09*p],[.105,.884+.19*p,.187],38);
    }else if(t<15.05){
      const p=cue(12.12,15.05,t);
      const face=joint(leo,"head");
      cameraAt([-.91-.05*p,1.45-.008*p,.24], [face.x+.024,face.y+.024,face.z+.14],28);
    }else{
      cameraAt([.13,1.51,.86-.16*cue(15.05,18.95,t)],[.77,1.48,-.68],33);
      fade=cue(18.74,19.20,t);
    }
  }else{
    const p=cue(19.6,21.32,t);
    pose(leo,"hospital",0,-.25,0,.51,.14);
    const speaks=cue(21.2,22.15,t)*(1-cue(23.36,24.20,t));
    head(leo,.39+.11*p-.28*speaks,-.15-.07*p,.03);
    const wrist=joint(leo,"rightHand");
    reach(leo,"right",wrist.add(v(.036*p,.043*p,-.026*p)),v(-.52,-1,-.16));
    const hand=joint(leo,"rightHand"),middle=leo.bone("rightMiddleProximal");
    const axis=middle?middle.getWorldPosition(new T.Vector3()).sub(hand).normalize():v(.4,0,1).normalize();
    const normal=v(0,1,0).addScaledVector(axis,-axis.y).normalize(),side=normal.clone().cross(axis);
    bandage.position.copy(hand);
    bandage.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,side,normal));
    expression(leo,t,speech("leo",t)*.84,0,.19);
    if(t<21.1){
      cameraAt([.39,1.38+.08*p,1.72-.11*p],[hand.x,hand.y+.02,hand.z],28);
    }else{
      cameraAt([.46,1.45,2.56-.16*cue(21.1,24.75,t)],[-.17,1.07,.43],41);
    }
    fade=Math.max(1-cue(19.25,19.69,t),cue(24.25,24.79,t));
  }
  renderer.autoClear=true;renderer.render(scene,camera);
  if(fade>.001){
    renderer.autoClear=false;fadeMaterial.opacity=fade;renderer.render(fadePlane,fadeCamera);
  }
}

Object.assign(window,{ridgeFrame(time:number){
  render(time);
  return renderer.domElement.toDataURL("image/jpeg",.94).split(",")[1];
},ridgePose(){
  return Object.fromEntries(cast.filter(a=>a.root.visible).map(a=>[a.id,
    Object.fromEntries(["hips","chest","head","leftHand","rightHand","leftFoot","rightFoot"].map(name=>[name,joint(a,name).toArray()]))]));
}});
render(5.7);
