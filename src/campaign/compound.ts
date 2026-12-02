import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import dogUrl from "../client/assets/home/dog.glb?url";
import { CastPerson } from "../client/cast-person";
import { ridge, mark, makeRidgeSet, compoundGate,eastGate,terrace,kennel,annex,vault,gen,dinner } from "./coruja-set";
import { makeGuard, clearGuards, type GuardPost } from "./coruja-crew";
import type {CampaignContext,MissionAction,MissionRoute,Place,ShotAsset} from "./types";

export { compoundGate,eastGate,terrace,dinner } from "./coruja-set";
let activeSet:ReturnType<typeof makeRidgeSet>|undefined;
export function showRidge(scene:T.Scene) {
  if(!activeSet){activeSet=makeRidgeSet();scene.add(activeSet.group);}
  return activeSet;
}
export function compoundHeight(x:number,z:number) {
  return Math.abs(x-ridge.x)<67&&Math.abs(z-ridge.z)<30?activeSet?.heightAt(x,z):undefined;
}
export function compoundBlocks(x:number,z:number,r:number) {
  return Math.abs(x-ridge.x)<39+r&&Math.abs(z-ridge.z)<52+r&&!!activeSet?.blocks(x,z,r);
}
const posts:[string,string,number,number,number,number?][]=[
  ["bell","coruja-rider",-30,23,.1],["hut","coruja-young",-20,19,1.02],
  ["tower","coruja-young",32,23,.7,9.39],["cars","coruja-rider",-12,11,.45],
  ["yard","coruja-lieutenant",5,14,1.6],["hall","coruja-big",-5,.4,0],
  ["safe","coruja-young",4,-5,0],["annex","coruja-big",14,-6,1],
  ["east","coruja-rider",28,3,1.45],["approach-left","coruja-big",-34,31,0],["approach-right","coruja-rider",-25,31,0],
  ["lane","coruja-young",39,9,1.5],["roof-lookout","coruja-lieutenant",30,27,0,4.6],
];
const post=(key:string,skin:string,x:number,z:number,yaw:number,height=0):GuardPost=>({...mark(x,z,key),key:"ridge-"+key,skin,yaw,height});
const fightMark=mark(-4,9,"Alto da Coruja · courtyard");
const dist=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
function act(at:Place,label:string,use:(ctx:CampaignContext)=>void,radius=3):MissionAction{
  return {at,label,radius,use:ctx=>{if(ctx.player.mode==="foot"&&dist(ctx.player,at)<=radius&&!ctx.state.ending)use(ctx);}};
}
const freeDog=act(kennel,"Lift the kennel latch",ctx=>{
  if(ctx.state.flags.farofaFree)return;
  ctx.state.flags.farofaFree=true;ctx.say("Léo","Farofa! Easy, menino. I kept your bit of the sofa.");ctx.save();
},4);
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
  ctx.state.flags.ridgeEast=true;ctx.say("Nando","That gate squeaks louder than my aunt’s TV. Easy, irmão.");ctx.save();
},4);
const openFront=act(compoundGate,"Open the ridge gate",ctx=>{
  ctx.state.flags.ridgeFront=true;ctx.say("Pinho","Gate’s open. Ferraz wants Tomé on his feet.");ctx.save();
},6);
function yardClear(ctx:CampaignContext){
  return ["bell","cars","yard","hall"].filter(k=>ctx.state.steps["ridge-"+k]===0).length>=3;
}
export function compoundObjective(ctx:CampaignContext):MissionAction|undefined {
  const f=ctx.state.flags;
  const rival=f.rivalAssault&&ctx.state.track==="rival",police=f.policeAssault&&ctx.state.track==="police";
  if(!rival&&!police)return;
  if(rival&&!f.ridgeEast)return openEast;
  if(police&&!f.ridgeFront)return openFront;
  if(rival&&!f.farofaFree)return freeDog;
  if(!yardClear(ctx))return act(fightMark,"Drive Os Corujas out of the yard",c=>c.say("Léo","The yard crew still holds the house. Get behind something."),8);
  if(!f.tomeKey)return act(terrace,police?"Bring Tomé to his knees":"Face Tomé on the pool terrace",c=>c.say("Tomé","You climbed my hill. Now look me in the eye."),7);
  if(rival&&!f.luanaFree)return freeGirl;
  if(rival&&!f.ridgeSafe){
    const elapsed=ctx.state.steps.safeSeconds;
    return elapsed!==undefined && elapsed<60 && !ctx.state.clues.includes("C6")
      ? {...openSafe,label:"Hold the office · "+Math.ceil(60-elapsed)+" s on the lock"}:openSafe;
  }
}
export function createCompound():MissionRoute & {dogStatus:ShotAsset}{
  let set:ReturnType<typeof makeRidgeSet>|undefined,luana:CastPerson|undefined,dog:T.Group|undefined;
  let mixer:T.AnimationMixer|undefined,dogTried=false,retryDog=0,alarm=false,clock=0;
  const guards:ReturnType<typeof makeGuard>[]=[];
  let distant=true;
  function build(ctx:CampaignContext){
    set=showRidge(ctx.scene);
  }
  function people(ctx:CampaignContext) {
    const f=ctx.state.flags;
    for(const row of posts)guards.push(makeGuard(ctx,post(...row)));
    const boss=makeGuard(ctx,{...post("tome","tome",-1,-16.1,0),boss:true});guards.push(boss);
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
        dog=scene;dog.name="Farofa";dog.position.set(25,0,10);dog.rotation.y=-Math.PI/2;parent.add(dog);
        mixer=new T.AnimationMixer(dog);
        const idle=animations.find(a=>a.name==="idle-breathing")??animations[0];
        if(idle)mixer.clipAction(idle).play();
      }).catch(()=>{dogTried=false;retryDog=performance.now()+2000;});
    }
    return retryDog?"failed":"loading";
  }
  function clearPeople(){clearGuards(guards);luana?.dispose();luana=undefined;}
  return {
    dogStatus:loadHound,
    objective:compoundObjective,
    actions(ctx){
      if(ctx.state.opening!=="routes" || ctx.state.ending)return [];
      const f=ctx.state.flags,inside=f.rivalAssault||f.policeAssault,actions:MissionAction[]=[];
      if(!f.ridgeEast&&!f.ridgeCommitted&&inside)actions.push(openEast);
      if(inside && !f.ridgeNoiseOff)actions.push(act(gen,"Switch off the yard alarm",c=>{c.state.flags.ridgeNoiseOff=true;c.say("Léo","The yard’s gone quiet. Farofa can hear me now.");c.save();}));
      if(inside && !f.farofaFree)actions.push(freeDog);
      if(inside && f.tomeKey && !f.luanaFree)actions.push(freeGirl);
      if(f.rivalAssault && f.tomeKey && !f.ridgeSafe)actions.push(openSafe);
      return actions;
    },
    update(ctx,dt){
      const f=ctx.state.flags,near=dist(ctx.player,ridge);
      if(!set && near<620)build(ctx);
      if(!set)return;
      set.group.visible=near<730;
      if(near>150){set.lightYard(0,0,false);if(!distant)clearPeople();distant=true;alarm=false;return;}
      if(distant){people(ctx);distant=false;}
      loadHound();clock+=dt;
      const h=((ctx.state.minutes+372)/60)%24;
      set.lightYard(ctx.player.x-ridge.x,ctx.player.z-ridge.z,near<72&&(h>=17||h<7));
      const progress=ctx.state.steps.safeSeconds;
      if(progress!==undefined && progress<60 && f.rivalAssault && !f.ridgeSafe && bySafe(ctx)){
        ctx.state.steps.safeSeconds=Math.min(60,progress+dt);
        if(progress<60&&ctx.state.steps.safeSeconds===60){ctx.say("Léo","There. I heard it. The dial’s free.");ctx.save();}
      }
      set.openDoors(!!f.ridgeFront,!!f.ridgeEast,!!f.luanaFree,!!f.farofaFree);
      if(dog){
        dog.visible=!f.ransomPaid;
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
      if(luana){
        luana.root.visible=!f.luanaMoved||!!f.rivalAssault||!!f.policeAssault;
        if(f.luanaFree){luana.pose="idle";luana.root.position.set(dinner.x+1,ctx.ground(dinner.x,dinner.z),dinner.z-.9);}
      }
      const rival=f.rivalAssault&&ctx.state.track==="rival",police=f.policeAssault&&ctx.state.track==="police";
      const assault=rival||police;
      const within=Math.abs(ctx.player.x-ridge.x)<35.9&&Math.abs(ctx.player.z-ridge.z)<27.8;
      const live=within&&!ctx.state.ending&&!f.ransomPaid;
      let raised=false;
      for(const g of guards){
        if(!g.p.health && g.post.boss && !f.tomeKey && !yardClear(ctx)){
          // A distant hit before the arena opens should not leave a fallen boss frozen on reload.
          g.p.health=600;
        }
        if(g.p.health>0 && (g.post.key==="ridge-yard"||g.post.key==="ridge-cars"||g.post.boss)){
          const dx=g.post.boss?2.8:1.8;
          g.p.root.position.x=g.post.x+Math.sin(clock*.27+(g.post.boss?0:1.7))*dx;
        }
        if(g.post.boss && f.tomeKey){g.p.pose=f.tomeYielded?"kneel":"ko";g.p.gesture=f.tomeYielded?"handsUp":undefined;continue;}
        if(g.post.boss && !yardClear(ctx) && g.p.health<600)g.p.health=600;
        const shooting=live && (!g.post.boss || yardClear(ctx));
        const guardTakingHit=g.p.health<(ctx.state.steps[g.post.key]??(g.post.boss?600:100));
        const engaged=g.update(ctx,dt,shooting,alarm&&!f.ridgeNoiseOff,compoundBlocks);
        if(engaged)raised=true;
        if(assault && (guardTakingHit||engaged)&&!f.ridgeCommitted){f.ridgeCommitted=true;ctx.save();}
        if(g.post.boss && assault&&yardClear(ctx)&&g.p.health<=(police?120:0)){
          f.tomeKey=true;
          if(police){g.p.health=Math.max(1,g.p.health);f.tomeYielded=true;ctx.say("Tomé","All right. Call your captain. Ask him what time our boat leaves.");}
          else ctx.say("Léo","He's down. Farofa, here! There's a little brass key on his chain.");
          ctx.save();
        }
      }
      if(raised&&!alarm){
        alarm=true;
        if(!assault&&!f.luanaMoved){
          f.luanaMoved=true;ctx.say("Tomé","You rang my bell without an invitation. Luana’s on her way to the marina. Come back when you have something to offer.");ctx.save();
        }else ctx.say("Coruja lookout",f.ridgeNoiseOff?"I see somebody in the yard!":"Alarme! Movement in the yard!");
      }
      if(alarm&&!f.ridgeNoiseOff && !guards.some(g=>g.post.key==="ridge-relief-1")){
        for(let i=1;i<=2;i++)guards.push(makeGuard(ctx,post("relief-"+i,"coruja-rider",-34+i*2,24,Math.PI)));
      }
    },
    dispose(){clearPeople();mixer?.stopAllAction();mixer=undefined;dog=undefined;dogTried=false;
      if(activeSet===set)activeSet=undefined;
      set?.group.removeFromParent();set?.dispose();set=undefined;distant=true;
    },
  };
}
