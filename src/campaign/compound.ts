import {photoNote,photoPlace} from "./pool-photo";
import {tieFarofa} from "./kennel-tether";
import {swimmerSpots,waterline} from "./courtyard-water";
import {eastWicket,eastStair,kennelLanding,parcelHeight,poolLanding,rearLanding} from "../world/coruja-site";
import {suiteMarks,suiteLevel} from "./coruja-house";
import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import dogUrl from "../client/assets/home/dog.glb?url";
import { CastPerson } from "../client/cast-person";
import { ridge, mark, makeRidgeSet, compoundGate,eastGate,terrace,kennel,annex,vault,gen,dinner } from "./coruja-set";
import { airDefender, makeGuard, clearGuards, isRivalAssault, rivalLeft, assaultTuning, type GuardPost } from "./coruja-crew";
import {raidEntryClear,raidEye,raidMarker,raidOpening,raidPacing,revealRaidCast} from "./raid-combat";
import { crewNav, type CrewNav } from "./crew-nav";
import { landing, poolDoor } from "./raid-checkpoint";
import { rivalAssault } from "./rival-assault";
import { compoundResidents } from "./compound-residents";
import { climbTuning,convoyWalk,frontWalk,stairWalk,saveRivalRecovery } from "./rival-climb";
import type {CampaignContext,MissionAction,MissionRoute,Place,Point3,ShotAsset} from "./types";

