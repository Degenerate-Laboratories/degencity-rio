import {raidSquad} from "./raid-squad";
import {raidRun} from "./raid-run";
import {helipadScene,onHelipad} from "./helipad";
import {RaidStage} from "./raid-checkpoint";
import * as T from "three/webgpu";
import {people,sitLift} from "../client/cast-person";
import { CastPerson, type Pose } from "../client/cast-person";
import { performer } from "../story/performance";
import { cellMouthOpening } from "./voice";
import { raidHelicopter } from "./raid-helicopter";
import { airframe } from "../client/chopper";
import { VenueKit } from "../world/venue-kit";
import { region } from "../world/regional";
import { compoundGate, mark, ridge, terrace } from "./coruja-set";
import { cellGate, grille, serviceWindow } from "./dopa-rooms";
import { dopaStationKit } from "./dopa-station";
import { dressForScene } from "./police-wardrobe";
import { marchaDrums } from "./police-drums";
import { exhibit } from "./evidence-art";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { fetchDog, waitForDog } from "./fetch";
import { berthPoint, yachtDeckHeight } from "../world/marina-shore";
import type { CampaignContext, Place, ShotAsset } from "./types";
import { cell, firstPost, helicopterDoor, marchLength, marchPosition, marchStart, muster, policePad, policeTouchdown, policeStation, rally, secondPost, supportVan } from "./police-places";

type Set = ReturnType<VenueKit["finish"]>;
type Prop = Pick<Set,"group"|"dispose">;
const burgundy=0x982b38, navy=0x233f55;
const castIds=["protester-resident","protester-teacher","protester-drummer","protester-masked","protester-retiree"];

function atBerth(x:number,z:number){
  const p=berthPoint(x,z), off=region.offset("marina");
  return {x:p.x+off.x,z:p.z+off.z};
}
export const yachtQuay:Place={...atBerth(0,7),name:"Maré Branca · quay"};
export const yachtShot=()=>({...atBerth(0,-18),y:yachtDeckHeight+region.offset("marina").y});
const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
function actor(group:T.Object3D,id:string,x:number,y:number,z:number,yaw:number,pose:Pose="idle",seed=1){
  const p=new CastPerson(id,"campaign",group,seed);p.root.position.set(x,y,z);p.root.rotation.y=yaw;p.pose=pose;p.face=true;
  return p;
}
function placeKit(ctx:CampaignContext,k:VenueKit, at:{x:number;z:number},yaw=0){
  const set=k.finish({...at,y:ctx.ground(at.x,at.z),yaw});ctx.scene.add(set.group);return set;
}
function stationSet(ctx:CampaignContext){
  const built=placeKit(ctx,dopaStationKit(),policeStation);
  const gateKit=new VenueKit();
  grille(gateKit,0,0,cellGate.width);
  const door=gateKit.finish({x:cellGate.open,y:0,z:cellGate.z,yaw:0});
  built.group.add(door.group);
  const w=serviceWindow;
  const removePane=ctx.staticBox?.({x:policeStation.x+w.x,y:built.group.position.y+w.y,z:policeStation.z+w.z},
    {x:w.width,y:w.height,z:w.depth});
  // Coronel Bastos joins the station cast for the conversation at the cell bars.
  const staff=[actor(built.group,"ferraz",-2.15,.08,-.1,0),actor(built.group,"police-1",-2.73,.08,-3.98,.50),actor(built.group,"chief",1.85,.08,.25,Math.PI,"idle",3)];
  staff[2].root.visible=false;
  // Léo's stand-in for the station's scenes; the player's own body is hidden in first person.
  const leo=actor(built.group,"leo",0,.08,0,0);leo.root.visible=false;leo.forced=true;
  function dispose(){removePane?.();staff.forEach(p=>p.dispose());leo.dispose();door.dispose();built.dispose();}
  return {built,door,staff,leo,dispose};
}

