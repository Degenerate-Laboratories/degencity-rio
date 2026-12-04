// Shot marks in metres from the centre of the compound pad. The doorway is on the open side of the helicopter.
import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {performer} from "../story/performance";
import {exhibit} from "./evidence-art";
import {policePad as pad} from "./police-places";
import type {CampaignContext,ShotAsset} from "./types";

type View=[number,number,number,number,number,number];
const views:Record<string,View>={
  crossing:[-6.08,1.62,.04,-6.6,1.51,-.8],
  cuffs:[-7.55,1.45,1.36,-6.6,1.19,-.93],
  bound:[-5.94,1.09,.05,-6.38,1.02,-.59],
  payday:[-4.54,1.67,.58,-4.35,1.49,-.45],
  payment:[-4.00,1.05,.63,-4.00,.92,-.39],
  cover:[-4.62,1.64,.45,-4.35,1.53,-.45],
  deal:[-4.81,1.61,.33,-4.35,1.49,-.45],
  folder:[1.42,1.62,1.48,1.63,1.50,.55],
  boarding:[4.15,1.28,3.15,2.08,1.19,.45],
  reach:[-5.95,1.48,.58,-6.55,1.19,-.68],
  necklace:[-5.34,1.52,.79,-5.45,1.41,-.04],
  kiss:[-5.05,1.54,1.34,-5.04,1.44,-.04],
  reply:[-6.18,1.60,-.08,-6.6,1.52,-.8],
  dog:[-3.5,1.60,-.2,-4.35,1.5,-1.05],
  van:[-8.75,1.32,-.65,-6.45,.92,-1.72],
  away:[-8.05,.72,1.72,-6.25,.84,-.12],
};
export const onHelipad=(id:string)=>Object.hasOwn(views,id.slice(7));

