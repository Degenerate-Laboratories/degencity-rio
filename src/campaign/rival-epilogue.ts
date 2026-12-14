// Both rival films return to the same table on Alto da Coruja's pool terrace.
import * as T from "three/webgpu";
import {CastPerson,people} from "../client/cast-person";
import {chairCycle,contactFrame} from "../client/seated-clip";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {bedroomReports,filmSidearm,rooftopReports} from "./film-sidearm";
import {performer,speak} from "../story/performance";
import {dopaStationKit} from "./dopa-station";
import {policeStation,stationExit} from "./police-places";
import {serviceWindow} from "./dopa-rooms";
import {yachtShot} from "./police-world";
import {yachtParty} from "./yacht-party";
import {bower,dressWound,reach as reachHand} from "./gang-wounds";
import {buildCasa,disposeSet} from "./gang-compound";
import type {EndingLineCue} from "./ending-film";
import {VenueKit} from "../world/venue-kit";
import {region} from "../world/regional";
import {waterline} from "./courtyard-water";
import {poolLanding} from "../world/coruja-site";
import {mark,dinner} from "./coruja-set";
import {suiteLevel} from "./coruja-house";
import {waitForDog} from "./fetch";
import {dressForScene} from "./police-wardrobe";
import {casaFrame,casaRoof,frameMark,gangCompound} from "./gang-places";
import type {CampaignContext,Place} from "./types";

const rider="coruja-rider",lieutenant="coruja-lieutenant";
const guests=["bikini-ipanema","bikini-barra","bikini-leme"];
const black=new Set(["rival-black-hill","rival-black-months","rival-black-summer","rival-black-years","rival-black-fate","rival-black-chair","rival-black-luana","rival-black-table","gang-black-tabajaras"]);
const bedroomScenes=new Set(["rival-pool-fall","gang-tome-last","gang-luana-grief"]);
const yachtScenes=new Set(["gang-yacht-party","gang-bruna-date"]);
// Warm light on each return to the long table, with the lamps coming up at dusk.
// The gang route also visits the counter and calls Nando in the daylight.
const spareHours:Record<string,number>={
  "rival-spare-yard":17.65,"rival-spare-party":16.8,"rival-spare-table":17.2,"rival-spare-feast":17.52,
  "gang-counter":16.55,"gang-farofa":16.55,"rival-takeover":17.2,"gang-yacht-party":16.8,"gang-bruna-date":17.1,
};
const tabajarasScenes=new Set(["gang-visit","gang-shots","gang-neblina-last"]);
const firstRoof=[rooftopReports[0]],secondRoof=[rooftopReports[1]],standardReport=[4];
const gangDinnerChairs=[0,2,3,4,5,7,8,9];
const chairs=[
  [0,2.77,Math.PI],[.99,1.79,-1.36],[-1.12,1.65,1.46],[-1.12,.55,1.57],[1.12,.55,-1.57],
  [-1.12,-.55,1.57],[1.12,-.55,-1.57],[-1.12,-1.65,1.57],[1.12,-1.65,-1.57],[0,-2.70,0],
  [-1.30,-2.62,.86],[1.30,-2.62,-.86],
] as const;
const tableSeats:Record<string,readonly number[]>={
  "rival-spare-yard":[0,1,2,3,9],
  "rival-spare-table":[0,1,2,3,4,7,9],
  "rival-spare-feast":chairs.map((_,i)=>i),
  "rival-inherits":[0,2,3,4,5,9],
  "rival-shoulder":[0,2,3,4,5,9],
  "rival-money":[0,2,3,9],
  "rival-supper":[0,2,3,9],
  "rival-decision":[0,2,3,9],
  "rival-betrayal":[0,2,3],
  "rival-takeover":[0,2,3],
  "rival-mirror":[0,9],
  "rival-chair":[0,1],
  "gang-four":[0,2,3,9],
  "gang-two":[0,9],
};
const table={...dinner,x:dinner.x+15.55,z:dinner.z+.8,name:"Alto da Coruja · long table"};
const floor=region.corujaGrade+.19+poolLanding,deck=floor+.075,board=.81,door=[1.15,-5.9] as const;
type Actor=NonNullable<CastPerson["actor"]>;
type Mark=[number,number,number];
type Hound=Awaited<ReturnType<typeof import("./ending-stage").dogActor>>;
const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;

function point(bone:T.Object3D,child:T.Object3D,direction:T.Vector3){
  const from=child.getWorldPosition(new T.Vector3()).sub(bone.getWorldPosition(new T.Vector3())).normalize();
  const q=new T.Quaternion().setFromUnitVectors(from,direction.normalize()).multiply(bone.getWorldQuaternion(new T.Quaternion()));
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
}

// Aim the wrist without stretching the two arm bones.
function reach(actor:Actor,target:T.Vector3,bend=new T.Vector3(0,-1,0)){
  const arm=actor.bone("rightUpperArm"),elbow=actor.bone("rightLowerArm"),hand=actor.bone("rightHand");
  if(!arm||!elbow||!hand)return;
  const at=(node:T.Object3D)=>node.getWorldPosition(new T.Vector3());
  const start=at(arm),axis=target.clone().sub(start).normalize();
  const first=start.distanceTo(at(elbow)),second=at(elbow).distanceTo(at(hand));
  const d=T.MathUtils.clamp(start.distanceTo(target),.001,first+second-.001);
  const along=T.MathUtils.clamp((first*first+d*d-second*second)/(2*d),-first,first);
  bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  const joint=start.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,first*first-along*along)));
  point(arm,elbow,joint.sub(start));point(elbow,hand,start.addScaledVector(axis,d).sub(at(elbow)));
}

// Both chair clips start palm down. Use that frame before bending the elbow
// so Léo's rig, which has no separate thumb, can also turn the palm inward.
function grip(actor:Actor,target:T.Vector3,fingers:T.Vector3,back:T.Vector3,bend?:T.Vector3,release=0){
  const hand=actor.bone("rightHand"),middle=actor.bone("rightMiddleProximal");
  if(!hand||!middle)return;
  const rest=hand.quaternion.clone();
  const axis=middle.getWorldPosition(new T.Vector3()).sub(hand.getWorldPosition(new T.Vector3()));
  const bind=contactFrame(axis,new T.Vector3(0,1,0)).invert().multiply(hand.getWorldQuaternion(new T.Quaternion()));
  reach(actor,target,bend);
  const q=contactFrame(fingers,back).multiply(bind);
  hand.quaternion.copy(hand.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)).slerp(rest,release);
  hand.updateWorldMatrix(false,true);
}