function rallyStage(){
  const k=new VenueKit();
  k.box(0x4e4842,0,.38,-2.6,6.8,.72,3.5);k.block(0,-2.6,6.8,3.5);
  k.box(burgundy,0,1.88,-4.3,6.6,2.65,.09,"paint");
  k.label("MARÉ CHEIA",0,2.33,-4.23,5.55,.85,"#982b38","#fff3cb");
  k.label("LICENÇA PRA QUEM TRABALHA",0,1.55,-4.23,5.6,.46,"#982b38","#f2eacb");
  for(const x of [-2.8,2.8]){
    k.box(0x292c31,x,1.28,-2.2,.74,1.05,.62);
    k.part("column","metal",0x151a22,x,1.20,-1.88,.42,.08,.42,Math.PI/2);
  }
  k.beam(0x575a5e,[0,.74,-2.25],[0,2.24,-2.25],.033);
  return k;
}
type VehicleKind="sound"|"support"|"armour"|"escort"|"tank"|"squad";
function vehicleSet(ctx:CampaignContext, at:{x:number;z:number},kind:VehicleKind,yaw=0,passenger?:string):Prop {
  const art=exhibit();
  if(kind==="squad"){
    // Pinho and his partner ride facing in on the benches. +z is forward.
    const glass=0x1d2a33,steel=0x1c2227;
    art.box(navy,0,.62,0,1.9,.5,5.2);                       // chassis and sills
    art.box(navy,0,1.45,1.35,1.86,1.15,2.1);                // cab
    art.box(glass,0,1.62,.29,1.6,.5,.03);                   // cab rear window
    art.box(glass,0,1.62,2.41,1.6,.5,.03);                  // windscreen
    for(const x of [-.965,.965])art.box(0xd8dde0,x,.98,0,.02,.08,5.22); // the white stripe
    art.box(0x536eb2,0,2.06,1.6,.75,.13,.23);               // light bar
    art.box(0x2b2f33,0,.9,-1.25,1.8,.06,2.9);               // bed floor
    for(const x of [-.93,.93])art.box(navy,x,1.22,-1.25,.06,.62,2.9);
    art.box(navy,0,1.22,-2.68,1.9,.62,.06);                 // tailgate
    for(const x of [-.66,.66])art.box(0x3a3f44,x,1.33,-1.25,.4,.07,2.6);
    art.box(steel,0,2.15,.18,1.9,.06,.06);for(const x of [-.92,.92])art.box(steel,x,1.65,.18,.06,1,.06);
    for(const [x,z] of [[-.9,1.55],[.9,1.55],[-.9,-1.6],[.9,-1.6]]){const w=art.cylinder(0x161616,x,.38,z,.38,.38,.28);w.rotation.z=Math.PI/2;}
    for(const side of [-1,1]){const s=art.sign(side*.96,1.2,1.3,1.1,.22,"PATRULHA 12","#233f55","#f2f4f8");s.rotation.y=side*Math.PI/2;}
    // Passengers, so passing traffic does not count as running them over.
    const crew=([["police-1",-.66,-1.3,Math.PI/2],["police-2",.66,-.6,-Math.PI/2]] as const).map(([id,x,z,yaw],i)=>{
      const p=new CastPerson(id,"passenger",art.root,31+i*7);p.face=true;
      p.root.position.set(x,.82+sitLift,z);p.root.rotation.y=yaw;p.pose="seat";p.gesture="idle";return p;
    });
    art.root.position.set(at.x,ctx.ground(at.x,at.z),at.z);art.root.rotation.y=yaw;ctx.scene.add(art.root);
    return {group:art.root,dispose(){crew.forEach(p=>p.dispose());art.dispose();}};
  }
  const vehicle=art.vehicle(kind==="armour"?"blindado":kind==="escort"?"viatura":kind==="tank"?"tanque":"van",
    kind==="support"?0x4d7395:kind==="sound"?0xddc692:kind==="tank"?0x4d5a3c:navy);
  vehicle.rotation.y=kind==="support"||kind==="sound"?Math.PI:0;
  if(kind==="sound"){
    for(const x of [-.67,.67]){
      const cabinet=art.box(0x323234,x,2.35,-.30,.49,.78,.57);
      for(const y of [2.19,2.47]){
        const cone=art.cylinder(0x555456,0,y,0,.15,.13,.045);
        cone.position.set(x,y,cabinet.position.z+.30);cone.rotation.x=Math.PI/2;
      }
    }
    art.box(burgundy,0,2.02,-.3,1.86,.13,2.5);
    for(const side of [-1,1]){
      const banner=art.sign(side*.965,1.13,-.67,2.45,.47,"MARCHA MARÉ CHEIA","#942f39","#fff3cf");
      banner.rotation.y=side*Math.PI/2;
    }
  }else if(kind==="support"){
    for(const side of [-1,1]){
      const panel=art.sign(side*.965,1.2,-.66,1.8,.39,"EQUIPE DE APOIO","#315272","#fff2cc");
      panel.rotation.y=side*Math.PI/2;
    }
  }else{
    art.box(0x536eb2,0,kind==="armour"?2.06:1.49,.45,.75,.13,.23);
  }
  art.root.position.set(at.x,ctx.ground(at.x,at.z),at.z);art.root.rotation.y=yaw;ctx.scene.add(art.root);
  const rider=passenger?new CastPerson(passenger,"passenger",art.root,11):undefined;
  if(rider){rider.root.position.set(.48,.62+sitLift,1);rider.pose="seat";rider.gesture="idle";}
  return {group:art.root,dispose(){rider?.dispose();art.dispose();}};
}
function banners(){
  const k=new VenueKit();
  k.box(0x94774c,0,1.1,0,.04,2.2,.04);
  k.box(burgundy,.36,2.07,0,.74,.42,.035,"paint");k.label("MARÉ",.36,2.07,.02,.68,.28,"#982b38","#fff7d6");
  return k;
}