export { compoundGate,eastGate,terrace,dinner } from "./coruja-set";
let activeSet:ReturnType<typeof makeRidgeSet>|undefined;
export function showRidge(scene:T.Scene) {
  if(!activeSet){activeSet=makeRidgeSet();scene.add(activeSet.group);}
  return activeSet;
}
/** World streaming also follows a pilot who leaves Léo on the ground. */
export function streamCompound(scene:T.Scene,x:number,z:number){
  const near=Math.hypot(x-ridge.x,z-ridge.z)<730;
  if(near)showRidge(scene);
  if(activeSet)activeSet.group.visible=near;
}
export function compoundRoof(x:number,z:number){
  if(!activeSet)return;
  const lx=x-ridge.x,lz=z-ridge.z;
  if(lx>-36&&lx<-18.9&&lz>-27.3&&lz<-12)return activeSet.deckY+poolLanding+suiteLevel+4.8;
  if(lx>-20&&lx<20&&lz>-33&&lz<-25)return activeSet.deckY+rearLanding+9.5;
}
export function compoundHeight(x:number,z:number) {
  return Math.abs(x-ridge.x)<67&&Math.abs(z-ridge.z)<40?activeSet?.heightAt(x,z):undefined;
}
export function compoundBlocks(x:number,z:number,r:number,y?:number) {
  return Math.abs(x-ridge.x)<115+r&&Math.abs(z-ridge.z)<150+r&&!!activeSet?.blocks(x,z,r,y);
}
const posts:[string,string,number,number,number,number?][]=[
  ["bell","coruja-rider",-30,23,.1],["hut","coruja-young",-20,19,1.02],
  ["tower","coruja-young",32,23,.7,9.39],["cars","coruja-rider",-12,11,.45],
  ["yard","coruja-lieutenant",5,14,1.6],["hall","coruja-big",-5,.4,0],
  ["safe","coruja-young",4,-5,0],["annex","coruja-big",14,-6,1],
  ["east","coruja-rider",28,3,1.45],["approach-left","coruja-big",-34,31,0],["approach-right","coruja-rider",-25,31,0],
  ["lane","coruja-young",39,9,1.5],["roof-lookout","coruja-lieutenant",30,27,0,4.6],
];
export const compoundGuardKeys=posts.map(([name])=>"ridge-"+name);
const post=(key:string,skin:string,x:number,z:number,yaw:number,height=0):GuardPost=>({...mark(x,z,key),key:"ridge-"+key,skin,yaw,height});
const fightMark=mark(-4,9,"Alto da Coruja · courtyard");
const dist=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
function act(at:Place,label:string,use:(ctx:CampaignContext)=>void,radius=3):MissionAction{
  return {at,label,radius,use:ctx=>{if(ctx.player.mode==="foot"&&dist(ctx.player,at)<=radius&&!ctx.state.ending)use(ctx);}};
}
export const photoAction=act(photoPlace,"Inspect the framed photo on the wall",ctx=>{
  if(ctx.state.flags.poolPhotoTaken)return;
  const frame=showRidge(ctx.scene).photo.root;
  const front=frame.getWorldDirection(new T.Vector3());
  const focus=new T.Box3().setFromObject(frame).getCenter(new T.Vector3());
  const eye=focus.clone().addScaledVector(front,1.08);eye.y+=.12;
  ctx.shot(eye,focus,Infinity,undefined,true);
  ctx.state.flags.poolPhotoTaken=true;
  (ctx.state.notes??={}).C11=photoNote;
  ctx.clue("C11",photoNote);
  // Only now does Léo have a reason to ask Nando about the date on the print.
  const askNando=()=>{
    ctx.say("Léo","August.");
    ctx.say("Léo","Nando, there's a photo of Luana here. She's in Tomé's arms. Did you know?");
    ctx.say("Nando","People on the morro say Luana was at Tomé's baile in August. I'm sorry, irmão.");
    ctx.say("Léo","I thought she was scared of him. God, Nando... They were together before that package ever came.");
  };
  if(ctx.makeCall)ctx.makeCall("Nando",askNando);else askNando();
  ctx.holdShot?.(.75);
  ctx.cue?.(done=>{ctx.endShot?.();done();});
  ctx.save();
},1.85);
export const gangKennel={...mark(19.65,10,"Farofa’s kennel"),arrivalHeading:Math.PI/2};
const liftLatch=(ctx:CampaignContext)=>{
  if(ctx.state.flags.farofaFree)return;
  ctx.state.flags.farofaFree=true;ctx.say("Léo","Farofa! Easy, menino. I kept your bit of the sofa.");ctx.save();
};
const freeDog=act(kennel,"Lift the kennel latch",liftLatch,4);
const gangFreeDog=act(gangKennel,"Lift the kennel latch",liftLatch,2.2);
const freeGirl=act(annex,"Unlock Luana’s door with Tomé’s key",ctx=>{
  if(ctx.state.flags.luanaFree||!ctx.state.flags.tomeKey)return;
  ctx.state.flags.luanaFree=true;ctx.say("Luana","The champagne? He gave it to me. Put that key away, Léo. We've still got company.");ctx.save();
});
function bySafe(ctx:CampaignContext){return ctx.player.x<ridge.x+8.75&&ctx.player.z>ridge.z-8.75&&dist(ctx.player,vault)<=3;}
const openSafe=act(vault,"Open the office safe",ctx=>{
  if(ctx.state.flags.ridgeSafe||!ctx.state.flags.tomeKey)return;
  if(!bySafe(ctx)){ctx.say("Léo","The safe opens from inside the office.");return;}
  if(!ctx.state.clues.includes("C6")){
    if(ctx.state.steps.safeSeconds===undefined){ctx.state.steps.safeSeconds=0;ctx.say("Léo","No code. This old dial’s got to catch eventually. Stay close.");ctx.save();return;}
    if(ctx.state.steps.safeSeconds<60){ctx.say("Léo","Hold on. I can feel the last tumbler.");return;}
  }
  ctx.state.flags.ridgeSafe=true;ctx.earn(240000);ctx.say("Léo","Two hundred and forty thousand. And there’s the rest of Moacir’s gold.");ctx.save();
});
const openEast=act(eastGate,"Unhook the east wicket",ctx=>{
  ctx.state.flags.ridgeEast=true;if(isRivalAssault(ctx.state))ctx.state.flags.ridgeCommitted=true;
  if(ctx.state.track==="rival")ctx.say("Nando","That gate squeaks louder than my aunt’s TV. Easy, irmão.","AURÉLIO");ctx.save();
},4);
const openFront=act(compoundGate,"Open the Alto da Coruja gate",ctx=>{
  ctx.state.flags.ridgeFront=true;ctx.say("Pinho","Gate’s open. Ferraz wants Tomé on his feet.");ctx.save();
},6);
export function yardSecured(steps:Record<string,number>){
  return ["bell","cars","yard","hall"].filter(key=>steps["ridge-"+key]===0).length>=3;
}
export function compoundObjective(ctx:CampaignContext):MissionAction|undefined {
  const f=ctx.state.flags;
  if(f.gondolaChase||f.gondolaDone)return;
  const rival=isRivalAssault(ctx.state),police=f.policeAssault&&ctx.state.track==="police";
  if(!rival&&!police)return;
  if(rival&&!f.ridgeEast){
    if(dist(ctx.player,eastGate)<=4)return openEast;
    const upper=ctx.player.x>ridge.x+32&&ctx.player.z<eastGate.z;
    const front=dist(ctx.player,compoundGate)<7;
    const cue=front?"Front gate locked · back to the road":upper?"Down the steps":ctx.player.x>ridge.x+35?
      "Up the ramp and left":ctx.player.x>ridge.x+25?"Left around the corner":"Follow gold arrows around the wall";
    return {...openEast,label:cue+" · Unhook the east wicket",footpath:upper?stairWalk:front?frontWalk:convoyWalk};
  }
  if(police&&!f.ridgeFront)return openFront;
  if(rival&&!f.farofaFree)return ctx.state.track==="gang"?gangFreeDog:freeDog;
  if(rival?rivalLeft(ctx.state)>0:!yardSecured(ctx.state.steps))return act(fightMark,"Drive Os Corujas out of the yard",c=>c.say("Léo","The yard crew still holds the house. Get behind something."),8);
  if(!f.poolPhotoTaken)return photoAction;
  if(ctx.state.track==="gang")return;
  if(rival&&!f.luanaFree)return freeGirl;
  if(rival&&!f.ridgeSafe){
    const elapsed=ctx.state.steps.safeSeconds;
    return elapsed!==undefined && elapsed<60 && !ctx.state.clues.includes("C6")
      ? {...openSafe,label:"Hold the office · "+Math.ceil(60-elapsed)+" s on the lock"}:openSafe;
  }
}
export function createCompound(){
  let set:ReturnType<typeof makeRidgeSet>|undefined,luana:CastPerson|undefined,dog:T.Group|undefined;
  let mixer:T.AnimationMixer|undefined,dogTried=false,retryDog=0,alarm=false,clock=0,waves=0,lastWave=0;
  let untieFarofa:(()=>void)|undefined;
  const bathers:CastPerson[]=[];
  let swimTime=0;
  const guards:ReturnType<typeof makeGuard>[]=[];
  let airTime=0,airArrival=0,reliefReadyAt=0;
  let airBriefing:ReturnType<typeof raidOpening>|undefined;
  const relief:GuardPost[]=[];
  const airEntries=[mark(-35,38,"Gate road"),mark(-33,29,"Gatehouse"),mark(40,11,"East lane"),
    mark(38,-2,"East lane bend"),mark(-22,-9,"Bedroom stair"),mark(10,-10,"Annex doors")];
  function addGuard(ctx:CampaignContext,role:GuardPost){
    const g=makeGuard(ctx,role);
    if(ctx.state.track==="police"&&(ctx.state.flags.convoyRiding||ctx.state.flags.policeAssault)&&g.p.health>0){
      g.p.root.visible=false;g.p.preload=true;
    }
    guards.push(g);
  }
  function revealPolice(ctx:CampaignContext,eye:Point3){
    if(clock<airArrival)return;
    const air=!!ctx.raidTargets;
    const pending=guards.filter(g=>g.p.health>0&&!g.p.root.visible&&g.p.actor&&!g.post.boss&&(!air||airDefender(g.post)));
    for(const g of pending){
      const at=g.p.root.position;
      const spot=[at,...(air?airEntries:[])].find(spot=>{
        const feet={x:spot.x,y:"y" in spot?spot.y as number:ctx.ground(spot.x,spot.z),z:spot.z};
        return (spot===at||!compoundBlocks(feet.x,feet.z,.35))&&
          !guards.some(other=>other.p.root.visible&&dist(other.p.root.position,feet)<1.4)&&
          raidEntryClear(ctx,eye,feet);
      });
      if(!spot)continue;
      if(spot!==at){
        at.set(spot.x,ctx.ground(spot.x,spot.z),spot.z);
        Object.assign(g.post,{x:at.x,z:at.z,height:0});
      }
      revealRaidCast(g.p,eye);airArrival=clock+raidPacing.arrivalGap;
      return;
    }
  }
  let distant=true,nav:CrewNav|undefined,fight:ReturnType<typeof rivalAssault>|undefined;
  let residents:ReturnType<typeof compoundResidents>|undefined;
  let wicketArrow:T.Mesh|undefined;
  const arrowHeight=kennelLanding+2.45;
  function build(ctx:CampaignContext){
    set=showRidge(ctx.scene);
    wicketArrow=raidMarker(set.group,"objective",arrowHeight);
    wicketArrow.position.x=eastWicket.x+.7;
    wicketArrow.position.z=eastStair.landingZ;
  }
  const inSuite=(ctx:CampaignContext)=>!alarm&&!ctx.state.ending&&
    !["ridgeCaptured","policeAssault","rivalAssault","luanaMoved","luanaFree","tomeKey","ransomPaid","gondolaChase","gondolaDone"].some(key=>ctx.state.flags[key]);
  function atSuite(person:CastPerson,id:"tome"|"luana"){
    const at=suiteMarks[id],other=suiteMarks[id==="tome"?"luana":"tome"];
    person.root.position.set(ridge.x+at.x,set!.deckY+poolLanding+suiteLevel,ridge.z+at.z);
    person.root.rotation.y=Math.atan2(other.x-at.x,other.z-at.z);
    person.pose="idle";person.gesture=id==="tome"?"talk":"idle";
  }
  function people(ctx:CampaignContext) {
    const f=ctx.state.flags;
    if(!isRivalAssault(ctx.state))for(const row of posts)addGuard(ctx,post(...row));
    if(!f.policeAssault&&!f.rivalAssault&&!f.tomeKey){
      guards.push(makeGuard(ctx,{...post("tome","tome",-1,-16.1,0),boss:true}));
    }
    if(!f.luanaMoved || f.rivalAssault || f.policeAssault){
      luana=new CastPerson("luana","guest",ctx.scene,14);
      luana.face=true;
      luana.root.position.set(annex.x,ctx.ground(annex.x,annex.z),annex.z-4.4);luana.pose=f.luanaFree?"idle":"cower";
    }
  }
  function loadHound():ReturnType<ShotAsset>{
    if(dog)return "ready";
    if(set&&!dogTried&&performance.now()>=retryDog){
      dogTried=true;
      const parent=set!.group;
      void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dogUrl).then(({scene,animations})=>{
        if(!set||set.group!==parent)return;
        dog=scene;dog.name="Farofa";dog.position.set(25,parcelHeight(25,10),10);dog.rotation.y=-Math.PI/2;parent.add(dog);
        mixer=new T.AnimationMixer(dog);
        const idle=animations.find(a=>a.name==="idle-breathing")??animations[0];
        if(idle)mixer.clipAction(idle).play();
      }).catch(()=>{dogTried=false;retryDog=performance.now()+2000;});
    }
    return retryDog?"failed":"loading";
  }
  function poolGuests(ctx:CampaignContext,dt:number,occupied:boolean){
    if(occupied&&!bathers.length){
      for(const id of ["bikini-ipanema","bikini-barra","bikini-leme"]){
        const guest=new CastPerson(id,"pool guest",ctx.scene);
        bathers.push(guest);
      }
    }
    swimTime+=dt;
    const spots=swimmerSpots(swimTime);
    bathers.forEach((guest,i)=>{
      guest.root.visible=occupied;
      if(!occupied)return;
      const spot=spots[i];
      guest.swimAt(spot.pose,ridge.x+spot.x,ridge.z+spot.z,spot.yaw,set!.deckY+poolLanding+waterline,spot.time);
    });
  }
  function spawnWave(ctx:CampaignContext,index:number){
    const gate=index%2===0,skins=["coruja-rider","coruja-young","coruja-big","coruja-rider"];
    for(let i=0;i<4;i++){
      const [x,z,yaw]=gate?[-36+i*2,25,Math.PI]:[38,7+i*1.6,-Math.PI/2];
      const role={...post("relief-"+(index*4+i+1),skins[i],x,z,yaw),hunt:true};
      if(ctx.state.steps[role.key]!==0){
        if(ctx.raidTargets)relief.push(role);
        else addGuard(ctx,role);
      }
    }
  }
  function clearFight(){residents?.dispose();residents=undefined;fight?.dispose();fight=undefined;nav=undefined;
    if(import.meta.env.DEV)Object.assign(globalThis,{__rivalFight:undefined});}
  function clearPeople(){airBriefing?.dispose();airBriefing=undefined;relief.length=0;airTime=airArrival=reliefReadyAt=0;clearFight();for(const b of bathers)b.dispose();bathers.length=0;clearGuards(guards);luana?.dispose();luana=undefined;}
  const route:MissionRoute & {dogStatus:ShotAsset;drop():boolean;castHit(person:CastPerson,at:Point3,killed:boolean):void}={
    dogStatus:loadHound,
    drop:()=>fight?.drop()??false,
    castHit(person,at,killed){if(!residents?.hit(person,at,killed))fight?.castHit(person);},
    fired(ctx){if(fight?.left)ctx.state.flags.rivalAlarm=true;},
    objective:compoundObjective,
    actions(ctx){
      if(ctx.state.opening!=="routes"||ctx.state.ending||ctx.state.flags.gondolaChase||ctx.state.flags.gondolaDone)return [];
      const f=ctx.state.flags,inside=f.rivalAssault||f.policeAssault,actions:MissionAction[]=[];
      if(set&&inSuite(ctx)){
        const at=suiteMarks.camera,look=suiteMarks.target;
        actions.push(act(mark(at.x,at.z,"Upper house"),"View Tomé and Luana above the courtyard",c=>{
          const y=set!.deckY+poolLanding+suiteLevel;
          const actor=guards.find(g=>g.post.boss)?.p;
          c.shot({x:ridge.x+suiteMarks.shot.x,y:y+2.45,z:ridge.z+suiteMarks.shot.z},
            {x:ridge.x+look.x,y:y+1.27,z:ridge.z+look.z},8,
            ()=>actor?.actor&&luana?.actor?"ready":actor?.failedLoads||luana?.failedLoads?"failed":"loading",true);
        },3.4));
      }
      if(!f.ridgeEast&&!f.ridgeCommitted&&inside)actions.push(openEast);
      if(inside && !f.ridgeNoiseOff)actions.push(act(gen,"Switch off the yard alarm",c=>{c.state.flags.ridgeNoiseOff=true;c.say("Léo","The yard’s gone quiet. Farofa can hear me now.");c.save();}));
      if(f.rivalAssault && !f.farofaFree)actions.push(ctx.state.track==="gang"?gangFreeDog:freeDog);

      if(f.rivalAssault && f.tomeKey && !f.ridgeSafe)actions.push(openSafe);
      return actions;
    },
    update(ctx,dt){
      const f=ctx.state.flags,near=dist(ctx.player,ridge);
      if(!ctx.state.ending && !f.compoundReached && (dist(ctx.player,compoundGate)<12 || dist(ctx.player,eastGate)<12 || near<25)){
        f.compoundReached=true;ctx.save();
      }
      if(!set && near<620)build(ctx);
      if(!set)return;
      set.photo.update(false,dt);
      set.group.visible=near<730;
      if(wicketArrow){
        wicketArrow.visible=!f.ridgeEast&&!ctx.state.ending&&isRivalAssault(ctx.state)&&dist(ctx.player,eastGate)<28;
        // The stair starts a storey above the gate. Keep the tip in view from the
        // top, then lower it to the lintel as Léo descends.
        if(wicketArrow.visible)wicketArrow.position.y=arrowHeight+T.MathUtils.clamp((eastGate.z-ctx.player.z-2)*.47,0,3.2);
      }
      if(near>150){set.lightYard(0,0,false);if(!distant)clearPeople();distant=true;alarm=false;waves=0;return;}
      const rival=isRivalAssault(ctx.state);
      if(fight&&fight.state!==ctx.state){clearFight();alarm=false;}
      const rivalOnSite=rival&&!ctx.state.ending&&!f.gondolaChase&&!f.gondolaDone;
      if(rivalOnSite&&!fight){
        clearGuards(guards);
        nav=crewNav(ridge,ctx.ground,(x,z,r,y)=>ctx.streetBlocked?.(x,z,r,y)??compoundBlocks(x,z,r,y));
        const marks=posts.map(row=>post(...row));
        fight=rivalAssault(ctx,nav,marks);
        residents=compoundResidents(ctx,nav,marks);
        if(import.meta.env.DEV)Object.assign(globalThis,{__rivalFight:{nav,fight,residents,eastGate,kennel,poolDoor,landing,ridge,
          yard:fightMark,front:mark(-28,20,"Inside the front gate"),office:mark(4,-5,"Office")}});
      }else if(!rivalOnSite&&fight){
        clearFight();
        if(!rival&&!distant)for(const row of posts)addGuard(ctx,post(...row));
      }
      if(distant){people(ctx);distant=false;}
      loadHound();
      // The rival films stage their own party swimmers. The regular bathers
      // sit at the feast, and the last empty-table shot belongs to Léo and Farofa.
      const rivalFilm=ctx.state.ending==="rival-kill"||ctx.state.ending==="rival-spare";
      const occupied=!rivalFilm&&!alarm&&!f.policeAssault&&!f.rivalAssault;
      poolGuests(ctx,dt,occupied);set.updateWater(dt,occupied);clock+=dt;
      const h=ctx.filmHour??((ctx.state.minutes+372)/60)%24;
      set.lightYard(ctx.player.x-ridge.x,ctx.player.z-ridge.z,near<72&&(h>=17||h<7));
      const progress=ctx.state.steps.safeSeconds;
      if(progress!==undefined && progress<60 && f.rivalAssault && !f.ridgeSafe && bySafe(ctx)){
        ctx.state.steps.safeSeconds=Math.min(60,progress+dt);
        if(progress<60&&ctx.state.steps.safeSeconds===60){ctx.say("Léo","There. I heard it. The dial’s free.");ctx.save();}
      }
      // After cancelling inside, the gate lets Léo walk out and closes behind him.
      if(f.paymentVisit&&!f.paymentMeeting&&ctx.player.z>=compoundGate.z)delete f.paymentVisit;
      set.openDoors(!!(f.ridgeFront||f.paymentVisit||ctx.state.ending==="ransom"),!!f.ridgeEast,!!f.luanaFree,!!f.farofaFree,!!f.gateCrushed);
      nav?.tick(+!!f.ridgeEast+2*+!!f.ridgeFront+4*+!!f.gateCrushed+8*+!!f.farofaFree+16*+!!f.luanaFree);
      if(dog){
        dog.visible=!f.ransomPaid&&!f.poolScene;
        if(ctx.state.track==="gang"&&!f.farofaFree)dog.position.set(22.7,parcelHeight(22.7,10),10);
        if(ctx.state.ending==="deadline" && !untieFarofa && mixer)untieFarofa=tieFarofa(dog,mixer);
        else if(ctx.state.ending!=="deadline" && untieFarofa){untieFarofa();untieFarofa=undefined;}
        mixer?.update(dt);
        if(f.farofaFree){
          if(f.dogLeftChair && !dog.userData.departing){
            dog.position.set(dinner.x-ridge.x-1,0,dinner.z-ridge.z+1.15);
            dog.userData.departing=true;
          }
          const destX=f.dogLeftChair?dinner.x-ridge.x-7:Math.min(34,Math.max(-34,ctx.player.x-ridge.x-1.4)),destZ=f.dogLeftChair?dinner.z-ridge.z+1.2:Math.min(25,Math.max(-25,ctx.player.z-ridge.z+1.3));
          const dx=destX-dog.position.x,dz=destZ-dog.position.z,r=Math.hypot(dx,dz);
          // Lead him out of the run before he follows Léo into the yard.
          const qx=dog.position.x>20.6&&Math.abs(dog.position.z-10)<4?-1:dx/(r||1);
          const qz=qx===-1?0:dz/(r||1);
          if(r>1 && !compoundBlocks(ridge.x+dog.position.x+qx*.36,ridge.z+dog.position.z+qz*.36,.14)){
            dog.position.x+=qx*Math.min(dt*3,r);dog.position.z+=qz*Math.min(dt*3,r);dog.rotation.y=Math.atan2(qx,qz);
          }
        }
      }
      if(dog)dog.position.y=parcelHeight(dog.position.x,dog.position.z);
      // The deadline film places these two by the pool. Their ordinary
      // terrace and annex marks are both visible from across the water.
      const deadlineParty=ctx.state.ending==="deadline";
      const filmCast=deadlineParty||ctx.state.ending==="ransom"||rivalFilm; // the rival films seat their own Tomé and Luana on this terrace
      const together=inSuite(ctx);
      if(luana){
        luana.root.visible=!f.poolScene&&!filmCast&&(!f.luanaMoved||!!f.rivalAssault||!!f.policeAssault)&&(!f.gondolaChase||(!!f.rivalAssault&&!!f.gondolaDone));
        if(together)atSuite(luana,"luana");
        else if(!f.luanaFree){luana.gesture=undefined;luana.pose="cower";luana.root.position.set(annex.x,ctx.ground(annex.x,annex.z),annex.z-4.4);}
        if(f.luanaFree){luana.gesture=undefined;luana.pose="idle";luana.root.position.set(dinner.x+1,ctx.ground(dinner.x,dinner.z),dinner.z-.9);}
      }
      const police=f.policeAssault&&ctx.state.track==="police";
      const assault=rival||police;
      const within=Math.abs(ctx.player.x-ridge.x)<35.9&&Math.abs(ctx.player.z-ridge.z)<27.8;
      const air=!!f.airRaid&&!!ctx.raidTargets;
      const invited=f.paymentVisit&&f.paymentMeeting&&ctx.state.track==="money";
      const secured=rival?rivalLeft(ctx.state)===0:police&&yardSecured(ctx.state.steps);
      if(rival&&secured&&!f.tomeKey){f.tomeKey=true;ctx.save();}
      const live=!(rival&&ctx.scenePending)&&!f.poolScene&&(!secured||air)&&(air||(rival?f.ridgeEast:within)&&!f.convoyRiding&&!invited)&&!ctx.state.ending&&!f.ransomPaid&&!f.gondolaChase&&!f.gondolaDone;
      // Rehydrate only surviving hunters when a player resumes in the orbit.
      if(air&&!f.airYardClear){
        airBriefing??=raidOpening("Police");
        if(!ctx.scenePending)airBriefing.update(dt);
        airTime+=dt;
        while(waves<(ctx.state.steps.raidWaves??0)){spawnWave(ctx,waves++);lastWave=clock;}
        if(relief.length&&clock>=reliefReadyAt){
          addGuard(ctx,relief.shift()!);reliefReadyAt=clock+raidPacing.arrivalGap;
        }
      }
      if(!air||f.airYardClear){airBriefing?.dispose();airBriefing=undefined;}
      if((police&&live)||f.convoyRiding)revealPolice(ctx,ctx.raidTargets?.eye??raidEye(ctx));
      const airReady=guards.filter(g=>airDefender(g.post)&&g.p.visible&&g.p.health>0);
      const airLimit=airTime<raidPacing.opening?2:3;
      const first=Math.floor(airTime/4)%Math.max(1,airReady.length);
      for(const [i,g] of airReady.entries())g.aimToken=airTime>=raidPacing.grace&&(i-first+airReady.length)%airReady.length<airLimit?1:0;
      if(fight&&residents){
        const s=ctx.state,stop=s.steps.rivalCompoundStop??0;
        if(!s.steps.rivalRetry&&(s.steps.rivalResidents??0)<climbTuning.residents&&f.ridgeEast&&f.farofaFree){
          const {x,z,heading}=ctx.player;
          // Bank the kennel before the halfway point so an early clear cannot skip it.
          const at=stop<1?(s.track==="gang"?{...gangKennel,yaw:gangKennel.arrivalHeading}:{...kennel,yaw:-Math.PI/2}):stop<2&&fight.left<=assaultTuning(s).crew/2&&fight.left>0
            ?{x,z,yaw:heading,name:"Alto da Coruja · halfway"}:undefined;
          if(at){
            s.steps.rivalCompoundStop=stop+1;fight.snapshot();residents.snapshot();
            saveRivalRecovery(s,ctx.armory?.kit()??[],ctx.cash(),at);ctx.save();
          }
        }
      }
      let raised=fight?.update(dt,!!live,within)??false;
      if(fight&&residents){
        if(fight.shooting)f.rivalAlarm=true;
        if(!fight.left&&!f.tomeKey){f.tomeKey=true;ctx.save();}
        residents.update(dt,!!f.rivalAlarm&&!!fight.left,fight.positions,!fight.spawned&&!!fight.left);
      }
      for(let i=guards.length-1;i>=0;i--){
        const g=guards[i];
        if(g.post.boss&&assault){g.dispose();guards.splice(i,1);continue;}
        if(g.post.boss&&filmCast){g.p.root.visible=false;continue;}
        if(g.post.boss&&together){atSuite(g.p,"tome");continue;}
        if(!g.p.health && g.post.boss && !f.tomeKey && !yardSecured(ctx.state.steps)){
          // A distant hit before the arena opens should not leave a fallen boss frozen on reload.
          g.p.health=600;
        }
        if(g.post.boss&&f.tomeKey){
          if(rival||f.gondolaChase||f.gondolaDone){
            g.dispose();guards.splice(i,1);
          }else {g.p.pose="kneel";g.p.gesture="handsUp";}
          continue;
        }
        if(g.post.boss && !yardSecured(ctx.state.steps) && g.p.health<600)g.p.health=600;
        if(!g.p.root.visible)continue;
        const shooting=live && (!air||!ctx.scenePending) && (!air||airDefender(g.post)&&!f.airYardClear) && !(import.meta.env.DEV && f.castVisit) && (!g.post.boss || yardSecured(ctx.state.steps));
        const guardTakingHit=g.p.health<(ctx.state.steps[g.post.key]??(g.post.boss?600:100));
        const engaged=g.update(ctx,dt,shooting,air||alarm&&!f.ridgeNoiseOff,compoundBlocks);
        if(engaged)raised=true;
        if(assault && (guardTakingHit||engaged)&&!f.ridgeCommitted){f.ridgeCommitted=true;ctx.save();}

      }
      if(air && !f.airYardClear){
        if(!f.raidCasualty && guards.some(g=>airDefender(g.post)&&!g.p.health)){
          f.raidCasualty=true;ctx.say("Coruja lookout","Yard crew’s hit. Tomé?","CORUJAS");
        }
        if((ctx.state.steps.raidWaves??0)>=1 && !relief.length && !guards.some(g=>airDefender(g.post)&&g.p.health>0)){
          f.airYardClear=true;ctx.say("Pilot","Yard’s clear. I’m putting you on the pad.","POLICE");ctx.save();
        }
      }
      if((raised||air)&&!alarm){
        alarm=true;
        if(air && !waves)lastWave=clock;
        if(!assault&&!f.luanaMoved){
          f.luanaMoved=true;ctx.say("Tomé","You rang my bell without an invitation. Luana’s on her way to the marina. Come back when you have something to offer.");ctx.save();
        }else if(!air)ctx.say("Coruja lookout",f.ridgeNoiseOff?"I see somebody in the yard!":"Alarme! Movement in the yard!");
      }
      // One four-person relief van in the police orbit. Existing saves can already have further waves in the yard.
      if(!rival&&alarm&&(air||!f.ridgeNoiseOff)&&live&&(!air||!ctx.scenePending)&&waves<(air?1:4)&&!f.airYardClear&&(clock-lastWave>(air?12:18)||!air&&!waves)){
        spawnWave(ctx,waves++);lastWave=clock;
        if(air){
          ctx.state.steps.raidWaves=waves;
          if(waves===1)ctx.say("Tomé","Four to the bell. Where’s my lookout?","CORUJAS");
          ctx.save();
        }else if(waves>1)ctx.say("Coruja lookout",waves%2?"More of ours on the road! Box him in!":"Boys on the lane! Push him to the pool!");
      }
    },
    dispose(){clearPeople();untieFarofa?.();untieFarofa=undefined;mixer?.stopAllAction();mixer=undefined;dog=undefined;dogTried=false;
      wicketArrow?.removeFromParent();wicketArrow=undefined;
      if(activeSet===set)activeSet=undefined;
      set?.group.removeFromParent();set?.dispose();set=undefined;distant=true;
    },
  };
  return route;
}