export function helipadScene(c:CampaignContext){
  const cast=new Map<string,CastPerson>();
  const envelope=exhibit(),folder=exhibit(),chain=exhibit(),gold=0xffc046;
  envelope.box(0xb38351,0,0,0,.31,.17,.022);
  for(let i=0;i<4;i++)envelope.box(i%2?0x87ac88:0xc9d2a1,-.012+i*.007,.078+i*.009,-.005,.25,.07,.005);
  envelope.panel(0,0,.012,.30,.16,(g,w,h)=>{
    g.fillStyle="#d5aa74";g.fillRect(0,0,w,h);g.fillStyle="#573a2f";
    for(const x of [.14,.29]){g.beginPath();g.arc(w*x,h*.46,h*.18,0,7);g.fill();g.fillStyle="#f6d897";g.beginPath();g.arc(w*x,h*.46,h*.074,0,7);g.fill();g.fillStyle="#573a2f";}
    g.font="bold 52px sans-serif";g.fillText("DIA 5",w*.40,h*.67);
  });
  folder.box(0x214e92,0,0,0,.31,.38,.034);folder.box(0xeae3c9,.003,0,.019,.28,.354,.012);
  folder.box(0x336bb4,0,-.005,.029,.31,.38,.012);
  folder.sign(0,.095,.037,.26,.071,"ÍCARO","#f4eed9","#273243");
  const links=new T.MeshStandardMaterial({color:gold,metalness:.78,roughness:.22});
  const cord=new T.CatmullRomCurve3([
    new T.Vector3(0,.016,-.081),new T.Vector3(-.078,.005,-.005),new T.Vector3(-.078,-.041,.065),
    new T.Vector3(0,-.134,.128),new T.Vector3(.078,-.041,.065),new T.Vector3(.078,.005,-.005)
  ],true);
  const loop=new T.Mesh(new T.TubeGeometry(cord,48,.005,7,true),links);
  chain.root.add(loop);chain.box(gold,0,-.154,.13,.039,.049,.01);
  chain.sign(0,-.154,.137,.037,.044,"L.","#e3aa35","#51341c");
  for(const prop of [folder,envelope,chain])c.scene.add(prop.root);
  const pendant=new T.Vector3();
  const silver=new T.MeshStandardMaterial({color:0xb6bbc0,metalness:.82,roughness:.24});
  const ring=new T.TorusGeometry(.047,.010,10,24);
  const axis=new T.Vector3(),normal=new T.Vector3(0,0,1),inside=new T.Vector3(),outside=new T.Vector3();
  const cuffs=["leftHand","rightHand"].map(hand=>{
    const mesh=new T.Mesh(ring,silver);mesh.visible=false;c.scene.add(mesh);return {hand,mesh};
  });
  const cuffEye=new T.Vector3(),cuffTarget=new T.Vector3();
  const linkShape=new T.TorusGeometry(.015,.004,8,16);
  const wristLinks=Array.from({length:6},()=>{
    const mesh=new T.Mesh(linkShape,silver);mesh.visible=false;c.scene.add(mesh);return mesh;
  });
  const leadMaterial=new T.MeshStandardMaterial({color:0x9a693d,roughness:.88});
  const leadShape=new T.CylinderGeometry(.012,.012,1,8),leash=new T.Mesh(leadShape,leadMaterial);
  const collar=new T.Vector3(),handAt=new T.Vector3(),up=new T.Vector3(0,1,0);
  leash.visible=false;c.scene.add(leash);
  let cuffed=false,reaching=false;
  let lookingAtChain=false,level=0,speaking:CastPerson|undefined,partner:CastPerson|undefined;
  function put(id:string,x:number,z:number,yaw:number,gesture="idle",skin=id){
    let p=cast.get(id);
    if(!p){
      p=new CastPerson(skin,"finale",c.scene,3);p.face=p.forced=true;cast.set(id,p);
      const person=p;
      const perform=performer(p,()=>person===speaking?partner:speaking,a=>a.vrm?.expressionManager?.setValue("aa",person===speaking?level:0),
        ()=>id==="luana"&&lookingAtChain?pendant:undefined);
      p.perform=(actor,dt)=>{
        if(id==="leo"&&cuffed)actor.cuffed(reaching);
        perform(actor,dt);
      };
    }
    p.root.visible=true;p.root.position.set(pad.x+x,c.ground(pad.x,pad.z),pad.z+z);p.root.rotation.y=yaw;p.gesture=gesture;
    return p;
  }
  function shot(name:string,cut:boolean,mouth:number,seconds:number,dog:ShotAsset|undefined,farofa?:T.Object3D){
    level=mouth;lookingAtChain=name==="necklace"&&seconds<1.65;
    if(cut){
      for(const p of cast.values())p.root.visible=false;
      const officersTogether=name==="cuffs"||name==="crossing"||name==="away"||name==="van";
      cuffed=name!=="crossing"&&name!=="cuffs";reaching=name==="reach";
      const leo=put("leo",-6.6,-.8,.77,name==="reach"?"talk":"idle");
      leo.mood=name==="crossing"?{surprised:.55}:name==="reach"||name==="reply"?{sad:.7}:{sad:.32};
      const ferraz=put("ferraz",-4.35,-.45,-.73);
      const pair=["kiss","reply","dog","away","van"].includes(name);
      const lu=put("luana",pair?-5.42:-5.45,-.04,pair?1.18:.04);
      lu.mood=name==="necklace"?{sad:.38}:pair?{happy:.25}:undefined;
      const tome=put("tome",pair?-4.74:name==="payment"||name==="payday"?-3.64:-3.5,pair?-.12:-.46,pair?-1.04:-.85);
      if(pair){ferraz.root.visible=name==="dog"||name==="away"||name==="van";if(ferraz.root.visible){ferraz.root.position.z-=.6;ferraz.root.rotation.y=.58;}}
      const chief=put("chief-tactical",officersTogether?-5.72:1.63,officersTogether?-2.04:.55,-.69);
      chief.root.visible=!["reach","necklace","kiss","reply","dog","away","van"].includes(name);
      put("police-1",-6.08,-1.18,.50);
      if(officersTogether){
        put("police-2",-7.19,-1.08,.9);
        put("third",-6.57,-1.91,.35,"idle","police-2");
      }
      speaking=({crossing:leo,payday:ferraz,cover:ferraz,deal:ferraz,folder:chief,reach:leo,necklace:lu,reply:leo,dog:ferraz} as Record<string,CastPerson>)[name];
      partner=speaking===leo?lu:speaking===lu?leo:speaking===ferraz&&name==="payday"?tome:leo;
      if(speaking&&name!=="reach")speaking.gesture=name==="necklace"?"idle":"talk";
      folder.root.visible=chief.root.visible;
      envelope.root.visible=["payment","payday","cover","deal"].includes(name);
      const [x,y,z,tx,ty,tz]=views[name],base=c.ground(pad.x,pad.z);
      cuffEye.set(pad.x+x,base+y,pad.z+z);cuffTarget.set(pad.x+tx,base+ty,pad.z+tz);
      c.shot(cuffEye,cuffTarget,Infinity,()=>{
        const people=[...cast.values()].filter(p=>p.root.visible);
        const pet=dog?.()??"ready";
        if(people.some(p=>p.failedLoads)||pet==="failed")return "failed";
        return people.every(p=>p.actor?.root.visible)&&pet==="ready"?"ready":"loading";
      },true);
    }
    if(name==="van"&&farofa){
      const distance=Math.min(2.95,seconds*1.33),y=c.ground(pad.x,pad.z);
      farofa.position.set(pad.x-6.53,y,pad.z+.43-distance);farofa.rotation.y=Math.PI;
      for(const [id,x,z] of [["police-1",-7.04,-.17],["leo",-5.94,1.04],["police-2",-5.40,1.28]] as const){
        const person=cast.get(id)!;person.gesture=undefined;person.pose="walk";
        person.root.position.set(pad.x+x,y,pad.z+z-distance);person.root.rotation.y=Math.PI;
      }
      const wrist=cast.get("police-1")?.actor?.bone("leftHand");leash.visible=!!wrist;
      if(wrist){
        wrist.getWorldPosition(handAt);collar.copy(farofa.position);collar.y+=.54;collar.z-=.25;
        leash.position.copy(handAt).lerp(collar,.5);leash.scale.y=handAt.distanceTo(collar);
        leash.quaternion.setFromUnitVectors(up,collar.sub(handAt).normalize());
      }
    }else leash.visible=false;
    function hand(prop:ReturnType<typeof exhibit>,id:string,bone:string,dy:number){
      const p=cast.get(id),joint=p?.actor?.bone(bone);
      if(joint&&prop.root.visible){joint.getWorldPosition(prop.root.position);prop.root.position.y+=dy;}
    }
    for(const {hand,mesh} of cuffs){
      const joint=cast.get("leo")?.actor?.bone(hand);mesh.visible=cuffed&&!!joint;
      if(mesh.visible&&joint){
        joint.getWorldPosition(mesh.position);
        const elbow=cast.get("leo")?.actor?.bone(hand==="leftHand"?"leftLowerArm":"rightLowerArm");
        if(elbow){
          elbow.getWorldPosition(axis).sub(mesh.position).normalize();
          mesh.position.addScaledVector(axis,.044);mesh.quaternion.setFromUnitVectors(normal,axis);
        }
      }
    }
    const [left,right]=cuffs;
    // Join the tops of the two bracelets. The slack hangs between the wrists.
    inside.copy(left.mesh.position);outside.copy(right.mesh.position);inside.y+=.047;outside.y+=.047;
    wristLinks.forEach((m,i)=>{
      m.visible=left.mesh.visible&&right.mesh.visible;
      if(m.visible){
        const t=(i+.5)/wristLinks.length;
        m.position.copy(inside).lerp(outside,t);m.position.y-=.014*Math.sin(t*Math.PI);
        m.lookAt(outside);m.rotateY(Math.PI/2);m.rotateX(i%2?1.2:.2);
        m.scale.x=Math.max(.65,inside.distanceTo(outside)/(.028*wristLinks.length));
      }
    });
    if(name==="bound"&&left.mesh.visible&&right.mesh.visible){
      cuffTarget.copy(left.mesh.position).lerp(right.mesh.position,.5);
      cuffEye.copy(cuffTarget);cuffEye.x-=.20;cuffEye.y+=.48;cuffEye.z+=.36;
    }
    hand(folder,"chief-tactical","leftHand",-.13);
    hand(envelope,"ferraz","leftHand",.01);
    if(envelope.root.visible){envelope.root.position.z+=.075;envelope.root.rotation.z=-.14;}
    if(name==="payment")envelope.root.position.set(pad.x-4.01,c.ground(pad.x,pad.z)+.92,pad.z-.33);
    const lu=cast.get("luana");
    if(lu){
      const neck=lu.actor?.bone("neck");
      if(neck)neck.getWorldPosition(chain.root.position);
      else chain.root.position.copy(lu.root.position).y+=1.37;
      chain.root.rotation.y=lu.root.rotation.y;
      chain.root.localToWorld(pendant.set(0,-.154,.14));
    }
  }
  return {shot,dispose(){leash.removeFromParent();leadShape.dispose();leadMaterial.dispose();for(const {mesh} of cuffs)mesh.removeFromParent();for(const link of wristLinks)link.removeFromParent();linkShape.dispose();ring.dispose();silver.dispose();for(const p of cast.values())p.dispose();for(const prop of [folder,envelope,chain])prop.dispose();loop.geometry.dispose();links.dispose();}};
}
