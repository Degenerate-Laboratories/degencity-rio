// Both rival films return to the same table on Alto da Coruja's pool terrace.
import * as T from "three/webgpu";
import {CastPerson,people} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {performer,speak} from "../story/performance";
import {dopaStationKit} from "./dopa-station";
import {policeStation,stationExit} from "./police-places";
import {serviceWindow} from "./dopa-rooms";
import {yachtShot} from "./police-world";
import {dressWound} from "./gang-wounds";
import type {EndingLineCue} from "./ending-film";
import {VenueKit} from "../world/venue-kit";
import {region} from "../world/regional";
import {waterline} from "./courtyard-water";
import {poolLanding} from "../world/coruja-site";
import {mark,dinner} from "./coruja-set";
import {suiteLevel} from "./coruja-house";
import {waitForDog} from "./fetch";
import {dressForScene} from "./police-wardrobe";
import type {CampaignContext,Place} from "./types";

const rider="coruja-rider",lieutenant="coruja-lieutenant";
const guests=["bikini-ipanema","bikini-barra","bikini-leme"];
const black=new Set(["rival-black-hill","rival-black-months","rival-black-summer","rival-black-years","rival-black-fate","rival-black-chair","rival-black-luana","rival-black-table"]);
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
function reach(actor:Actor,target:T.Vector3){
  const arm=actor.bone("rightUpperArm"),elbow=actor.bone("rightLowerArm"),hand=actor.bone("rightHand");
  if(!arm||!elbow||!hand)return;
  const at=(node:T.Object3D)=>node.getWorldPosition(new T.Vector3());
  const start=at(arm),axis=target.clone().sub(start).normalize();
  const first=start.distanceTo(at(elbow)),second=at(elbow).distanceTo(at(hand));
  const d=T.MathUtils.clamp(start.distanceTo(target),.001,first+second-.001);
  const along=T.MathUtils.clamp((first*first+d*d-second*second)/(2*d),-first,first);
  const bend=new T.Vector3(0,-1,0);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  const joint=start.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,first*first-along*along)));
  point(arm,elbow,joint.sub(start));point(elbow,hand,start.addScaledVector(axis,d).sub(at(elbow)));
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
  let fill:T.PointLight|undefined,secondLamp:T.PointLight|undefined;
  let envelope:T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>|undefined,pour:T.Group|undefined,toast:T.Group|undefined,stack:T.Group|undefined;
  let dogInShot=false;
  const yachtExtras=new Set<CastPerson>();
  let from:T.Vector3,to:T.Vector3;
  const dogBones=new Map<T.Object3D,T.Quaternion>();
  const local=(x:number,h:number,z:number)=>new T.Vector3(origin.x+x,y+h,origin.z+z);
  function actor(id:string,x:number,z:number,face:number,gesture="idle",role=id){
    let p=standby.get(role);
    if(p?.id!==id){p?.dispose();p=undefined;}
    p??=new CastPerson(id,"finale",c.scene);standby.delete(role);cast.set(role,p);p.root.name=role;p.root.visible=true;
    p.root.position.copy(local(x,0,z));p.root.rotation.set(0,face,0);p.pose="idle";
    p.face=p.forced=p.preload=true;p.gesture=gesture;p.mood=undefined;
    p.perform=performer(p,()=>cast.get(who===role||!who?(role==="Léo"?"Luana":"Léo"):who),
      gang?undefined:a=>a.vrm?.expressionManager?.setValue("aa",who===role?opening:0));
    if(gang&&role===boss&&c.state.flags.gangSling)dressWound(p,"sling");
    return p;
  }
  function seat(p:CastPerson,i:number,sit=()=>1){
    const face=p.perform!,hip=new T.Vector3(),[x,z]=chairs[i],h=i===0?.66:.60;
    p.perform=(a,dt)=>{
      const s=sit(),joint=a.bone("hips");
      if(s>0&&joint){
        a.seat(i===0?"armchair":true);
        joint.getWorldPosition(hip);a.root.position.add(local(x,lerp(.98,h,s),z+.36*(1-s)).sub(hip));a.root.updateWorldMatrix(true,true);
      }
      face(a,dt);
    };
    return p;
  }
  function atChair(id:string,i:number,role=id,sit?:()=>number){
    const [x,z,face]=chairs[i];
    return seat(actor(id,x,z,face,"sit",role),i,sit);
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
  function dressing(id:string){
    const k=new VenueKit();
    if(id==="rival-money"){
      for(let i=0;i<8;i++){
        const x=(i%2-.5)*.43,z=-1.58+Math.floor(i/2)%2*.29,h=board+.025+Math.floor(i/4)*.050;
        k.part("rounded","mineral",0x92a78a,x,h,z,.172,.047,.092);
        k.box(0xd4bc76,x,h,z,.043,.05,.095);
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
    const face=p.perform!;let fitted:Actor|undefined,gun:T.Object3D;
    p.perform=(a,dt)=>{
      if(fitted!==a){
        fitted=a;gun=createWeaponArt("sidearm");gun.name="Yard sidearm";a.bone("rightHand")?.add(gun);
      }
      p.gesture=time<1.1?"rifleAim":"idle";
      const hand=a.bone("rightHand");
      if(hand)gun.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion()).invert()).multiply(
        new T.Quaternion().setFromEuler(new T.Euler(-1.32*smooth(time,.7,1.4),p.root.rotation.y+Math.PI,0,"YXZ")));
      face(a,dt);
    };
  }
  function clearProps(){
    setDressing?.group.removeFromParent();setDressing?.dispose();setDressing=undefined;
    for(const p of kits.splice(1+chairGroups.length)){p.group.removeFromParent();p.dispose();}
    envelope?.removeFromParent();envelope?.geometry.dispose();envelope?.material.dispose();envelope=undefined;
    for(const p of [pour,toast,stack])p?.removeFromParent();pour=toast=stack=undefined;
  }
  function restoreYacht(){
    for(const person of yachtExtras)person.root.visible=true;
    yachtExtras.clear();
  }
  function stage(id:string){
    restoreYacht();
    angle="";clearProps();dogInShot=false;
    if(hound)hound.root.visible=false;
    for(const [role,p] of cast){
      p.root.visible=p.preload=false;standby.set(role,p);
      p.actor?.root.getObjectByName("Yard sidearm")?.removeFromParent();
    }
    cast.clear();
    if(black.has(id)){tableGroup.visible=false;return;}
    const seats=tableSeats[id],room=seats?"table":id;
    if(location!==room){
      hound?.root.removeFromParent();group?.removeFromParent();group=undefined;location=room;
    }
    if(fill)fill.intensity=0;
    if(secondLamp)secondLamp.intensity=0;
    tableGroup.visible=!!seats;
    hour=id==="rival-spare-party"?16.8:id==="rival-spare-table"?18.5:22;
    if(id==="gang-farofa"){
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
      actor("luana",0,0,.3,"idle","Luana");light(1.3,12);return;
    }
    if(id==="rival-pool-fall"){
      place(mark(-25.3,-17.4,"Alto da Coruja · upper bedroom"),floor+suiteLevel);
      light(1,26);
      actor("leo",0,1.68,3.08,"idle","Léo");
      const tome=actor("tome",.4,-4.05,-.07,"lie","Tomé");
      tome.pose="lie";
      actor("luana",2.45,-1.4,-.26,"idle","Luana");
      if(gang){
        tome.gesture="prone";tome.pose="prone";
        const stain=new VenueKit();
        stain.part("ball","paint",0x411417,.40,.012,-3.82,.72,.018,.43);
        stain.part("ball","paint",0x52181d,.25,.011,-3.67,.42,.017,.52,0,.38);
        setDressing=prop(group!,stain);
        actor(aurelio,1.55,-2.88,-.45,"idle",boss);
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
    chairGroups.forEach((p,i)=>p.visible=seats.includes(i));
    dressing(id);
    const leo=atChair("leo",0,"Léo",id==="rival-spare-yard"?()=>smooth(time,6.4,8.2):undefined);
    if(id==="rival-spare-yard"){
      armed(actor(rider,3.0,-1.37,-1.16));armed(actor(lieutenant,3.24,-2.68,-1.11));
      actor("tome",.47,-3.13,.37,"idle","Tomé");
      atChair(aurelio,2,boss);atChair(valmir,3);dog();
    }
    if(id==="rival-spare-table"||id==="rival-spare-feast"){
      atChair(aurelio,2,boss);atChair(valmir,3);atChair("dani",7);
      leo.mood={happy:.64};const nando=atChair("nando",4,"Nando",id==="rival-spare-table"?()=>smooth(time,7.7,8.6):undefined);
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
        const tome=atChair("tome",9,"Tomé",()=>smooth(time,8.1,9.35));
        for(const [i,skin] of guests.entries())atChair(skin,[5,6,8][i]).mood={happy:.8};
        atChair("crew-boteco",10).mood={happy:.9};atChair(rider,11).mood={happy:.7};
        toast=cup();carry(cast.get(boss)!,toast,()=>local(-.69,who===boss?1.41:1.06,1.51),undefined,()=>0);
        pour=bottle();carry(tome,pour,()=>time<7.8?local(.27,1.08,-1.98):undefined,undefined,()=>time<7.8?-.85:0);
      }
    }
    if(id==="rival-inherits"){
      atChair(aurelio,2,boss);atChair(valmir,3);
      atChair(lieutenant,4);atChair(rider,5);dog();
    }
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
      const lu=atChair("luana",9,"Luana"),k=new VenueKit();stack=new T.Group();group!.add(stack);
      k.part("rounded","mineral",0x8ca68d,0,0,0,.17,.045,.095);
      k.box(0xd4bc76,0,0,0,.045,.047,.096);kits.push(prop(stack,k));
      carry(lu,stack,()=>local(Math.sin(time*5)*.19,board+.10,-2.04),()=>time<5.6,()=>0);
      dog();
    }
    if(gang&&id==="rival-money"){
      atChair(aurelio,2,boss);atChair(valmir,3,"Tiziu");return;
    }
    if(id==="rival-supper"||id==="rival-decision"||id==="rival-betrayal"){
      const au=atChair(aurelio,2,boss,id==="rival-supper"?()=>smooth(time,.55,1.1):undefined);
      atChair(valmir,3,valmir,id==="rival-supper"?()=>smooth(time,1.8,2.4):undefined);
      if(id!=="rival-betrayal")atChair("luana",9,"Luana");
      else{
        pour=bottle();carry(au,pour,()=>local(-.63,1.04,1.32+.25*(smooth(time,.7,1.05)+smooth(time,1.57,1.94))),undefined,()=>-.8);
        dog();
      }
    }
    if(id==="rival-takeover"){
      // Nando's side of the call plays off camera while we stay on Léo.
      actor("nando",7,3.8,-1.57,"phone","Nando");
      const k=new VenueKit(),phone=new T.Group();group!.add(phone);
      k.part("rounded","paint",0x25282b,0,.038,0,.075,.148,.014);
      k.box(0x79898a,0,.038,.008,.063,.130,.004,"glass");kits.push(prop(phone,k));
      carry(leo,phone,()=>{
        const head=leo.actor?.bone("head");return head?.getWorldPosition(new T.Vector3()).add(new T.Vector3(.12,-.037,-.03));
      },()=>phone.visible=time>=(gang?1.4:4.4),()=>.16);
    }
    if(id==="rival-mirror"){
      atChair("luana",9,"Luana",()=>1-smooth(time,3.7,4.35));
      const reflection=actor("luana",2.84,-6.26,0,"idle","Reflection");
      reflection.perform=performer(reflection,()=>undefined,a=>{
        a.vrm?.expressionManager?.setValue("aa",who==="Luana"?opening:0);
        const neck=a.bone("neck");if(neck)reach(a,neck.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-.16,.13)));
      });
      dog();
    }
    if(id==="rival-chair"){
      leo.mood={sad:.65};dog();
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
      move("Léo",0,2.77+.36*(1-smooth(t,6.4,8.2)),Math.PI,t<6.4?"idle":"sit");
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
      const s=smooth(t,.1,1.65),sit=smooth(t,7.7,8.6);
      move("Nando",lerp(2.55,1.12,s),lerp(-.51,.55,s),lerp(-.84,-1.57,s),sit>0?"sit":s<1?"walk":"happy");
      dogAt(.99,1.79,-2.1,{h:.49,sit:1});
    }
    if(id==="rival-spare-feast"){
      dogAt(.63,2.06,-.99,{h:.49,down:1});chinOnKnee();
      cast.get("Tomé")!.gesture=t<8.1?"idle":"sit";
      for(const p of cast.values())if(p.id!=="tome"){
        p.mood={happy:t>=9?.97:.66};
        p.gesture=t>=9&&t<11?"happy":"sit";
      }
    }
    if(id==="rival-inherits"||id==="rival-shoulder")dogAt(.42,2.91,-.9,{down:1});
    if(id==="rival-shoulder"){
      const s=smooth(t,0,2.65);
      move("Luana",lerp(2.4,.49,s),lerp(3.8,2.95,s),-1.4,s<1?"walk":"idle");
    }
    if(id==="rival-money"||id==="rival-betrayal"){
      const s=id==="rival-betrayal"?smooth(t,3.81,8):0;
      const j=id==="rival-betrayal"?Math.max(0,1-Math.abs(t-2.875)*8,1-Math.abs(t-3.58)*8):0;
      const down=id==="rival-money"?1:1-smooth(t,2.72,3.45);
      dogAt(lerp(.07,door[0],s)+j*.09,lerp(-1.66,door[1],s),-.22,{h:j*.045,back:s>0&&s<1,down,flinch:j});
      if(id==="rival-money"&&stack&&t>=5.6)stack.position.set(.30,board+.022,-2.01);
    }
    if(id==="rival-supper"){
      const s=smooth(t,.55,1.1),v=smooth(t,1.8,2.4);
      move(boss,-1.12-.38*(1-s),1.65,1.46,s>0?"sit":"walk");
      move(valmir,-1.12-.38*(1-v),.55,1.57,v>0?"sit":"walk");
    }
    if(id==="rival-takeover")cast.get("Léo")!.gesture=t>=(gang?1.4:4.4)?"phone":"sit";
    if(id==="rival-mirror"){
      const s=smooth(t,4.35,6.75);
      move("Luana",lerp(0,2.84,s),lerp(-2.70,-5.04,s),s===1?Math.PI:s>0?2.26:0,t<4.35?"sit":s<1?"walk":"idle");
      const reflection=cast.get("Reflection")!;
      reflection.root.visible=s>=1;
      dogAt(...door,.32,{down:1});
    }
    if(id==="rival-chair"){
      const rise=smooth(t,3.1,4.2),sit=smooth(t,4.35,5.25);
      dogAt(door[0]-.11*rise,door[1]+.17*rise,.12,{sit,down:1-rise});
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
  function master(){camera("table",[4.02,2.15,1.75],[0,1.02,-.35]);}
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
    else if(id==="gang-boat")camera(id,[1.34,1.57,2.75],[0,1.38,0]);
    else if(id==="rival-pool-fall"&&gang&&who===boss)close(boss,false);
    else if(id==="rival-pool-fall")camera(id,[-2.45,1.68,-.03],[.4,.65,-3.45]);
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
    }else if(id==="rival-chair"&&t>=3.1&&t<6.65){
      camera("door",[2.55,.67,-4.03],[door[0],.35,door[1]]);
    }else if(id==="rival-takeover"&&(gang||who==="Nando")){
      camera("phone",[.72,1.41,.87],[0,1.25,2.70]);
    }else if(t<.42||id==="rival-spare-yard"&&t>=6.4||id==="rival-spare-feast"&&t>=10||id==="rival-mirror"&&t>=3.7){
      master();
    }else if(who&&cast.has(who)){
      close(who,!(id==="rival-shoulder"&&who==="Luana"||id==="rival-spare-yard"&&who==="Tomé"||id==="rival-spare-table"&&who==="Nando"&&t<7.7));
    }else master();
  }
  let disposed=false;
  return {get hour(){return hour;},shot(id:string,t:number,speaker="",mouth=0,cue?:EndingLineCue){
    if(!black.has(id)&&!Object.hasOwn(tableSeats,id)&&!["rival-pool-fall","rival-yard","rival-spare-party","gang-counter","gang-boat","gang-farofa"].includes(id)){
      if(import.meta.env?.DEV)throw new Error("Unknown rival ending scene: "+id);
      return false;
    }
    time=t;who=speaker;opening=mouth;
    if(setting!==id){stage(id);setting=id;}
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
    for(const p of [...cast.values(),...standby.values()])p.dispose();
    cast.clear();standby.clear();
    hound?.dispose();group?.removeFromParent();tableGroup.removeFromParent();
    for(const kit of kits)kit.dispose();fill?.dispose();secondLamp?.dispose();
  }};
}
