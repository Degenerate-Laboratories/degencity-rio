import * as T from "three/webgpu";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {fetchDog,waitForDog} from "./fetch";
import {region} from "../world/regional";
import {poolLanding} from "../world/coruja-site";
import {ridge} from "./coruja-set";
import {campaignPerformance} from "../story/performance";
import {syllable} from "./voice";
import {poolDoor,RaidStage} from "./raid-checkpoint";
import type {CampaignContext,MissionAction} from "./types";

export type PoolShot="arrival"|"tome"|"leo"|"luana"|"release"|"cuffs"|"choice"|"lower"|"fall"|"custody"|"down"|"leave";
export function poolScene(c:CampaignContext){
  const cast=new Map<string,CastPerson>();
  const floor=region.corujaGrade+.19+poolLanding+.08;
  const at=(x:number,y:number,z:number)=>({x:ridge.x+x,y:floor+y,z:ridge.z+z-4});
  let dog:T.Object3D|undefined,mixer:T.AnimationMixer|undefined,alive=true,armed:CastPerson["actor"];
  const dogStatus=waitForDog(async()=>{
    const asset=await fetchDog();if(!alive)return false;
    dog=clone(asset.scene);c.scene.add(dog);dog.position.set(ridge.x-3.8,floor,ridge.z-19.7);dog.rotation.y=.4;
    mixer=new T.AnimationMixer(dog);
    const idle=asset.animations.find(clip=>clip.name==="idle-breathing");
    if(idle)mixer.clipAction(idle).play();return true;
  });
  const began=performance.now();
  function put(id:string,x:number,z:number,yaw:number,gesture:string){
    let p=cast.get(id);
    if(!p){p=new CastPerson(id,"finale",c.scene);p.face=p.forced=true;cast.set(id,p);}
    p.root.position.set(ridge.x+x,floor,ridge.z+z-4);p.root.rotation.y=yaw;p.gesture=gesture;return p;
  }
  let released=false,gun:T.Object3D|undefined,leoGun:T.Object3D|undefined;
  let leoArmed:CastPerson["actor"];
  const metal=new T.MeshStandardMaterial({color:0xa2abb2,metalness:.7,roughness:.32});
  const ring=new T.TorusGeometry(.044,.009,8,18);
  const cuffs=["leftHand","rightHand"].map(hand=>{
    const mesh=new T.Mesh(ring,metal);mesh.visible=false;c.scene.add(mesh);return {hand,mesh};
  });
  function shot(name:PoolShot){
    const standsClear=released||["cuffs","choice","lower","fall","custody","down","leave"].includes(name);
    if(name==="release")released=true;
    const tome=put("tome",-3.1,-17.4,-.5,name==="custody"?"idle":name==="down"?"lie":name==="cuffs"?"handsUp":standsClear?"idle":"rifleAim");
    put("luana",standsClear?-4.45:-3.48,standsClear?-15.75:-16.93,standsClear?2.7:-.42,"idle");
    const raised=c.state.track==="rival"&&(name==="fall"||name==="choice"||name==="lower");
    const leo=put("leo",-3.9,-13.7,2.94,raised?"rifleAim":"idle");
    if(name==="cuffs"||name==="custody")put("police-1",name==="custody"?-2.6:-1.65,name==="custody"?-17.7:-15.25,-1.05,"idle");
    const officer=cast.get("police-1");if(officer)officer.root.visible=name==="cuffs"||name==="custody";
    const speaker=name==="leo"||name==="arrival"||name==="lower"||name==="fall"?"Léo":name==="luana"||name==="choice"?"Luana":"Tomé";
    const actor=cast.get(speaker==="Léo"?"leo":speaker==="Luana"?"luana":"tome")!;
    campaignPerformance([...cast.values()],actor,cast.get(actor.id==="leo"?"tome":"leo")!,()=>syllable(speaker));
    const cams:Record<PoolShot,[number,number,number,number,number,number]>={
      arrival:[-8.65,1.9,-12.1,-3.42,1.04,-15.95],
      tome:[-2.43,1.61,-16.24,-3.1,1.58,-17.4],
      luana:[-4.13,1.53,-15.68,-3.48,1.50,-16.93],
      leo:[-4.62,1.65,-14.99,-3.90,1.58,-13.7],
      release:[-6.5,1.38,-15.2,-3.35,1.07,-16.9],
      cuffs:[-6.45,1.56,-15.45,-2.72,1.04,-16.5],
      choice:[-6.95,1.52,-14.75,-3.58,1.3,-15.95],
      lower:[-6.45,1.4,-14.7,-3.8,1.02,-15.2],
      custody:[-4.55,1.58,-15.20,-2.92,1.19,-17.45],
      down:[-7.8,1.84,-15.62,-3.3,.62,-16.65],
      leave:[-7.2,1.57,-12.9,-3.95,.97,-15.45],
      fall:[-6.95,1.52,-14.75,-3.58,1.12,-15.95],
    };
    const [x,y,z,tx,ty,tz]=name==="luana"&&c.state.track==="rival"&&c.state.steps.poolOutcome===1?[-5.97,1.57,-17.55,-3.92,1.37,-16.42]:cams[name];
    if(name==="leave"||name==="down"||name==="lower"||name==="fall")released=true;
    c.shot(at(x,y,z),at(tx,ty,tz),Infinity,()=>{
      mixer?.setTime((performance.now()-began)/1000);
      const status=dogStatus();
      if(tome.actor&&armed!==tome.actor){
        armed=tome.actor;const grip=new T.Group();gun=createWeaponArt("sidearm");grip.add(gun);armed.hold(grip);
      }
      if(gun)gun.visible=!standsClear;
      if(raised&&leo.actor&&leoArmed!==leo.actor){
        leoArmed=leo.actor;const grip=new T.Group();leoGun=createWeaponArt("sidearm");grip.add(leoGun);leoArmed.hold(grip);
      }
      if(leoGun)leoGun.visible=raised;
      for(const {hand,mesh} of cuffs){
        const joint=tome.actor?.bone(hand);mesh.visible=!!joint&&name==="custody";
        if(mesh.visible&&joint){joint.getWorldPosition(mesh.position);joint.getWorldQuaternion(mesh.quaternion);}
      }
      if(dog&&name==="leave"){dog.position.set(ridge.x-4.2,floor,ridge.z-18.5);dog.rotation.y=.65;}
      return [...cast.values()].every(p=>!p.root.visible||p.actor?.root.visible)&&status==="ready"?"ready":
        [...cast.values()].some(p=>p.failedLoads)||status==="failed"?"failed":"loading";
    },true);
  }
  return {shot,dispose(){alive=false;for(const {mesh} of cuffs)mesh.removeFromParent();metal.dispose();ring.dispose();mixer?.stopAllAction();dog?.removeFromParent();for(const p of cast.values())p.dispose();cast.clear();}};
}