export function rivalEpilogue(c:CampaignContext,_openBar?:()=>void,_bar?:Place){
  const gang=c.state.track==="gang";
  const aurelio=gang?"davi-19":"aurelio",valmir=gang?"serginho":"crew-motoboy";
  const boss=gang?"Neblina":"Seu Aurélio";
  let lineId="",lineTime=0,endFace:(()=>void)|undefined;
  const cast=new Map<string,CastPerson>(),standby=new Map<string,CastPerson>();
  const tableGroup=new T.Group();tableGroup.name="Rival long table";
  const kits:ReturnType<VenueKit["finish"]>[]=[];
  const chairGroups:T.Group[]=[];
  let setting="",location="",angle="",time=0,who="",opening=0,hour=22;
  let origin:Place=table,y=deck;
  let group:T.Group|undefined,hound:Hound|undefined,loadDog:ReturnType<typeof waitForDog>|undefined;
  let setDressing:ReturnType<VenueKit["finish"]>|undefined;
  let casaSet:ReturnType<typeof buildCasa>|undefined;
  let fill:T.PointLight|undefined,secondLamp:T.PointLight|undefined;
  let envelope:T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>|undefined,pour:T.Group|undefined,toast:T.Group|undefined;
  let dogInShot=false;
  const yachtExtras=new Set<CastPerson>();
  let party:ReturnType<typeof yachtParty>|undefined;
  let from:T.Vector3,to:T.Vector3;
  const dogBones=new Map<T.Object3D,T.Quaternion>();
  let holdCloseUntil=0;
  const local=(x:number,h:number,z:number)=>new T.Vector3(origin.x+x,y+h,origin.z+z);
  function actor(id:string,x:number,z:number,face:number,gesture="idle",role=id){
    let p=standby.get(role);
    if(p?.id!==id){p?.dispose();p=undefined;}
    p??=new CastPerson(id,"finale",c.scene);standby.delete(role);cast.set(role,p);p.root.name=role;p.root.visible=true;
    p.root.position.copy(local(x,0,z));p.root.rotation.set(0,face,0);p.pose="idle";p.chair=undefined;
    // The next reverse angle needs the same cast, even on Low with only eight crowd slots.
    p.face=p.forced=p.preload=p.sceneCast=true;p.gesture=gesture;p.mood=undefined;p.death=undefined;
    p.perform=performer(p,()=>{
      // Léo studies the empty places while Nando speaks on the phone.
      if(setting==="rival-takeover"&&role==="Léo")return local(.04,c.state.ending==="rival-spare"?1.18:.81,1.62);
      return cast.get(who===role||!who?(role==="Léo"?"Luana":"Léo"):who);
    },
      a=>{if(!lineId)a.vrm?.expressionManager?.setValue("aa",who===role?opening:0);});
    if(gang&&role===boss&&c.state.flags.gangSling)dressWound(p,"sling");
    return p;
  }
  function atChair(id:string,i:number,role=id,sit?:[number,number]){
    const [x,z,face]=chairs[i],p=actor(id,x,z,face,"idle",role);
    // A chair clip owns the pelvis as well as the limbs. The table's coordinate
    // frame keeps each descent in front of its own seat, whichever way it faces.
    p.pose="seat";
    p.chair={clip:i===0?"armchair":"dining",time:()=>{
      // A reversed interval plays the rise out of the chair.
      if(sit){
        const [start,end]=sit;
        if(start>end)return time>=end?1-smooth(time,end,start):1+(end-time)%chairCycle;
        if(time<=end)return smooth(time,start,end);
        return 1+(time-end)%chairCycle;
      }
      return 1+(time+i*1.43)%chairCycle;
    }};
    return p;
  }
  function prop(g:T.Object3D,kit:VenueKit,x=0,h=0,z=0,yaw=0){
    const p=kit.finish({x,y:h,z,yaw});g.add(p.group);return p;
  }
  function chair(i:number){
    const [x,z,yaw]=chairs[i],big=i===0,dog=i===1,w=big?.76:dog?.65:.48,d=big?.67:dog?.62:.49;
    const k=new VenueKit(),wood=0x65452f,seat=big?0x8a5434:0x9f7752;
    k.part("rounded","paint",seat,0,.445,0,w,.086,d);
    for(const s of [-1,1]){
      for(const j of [-1,1])k.box(wood,s*(w/2-.046),j<0?(big?.66:.46):.21,j*(d/2-.04),.062,j<0?(big?1.32:.92):.42,.064,"paint");
      if(big){
        k.box(wood,s*.34,.554,.24,.068,.25,.06,"paint");
        k.part("rounded","paint",seat,s*.34,.68,0,.09,.065,.67);
      }
    }
    for(const h of big?[.63,.83,1.03,1.25]:[.62,.82])k.box(wood,0,h,-d/2+.036,w-.04,.08,.051,"paint");
    const p=prop(tableGroup,k,x,0,z,yaw);
    p.group.name="Rival dining chair";return p;
  }
  function lamp(k:VenueKit,z:number){
    k.part("column","metal",0x6a523d,0,board+.011,z,.18,.022,.18);
    k.part("column","metal",0x8d6445,0,board+.127,z,.037,.23,.037);
    k.part("rounded","light",0xffd49a,0,board+.285,z,.20,.19,.20);
    k.part("column","metal",0x6a523d,0,board+.39,z,.22,.035,.22);
  }
  function longTable(){
    if(kits.length)return;
    tableGroup.position.set(table.x,floor,table.z);c.scene.add(tableGroup);
    const k=new VenueKit(),wood=0x745038;
    for(let i=0;i<5;i++)k.part("rounded","paint",[0x987351,0x8c684b,0xa17b59][i%3],(i-2)*.261,board-.034,0,.26,.068,4.50);
    for(const z of [-1.52,1.52]){
      for(const x of [-.43,.43])k.box(wood,x,.371,z,.096,.742,.11,"paint");
      k.box(wood,0,.40,z,1.10,.09,.105,"paint");
    }
    k.box(wood,0,.40,0,.094,.091,3.04,"paint");
    lamp(k,-.87);lamp(k,.87);
    kits.push(prop(tableGroup,k));
    chairs.forEach((_,i)=>{const p=chair(i);kits.push(p);chairGroups.push(p.group);});
  }
  function place(at:Place,floor=deck){
    if(group)return;
    origin=at;y=floor;c.travel(at);
    group=new T.Group();group.name="Rival film props";group.position.copy(local(0,0,0));c.scene.add(group);
  }
  function light(z:number,intensity:number){
    fill??=new T.PointLight(0xffdfa9,0,10,2);
    group!.add(fill);fill.position.set(0,2.4,z);fill.intensity=intensity;
  }
  function dog(){
    dogInShot=true;
    if(!loadDog)loadDog=waitForDog(async()=>{
      const d=await (await import("./ending-stage")).dogActor();
      if(disposed||!group){d.dispose();return false;}
      hound=d;d.root.name="Rival film Farofa";d.root.visible=dogInShot;group.add(d.root);return true;
    });
    if(hound){group!.add(hound.root);hound.root.visible=true;}
  }
  const dogBone=(name:string)=>hound?.root.getObjectByName(T.PropertyBinding.sanitizeNodeName("DEF-"+name));
  function lay(flat:number){
    // Fold the legs at their own joints and lower the body to the deck or cushion.
    const root=hound!.root,basis=root.getWorldQuaternion(new T.Quaternion());
    for(const [name,end,y,z] of [["thigh","shin",-.35,.93],["shin","foot",-.22,-.96],["front_thigh","front_shin",-.44,-.88],["front_shin","front_foot",-.03,1]] as const){
      for(const side of ["L","R"]){
        const b=dogBone(name+"."+side),child=dogBone(end+"."+side);if(!b||!child)continue;
        const base=b.quaternion.clone();dogBones.set(b,base);
        point(b,child,new T.Vector3(side==="L"?.12:-.12,y,z).applyQuaternion(basis));
        b.quaternion.slerp(base,1-flat);
      }
    }
    root.position.y-=.23*flat;
  }
  function dogAt(x:number,z:number,angle:number,opts:{h?:number;back?:boolean;sit?:number;down?:number;flinch?:number}={}){
    if(!hound)return;
    for(const [bone,q] of dogBones)bone.quaternion.copy(q);dogBones.clear();
    hound.at({x,z,angle,walk:opts.back,sit:opts.sit},opts.back?8-time:time);
    hound.root.position.y=opts.h??0;hound.root.rotation.x=-.19*(opts.flinch??0);
    if(opts.down)lay(opts.down);
  }
  function chinOnKnee(){
    const neck=dogBone("spine.009"),head=dogBone("spine.011"),knee=cast.get("Léo")?.actor?.bone("rightLowerLeg");
    if(!neck||!head||!knee)return;
    const aim=knee.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.045,0));
    dogBones.set(neck,neck.quaternion.clone());
    point(neck,head,aim.sub(neck.getWorldPosition(new T.Vector3())));
  }
  // Layer the droop over the dog's breathing, in the same local axes as the kennel pose.
  function lowerHead(amount:number){
    if(!hound||!amount)return;
    const basis=hound.root.getWorldQuaternion(new T.Quaternion());
    for(const [name,pitch,roll] of [["spine.009",.45,0],["Border-collie_ear01.L",-.7,-.9],["Border-collie_ear01.R",-.7,.9]] as const){
      const bone=dogBone(name);if(!bone)continue;
      dogBones.set(bone,bone.quaternion.clone());
      const axis=new T.Vector3(pitch,0,roll).normalize().applyQuaternion(basis)
        .applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
      bone.rotateOnAxis(axis,amount*Math.hypot(pitch,roll));
    }
  }
  function carry(p:CastPerson,obj:T.Object3D,target:()=>T.Vector3|undefined=()=>undefined,visible=()=>true,tilt?:()=>number){
    const perform=p.perform!;
    p.perform=(a,dt)=>{
      perform(a,dt);if(!visible())return;
      const to=target();if(to)reach(a,to);
      const hand=a.bone("rightHand");if(!hand)return;
      obj.position.copy(group!.worldToLocal(hand.getWorldPosition(new T.Vector3())));
      if(tilt)obj.rotation.set(0,0,tilt());else obj.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion()));
    };
  }
  const glass=(k:VenueKit,x:number,z:number,spill=false)=>{
    k.part("column","glass",0xd4b68d,x,board+(spill?.034:.062),z,.066,.124,.066,0,spill?.55:0,spill?Math.PI/2:0);
    if(spill)k.part("ball","glass",0xa45e2f,x-.065,board+.003,z+.035,.20,.006,.13);
    else k.part("column","glass",0xb56d32,x,board+.08,z,.059,.051,.059);
  };
  function notes(k:VenueKit,x:number,h:number,z:number){
    k.part("rounded","mineral",0x84a58b,x,h,z,.172,.045,.092);
    for(const y of [-.012,0,.012])k.box(0x456e59,x,h+y,z,.173,.002,.093);
    k.box(0xb07837,x,h,z,.042,.047,.095);
    k.box(0x466859,x+.054,h+.023,z,.042,.001,.057);
  }
  function dressing(id:string){
    const k=new VenueKit();
    if(gang&&["rival-inherits","gang-four","gang-two","rival-chair"].includes(id)){
      const occupied=id==="rival-inherits"?gangDinnerChairs:id==="rival-chair"?[0]:tableSeats[id];
      for(const i of occupied){
        const [x,z]=chairs[i],px=T.MathUtils.clamp(x*.42,-.43,.43),pz=T.MathUtils.clamp(z,-2.06,2.06);
        k.part("column","mineral",0xe5d3ae,px,board+.014,pz,.30,.025,.30);
        glass(k,px*.72,pz-.20);
      }
    }
    if(id==="rival-money"){
      // Luana sets down the eighth bundle to make two equal shares.
      for(let i=1;i<8;i++){
        const x=(i%2-.5)*.43,z=-1.995+Math.floor(i/2)*.17,h=board+.024;
        notes(k,x,h,z);
      }
    }
    if(id==="rival-betrayal"){
      for(const z of [1.32,1.57,1.82])glass(k,-.48,z);
    }else if(["rival-supper","rival-decision","rival-takeover","rival-spare-feast"].includes(id)){
      glass(k,-.36,1.60,id==="rival-takeover");glass(k,-.36,.52,id==="rival-takeover");glass(k,.18,1.87);
      if(id==="rival-spare-feast"){
        for(const z of [-1.86,-1.31,-.25,.22,1.37]){
          glass(k,z<0?.38:-.38,z);
          k.part("column","mineral",0xe5d3ae,0,board+.014,z,.30,.025,.30);
          k.part("ball","mineral",0x93613f,0,board+.047,z,.21,.05,.16);
        }
      }
    }
    if(id==="rival-mirror"){
      for(const [i,col] of [0x9f5e47,0x675779,0x448176].entries()){
        const x=(i-1)*.36,z=-1.7-i%2*.31;
        k.box(col,x,board+.06,z,.24,.12,.23);
        k.part("box","paint",col,x+.07,board+.16,z-.05,.25,.024,.24,-.48,.12);
        k.part("rounded","light",0xf1d8ab,x,board+.123,z,.16,.015,.15);
      }
      // The practical mirror double stands across the glass on Luana's axis.
      k.box(0x67472e,2.84,.45,-5.62,.91,.90,.34,"paint");
      for(const x of [2.43,3.25])k.box(0x755636,x,1.48,-5.68,.045,1.18,.07,"paint");
      for(const h of [.91,2.05])k.box(0x755636,2.84,h,-5.68,.86,.045,.07,"paint");
      const pane=new T.MeshStandardMaterial({color:0x9cacae,metalness:.7,roughness:.16,transparent:true,opacity:.16,depthWrite:false});
      k.custom(new T.PlaneGeometry(.78,1.10),pane,2.84,1.48,-5.65);
      k.custom(new T.PlaneGeometry(1.1,1.46),new T.MeshStandardMaterial({color:0xbba68d}),2.74,1.46,-6.58);
    }
    setDressing=prop(group!,k);
  }
  function cup(){
    const k=new VenueKit(),g=new T.Group();
    k.part("column","glass",0xd2a478,0,.035,0,.067,.117,.067);group!.add(g);
    kits.push(prop(g,k));return g;
  }
  function bottle(){
    const k=new VenueKit(),g=new T.Group();
    k.part("column","glass",0x536245,0,.075,0,.095,.20,.095);
    k.part("column","glass",0x536245,0,.20,0,.042,.095,.042);
    group!.add(g);kits.push(prop(g,k));return g;
  }
  function armed(p:CastPerson){
    if(p.id==="leo"){
      const face=p.perform!,reports=location==="gang-shots"?rooftopReports:gang?bedroomReports:standardReport;
      p.gesture="sidearmIdle";
      let place:ReturnType<typeof filmSidearm>|undefined;
      p.perform=(a,dt)=>{
        face(a,dt);
        place??=filmSidearm(c,createWeaponArt("sidearm"));
        place(a,time,reports);
      };
      return;
    }
    const face=p.perform!;let fitted:Actor|undefined,gun:T.Object3D;
    p.perform=(a,dt)=>{
      if(fitted!==a){
        fitted=a;gun=createWeaponArt("sidearm");gun.name="Yard sidearm";a.bone("rightHand")?.add(gun);
      }
      const lowerAt=.7;
      p.gesture=time<lowerAt+.4?"rifleAim":"idle";
      const hand=a.bone("rightHand");
      if(hand)gun.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion()).invert()).multiply(
        new T.Quaternion().setFromEuler(new T.Euler(-1.32*smooth(time,lowerAt+.1,lowerAt+.8),p.root.rotation.y+Math.PI,0,"YXZ")));
      face(a,dt);
    };
  }
  function clearProps(){
    setDressing?.group.removeFromParent();setDressing?.dispose();setDressing=undefined;
    for(const p of kits.splice(1+chairGroups.length)){p.group.removeFromParent();p.dispose();}
    envelope?.removeFromParent();envelope?.geometry.dispose();envelope?.material.dispose();envelope=undefined;
    for(const p of [pour,toast])p?.removeFromParent();pour=toast=undefined;
  }
  function restoreYacht(){
    for(const person of yachtExtras)person.root.visible=true;
    yachtExtras.clear();
  }
  function stage(id:string){
    restoreYacht();
    if(party&&!yachtScenes.has(id)){party.dispose();party=undefined;}
    if(bedroomScenes.has(setting)&&!bedroomScenes.has(id)||tabajarasScenes.has(setting)&&!tabajarasScenes.has(id))c.clearWounds?.();
    if(casaSet&&!tabajarasScenes.has(id)){disposeSet(casaSet);casaSet=undefined;}
    angle="";holdCloseUntil=0;clearProps();dogInShot=false;
    if(hound)hound.root.visible=false;
    for(const [role,p] of cast){
      p.root.visible=p.preload=false;standby.set(role,p);
      p.actor?.root.getObjectByName("Yard sidearm")?.removeFromParent();
      p.actor?.root.getObjectByName("Film sidearm")?.removeFromParent();
      p.filmImpacts=undefined;
    }
    cast.clear();
    if(black.has(id)){tableGroup.visible=false;return;}
    const seats=tableSeats[id],room=seats?"table":bedroomScenes.has(id)?"rival-pool-fall":id==="gang-neblina-last"?"gang-shots":id;
    if(location!==room){
      hound?.root.removeFromParent();group?.removeFromParent();group=undefined;location=room;
    }
    if(fill)fill.intensity=0;
    if(secondLamp)secondLamp.intensity=0;
    tableGroup.visible=!!seats;
    hour=c.state.ending==="rival-spare"?spareHours[id]??17.2:22;
    if(yachtScenes.has(id)){party??=yachtParty(c);return;}
    if(id==="gang-farofa"){
      // The next cut goes straight to the call, with no time card. Keep Léo
      // from the counter and load Nando out of sight while Farofa runs out.
      for(const [role,skin] of [["Léo","leo"],["Nando","nando"]]){
        const p=standby.get(role)??new CastPerson(skin,"finale",c.scene);
        p.root.visible=false;p.face=p.sceneCast=p.preload=true;
        standby.set(role,p);
      }
      place(stationExit,c.ground(stationExit.x,stationExit.z));
      c.travel(stationExit,0,{x:stationExit.x+.9,z:stationExit.z+2.25,yaw:1.57});
      light(1.3,9);dog();return;
    }
    if(id==="gang-counter"){
      place(policeStation,c.ground(policeStation.x,policeStation.z));
      const station=dopaStationKit().finish({x:0,y:0,z:0,yaw:0});
      group!.add(station.group);setDressing=station;
      const {x,z}=serviceWindow;
      const leo=actor("leo",x,z+1.04,Math.PI,"idle","Léo");
      const ferraz=actor("ferraz",x,z-.8,0,"idle","Ferraz");
      envelope=new T.Mesh(new T.BoxGeometry(.21,.126,.013),new T.MeshStandardMaterial({color:0xc9a066,roughness:.86}));
      group!.add(envelope);light(z+.5,18);
      const slot=()=>local(x,1.16,z);
      carry(leo,envelope,()=>time>=1.1?slot():undefined,()=>time<2.4);
      carry(ferraz,envelope,()=>slot().lerp(local(x,1.12,z-.29),smooth(time,2.4,3.1)),()=>time>=2.4);
      return;
    }
    if(id==="gang-boat"){
      const yacht=yachtShot();place({...yacht,name:"Maré Branca"},yacht.y);
      actor("luana",0,0,.3,"idle","Luana");light(1.1,6);fill!.position.set(.54,1.81,1.1);return;
    }
    if(bedroomScenes.has(id)){
      place(mark(-25.3,-17.4,"Alto da Coruja · upper bedroom"),floor+suiteLevel);
      light(-3.1,16);
      secondLamp??=new T.PointLight(0xffc38b,0,8,2);
      group!.add(secondLamp);secondLamp.position.set(1.56,1.47,-5.97);secondLamp.intensity=5;
      const leo=actor("leo",0,1.68,3.08,"idle","Léo");
      const tome=actor("tome",.4,-4.05,-.07,"idle","Tomé");
      const luana=actor("luana",2.45,-1.4,-.26,"idle","Luana");
      luana.mood={sad:.95};
      if(id==="rival-pool-fall")armed(leo);
      if(id==="gang-luana-grief")actor(aurelio,1.9,-2.68,-.65,"idle",boss);
      const face=performer(luana,()=>tome,a=>a.vrm?.expressionManager?.setValue("aa",who==="Luana"?opening:0));
      // Offset the two wrists by a palm's length so the hands meet instead of crossing.
      const bow=bower(),hand=new T.Vector3();
      const hisWrist=local(.97,.33,-5.94),herWrist=local(.99,.49,-5.94),shoulder=local(.95,.41,-5.33);
      const kneeling=()=>setting==="rival-pool-fall"?smooth(time-(gang?2.2:4),2.83,3.54):1;
      const lastWords=tome.perform!;
      tome.perform=(a,dt)=>{
        lastWords(a,dt);
        const his=a.bone("leftHand"),s=kneeling();
        if(s&&his)reachHand(a,"left",his.getWorldPosition(hand).lerp(hisWrist,s));
      };
      luana.perform=(a,dt)=>{
        const kneel=kneeling();
        if(kneel){
          bow(a,kneel*(1.02+.035*Math.sin(time*4)));
          const hers=a.bone("rightHand"),left=a.bone("leftHand");
          if(hers)reach(a,hers.getWorldPosition(hand).lerp(herWrist,kneel));
          if(left)reachHand(a,"left",left.getWorldPosition(hand).lerp(shoulder,kneel));
        }
        face(a,dt);
      };
      return;
    }
    if(tabajarasScenes.has(id)){
      const casa=gangCompound.casa,visit=id==="gang-visit";
      // World streaming pauses for the film. Reuse the campaign roof, including on a direct shot jump.
      if(!c.scene.getObjectByName("Casa do Neblina")){casaSet=buildCasa();c.scene.add(casaSet.group);}
      const at=frameMark(casaFrame,visit?casa.w/2+1.0:0,visit?1:0,"Casa do Neblina");
      place(at,casa.y+(visit?0:casaRoof+.10));
      light(visit?1:-1.4,18);
      if(visit){
        actor("leo",1.0,1.15,-2.12,"walk","Léo");
        actor(valmir,-.08,-.18,.68,"idle","Tiziu");
      }else{
        secondLamp??=new T.PointLight(0xffc38b,0,8,2);
        group!.add(secondLamp);secondLamp.position.set(2.1,2.08,.24);secondLamp.intensity=8;
        const leo=actor("leo",3.78,.74,-2.27,"idle","Léo");
        actor(valmir,1.72,-1.08,.86,"idle","Tiziu");
        actor(aurelio,.05,-.56,.93,"idle",boss);
        if(id==="gang-shots")armed(leo);
      }
      return;
    }
    if(id==="rival-yard"){
      place(mark(-3.85,-19.6,"Alto da Coruja · pool yard"));light(1.8,17);
      const first=actor(rider,1.30,-.40,-1.15),second=actor(lieutenant,1.85,-1.55,-1.35);
      first.root.position.y=second.root.position.y=floor;armed(first);armed(second);
      actor(valmir,-1.10,-.95,1.38,"rifleAim");actor(aurelio,-.95,.45,1.45,"idle",boss);
      return;
    }
    if(id==="rival-spare-party"){
      place(mark(-5.60,-22.27,"Alto da Coruja · pool party"));
      const leo=actor("leo",0,0,1.33,"happy","Léo"),tome=actor("tome",5.3,-2.25,-1.1,"walk","Tomé");
      leo.mood={happy:.5};
      guests.forEach((skin,i)=>actor(skin,-1.21+i*.41,[.10,-.75,.69][i],.9+i*.27,["samba","happy","clap"][i]));
      actor("crew-boteco",-2.1,1.32,.95).perform=undefined;
      actor(rider,-3.52,2.39,.87).perform=undefined;
      actor("crew-flanelinha",2.35,.32,-1.25,"samba").root.position.y=floor;
      actor("coruja-big",-2.35,-1.03,1.43,"clap");
      envelope=new T.Mesh(new T.BoxGeometry(.21,.126,.013),new T.MeshStandardMaterial({color:0xc9a066,roughness:.86}));
      group!.add(envelope);
      const exchange=()=>local(.50,1.19,.015);
      carry(tome,envelope,()=>time>=6.7?exchange():undefined,()=>time<8);
      const performance=leo.perform!;
      leo.perform=(a,dt)=>{
        performance(a,dt);
        const hand=a.bone("rightHand");
        if(hand&&time>=7.25&&time<8)reach(a,hand.getWorldPosition(new T.Vector3()).lerp(exchange(),smooth(time,7.25,8)));
      };
      carry(leo,envelope,()=>exchange().lerp(local(.26,1.03,.25),smooth(time,8.42,9.15)),()=>time>=8);
      return;
    }
    longTable();place(table,floor);light(1.18,hour<19?9:30);
    secondLamp??=new T.PointLight(0xffc38b,0,8,2);
    group!.add(secondLamp);secondLamp.position.set(-.25,1.36,-1.63);secondLamp.intensity=hour<19?9:16;
    const chairsInFrame=gang&&["rival-inherits","gang-four","rival-money","rival-takeover","gang-two","rival-chair"].includes(id)?gangDinnerChairs:seats;
    chairGroups.forEach((p,i)=>p.visible=chairsInFrame.includes(i));
    dressing(id);
    const leo=atChair("leo",0,"Léo",id==="rival-spare-yard"?[6.4,8.2]:undefined);
    if(id==="rival-spare-yard"){
      armed(actor(rider,3.0,-1.37,-1.16));armed(actor(lieutenant,3.24,-2.68,-1.11));
      actor("tome",.47,-3.13,.37,"idle","Tomé");
      atChair(aurelio,2,boss);atChair(valmir,3);dog();
    }
    if(id==="rival-spare-table"||id==="rival-spare-feast"){
      atChair(aurelio,2,boss);atChair(valmir,3);atChair("dani",7);
      leo.mood={happy:.64};const nando=atChair("nando",4,"Nando",id==="rival-spare-table"?[7.7,8.6]:undefined);
      nando.mood={happy:.8};dog();
      if(id==="rival-spare-table"){
        const k=new VenueKit(),bag=new T.Group();
        k.part("rounded","paint",0x695241,0,0,0,.29,.39,.17);
        k.box(0x4d3a33,0,.09,.10,.26,.17,.024,"paint");
        k.beam(0x4d3a33,[.09,.15,-.05],[.04,.29,.08],.025,"paint");
        group!.add(bag);kits.push(prop(bag,k));
        const shoulder=nando.perform!;
        nando.perform=(a,dt)=>{
          shoulder(a,dt);
          const bone=a.bone("leftUpperArm");if(!bone)return;
          bag.position.copy(group!.worldToLocal(bone.getWorldPosition(new T.Vector3()))).add(new T.Vector3(.08,-.22,-.13));
          bag.rotation.y=nando.root.rotation.y;
        };
        atChair("tome",9,"Tomé");
      }else{
        const tome=atChair("tome",9,"Tomé",[8.1,9.35]);
        for(const [i,skin] of guests.entries())atChair(skin,[5,6,8][i]).mood={happy:.8};
        atChair("crew-boteco",10).mood={happy:.9};atChair(rider,11).mood={happy:.7};
        toast=cup();carry(cast.get(boss)!,toast,()=>{
          const lift=gang?0:smooth(time,2.1,2.9)*(1-smooth(time,4.2,5.1));
          return local(-.69,1.06+.32*lift,1.43);
        },undefined,()=>0);
        pour=bottle();carry(tome,pour,()=>time<7.8?local(.27,1.08,-1.98):undefined,undefined,()=>time<7.8?-.85:0);
      }
    }
    if(id==="rival-inherits"){
      atChair(aurelio,2,boss);atChair(valmir,3);
      atChair(lieutenant,4);atChair(rider,5);dog();
      if(gang){
        atChair("luana",9,"Luana");atChair("crew-boteco",7);atChair("city-student",8);
        for(const p of cast.values())p.mood={happy:.52};
      }
    }
    if(id==="gang-four"){
      atChair("luana",9,"Luana");atChair(aurelio,2,boss);atChair(valmir,3,"Tiziu");dog();
      pour=bottle();carry(cast.get(boss)!,pour,()=>local(-.58,1.06,1.53),undefined,()=>-.72);
    }
    if(id==="gang-two"){atChair("luana",9,"Luana").mood={angry:.46};leo.mood={sad:.67};dog();}
    if(id==="rival-shoulder"){
      const lu=actor("luana",2.4,3.8,-1.40,"walk","Luana"),face=lu.perform!;
      lu.perform=(a,dt)=>{
        face(a,dt);
        const shoulder=leo.actor?.bone("rightUpperArm");
        if(time>2.6&&shoulder)reach(a,shoulder.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.05,0)));
      };
      dog();
    }
    if(id==="rival-money"){
      secondLamp.position.set(.53,1.85,-1.90);secondLamp.intensity=6;
      const lu=atChair("luana",9,"Luana"),face=lu.perform!,k=new VenueKit();
      lu.mood={angry:.83};leo.mood={sad:.54};
      notes(k,0,0,0);
      const stack=prop(group!,k);kits.push(stack);
      lu.perform=(a,dt)=>{
        face(a,dt);
        const lift=smooth(time,.36,1.28)*(1-smooth(time,2.47,3.06));
        const slide=smooth(time,3,3.49),release=smooth(time,3.5,3.98);
        const x=-.215+lift*(.13+.055*Math.sin(time*5)),z=-2.14-.127*lift+.145*slide;
        const h=board+.024+lift*(.24+.025*Math.sin(time*6));
        stack.group.position.set(x,h,z);stack.group.rotation.x=lift*.28;
        const hand=a.bone("rightHand");if(!hand||release===1)return;
        const wrist=local(x-.025,h+.055,z-.09).lerp(hand.getWorldPosition(new T.Vector3()),release);
        grip(a,wrist,new T.Vector3(.12,-.08-.24*lift,1),new T.Vector3(0,1,0),undefined,release);
      };
      dog();
    }
    if(id==="rival-supper"||id==="rival-decision"||id==="rival-betrayal"){
      const au=atChair(aurelio,2,boss,id==="rival-supper"?[.55,1.1]:undefined);
      atChair(valmir,3,valmir,id==="rival-supper"?[1.8,2.4]:undefined);
      if(id!=="rival-betrayal"){
        const lu=atChair("luana",9,"Luana");
        if(id==="rival-decision"){lu.mood={angry:.52};leo.mood={angry:.24,sad:.62};}
      }
      else{
        pour=bottle();carry(au,pour,()=>local(-.63,1.04,1.32+.25*(smooth(time,.7,1.05)+smooth(time,1.57,1.94))),undefined,()=>-.8);
        dog();
      }
    }
    if(id==="rival-takeover"){
      // Nando's side of the call plays off camera while we stay on Léo.
      actor("nando",7,3.8,-1.57,"phone","Nando");
      leo.mood=c.state.ending==="rival-spare"?{happy:.66}:{sad:.82};
      const k=new VenueKit(),face=leo.perform!;
      k.part("rounded","paint",0x243e55,0,0,0,.082,.164,.014);
      k.box(0x79898a,0,0,.008,.068,.145,.004,"glass");
      k.box(0x111518,-.018,.056,-.008,.031,.037,.004,"glass");
      const phone=prop(group!,k);kits.push(phone);
      leo.perform=(a,dt)=>{
        face(a,dt);
        const head=a.bone("head"),hand=a.bone("rightHand");
        if(!head||!hand)return;
        const lift=smooth(time,gang?.8:3.58,gang?1.48:4.37);
        const ear=head.getWorldPosition(new T.Vector3()).add(new T.Vector3(.122,-.084,-.083));
        const wrist=hand.getWorldPosition(new T.Vector3()).lerp(ear,lift);
        wrist.z-=.21*Math.sin(lift*Math.PI);
        const angle=lerp(.09,2.11,lift),curl=angle+.27*lift;
        grip(a,wrist,new T.Vector3(0,Math.sin(curl),-Math.cos(curl)),new T.Vector3(1,0,0),new T.Vector3(.66,-1,-.9));
        const up=new T.Vector3(0,Math.sin(angle),-Math.cos(angle));
        phone.group.position.copy(group!.worldToLocal(hand.getWorldPosition(wrist))).addScaledVector(up,lerp(.097,.135,lift));
        phone.group.position.x-=.034;
        phone.group.rotation.set(angle-Math.PI/2,-Math.PI/2,0);
      };
    }
    if(id==="rival-mirror"){
      atChair("luana",9,"Luana",[4.35,3.7]);
      const reflection=actor("luana",2.84,-6.26,0,"idle","Reflection");
      reflection.perform=performer(reflection,()=>undefined,a=>{
        a.vrm?.expressionManager?.setValue("aa",who==="Luana"?opening:0);
        const neck=a.bone("neck");if(neck)reach(a,neck.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-.16,.13)));
      });
      dog();
    }
    if(id==="rival-chair"){
      leo.mood={sad:.65};leo.chair!.clip="withdrawn";dog();
      const face=leo.perform!;
      leo.perform=(a,dt)=>{
        face(a,dt);
        if(time>.85&&time<2.55)reach(a,local(.70,.59+.06*Math.sin(time*13),2.13));
      };
    }
  }
  function move(role:string,x:number,z:number,face:number,gesture:string,h=0){
    const p=cast.get(role)!;p.root.position.copy(local(x,h,z));p.root.rotation.y=face;p.gesture=gesture;return p;
  }
  function motion(id:string,t:number){
    if(bedroomScenes.has(id)){
      const seconds=id==="rival-pool-fall"?t-(gang?2.2:4):4;
      // Keep Léo's face and hands readable over his shoulder, then bring
      // the warm fill down to Luana and Tomé as the camera follows the fall.
      const settle=smooth(seconds,gang?1:.23,2.16);
      secondLamp!.position.set(lerp(.85,1.56,settle),lerp(1.92,1.47,settle),lerp(.65,-5.97,settle));
      secondLamp!.intensity=lerp(4,5,settle);
      const eyesClosed=id==="gang-luana-grief"?1:id==="gang-tome-last"?smooth(t,4,4.94):gang?0:smooth(seconds,2,3);
      const tome=move("Tomé",.4,-4.05,-.07,"idle",.013);
      tome.death=seconds<0?undefined:{clip:"tomeFall",seconds,eyesClosed};
      tome.filmImpacts={time:id==="rival-pool-fall"?t:8,cues:gang?bedroomReports:standardReport};
      const step=smooth(seconds,.28,2.92),turn=smooth(seconds,2.28,3.15);
      const gesture=seconds<.28?"idle":seconds<2.83?"walk":"kneel";
      move("Luana",lerp(2.45,1.34,step),lerp(-1.4,-5.74,step),lerp(-2.89,-1.83,turn),gesture,.013);
    }
    if(id==="gang-visit"){
      const approach=smooth(t,.25,4.4);
      move("Léo",lerp(1.0,-.18,approach),lerp(1.15,.45,approach),-2.12,t<4.4?"walk":"idle");
    }
    if(id==="gang-shots"||id==="gang-neblina-last"){
      const last=id==="gang-neblina-last",first=last?4:t-2,second=last?3:t-3.05;
      const turn=smooth(t,2.17,2.90);
      cast.get("Léo")!.root.rotation.y=lerp(-2.27,-1.91,last?1:turn);
      const settle=last?1:smooth(t,3.22,4.55);
      secondLamp!.position.set(lerp(3.27,2.1,settle),lerp(1.92,2.08,settle),lerp(-.1,.24,settle));
      secondLamp!.intensity=lerp(4,8,settle);
      cast.get("Tiziu")!.death=first<0?undefined:{clip:"sideFall",seconds:first,eyesClosed:smooth(first,.9,1.4)};
      cast.get(boss)!.death=second<0?undefined:{clip:"neblinaFall",seconds:second,eyesClosed:last?smooth(t,3.13,4.14):0};
      cast.get("Tiziu")!.filmImpacts={time:last?6:t,cues:firstRoof};
      cast.get(boss)!.filmImpacts={time:last?6:t,cues:secondRoof};
    }
    if(id==="gang-boat"){
      for(const person of people){
        if(person.kind!=="district"||!person.root.visible)continue;
        const at=person.root.getWorldPosition(new T.Vector3());
        if(Math.hypot(at.x-origin.x,at.z-origin.z)<18){person.root.visible=false;yachtExtras.add(person);}
      }
    }
    if(id==="gang-farofa")dogAt(-.16,3.58,1.8,{sit:1});
    if(id==="rival-spare-yard"){
      const leap=smooth(t,7.9,8.69);
      if(gang)dogAt(1.47,2.65,-2.35,{sit:1});
      else dogAt(lerp(1.82,.99,leap),lerp(2.65,1.79,leap),-2.35,
        {h:.49*leap+1.20*leap*(1-leap),sit:smooth(t,8.55,9)});
    }
    if(id==="rival-spare-party"){
      cast.get("crew-boteco")!.swimAt("tread",origin.x-2.1,origin.z+1.32,.95,floor+waterline,t*.94);
      cast.get(rider)!.swimAt("tread",origin.x-3.52,origin.z+2.39,.87,floor+waterline,t*1.05+1.1);
      const walk=smooth(t,.1,3.15),leave=smooth(t,14,16.5),s=walk-leave; // he goes once "Sim, chefe" is said
      const x=lerp(5.3,1.02,s),z=lerp(-2.25,-.24,s);
      move("Tomé",x,z,leave>0?2.02:-1.15,walk<1||leave>0?"walk":"idle",x>2?-.075:0);
    }
    if(id==="rival-spare-table"){
      const s=smooth(t,.1,1.65),arrived=s===1;
      // Enter alongside the chair, turn in the space between chair and table.
      const nando=move("Nando",arrived?1.12:lerp(2.55,.885,s),lerp(-.51,.55,s*s),lerp(-.84,-1.57,s),arrived?"idle":"walk");
      nando.pose=arrived?"seat":"walk";
      dogAt(.99,1.79,-2.1,{h:.49,sit:1});
    }
    if(id==="rival-spare-feast"){
      dogAt(.63,2.06,-.99,{h:.49,down:1});chinOnKnee();
      for(const p of cast.values())if(p.id!=="tome"){
        p.mood={happy:t>=9?.97:.66};
      }
    }
    if(id==="rival-inherits"||id==="rival-shoulder")dogAt(.42,2.91,-.9,{down:1});
    if(id==="gang-four")dogAt(.07,-1.66,-.22,{down:1});
    if(id==="gang-two")dogAt(...door,.32,{down:1});
    if(id==="rival-shoulder"){
      const s=smooth(t,0,2.65);
      move("Luana",lerp(2.4,.49,s),lerp(3.8,2.95,s),-1.4,s<1?"walk":"idle");
    }
    if(id==="rival-money"||id==="rival-betrayal"){
      const s=id==="rival-betrayal"?smooth(t,3.81,8):0;
      const j=id==="rival-betrayal"?Math.max(0,1-Math.abs(t-2.875)*8,1-Math.abs(t-3.58)*8):0;
      const down=id==="rival-money"?1:1-smooth(t,2.72,3.45);
      dogAt(lerp(.07,door[0],s)+j*.09,lerp(-1.66,door[1],s),-.22,{h:j*.045,back:s>0&&s<1,down,flinch:j});
    }
    if(id==="rival-mirror"){
      const s=smooth(t,4.35,6.75);
      const mirror=move("Luana",lerp(0,2.84,s),t<4.35?-2.70:lerp(-2.465,-5.04,s*s),s===1?Math.PI:s>0?2.26:0,s<1?"walk":"idle");
      mirror.pose=t<4.35?"seat":s<1?"walk":"idle";
      const reflection=cast.get("Reflection")!;
      reflection.root.visible=s>=1;
      dogAt(...door,.32,{down:1});
    }
    if(id==="rival-chair"){
      const rise=smooth(t,3.1,4),back=smooth(t,4.08,4.95),sit=smooth(t,4.95,5.76);
      dogAt(door[0]-.06*back,door[1]+.07*rise-.33*back,.12+.38*sit,{sit,down:1-rise,back:back>0&&back<1});
      lowerHead(smooth(t,5.2,6.32));
    }
  }
  function status(){
    const dogState=dogInShot?loadDog!():"ready";
    const people=[...cast.values()].filter(p=>p.root.visible);
    return people.every(p=>p.actor?.root.visible)&&dogState==="ready"?"ready":
      dogState==="failed"||people.some(p=>p.failedLoads)?"failed":"loading";
  }
  function camera(key:string,eye:Mark,aim:Mark){
    if(angle!==key){
      angle=key;group!.userData.camera=key;from=local(...eye);to=local(...aim);c.shot(from,to,Infinity,status,true);
    }else{from.copy(local(...eye));to.copy(local(...aim));}
  }
  function master(){
    if(gang)camera("table",[4.85,2.28,1.8],[0,1.02,-.55]);
    else camera("table",[4.02,2.15,1.75],[0,1.02,-.35]);
  }
  function close(role:string,seated:boolean){
    const p=cast.get(role)!,x=p.root.position.x-origin.x,z=p.root.position.z-origin.z,h=seated?1.24:1.55;
    const a=p.root.rotation.y+.39;
    camera(role,[x+1.04*Math.sin(a),h+.09,z+1.04*Math.cos(a)],[x,h,z]);
  }
  function picture(id:string,t:number){
    if(id==="gang-counter"){
      if(who==="Ferraz")camera("counter-hands",[-1.32,1.42,1.63],[-2.12,1.10,.53]);
      else camera(id,[-.7,1.61,2.6],[-2.1,1.27,1.06]);
    }else if(id==="gang-farofa")camera(id,[-2.2,.9,4.45],[.46,.55,2.95]);
    else if(id==="gang-boat")camera(id,[.9,1.51,1.82],[0,1.26,0]);
    else if(id==="gang-tome-last"){
      const push=smooth(t,.3,4.95);
      camera(id,[.52+.11*push,1.04-.2*push,-5.43],[.79,.29,-5.75]);
    }
    else if(id==="gang-luana-grief"){
      if(who===boss)close(boss,false);
      else camera(id,[-.44,1.27,-4.61],[1.04,.57,-5.54]);
    }
    else if(id==="rival-pool-fall"){
      const impact=t-(gang?2.2:4),settle=smooth(impact,.38,3.3);
      if(impact< -1.05)camera("bedroom-wide",[-1.03,1.69,3.18],[.61,1.13,-3.24]);
      else if(impact<(gang?1.03:.23))camera("bedroom-shoulder",[.65,1.52,1.95],[.15,1.38,.88]);
      else camera(id,[-1.84+.89*settle,1.44-.17*settle,-1.41-2.23*settle],[.67,.93-.51*settle,-3.96-1.35*settle]);
    }
    else if(id==="gang-visit")camera(id,[2.02,1.64,.92],[-.2,1.1,.1]);
    else if(id==="gang-shots"){
      const settle=smooth(t,2.93,5.53);
      if(t<1.05)camera("roof-wide",[4.59,1.88,2.67],[1.24,.94,-.83]);
      else if(t<3.25)camera("roof-shoulder",[4.52,1.54,.46],[3.29,1.28,.33]);
      else camera(id,[4.59-2.1*settle,1.88+.5*settle,2.67-2.2*settle],[1.24-1.82*settle,.94-.62*settle,-.83-.26*settle]);
    }
    else if(id==="gang-neblina-last"){
      const push=smooth(t,.2,4.3);
      camera(id,[-1.04,.99-.16*push,-1.49],[-1.38,.22,-1.08]);
    }
    else if(id==="rival-yard"){
      if(who===boss)close(who,false);
      else camera(id,[.45,1.72,3.65],[.18,1.07,-.62]);
    }else if(id==="rival-spare-party"){
      const x=cast.get("Tomé")!.root.position.x-origin.x;
      const push=smooth(t,6.4,7.45)*(1-smooth(t,8.5,9.45)),walk=smooth(x,1.1,5.3);
      camera(id,[lerp(1.8,3.28,walk)-.55*push,1.59-.13*push,2.35-.76*push],[lerp(.47,x-.5,walk),1.33-.10*push,-.32]);
    }else if(id==="rival-betrayal"){
      const s=smooth(t,3.81,8);
      camera(id,[lerp(.73,2.43,s),.44,lerp(-.77,-4.23,s)],[lerp(.07,door[0],s),.32,lerp(-1.66,door[1],s)]);
    }else if(id==="rival-mirror"&&t>=6.75){
      camera("clasp",[3.38,1.63,-4.23],[2.83,1.48,-5.47]);
    }else if(id==="rival-chair"&&t>=3.1&&t<7.23){
      camera("door",[2.08,.64,-4.73],[door[0],.38,door[1]-.14*smooth(t,4.08,4.95)]);
    }else if(id==="rival-money"&&t>=.42&&t<4.55&&who!=="Léo"){
      camera("shares",[.49,1.64,-1.01],[0,1,-2.19]);
    }else if(id==="rival-takeover"&&t>=(gang?.42:3.45)){
      camera("phone",[.94,1.35,1.94],[.025,1.2,2.68]);
    }else if(id==="gang-two"||id==="gang-four"){
      master();
    }else if(t<.42||id==="rival-spare-yard"&&t>=6.4||id==="rival-spare-feast"&&t>=10||id==="rival-mirror"&&t>=3.7){
      master();
    }else if(id==="rival-spare-feast"&&who===boss){
      camera("toast",[.12,1.42,2.33],[-.97,1.23,1.6]);
      holdCloseUntil=t+.72;
    }else if(who&&cast.has(who)){
      close(who,!(id==="rival-shoulder"&&who==="Luana"||id==="rival-spare-yard"&&who==="Tomé"||id==="rival-spare-table"&&who==="Nando"&&t<7.7));
      holdCloseUntil=t+.72;
    }else if(t>=holdCloseUntil||t<holdCloseUntil-.72)master();
  }
  let disposed=false;
  return {get hour(){return hour;},shot(id:string,t:number,speaker="",mouth=0,cue?:EndingLineCue){
    if(!black.has(id)&&!yachtScenes.has(id)&&!bedroomScenes.has(id)&&!tabajarasScenes.has(id)&&!Object.hasOwn(tableSeats,id)&&
      !["rival-yard","rival-spare-party","gang-counter","gang-boat","gang-farofa"].includes(id)){
      if(import.meta.env?.DEV)throw new Error("Unknown rival ending scene: "+id);
      return false;
    }
    time=t;who=speaker;opening=mouth;
    if(setting!==id){stage(id);setting=id;}
    if(party)return party.shot(id,t);
    if(speaker&&!(black.has(id)?speaker==="Narrator":cast.has(speaker))){
      if(import.meta.env?.DEV)throw new Error("Rival ending speaker missing from "+id+": "+speaker);
      return false;
    }
    lineTime=cue?.seconds??0;
    if(lineId!==(cue?.id??"")){
      endFace?.();endFace=undefined;lineId=cue?.id??"";
      const person=cast.get(speaker);
      if(cue&&person)endFace=speak({kind:"line",id:cue.id,text:"",speaker},undefined,()=>lineTime,person);
    }
    if(black.has(id))return true;
    for(const p of cast.values())if(p.root.visible)dressForScene(p);
    motion(id,t);picture(id,t);
    return status()!=="loading";
  },dispose(){
    disposed=true;endFace?.();restoreYacht();clearProps();
    party?.dispose();
    if(bedroomScenes.has(setting)||tabajarasScenes.has(setting))c.clearWounds?.();
    if(casaSet)disposeSet(casaSet);
    for(const p of [...cast.values(),...standby.values()])p.dispose();
    cast.clear();standby.clear();
    hound?.dispose();group?.removeFromParent();tableGroup.removeFromParent();
    for(const kit of kits)kit.dispose();fill?.dispose();secondLamp?.dispose();
  }};
}
