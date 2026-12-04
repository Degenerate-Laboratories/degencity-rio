// The rival films use the playable pool deck, upper house, boteco terrace and Santa Marta home.
import * as T from "three/webgpu";
import {casa,casaProps} from "../client/casa";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {performer} from "../story/performance";
import {VenueKit} from "../world/venue-kit";
import {contactShadow} from "../world/traffic-art";
import {region} from "../world/regional";
import {poolLanding} from "../world/coruja-site";
import {inHouse} from "./clues";
import {mark} from "./coruja-set";
import {suiteLevel} from "./coruja-house";
import {waitForDog} from "./fetch";
import {installStudyFurniture} from "./ending-backdrops";
import {dressForScene} from "./police-wardrobe";
import type {CampaignContext,Place,ShotAsset} from "./types";

const aurelio="aurelio",valmir="crew-motoboy";
type Actor=NonNullable<CastPerson["actor"]>;
type Helpers=typeof import("./ending-stage");
const smooth=T.MathUtils.smoothstep;

// Aim the elbow, then the wrist at the shoulder without stretching either bone.
function touchShoulder(actor:Actor,other:Actor){
  const target=other.bone("leftUpperArm"),arm=actor.bone("rightUpperArm"),elbow=actor.bone("rightLowerArm"),hand=actor.bone("rightHand");
  if(!target||!arm||!elbow||!hand)return;
  const at=(node:T.Object3D)=>node.getWorldPosition(new T.Vector3());
  const start=at(arm),end=at(target);end.y+=.055;
  const axis=end.clone().sub(start),d=Math.max(.001,axis.length());axis.divideScalar(d);
  const first=start.distanceTo(at(elbow)),second=at(elbow).distanceTo(at(hand));
  const along=T.MathUtils.clamp((first*first+d*d-second*second)/(2*d),-first,first);
  const bend=new T.Vector3(0,-1,0);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  const joint=start.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,first*first-along*along)));
  function point(bone:T.Object3D,child:T.Object3D,goal:T.Vector3){
    const pos=at(bone),from=at(child).sub(pos).normalize(),to=goal.clone().sub(pos).normalize();
    const q=new T.Quaternion().setFromUnitVectors(from,to).multiply(bone.getWorldQuaternion(new T.Quaternion()));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
  }
  point(arm,elbow,joint);point(elbow,hand,end);
}