export function createPoliceWorld(){
  const drums=marchaDrums();
  let station:ReturnType<typeof stationSet>|undefined, locked=false;
  let parade:{root:T.Group;people:CastPerson[];boards:Set[];sets:Prop[];support:CastPerson[];truck:Prop;arrest:CastPerson[]; elapsed:number;groundAt:number} |undefined;
  let column:Prop[]|undefined, chopper:ReturnType<typeof airframe>|undefined;
  let aircraft:ReturnType<typeof raidHelicopter>|undefined;
  const airPos=new T.Vector3(),airFocus=new T.Vector3(),van=new T.Vector3();
  let squad:ReturnType<typeof raidSquad>|undefined;
  let run:ReturnType<typeof raidRun>|undefined;
  let finalCast:CastPerson[]=[];
  let convoyPath:ReturnType<typeof motorPoolRoute>|undefined;
  let shoveIn=0;
  let farofa:T.Object3D|undefined,mixer:T.AnimationMixer|undefined;
  let dogTake=0,dogWalk:T.AnimationClip|undefined;
  function bringFarofa(ctx:CampaignContext, pos:{x:number;y:number;z:number}, roaming:boolean){
    const take=++dogTake;
    farofa?.removeFromParent();mixer?.stopAllAction();farofa=undefined;mixer=undefined;
    const ready=waitForDog(async()=>{
      const gltf=await fetchDog();
      if(take!==dogTake)return false;
      farofa=clone(gltf.scene);farofa.name="Farofa";farofa.position.set(pos.x,pos.y,pos.z);farofa.rotation.y=.85;
      ctx.scene.add(farofa);
      mixer=new T.AnimationMixer(farofa);dogWalk=gltf.animations.find(a=>a.name==="walk");
      const clip=gltf.animations.find(a=>a.name.includes(roaming?"playing":"breathing"));
      if(clip)mixer.clipAction(clip).play();
      return true;
    });
    ready();
    return ready;
  }

  function progress(ctx:CampaignContext){
    return Math.min(marchLength-18,Math.max(36,(ctx.state.steps.policeMarchDistance??36)));
  }
  function organiser(ctx:CampaignContext){
    return {...marchPosition(progress(ctx),-.95),name:"Ícaro · blue folder"};
  }
  function clearParade(){
    drums.stop();
    if(!parade)return;
    for(const actor of [...parade.people,...parade.support,...parade.arrest])actor.dispose();
    for(const s of [...parade.boards,...parade.sets,parade.truck])s.dispose();
    parade.root.removeFromParent();parade=undefined;
  }
  function startParade(ctx:CampaignContext){
    const root=new T.Group();root.name="Marcha Maré Cheia · 40 marchers";ctx.scene.add(root);
    const people=Array.from({length:40},(_,i)=>actor(root,castIds[i%5],0,0,0,0,"walk",i*1.913));
    const boards=Array.from({length:5},()=>{const s=banners().finish({x:0,y:0,z:0,yaw:0});root.add(s.group);return s;});
    const truck=vehicleSet(ctx,marchStart,"sound");
    const stage=placeKit(ctx,rallyStage(),rally);
    const van=vehicleSet(ctx,supportVan,"support",supportVanYaw());
    const support=[actor(stage.group,"city-student",-1.15,.76,-2.25,.1),actor(stage.group,"protester-retiree",1.5,.76,-2.15,-.2)];
    for(const [post,a,b] of [[firstPost,"protester-teacher","protester-retiree"],[secondPost,"protester-drummer","protester-resident"]] as const){
      support.push(actor(root,a,post.x-1,ctx.ground(post.x-1,post.z),post.z,Math.PI/2),actor(root,b,post.x+1,ctx.ground(post.x+1,post.z),post.z,-Math.PI/2));
    }
    parade={root,people,boards,sets:[stage,van],truck,support,arrest:[],elapsed:0,groundAt:0};
  }
  function supportVanYaw(){return marchPosition(marchLength-26).yaw;}
  function march(ctx:CampaignContext,dt:number){
    const p=parade!;p.elapsed+=dt;p.groundAt-=dt;
    let d=progress(ctx);
    const stage=ctx.state.steps.policeStep??0;
    if(stage>=5 && stage<=8)d=Math.min(marchLength-18,d+dt*1.42);
    ctx.state.steps.policeMarchDistance=d;
    const sample=p.groundAt<=0;if(sample)p.groundAt=.35;
    for(let i=0;i<p.people.length;i++){
      const row=Math.floor(i/4),lane=i===0?-.95:((i%4)-1.5)*1.23;
      const a=i===0?organiser(ctx):marchPosition(d-row*1.74+Math.sin(i)*.25,lane);
      const actor=p.people[i], at=actor.root.position;
      at.set(a.x,sample?ctx.ground(a.x,a.z):at.y,a.z);actor.root.rotation.y=a.yaw;
      actor.pose=stage<5?"idle":d<marchLength-18&&stage<=8?"walk":i%7===0?"dance":"idle";
      dressForScene(actor);
      if(i%8===1){const board=p.boards[Math.floor(i/8)].group;board.position.copy(at);board.rotation.set(.03*Math.sin(p.elapsed*2.3+i),a.yaw, .065*Math.sin(p.elapsed*2.2+i));}
    }
    for(const person of p.support)dressForScene(person);
    const truck=marchPosition(Math.min(marchLength-12,d+7.5),-.4);
    p.truck.group.position.set(truck.x,ctx.ground(truck.x,truck.z),truck.z);p.truck.group.rotation.y=truck.yaw;
    drums.update(dt,distance(ctx.player,truck),!!ctx.soundEnabled?.()&&!ctx.state.flags.policeFramed);
    if(ctx.state.flags.policeFramed){
      if(!p.arrest.length){
        p.arrest.push(actor(p.root,"police-2",rally.x-.7,ctx.ground(rally.x-.7,rally.z),rally.z,1.3));
        p.arrest.push(actor(p.root,"protester-resident",rally.x+.55,ctx.ground(rally.x+.55,rally.z),rally.z,-1.3,"handsUp"));
      }
      const at=p.people.find(a=>distance(ctx.player,a.root.position)<1.4);
      shoveIn-=dt;
      if(at && shoveIn<=0 && ctx.player.mode==="foot"){
        shoveIn=5;at.pose="punch";ctx.hurt?.(2);ctx.say("Marcher","He's the one who spoke to Pinho. Get out of our march!");
      }
    }
  }
  /** The station's dialogue scenes: who stands where, and the camera, in the station's own metres. */
  const marks:Record<string,{leo?:[number,number,number,Pose?];ferraz?:[number,number,number,Pose?];pinho?:[number,number,number,Pose?];chief?:[number,number,number,Pose?];
    from:[number,number,number];to:[number,number,number]}>={
    // At the counter: Léo in front of the glass, Ferraz behind it.
    "desk-wide":{leo:[-2,1.9,Math.PI],ferraz:[-2.15,-.1,0],from:[.4,2.15,3.4],to:[-2.1,1.25,.9]},
    "desk-ferraz":{leo:[-2,1.9,Math.PI],ferraz:[-2.15,-.1,0],from:[-1.45,1.62,2.5],to:[-2.15,1.5,-.1]},
    "desk-leo":{leo:[-2,1.9,Math.PI],ferraz:[-2.15,-.1,0],from:[-1.25,1.72,.15],to:[-2,1.52,1.9]},
    // The interview room: the statement across the table, then the search by the door.
    "room-wide":{leo:[-3.4,-2.25,Math.PI,"seat"],pinho:[-3.97,-3.62,0,"seat"],from:[-1.75,1.75,-2.9],to:[-3.7,.95,-2.95]},
    "room-pinho":{leo:[-3.4,-2.25,Math.PI,"seat"],pinho:[-3.97,-3.62,0,"seat"],from:[-2.45,1.4,-1.5],to:[-3.97,1.05,-3.75]},
    "room-leo":{leo:[-3.4,-2.25,Math.PI,"seat"],pinho:[-3.97,-3.62,0,"seat"],from:[-4.95,1.4,-4.4],to:[-3.4,1.05,-2.12]},
    "room-search":{leo:[-2.95,-2.45,-Math.PI/2,"handsUp"],pinho:[-2.35,-2.45,-Math.PI/2],from:[-2.6,1.5,-4.25],to:[-2.65,1.1,-2.45]},
    "room-caught":{leo:[-2.95,-2.45,Math.PI/2],pinho:[-2.35,-2.45,-Math.PI/2],from:[-2.6,1.5,-4.25],to:[-2.65,1.25,-2.45]},
    "room-door":{leo:[-2.95,-2.45,Math.PI/2],pinho:[-2.35,-2.6,-Math.PI/2],ferraz:[-1.25,-2.85,-Math.PI/2],from:[-3.45,1.6,-3.45],to:[-1.6,1.45,-2.7]},
    // The deal through the bars of cell 01.
    "cell-chief":{leo:[1.91,-1.44,0],chief:[2.12,-.28,Math.PI],from:[2.045,1.69,-1.08],to:[2.12,1.59,-.28]},
    "cell-leo":{leo:[1.91,-1.44,0],chief:[2.12,-.28,Math.PI],from:[2.135,1.69,-.52],to:[1.91,1.59,-1.44]},
  };
  const home:[number,number,number][]=[[-2.15,-.1,0],[-2.73,-3.98,.5],[1.85,.25,Math.PI]];
  function stationShot(ctx:CampaignContext,name:string){
    station??=stationSet(ctx);
    const m=marks[name],o=station.built.group.position,[ferraz,pinho,chief]=station.staff,leo=station.leo;
    const put=(p:CastPerson,at:[number,number,number,Pose?]|undefined,i:number)=>{
      const [x,z,yaw,pose]=at??[...home[i],undefined];
      p.root.position.set(x,.08,z);p.root.rotation.y=yaw;p.pose=pose??"idle";p.table=pose==="seat";p.face=true;
      // The one the camera is on talks; the others listen. A held pose (hands up, seated) plays as itself: a gesture clip would stand the hips up.
      p.gesture=pose?undefined:name.endsWith(talker(p))?"talk":"idle";
    };
    const talker=(p:CastPerson)=>p===leo?"-leo":p===ferraz?"-ferraz":p===chief?"-chief":"-pinho";
    put(ferraz,m.ferraz,0);put(pinho,m.pinho,1);put(chief,m.chief,2);chief.root.visible=!!m.chief;
    leo.root.visible=!!m.leo;if(m.leo)put(leo,m.leo,0);
    if(m.chief){
      for(const [person,other,who] of [[chief,leo,"Coronel Bastos"],[leo,chief,"Léo"]] as const){
        person.perform??=performer(person,()=>other,actor=>{
          actor.vrm?.expressionManager?.setValue("aa",cellMouthOpening(who)*.85);
        });
      }
    }
    const cast=[leo,ferraz,pinho,chief];
    ctx.shot({x:o.x+m.from[0],y:o.y+m.from[1],z:o.z+m.from[2]},{x:o.x+m.to[0],y:o.y+m.to[1],z:o.z+m.to[2]},90,
      ()=>cast.every(p=>!p.root.visible||p.actor)?"ready":cast.some(p=>p.failedLoads)?"failed":"loading");
  }
  /** Ends a station scene: the staff back at their posts, the stand-in gone, the player's camera back. */
  function stationRelease(ctx:CampaignContext){
    if(station){
      for(const p of [station.leo,station.staff[2]]){
        p.perform=undefined;p.root.visible=false;
      }
      station.staff.forEach((p,i)=>{const [x,z,yaw]=home[i];p.root.position.set(x,.08,z);p.root.rotation.y=yaw;p.pose="idle";p.gesture=undefined;});
    }
    ctx.endShot?.();
  }
  if(import.meta.env.DEV)Object.assign(globalThis,{__stationShot:stationShot,__stationMarks:marks}); // scripts/station-stills.mjs
  function clearConvoy(){
    run?.dispose();run=undefined;
    column?.forEach(v=>v.dispose());column=undefined;
    aircraft?.dispose();aircraft=undefined;
  }
  /** The run is lost: a card says why, then the column starts again from the last place it was safe. */
  function retreat(ctx:CampaignContext,why:"tank"|"residents"){
    const s=ctx.state.steps,f=ctx.state.flags;
    ctx.clip?.("",why==="tank"?"The tank burned on the hill. Bastos called off the raid.":"Too many residents were hit. Bastos pulled the column out.");
    ctx.cue?.(done=>{
      s.policeConvoyDistance=Math.max(columnStart,s.raidRunFrom??0);
      delete s.raidTank;delete s.raidResidents;
      for(const key of ["raidResidentLine","raidEscortLine","raidRocketLine","raidTankHalf","raidTankLow"])delete f[key];
      clearConvoy();ctx.save();done();
    });
  }
  function boardAt(){return helicopterDoor;}
  function raidInsert(c:CampaignContext,name:"gate"|"yard"){
    const gate=name==="gate",z=ridge.z,x=ridge.x-29.5;
    c.cue?.(done=>{
      const y=c.ground(x,z+28);
      c.shot(gate?{x:x+6.1,y:y+3.4,z:z+22.2}:{x:x+4.2,y:y+2.55,z:z+22.4},
        gate?{x,y:y+1.3,z:z+31.7}:{x:x-.68,y:y+1.2,z:z+27.5},Infinity,undefined,true);
      done();
    });
    c.holdShot?.(.75);
    c.clip?.("raid-"+name+".mp4",gate?"The tank folds the gate under its tracks.":"Pinho’s officers pour out of the vans and into the yard.");
    c.cue?.(done=>{aircraft?.restoreView();done();});
  }
  function riding(ctx:CampaignContext,dt:number){
    const path=convoyPath!,f=ctx.state.flags;
    let m=Math.max(columnStart,ctx.state.steps.policeConvoyDistance??0);
    if(f.raidGateStart){m=path.gate-20;delete f.raidGateStart;}
    m=Math.min(path.length,m+dt*(m>path.gate-45?6:run?.speed(m)??12));
    ctx.state.steps.policeConvoyDistance=m;
    if(m>=path.gate-4.6&&!f.gateCrushed&&!f.raidGateInsert){
      f.raidGateInsert=true;raidInsert(ctx,"gate");
    }
    if(m>=path.gate&&!f.gateCrushed){
      f.gateCrushed=true;f.ridgeFront=true;ctx.state.steps.raidCheckpoint=RaidStage.Gate;
      ctx.say("Tank driver","Gate down. Tracks on tile.","POLICE");
      ctx.save();
    }
    return m;
  }
  function fly(ctx:CampaignContext,m:number,dt:number,aboard:boolean){
    const path=convoyPath!,s=ctx.state.steps,f=ctx.state.flags;
    // Over the middle of the column and looking past the tank, steep enough to see into a street between towers.
    const ahead=path.at(m+4),behind=path.at(m-30);
    const lift=T.MathUtils.smoothstep(m,columnStart,columnStart+48);
    const gateView=T.MathUtils.smoothstep(m,path.gate-40,path.length);
    const angle=(s.raidOrbit??0)*.10+.97;
    if(f.airRaid&&!f.airYardClear)s.raidOrbit=(s.raidOrbit??0)+dt;
    const landing=f.airYardClear?Math.min(1,(s.raidDescent=(s.raidDescent??0)+(ctx.scenePending?0:dt))/6):0;
    const descent=T.MathUtils.smoothstep(landing,0,1);
    airPos.set(T.MathUtils.lerp(muster.x,behind.x+2*Math.cos(behind.yaw),lift),0,T.MathUtils.lerp(muster.z,behind.z-2*Math.sin(behind.yaw),lift));
    airPos.y=ctx.ground(airPos.x,airPos.z)+1.36+lift*36;
    const ox=ridge.x+Math.cos(angle)*35,oz=ridge.z+8+Math.sin(angle)*32;
    const orbitY=Math.max(ctx.ground(ox,oz)+12,ctx.ground(ridge.x,ridge.z)+31);
    airPos.set(T.MathUtils.lerp(airPos.x,ox,gateView),T.MathUtils.lerp(airPos.y,orbitY,gateView),T.MathUtils.lerp(airPos.z,oz,gateView));
    const orbitBlend=T.MathUtils.smoothstep(s.raidOrbit??0,0,5);
    const tank=path.at(m);
    ahead.x=T.MathUtils.lerp(ahead.x,tank.x,gateView);ahead.z=T.MathUtils.lerp(ahead.z,tank.z,gateView);
    airFocus.set(T.MathUtils.lerp(ahead.x,ridge.x-8,orbitBlend),T.MathUtils.lerp(ctx.ground(ahead.x,ahead.z)+1.3,ctx.ground(ridge.x,ridge.z)+1,orbitBlend),T.MathUtils.lerp(ahead.z,ridge.z+12,orbitBlend));
    airFocus.x=T.MathUtils.lerp(muster.x+2,airFocus.x,lift);
    airFocus.z=T.MathUtils.lerp(muster.z+8,airFocus.z,lift);
    // The pilot tracks the dismount from outside the gate before widening into the gun orbit.
    const lead=squad?.lead();
    if(lead&&f.gateCrushed&&!f.airYardClear){
      const age=s.raidSquadTime??0;
      const follow=T.MathUtils.smoothstep(age,0,3)*(1-T.MathUtils.smoothstep(s.raidOrbit??0,5,15));
      airPos.x=T.MathUtils.lerp(airPos.x,lead.x+10,follow);
      airPos.y=T.MathUtils.lerp(airPos.y,lead.y+14,follow);
      airPos.z=T.MathUtils.lerp(airPos.z,lead.z+12,follow);
      airFocus.x=T.MathUtils.lerp(airFocus.x,lead.x,follow);
      airFocus.y=T.MathUtils.lerp(airFocus.y,lead.y+1,follow);
      airFocus.z=T.MathUtils.lerp(airFocus.z,lead.z,follow);
    }
    if(descent){
      airFocus.lerp(new T.Vector3(policeTouchdown.x,airFocus.y,policeTouchdown.z+20),descent);
      airPos.lerp(new T.Vector3(policeTouchdown.x,ctx.ground(policeTouchdown.x,policeTouchdown.z)+1.36,policeTouchdown.z),descent);
    }
    aircraft??=raidHelicopter(ctx);aircraft.update(ctx,dt,airPos,airFocus,aboard);
    if(f.airRaid){
      van.copy(column![1].group.position);van.y+=1.4;
      ctx.raidTargets={eye:aircraft.eye,van,hit:aircraft.hit,officerHit:squad?.officerHit};
    }
  }
  function update(ctx:CampaignContext,dt:number,showParade:boolean,detained:boolean,enRoute:boolean){
    locked=detained;
    if(distance(ctx.player,policeStation)<95){station??=stationSet(ctx);station.door.group.position.x=locked?cellGate.closed:cellGate.open;}
    else if(station){station.dispose();station=undefined;}
    const marchVisible=ctx.state.opening==="routes" && (showParade||ctx.state.flags.policeFramed) && distance(ctx.player,secondPost)<340;
    if(marchVisible){if(!parade)startParade(ctx);march(ctx,dt);}else clearParade();
    // The raid column: parked on Rua Gustavo Sampaio at the muster, then driving under the door gun.
    const marshaling=ctx.state.steps.policeStep===10;
    const aboard=enRoute&&!!ctx.state.flags.convoyRiding;
    if(!aboard)ctx.raidTargets=undefined;
    const near=(marshaling||enRoute)&&!ctx.state.flags.policeClosed&&(aboard||distance(ctx.player,boardAt())<400);
    if(near){
      convoyPath??=motorPoolRoute();
      column??=columnOrder.map(([kind],i)=>{
        const vehicle=vehicleSet(ctx,muster,kind,0,i===1?"ferraz":undefined);
        vehicle.group.name="DOPA column "+(i+1)+" "+kind;
        return vehicle;
      });
      // Radio chatter does not stop a column under fire. A scene at the gate does, and so does losing the tank.
      const before=Math.max(columnStart,ctx.state.steps.policeConvoyDistance??0);
      const held=run?.failing||ctx.scenePending&&(!ctx.state.flags.raidGunFree||before>convoyPath.gate-45);
      const m=aboard?riding(ctx,held?0:dt):before;
      column.forEach((v,i)=>{
        if(run?.wrecked(i))return;
        const p=convoyPath!.at(m-columnOrder[i][1]);v.group.position.set(p.x,ctx.ground(p.x,p.z),p.z);v.group.rotation.y=p.yaw;
      });
      if(aboard&&ctx.state.flags.gateCrushed){
        squad??=raidSquad(ctx);
        squad.yard(dt,[column[1].group.position,column[3].group.position]);
        if(!ctx.state.flags.raidYardInsert&&(ctx.state.steps.raidSquadTime??0)>=3.3){
          ctx.state.flags.raidYardInsert=true;raidInsert(ctx,"yard");
        }
      }
      fly(ctx,m,dt,aboard);
      if(aboard&&aircraft){
        const f=ctx.state.flags;
        // The door gun is Léo's from the moment the helicopter is over the column.
        if(!f.raidGunFree&&m>columnStart+44){
          f.raidGunFree=true;
          ctx.say("Pilot","Léo, the Batuque’s yours. Yellow marks are Corujas. Everyone else lives here.","POLICE");
        }
        run??=raidRun(ctx,convoyPath,()=>column?.map(v=>v.group)??[],()=>aircraft?.hit());
        aircraft.impact=at=>run?.impact(at);
        run.update(held?0:dt,m,aircraft.eye,dt);
        if(run.lost&&!ctx.scenePending)retreat(ctx,run.lost);
      }
    }else if(column)clearConvoy();
    if(ctx.state.track==="police"&&ctx.state.steps.raidCheckpoint===RaidStage.Landed&&!ctx.state.flags.poolScene){
      squad??=raidSquad(ctx);squad.onFoot(dt);
    }else if(!aboard&&squad){squad.dispose();squad=undefined;}
  }
  function ensureHeli(ctx:CampaignContext){
    if(!chopper){chopper=airframe(true);chopper.rotorBlur(1);ctx.scene.add(chopper.g);}
    return chopper;
  }
  function positionCast(ctx:CampaignContext,id:string,x:number,y:number,z:number,yaw:number,pose:Pose="idle"){
    let p=finalCast.find(person=>person.id===id);
    if(!p){p=actor(ctx.scene,id,x,y,z,yaw,pose,0);p.forced=true;finalCast.push(p);}
    p.root.position.set(x,y,z);p.root.rotation.set(0,yaw,0);p.pose=pose;
    p.root.visible=true;p.hideBody=false;p.preload=false;
    return p;
  }
  /** The police ending where it happens: the compound helipad, the DOPA holding cell and the yacht at the marina. */
  function film(ctx:CampaignContext){
    let padScene:ReturnType<typeof helipadScene>|undefined,padVan:Prop|undefined;
    const deckExtras:CastPerson[]=[];
    const cellEye=new T.Vector3(),cellAim=new T.Vector3();
    const cellLight=new T.PointLight(0xffebce,16,5,2);
    let hour:number|undefined;
    let scene="",shotY=NaN,dog:ShotAsset|undefined;
    const ease=(t:number,from:number,to:number)=>{const a=Math.max(0,Math.min(1,(t-from)/(to-from)));return a*a*(3-2*a);};
    function look(from:[number,number,number],to:[number,number,number],y:number,cut:boolean){
      // Aim once per cut, and again if the ground under the scene arrives late.
      if(!cut&&Math.abs(y-shotY)<.02)return;
      shotY=y;ctx.shot({x:from[0],y:y+from[1],z:from[2]},{x:to[0],y:y+to[1],z:to[2]},60,dog);
    }
    function shot(id:string,t:number,_speaker?:string,mouth=0){
      const cut=id!==scene;
      if(cut){scene=id;for(const a of finalCast)a.root.visible=false;}
      // Keep the outgoing location behind the intertitle until the next camera is ready.
      if(id==="police-night"||id==="police-sunday"||id==="police-leo-fate"||id==="police-luana-fate")return true;
      const pad=policePad;
      if(onHelipad(id)){
        if(!padScene){
          ctx.travel(terrace);
          Object.assign(ctx.state.flags,{gondolaChase:true,tomeKey:true});
          padScene=helipadScene(ctx);
          dog=bringFarofa(ctx,{x:pad.x-6.25,y:ctx.ground(pad.x,pad.z),z:pad.z+.5},false);
          padVan=vehicleSet(ctx,{x:pad.x-6.4,z:pad.z-5.1},"armour",Math.PI);
        }
        const h=ensureHeli(ctx);
        h.g.position.set(policeTouchdown.x,ctx.ground(policeTouchdown.x,policeTouchdown.z)+1.36,policeTouchdown.z);h.g.rotation.y=-Math.PI/2;
        h.rotor.rotation.y=t*31;h.tail.rotation.x=t*37;h.beacons.forEach((m,i)=>m.visible=Math.floor(t*4+i)%2===0);
        if(id==="police-van"&&dogWalk&&mixer&&!mixer.existingAction(dogWalk)?.isRunning()){mixer.stopAllAction();mixer.clipAction(dogWalk).play();}
        padScene.shot(id.slice(7),cut,mouth,t,dog,farofa);
      }else if(id==="police-arrest"||id==="police-cell"||id==="police-bars"){
        hour=21;
        if(padScene){padScene.dispose();padScene=undefined;padVan?.dispose();padVan=undefined;}
        if(cut&&distance(ctx.player,cell)>40)ctx.travel(cell,0);
        station??=stationSet(ctx);
        for(const person of station.staff)person.root.visible=false; // Ferraz is on the yacht
        const o=station.built.group.position,y=o.y+.08,at=(x:number,z:number)=>[o.x+x,o.z+z] as const;
        const inCell=id!=="police-arrest",[lx,lz]=inCell?at(1.36,-3.1):at(2.25,-2.45),[dx,dz]=inCell?at(2.05,-2.85):at(2.45,-1.25); // in the cell Léo is on the bunk's edge
        station.door.group.position.x=cellGate.open+(cellGate.closed-cellGate.open)*(inCell?1:ease(t,2.4,3.6));
        if(cut){
          if(!cellLight.parent)station.built.group.add(cellLight);
          cellLight.position.set(2.5,2.35,-1.75);
          if(!dog||!inCell||!farofa)dog=bringFarofa(ctx,{x:dx,y,z:dz},false);
          if(!inCell)look([o.x+2.7,1.55,o.z+.95],[o.x+2.35,.8,o.z-1.9],y,true);
        }
        if(id==="police-bars"&&cut){
          look([o.x+2.20,1.10,o.z-.17],[o.x+2.20,1.13,o.z-2.4],y,true);
        }else if(id==="police-cell"){
          const push=ease(t,0,5);
          cellEye.set(o.x+2.30+.33*push,y+1.38-.20*push,o.z+.35-1.83*push);
          cellAim.set(o.x+1.73,y+.74,o.z-3);
          if(cut)ctx.shot(cellEye,cellAim,60,dog);
        }
        positionCast(ctx,"leo",lx,y,lz,inCell?.5*Math.PI:Math.atan2(dx-lx,dz-lz),inCell?"sit":"idle");
        if(!inCell){
          const [px,pz]=at(3.5,-.2),[qx,qz]=at(1.35,.1);
          positionCast(ctx,"police-2",px,y,pz,-2.2);positionCast(ctx,"police-1",qx,y,qz,2.6);
        }
        if(farofa){farofa.position.set(dx,y,dz);farofa.rotation.y=Math.atan2(lx-dx,lz-dz);}
      }else if(id==="police-rail"||id==="police-yacht"||id==="police-last"){
        hour=15;
        // Berth metres: the aft deck is around z -17, the quay is behind the camera.
        const stern=yachtShot(),h=ensureHeli(ctx),above=atBerth(-9,-17),mid=atBerth(-.12,-14.65);
        if(cut){
          if(distance(ctx.player,yachtQuay)>40)ctx.travel(yachtQuay);
          ++dogTake;farofa?.removeFromParent();farofa=undefined;mixer?.stopAllAction();mixer=undefined;dog=undefined;
          if(id==="police-rail"){
            const eye=atBerth(1.82,-13.18),aim=atBerth(1.82,-10.05);
            look([eye.x,1.04,eye.z],[aim.x,1.17,aim.z],stern.y,true);
          }else{
            const close=id==="police-last",eye=close?atBerth(.08,-13.42):atBerth(.20,-11.95);
            look([eye.x,close?1.48:1.65,eye.z],[mid.x,close?1.30:1.22,mid.z],stern.y,true);
          }
        }
        // Keep ambient doubles and passers-by out of the couple’s two-shot.
        for(const p of people)if(p.kind==="district"&&!p.hideBody&&Math.hypot(p.position.x-mid.x,p.position.z-mid.z)<6){
          deckExtras.push(p);p.hideBody=true;
        }
        for(const [who,x,z] of [["luana",.25,-14.60],["tome",-.48,-14.75],["ferraz",1.3,-17.3],["protester-drummer",-1.9,-18.2],
          ["police-2",1.9,-15.2],["police-1",-.4,-18.8]] as const){
          const p=atBerth(x,z);
          const target=who==="luana"?atBerth(-.48,-14.12):who==="tome"?atBerth(.25,-14.18):mid;
          const pose=id==="police-last"&&(who==="luana"||who==="tome")?"idle":"dance";
          positionCast(ctx,who,p.x,stern.y,p.z,Math.atan2(target.x-p.x,target.z-p.z),pose);
        }
        h.g.rotation.y=-.47;h.g.position.set(above.x,stern.y+5.5+.15*Math.sin(t*1.6),above.z);
        h.rotor.rotation.y=t*31;h.tail.rotation.x=t*37;
      }
      for(const a of finalCast)dressForScene(a);
      mixer?.setTime(t);
      return true;
    }
    return {get hour(){return hour;},shot,dispose(){cellLight.removeFromParent();cellLight.dispose();for(const p of deckExtras)p.hideBody=false;padScene?.dispose();padVan?.dispose();clearEnding();station?.staff.forEach((person,i)=>person.root.visible=i!==2);}};
  }
  function clearEnding(){
    ++dogTake;farofa?.removeFromParent();mixer?.stopAllAction();farofa=undefined;mixer=undefined;
    for(const a of finalCast)a.dispose();finalCast=[];
    if(chopper){chopper.dispose();chopper=undefined;}
  }
  /** The ride is over: the gate is down and the column has pulled up behind the tank. */
  function convoyReady(ctx:CampaignContext){
    return !!convoyPath&&!!ctx.state.flags.gateCrushed&&(ctx.state.steps.policeConvoyDistance??0)>=convoyPath.length;
  }
  return {roadUsers:(out:Pick<T.Vector3,"x"|"y"|"z">[])=>aircraft?.roadUsers(out),organiser,update,disembark:clearConvoy,convoyReady,boardAt,gateAt:()=>(convoyPath??=motorPoolRoute()).gate,stationShot,stationRelease,hurtStaff:()=>station?.staff.some(person=>person.health<100)??false,film,
    blocks(x:number,z:number,r:number){
      if(aircraft?.blocks(x,z,r))return true;
      if(!station)return false;
      const door=station.door.group.position;
      return station.built.blocks(x,z,r) || (Math.abs(x-policeStation.x-door.x)<cellGate.width/2+r && Math.abs(z-policeStation.z-door.z)<.04+r);
    },
    heightAt(x:number,z:number){return station?.built.heightAt(x,z);},
    dispose(){squad?.dispose();clearParade();clearEnding();clearConvoy();if(station){station.dispose();station=undefined;}}
  };
}