export function standoffDirector(){
  let stage:ReturnType<typeof poolScene>|undefined;
  function clear(){stage?.dispose();stage=undefined;}
  function start(c:CampaignContext){
    if(stage||c.scenePending||c.player.mode!=="foot")return;
    const police=c.state.track==="police";
    stage=poolScene(c);
    const cut=(name:PoolShot)=>c.cue?.(done=>{stage?.shot(name);done();});
    const end=()=>{clear();c.endShot?.();};
    function decide(){
      c.state.steps.rival=10;c.save();
      c.choose("Luana steps between you",[
        {label:"Don’t kill Tomé · go home with Farofa",pick(){outcome(false);}},
        {label:"Shove Luana and fire",pick(){outcome(true);}},
      ],"Farofa waits at Léo’s side.",true);
    }
    function outcome(fire:boolean){
      c.state.steps.rival=10;c.state.steps.poolOutcome=fire?2:1;c.save();
      cut(fire?"fall":"lower");
      if(fire)c.say("Léo","Luana. Move.");
      else c.say("Léo","Okay. He lives. Come on, Farofa.");
      c.clip?.(fire?"pool-fall.mp4":"pool-lower.mp4",fire?"Léo fires. Tomé falls beside the pool.":"Luana watches Léo lower the gun. Farofa follows him.");
      if(!fire){
        cut("luana");c.say("Luana","I’m staying here with Tomé, Léo.");
      }
      cut(fire?"down":"leave");c.holdShot?.(1.8);
      c.cue?.(done=>{end();done();c.finish(fire?"rival-kill":"rival-spare");});
    }
    if(police)c.state.steps.raidCheckpoint=RaidStage.Door;
    c.state.flags.poolScene=true;c.save();
    stage.shot("arrival");
    if(!police&&c.state.steps.rival===10){
      if(c.state.steps.poolOutcome){outcome(c.state.steps.poolOutcome===2);return;}
      cut("choice");c.say("Luana","Look at me. I’m right here.");c.cue?.(done=>{done();decide();});return;
    }
    c.say("Léo","The yard’s gone quiet. Farofa can hear me now.");
    cut("tome");c.say("Tomé","You climbed my hill. Now look me in the eye.");
    if(police){
      cut("leo");c.say("Léo","Farofa! Easy, menino. I kept your bit of the sofa.");
      cut("luana");c.say("Luana","Look at me. I’m right here.");
      cut("release");c.clip?.("pool-release.mp4","Luana pulls free and steps toward Farofa.");
      cut("tome");c.say("Tomé","All right. Call your captain. Ask him what time our boat leaves.");
      cut("cuffs");c.clip?.("pool-cuffs.mp4","Pinho takes Tomé into custody on the pool deck.");
      cut("custody");c.holdShot?.(1.8);
      c.cue?.(done=>{
        Object.assign(c.state.flags,{tomeYielded:true,tomeKey:true,luanaFree:true,farofaFree:true,poolScene:false});
        c.state.steps.raidCheckpoint=RaidStage.After;end();c.save();done();
      });
    }else{
      cut("leo");c.say("Léo","Lu. Come here. We’re going home.");
      cut("luana");c.say("Luana","Home? A roof that leaks?");
      cut("leo");c.say("Léo","He took you.");
      cut("luana");c.say("Luana","He didn’t take me, Léo. I opened the door. The tiles, the chain: he paid for all of it.");
      cut("leo");c.say("Léo","And Farofa?");
      cut("luana");c.say("Luana","Farofa was never part of it. Take him.");
      c.cue?.(done=>{
        done();c.choose("At the pool",[
          {label:"Go home with Farofa",pick(){outcome(false);}},
          {label:"Raise the gun",pick(){
            cut("fall");c.say("Léo","I’m going to kill you, Tomé.");
            cut("choice");c.say("Luana","NO! Look at me. I’m right here.");
            c.cue?.(next=>{next();decide();});
          }},
        ],"Tomé waits by the water.",true);
      });
    }
  }
  const near=(c:CampaignContext)=>Math.hypot(c.player.x-poolDoor.x,c.player.z-poolDoor.z)<=4;
  const action:MissionAction={at:poolDoor,label:"Reach Tomé’s door by the pool",radius:4,use(c){if(near(c))start(c);}};
  return {action,approach(c:CampaignContext){if(near(c))start(c);},dispose:clear};
}