export function rivalEpilogue(c:CampaignContext,openBar:()=>void,bar:Place){
  const cast=new Map<string,CastPerson>(),standby=new Map<string,CastPerson>();
  const weapons=new Set<T.Object3D>();
  const deck=region.corujaGrade+.19+poolLanding+.075;
  let setting="",location="",angle="",origin:Place=bar,y=0,yaw=0,time=0,who="",opening=0;
  let group:T.Group|undefined,props:ReturnType<VenueKit["finish"]>|undefined;
  let ready:ShotAsset|undefined,releaseBed:(()=>void)|undefined,hound:Awaited<ReturnType<Helpers["dogActor"]>>|undefined;
  let mirrorBacking:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>|undefined,mirrorRoom:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>|undefined;
  let fill:T.PointLight|undefined,houseDog:T.Object3D|undefined,houseVisible=true;
  const local=(x:number,h:number,z:number)=>({x:origin.x+x*Math.cos(yaw)+z*Math.sin(yaw),y:y+h,z:origin.z-x*Math.sin(yaw)+z*Math.cos(yaw)});
  function actor(id:string,x:number,z:number,face:number,gesture="idle",role=id){
    let person=standby.get(role);
    if(person?.id!==id){person?.dispose();person=undefined;}
    person??=new CastPerson(id,"finale",c.scene);standby.delete(role);cast.set(role,person);person.root.visible=true;
    const p=local(x,0,z);person.root.position.set(p.x,p.y,p.z);person.root.rotation.y=face+yaw;
    person.face=person.forced=true;person.gesture=gesture;person.mood=undefined;
    person.perform=performer(person,()=>cast.get(who===role||!who?(role==="Léo"?"Luana":"Léo"):who),
      a=>a.vrm?.expressionManager?.setValue("aa",who===role?opening:0));
    return person;
  }
  function seat(p:CastPerson,x:number,z:number,height:number,table=false){
    const face=p.perform!,hip=new T.Vector3(),target=local(x,height,z);
    p.perform=(a,dt)=>{
      a.seat(table||"armchair");const joint=a.bone("hips");
      if(joint){joint.getWorldPosition(hip);a.root.position.add(hip.set(target.x-hip.x,target.y-hip.y,target.z-hip.z));a.root.updateWorldMatrix(true,true);}
      face(a,dt);
    };
  }
  function armed(p:CastPerson,lower=false){
    const face=p.perform!;let fitted:Actor|undefined,gun:T.Object3D;
    p.perform=(a,dt)=>{
      if(fitted!==a){
        fitted=a;gun=createWeaponArt("sidearm");weapons.add(gun);
        if(lower){const hand=a.bone("rightHand");hand?.add(gun);}
        else a.hold(gun);
      }
      if(lower){
        p.gesture=time<1.1?"rifleAim":"idle";
        const hand=a.bone("rightHand");
        if(hand)gun.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion()).invert()).multiply(
          new T.Quaternion().setFromEuler(new T.Euler(time<1.1?0:-1.32,p.root.rotation.y+Math.PI,0,"YXZ")));
      }
      face(a,dt);
    };
  }
  function strike(){
    for(const p of [...cast.values(),...standby.values()])p.dispose();cast.clear();standby.clear();
    hound?.dispose();hound=undefined;releaseBed?.();releaseBed=undefined;
    group?.removeFromParent();group=undefined;props?.group.removeFromParent();props?.dispose();props=undefined;
    for(const mesh of [mirrorBacking,mirrorRoom]){mesh?.geometry.dispose();mesh?.material.dispose();}
    mirrorBacking=mirrorRoom=undefined;
    fill?.removeFromParent();fill?.dispose();fill=undefined;ready=undefined;
    if(houseDog){houseDog.visible=houseVisible;houseDog=undefined;}
  }
  function place(at:Place,floor:number,rotation=0){
    if(group)return;
    origin=at;y=floor;yaw=rotation;c.travel(at);
    group=new T.Group();group.position.set(at.x,floor,at.z);group.rotation.y=yaw;c.scene.add(group);
  }
  function light(x:number,h:number,z:number,intensity:number){
    if(fill)return;
    fill=new T.PointLight(0xffdfa9,intensity,8,2);fill.position.set(x,h,z);group!.add(fill);
  }
  function dog(withBed:boolean){
    const parent=group!;
    ready=waitForDog(async()=>{
      const helpers=await import("./ending-stage");
      const gone=()=>group!==parent;
      if(gone())return false;
      if(withBed){
        const bed=new T.Group();parent.add(bed);
        try{await helpers.prepareDogBed(bed,gone);}catch(e){helpers.disposeObject(bed);throw e;}
        if(gone()){helpers.disposeObject(bed);return false;}
        releaseBed=()=>helpers.disposeObject(bed);
      }
      const d=await helpers.dogActor();if(gone()){d.dispose();return false;}
      hound=d;parent.add(d.root);return true;
    });
  }
  function install(k:VenueKit){props=k.finish({x:origin.x,y,z:origin.z,yaw});c.scene.add(props.group);}
  function status(){
      const status=ready?.()??"ready",people=[...cast.values()];
      return people.every(p=>p.actor?.root.visible)&&status==="ready"?"ready":
        status==="failed"||people.some(p=>p.failedLoads)?"failed":"loading";
  }
  function camera(x:number,h:number,z:number,tx:number,th:number,tz:number){
    c.shot(local(x,h,z),local(tx,th,tz),Infinity,status,true);
  }
  function stage(id:string){
    angle="";
    if(id.startsWith("rival-black-"))return;
    for(const gun of weapons)gun.removeFromParent();weapons.clear();
    const room=id.startsWith("rival-pool-")?"pool": ["rival-supper","rival-betrayal","rival-takeover"].includes(id)?"boteco":
      ["rival-yard","rival-spare-home","rival-balcony","rival-spare-party"].includes(id)?id:"suite";
    if(location!==room){strike();location=room;}
    else{
      for(const [role,p] of cast){p.root.visible=false;standby.set(role,p);}
      cast.clear();
    }
    if(room==="pool"){
      place(mark(-4,-19,"Alto da Coruja · pool"),deck);
      actor("leo",.1,1.3,2.94,"idle","Léo");
      actor("tome",.9,-2.4,-.5,id==="rival-pool-fall"?"lie":"idle");
      actor("luana",-.45,-.75,2.7,"idle","Luana");
    }else if(id==="rival-yard"){
      place(mark(-3.85,-19.6,"Alto da Coruja · pool yard"),deck);light(0,2.7,2.4,17);
      armed(actor("coruja-rider",1.3,-.4,-1.15),true);armed(actor("coruja-lieutenant",1.85,-1.55,-1.35),true);
      armed(actor(valmir,-1.1,-.95,1.38,"rifleAim"));actor(aurelio,-.95,.45,1.6,"idle","Seu Aurélio");
    }else if(["rival-supper","rival-betrayal","rival-takeover"].includes(id)){
      // The raised eastern patio has two red chairs either side of its 89 cm table.
      place(bar,0,Math.PI);openBar();
      y=c.ground(bar.x-3.34,bar.z-1.12);group!.position.y=y;
      light(3.05,2.38,2.6,18);
      const spilled=id==="rival-takeover";
      if(spilled && props){props.group.removeFromParent();props.dispose();props=undefined;}
      if(!props){
        const k=new VenueKit();
        for(const [x,z] of [[3.09,1.13],[3.59,1.08],[3.36,1.39]]){
          if(spilled){
            const turn=-.8+(x-3.34)*2;
            const rimX=x-.063*Math.cos(turn),rimZ=z+.063*Math.sin(turn);
            k.part("column","glass",0xb39c72,x,.816,z,.065,.125,.065,0,turn,Math.PI/2);
            k.part("column","glass",0x5c5045,rimX,.816,rimZ,.055,.002,.055,0,turn,Math.PI/2);
            k.part("ball","glass",0xb98b4c,rimX,.785,rimZ,.163,.004,.115);
          }else{
            k.part("column","glass",0xb39c72,x,.846,z,.065,.125,.065);
            k.part("column","paint",0xbd854e,x,.895,z,.060,.008,.060);
          }
        }
        install(k);
      }
      const drawn=id==="rival-betrayal";
      const leo=actor("leo",drawn?2.65:3.33,drawn?2.48:2.32,drawn?2.75:Math.PI,spilled?"phone":"idle","Léo");
      if(id!=="rival-takeover"){
        seat(actor(aurelio,2.57,1.25,1.3,"sit","Seu Aurélio"),2.57,1.25,.58,true);
        seat(actor(valmir,4.11,1.25,-1.3,"sit"),4.11,1.25,.58,true);
        if(drawn){leo.gesture="rifleAim";armed(leo);}
      }
    }else if(id==="rival-spare-home"||id==="rival-balcony"){
      const balcony=id==="rival-balcony";
      place(inHouse("Santa Marta",balcony?-.7:0,balcony?5.65:0),casa.y,casa.yaw);
      const leoX=balcony?-1.01:-.24;
      const k=new VenueKit(),shade=new T.MeshBasicMaterial({map:contactShadow(),transparent:true,depthWrite:false});
      k.custom(new T.PlaneGeometry(.81,.70).rotateX(-Math.PI/2),shade,leoX,.017,balcony?0:3.02);
      k.custom(new T.PlaneGeometry(.53,.94).rotateX(-Math.PI/2),shade,balcony?.17:.45,.017,balcony?.28:3.2);
      install(k);
      const leo=actor("leo",leoX,balcony?0:3.02,balcony?.16:1.27,balcony?"idle":"crouch","Léo");
      if(!balcony){
        const point=new T.Vector3(),eye=local(.45,.55,3.2);
        const face=performer(leo,()=>undefined,a=>a.vrm?.expressionManager?.setValue("aa",who==="Léo"?opening:0),()=>point.set(eye.x,eye.y,eye.z));
        leo.perform=(a,dt)=>{
          const left=a.bone("leftFoot"),right=a.bone("rightFoot");
          if(left&&right)a.root.position.y+=y+.09-Math.min(left.getWorldPosition(point).y,right.getWorldPosition(point).y);
          face(a,dt);
        };
      }
      if(balcony){dog(false);light(.75,1.95,-1.55,8);}
      else ready=waitForDog(()=>casaProps.loadDog());
    }else if(id==="rival-spare-party"){
      place(mark(-4,-19,"Alto da Coruja · pool party"),deck);light(.5,2.4,1.85,13);
      actor("luana-towel",.18,0,-.65,"talk","Luana");actor("tome",-.91,-.25,.98,"samba2");
      actor("coruja-rider",-2.3,-1.45,1.9,"clap");actor("city-student",1.58,-1.72,-1.2,"samba");
    }else{
      place(mark(-25.6,-19.8,"Tomé’s upper house"),deck+suiteLevel,-.93);
      if(!props){
        const k=new VenueKit();installStudyFurniture(k);
        // A dressing mirror and counted, paper-banded packets beside the chair.
        k.box(0x60412d,-.23,.51,.27,.54,.065,.65);
        for(const x of [-.45,-.02])for(const z of [.02,.51])k.box(0x624b38,x,.25,z,.047,.50,.047);
        for(let i=0;i<8;i++){
          const x=-.35+i%2*.22,z=.09+Math.floor(i/2)%2*.28,h=.568+Math.floor(i/4)*.050;
          k.part("rounded","mineral",0x92a78a,x,h,z,.172,.047,.092);
          k.box(0xd4bc76,x,h+.002,z,.043,.05,.095);
        }
        for(const x of [.55,1.49]){
          k.box(0x755636,x,.8,-.89,.055,1.6,.06);
          k.part("rounded","paint",0x65452c,x,.045,-.89,.14,.08,.48);
        }
        k.box(0x67472e,1.02,.45,-.85,.91,.90,.15);
        for(const h of [.24,.58]){k.box(0x886845,1.02,h,-.755,.81,.25,.035);k.box(0xc7a761,1.02,h,-.72,.15,.025,.035,"metal");}
        for(const x of [.61,1.43])k.box(0x755636,x,1.48,-.84,.045,1.18,.07);
        for(const h of [.91,2.05])k.box(0x755636,1.02,h,-.84,.86,.045,.07);
        mirrorBacking=new T.Mesh(new T.PlaneGeometry(.78,1.10),new T.MeshStandardMaterial({color:0x9cacae,metalness:.7,roughness:.16}));
        mirrorBacking.position.set(1.02,1.48,-.81);group!.add(mirrorBacking);
        // The far wall fills just the aperture as seen from the dressing camera.
        const ratio=(.93+1.88)/(.93+.81);
        mirrorRoom=new T.Mesh(new T.PlaneGeometry(.78*ratio,1.10*ratio),new T.MeshStandardMaterial({color:0xbba68d,roughness:.87}));
        mirrorRoom.position.set(1.55+(1.02-1.55)*ratio,1.63+(1.48-1.63)*ratio,-1.88);
        group!.add(mirrorRoom);
        install(k);
      }
      light(-.42,2.45,1.85,13);
      const leo=actor("leo",-1.7,.76,.04,"idle","Léo");seat(leo,-1.7,.76,.72);
      mirrorRoom!.visible=id==="rival-mirror";
      mirrorBacking!.material.transparent=true;
      mirrorBacking!.material.opacity=id==="rival-mirror"?.10:1;
      mirrorBacking!.material.depthWrite=id!=="rival-mirror";
      if(id==="rival-mirror"){
        // A practical mirror double across the glass performs the same line on the same rig.
        const reflection=actor("luana-towel",1.02,-1.44,0,"idle","Reflection");
        reflection.perform=performer(reflection,()=>undefined,a=>a.vrm?.expressionManager?.setValue("aa",who==="Luana"?opening:0));
      }
      if(id==="rival-inherits"){
        actor(aurelio,-.55,1.68,-2.40,"idle","Seu Aurélio");
        actor("coruja-lieutenant",-.14,2.46,-2.4);actor("coruja-rider",.55,2.61,-2.39);actor(valmir,1.35,2.96,-2.3);
      }else if(id==="rival-shoulder"){
        const lu=actor("luana",.52,.5,-1.2,"walk","Luana"),face=lu.perform!;
        lu.perform=(a,dt)=>{face(a,dt);if(time>2.6&&leo.actor)touchShoulder(a,leo.actor);};
      }else if(id==="rival-chair"){dog(true);leo.mood={sad:.65};}
      else actor("luana-towel",id==="rival-mirror"?1.02:-.46,id==="rival-mirror"?-.18:.16,id==="rival-mirror"?Math.PI:-1.35,"idle","Luana");
    }
  }
  return {shot(id:string,t:number,speaker="",mouth=0){
    time=t;who=speaker;opening=mouth;if(setting!==id){setting=id;stage(id);}
    if(id.startsWith("rival-black-"))return true;
    for(const p of cast.values())dressForScene(p);
    if(id==="rival-shoulder"){
      const lu=cast.get("Luana")!,s=smooth(t,0,2.65),pos=local(.52-1.61*s,0,.52+.26*s);
      lu.root.position.set(pos.x,pos.y,pos.z);lu.gesture=s<1?"walk":"idle";lu.root.rotation.y=yaw-1.62;
    }
    if(id==="rival-balcony"){
      if(casaProps.dog&&!houseDog){houseDog=casaProps.dog;houseVisible=houseDog.visible;houseDog.visible=false;}
      hound?.at({x:.17,z:.28,angle:.12},t);
    }
    if(id==="rival-chair"){
      const step=smooth(t,1,3.1);
      hound?.at({x:.45-.23*step,z:1.7-.17*step,angle:-1.92,walk:t>1&&t<3.1,sit:smooth(t,4.35,5.25)},t);
    }
    let shot=id;
    if(id==="rival-takeover"&&t>5.3)shot+="-call";
    if(id==="rival-chair")shot+=t<3.85?"-leo":t<8?"-dog":"-hold";
    if(id==="rival-inherits"&&who==="Seu Aurélio")shot+="-oath";
    if(shot!==angle){
      angle=shot;
      switch(shot){
        case "rival-pool-fall":case "rival-pool-lower":camera(-3.1,1.52,.24,.48,1.06,-.9);break;
        case "rival-pool-stays":camera(-1.97,1.57,-2.55,.08,1.37,-1.42);break;
        case "rival-yard":camera(.45,1.72,3.65,.18,1.07,-.62);break;
        case "rival-inherits":camera(-2.72,1.73,3.67,-.64,1.13,1.4);break;
        case "rival-inherits-oath":camera(-2.70,1.52,1.65,-.47,1.24,1.87);break;
        case "rival-shoulder":camera(-.86,1.55,2.40,-1.33,1.22,.45);break;
        case "rival-money":camera(.24,1.35,1.98,-.79,1.12,.20);break;
        case "rival-decision":camera(-.90,1.25,1.71,-1.69,1.14,.46);break;
        case "rival-supper":camera(3.84,1.67,4.40,3.32,1.08,1.45);break;
        case "rival-betrayal":camera(4.80,1.55,3.76,3.22,1.09,1.67);break;
        case "rival-takeover":camera(3.60,1.57,-.39,3.35,.91,1.57);break;
        case "rival-takeover-call":camera(2.71,1.66,1.56,3.33,1.52,2.32);break;
        case "rival-mirror":camera(1.55,1.63,.93,1.06,1.48,-.55);break;
        case "rival-chair-leo":camera(-.49,1.36,2.19,-1.66,1.1,.49);break;
        case "rival-chair-dog":camera(-.75,.64,2.68,.43,.37,1.62);break;
        case "rival-chair-hold":camera(.12,1.17,3.63,-.67,.72,.91);break;
        case "rival-spare-home":camera(.28,.96,.83,.25,.57,2.95);break;
        case "rival-spare-party":camera(-.18,1.65,2.36,-.13,1.39,-.12);break;
        case "rival-balcony":camera(-1.10,1.38,-2.03,-.41,.90,.26);break;
      }
    }
    return status()!=="loading";
  },dispose:strike};
}