// The column, nose first: how far each vehicle runs behind the tank's nose. The squad pickup is third.
const columnOrder:[VehicleKind,number][]=[["tank",0],["armour",13],["squad",25],["armour",36],["escort",47],["escort",56]];
const columnStart=103; // Leave the helicopter boarding point clear behind the last patrol car.
// The convoy and the player's road guidance use the same city road graph. The last leg runs
// straight through the front gate into the yard, where the tank stops.
function motorPoolRoute(){
  const gatePoint=mark(-29.5,28,"gate");
  const points=[...region.route(muster,compoundGate),[gatePoint.x,gatePoint.z],[gatePoint.x,gatePoint.z-12]] as [number,number][];
  const legs:{x:number;z:number;dx:number;dz:number;start:number;length:number}[]=[];
  let total=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,length=Math.hypot(dx,dz);
    if(length<.01)continue;
    legs.push({x,z,dx:dx/length,dz:dz/length,start:total,length});total+=length;
  }
  const gate=legs.find(l=>Math.abs(l.x-gatePoint.x)<.01&&Math.abs(l.z-gatePoint.z)<.01)?.start??total-12;
  return {length:total,gate,gatePoint,at(distance:number){
    const d=Math.max(0,Math.min(total,distance)),leg=legs.find(l=>l.start+l.length>=d);
    return leg?{x:leg.x+leg.dx*(d-leg.start),z:leg.z+leg.dz*(d-leg.start),yaw:Math.atan2(leg.dx,leg.dz)}:{...muster,yaw:0};
  }};
}
