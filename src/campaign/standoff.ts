import * as T from "three/webgpu";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {filmSidearm,singleReport} from "./film-sidearm";
import {campaignPerformance} from "../story/performance";
import {showRidge} from "./compound";
import {isRivalAssault,rivalLeft} from "./coruja-crew";
import {suiteLevel} from "./coruja-house";
import {ridge} from "./coruja-set";
import {fetchDog,waitForDog} from "./fetch";
import {bedroomMeet,RaidStage} from "./raid-checkpoint";
import {syllable} from "./voice";
import {poolLanding} from "../world/coruja-site";
import {fitVest} from "./gang-convoy-kit";
import type {CampaignContext,MissionAction} from "./types";

type BedroomShot="arrival"|"tome"|"leo"|"luana"|"release"|"cuffs"|"choice"|"threat"|"lower"|"order"|"shout"|"fall"|"custody"|"down"|"leave";
type Mark=[number,number,number];
type Shot=[Mark,Mark,number,number];
const cameras:Record<BedroomShot,Shot>={
  arrival:[[-22.25,1.83,-14.55],[-25.65,1.19,-19.55],-.22,-.25],
  tome:[[-25.95,1.60,-18.85],[-24.9,1.57,-21.45],.19,-.22],
  luana:[[-22.45,1.58,-18.25],[-24,1.53,-20.45],-.17,-.21],
  leo:[[-26.35,1.63,-17.92],[-25.3,1.57,-15.72],.17,.18],
  release:[[-27.4,1.45,-16.65],[-23.75,1.05,-20.02],.27,-.27],
  cuffs:[[-26.6,1.60,-18.3],[-24.28,1.24,-21.12],-.2,-.27],
  custody:[[-26.08,1.56,-19.25],[-24.35,1.36,-21.18],.18,-.19],
  choice:[[-27.72,1.57,-16.6],[-24.63,1.40,-19.15],.22,-.2],
  threat:[[-27.33,1.64,-19.28],[-25.16,1.38,-17.4],.19,.17],
  lower:[[-27.9,1.5,-19.6],[-25.2,1.15,-16.2],.22,.23],
  order:[[-26.12,1.58,-17.48],[-25.3,1.56,-15.72],.14,.16],
  shout:[[-25.63,1.65,-16.46],[-25.3,1.58,-15.72],.08,-.06],
  fall:[[-24.65,1.52,-15.45],[-25.15,1.38,-16.52],.04,-.07],
  down:[[-25.30,1.35,-22.80],[-24.50,.26,-23.00],.18,-.12],
  leave:[[-27.1,1.61,-16.8],[-23.30,1.13,-13.96],.18,.22],
};

function bedroomScene(c:CampaignContext){
  const group=new T.Group();group.name="Bedroom confrontation";c.scene.add(group);
  const cast=new Map<string,CastPerson>();
  const floor=showRidge(c.scene).deckY+poolLanding+suiteLevel;
  group.position.set(ridge.x,floor,ridge.z);
  const at=([x,y,z]:Mark)=>new T.Vector3(ridge.x+x,floor+y,ridge.z+z);
  const lamp=new T.PointLight(0xffdfbe,46,12,2);
  lamp.position.set(-30.2,2.45,-19.8);group.add(lamp);
  const fill=new T.PointLight(0xd5e4ff,31,9,2);
  fill.position.set(-22,2.7,-17.4);group.add(fill);
  let dog:T.Object3D|undefined,mixer:T.AnimationMixer|undefined;
  let alive=true,released=false,between=false,restrained=false,spared=false,aimed=false;
  let removeVest:(()=>void)|undefined;
  const dogStatus=waitForDog(async()=>{
    const asset=await fetchDog();if(!alive)return false;
    dog=clone(asset.scene);group.add(dog);dog.position.set(-23.95,.02,-17.5);dog.rotation.y=-.36;
    mixer=new T.AnimationMixer(dog);
    const idle=asset.animations.find(clip=>clip.name==="idle-breathing");
    if(idle)mixer.clipAction(idle).play();return true;
  });
  const guns=new Map<CastPerson,{art:T.Object3D;place:ReturnType<typeof filmSidearm>}>();
  function sidearm(p:CastPerson,visible:boolean,time=0){
    if(!p.actor)return;
    let gun=guns.get(p);
    if(visible&&!gun){
      const art=createWeaponArt("sidearm");
      gun={art,place:filmSidearm(c,art,true)};guns.set(p,gun);
    }
    if(gun)gun.art.visible=visible;
    if(visible)gun?.place(p.actor,time,singleReport);
  }
  function put(id:string,x:number,z:number,yaw:number,gesture:string){
    let p=cast.get(id);
    if(!p){p=new CastPerson(id,"finale",group);p.face=p.forced=true;cast.set(id,p);}
    p.root.position.set(x,.02,z);p.root.rotation.set(0,yaw,0);p.gesture=gesture;return p;
  }
  const metal=new T.MeshStandardMaterial({color:0xa2abb2,metalness:.7,roughness:.32});
  const ring=new T.TorusGeometry(.044,.009,8,18);
  const cuffs=["leftHand","rightHand"].map(hand=>{
    const mesh=new T.Mesh(ring,metal);mesh.visible=false;c.scene.add(mesh);return {hand,mesh};
  });
  function shot(name:BedroomShot){
    const police=c.state.track==="police";
    const falling=name==="fall"||name==="down",arrest=name==="cuffs"||name==="custody";
    const armed=!released&&!(falling||arrest||name==="lower"||name==="leave");
    if(name==="release")released=true;
    const tome=put("tome",-24.9,-21.45,-.07,arrest?"handsUp":armed?"sidearmIdle":"idle");
    if(!falling){tome.death=undefined;tome.filmImpacts=undefined;}
    const lastLuana=name==="luana"&&spared;
    const luanaX=between?-24.95:released?-22.85:-24,luanaZ=between?-18.65:released?-18.8:-20.45;
    const stepX=name==="choice"?-24.95:-22.85,stepZ=name==="choice"?-18.65:-18.8;
    const luana=put("luana",luanaX,luanaZ,between?-.10:-.26,"idle");
    if(name==="choice")between=true;
    if(name==="lower"||name==="fall"){between=false;released=true;}
    if(name==="threat")aimed=true;
    if(name==="lower")spared=true;
    const raised=!police&&(name==="threat"||name==="choice"||name==="lower"&&aimed||name==="fall");
    const leo=put("leo",-25.3,-15.72,3.08,raised?"sidearmIdle":"idle");
    leo.mood=name==="shout"?{angry:1}:undefined;
    if(name==="shout")leo.gesture="argue";
    if(name==="leave")put("crew-motoboy",-24.02,-14.1,1.9,"idle");
    const pinho=arrest?put("police-1",-23.55,-20.20,-2.64,"idle"):cast.get("police-1");
    if(pinho)pinho.root.visible=arrest;
    const speaker=name==="tome"?"Tomé":name==="luana"||name==="choice"?"Luana":"Léo";
    const actor=speaker==="Tomé"?tome:speaker==="Luana"?luana:leo;
    const bindWrists=!tome.perform;
    campaignPerformance([...cast.values()],actor,actor===leo?(name==="arrival"||raised||name==="lower"||name==="order"?tome:luana):leo,()=>syllable(speaker));
    if(c.state.track==="gang"&&!removeVest)removeVest=fitVest(leo,.37);
    if(bindWrists){
      const perform=tome.perform!;
      tome.perform=(rig,dt)=>{perform(rig,dt);if(restrained)rig.cuffed("front");};
    }
    restrained=name==="custody";
    const [eye,target,dx,dz]=lastLuana
      ?[[-24.72,1.57,-16.65],[-22.85,1.51,-18.8],-.15,-.14] as Shot:cameras[name];
    const from=at(eye),to=at(target);
    let began:number|undefined;
    Object.assign(group.userData,{shot:name,elapsed:0});
    c.shot(from,to,Infinity,()=>{
      const status=dogStatus();
      const loaded=[...cast.values()].every(p=>!p.root.visible||p.actor?.root.visible)&&status==="ready";
      const now=performance.now();
      if(loaded)began??=now;
      const t=group.userData.elapsed=began===undefined?0:(now-began)/1000;
      const move=(start:number,end:number)=>T.MathUtils.smoothstep(t,start,end);
      const dolly=move(0,3);
      from.x=ridge.x+eye[0]+dx*dolly;from.z=ridge.z+eye[2]+dz*dolly;
      mixer?.setTime(t);
      if(name==="release"){
        const step=move(.18,1.55);
        luana.root.position.x=T.MathUtils.lerp(-24,-22.85,step);
        luana.root.position.z=T.MathUtils.lerp(-20.45,-18.8,step);
        luana.root.rotation.y=step===0?-.26:step===1?-.45:.61;
        luana.gesture=step>0&&step<1?"walk":"idle";
      }
      if(name==="choice"||name==="fall"||name==="lower"){
        const step=move(.15,name==="fall"?.9:1.2);
        luana.root.position.x=T.MathUtils.lerp(luanaX,stepX,step);
        luana.root.position.z=T.MathUtils.lerp(luanaZ,stepZ,step);
        const walking=step>0&&step<1&&(stepX!==luanaX||stepZ!==luanaZ);
        luana.gesture=walking?"walk":"idle";
        luana.root.rotation.y=walking?Math.atan2(stepX-luanaX,stepZ-luanaZ):-.26;
      }
      if(name==="cuffs"&&pinho){
        const step=move(.12,1.33);
        pinho.root.position.x=T.MathUtils.lerp(-23.55,-23.62,step);
        pinho.root.position.z=T.MathUtils.lerp(-19.55,-21.54,step);
        pinho.root.rotation.y=step<1?-3.11:-1.62;
        pinho.gesture=step>0&&step<1?"walk":"idle";
      }
      if(name==="custody"&&pinho){
        pinho.root.position.set(-23.62,.02,-21.54);pinho.root.rotation.y=-1.62;
      }
      restrained=name==="custody"||name==="cuffs"&&t>1.48;
      for(const {hand,mesh} of cuffs){
        const joint=tome.actor?.bone(hand);mesh.visible=!!joint&&restrained;
        if(mesh.visible&&joint){joint.getWorldPosition(mesh.position);joint.getWorldQuaternion(mesh.quaternion);}
      }
      if(falling){
        // Keep the same Mixamo take through the cut to his face, including the settling motion.
        const time=t+(name==="down"?2.4:0),seconds=time-singleReport[0];
        if(name==="fall")to.y=floor+target[1]-.16*move(1.26,2.37);
        tome.filmImpacts={time,cues:singleReport};
        if(seconds>=0)luana.root.rotation.y=T.MathUtils.lerp(-.26,-2.60,T.MathUtils.smoothstep(seconds,.1,.81));
        tome.death=seconds<0?undefined:{clip:"tomeFall",seconds,eyesClosed:T.MathUtils.smoothstep(seconds,1.5,2.3)};
      }
      if(name==="lower"&&t>1.15)leo.gesture="idle";
      sidearm(tome,armed);sidearm(leo,raised&&(name!=="lower"||t<=1.15),name==="fall"?t:0);
      if(spared){dog?.position.set(-24.86,.02,-15.76);if(dog)dog.rotation.y=2.9;}
      if(name==="leave"){
        const step=move(.1,4.4);
        luana.root.position.set(-22.85,.02,T.MathUtils.lerp(-18.8,-12.35,step));
        luana.root.rotation.y=0;luana.gesture="walk";
      }
      return loaded?"ready":[...cast.values()].some(p=>p.root.visible&&p.failedLoads)||status==="failed"?"failed":"loading";
    },true);
  }
  return {shot,actor:(id:string)=>cast.get(id),dispose(){
    alive=false;
    removeVest?.();
    for(const {mesh} of cuffs)mesh.removeFromParent();
    metal.dispose();ring.dispose();mixer?.stopAllAction();
    if(cast.get("tome")?.filmImpacts)c.clearWounds?.();
    for(const p of cast.values())p.dispose();
    lamp.dispose();fill.dispose();group.removeFromParent();
  }};
}

export function standoffDirector(){
  let stage:ReturnType<typeof bedroomScene>|undefined;
  function clear(){stage?.dispose();stage=undefined;}
  function start(c:CampaignContext){
    if(stage||c.scenePending||c.player.mode!=="foot")return;
    if(isRivalAssault(c.state)&&(rivalLeft(c.state)>0||!c.state.flags.farofaFree))return;
    const police=c.state.track==="police";
    stage=bedroomScene(c);
    const cut=(name:BedroomShot)=>c.cue?.(done=>{stage?.shot(name);done();});
    const beat=(name:BedroomShot,seconds:number)=>{cut(name);c.holdShot?.(seconds);};
    const spoken=(id:string,actor:string)=>c.queueStoryLine?.(id,()=>stage?.actor(actor));
    const end=()=>{clear();c.endShot?.();};
    function decide(){
      c.state.steps.rival=10;c.save();
      c.choose("Luana steps between you",[
        {label:"Let Tomé live",pick(){outcome(false);}},
        {label:"Shove Luana and fire",pick(){outcome(true);}},
      ],"Farofa waits at Léo’s side.",true);
    }
    function outcome(fire:boolean){
      c.state.steps.rival=10;c.state.steps.poolOutcome=fire?2:1;c.save();
      if(fire){
        cut("threat");c.say("Léo","Luana. Move.");
        // The gang film opens on the shooting, with its own in-engine fallback.
        if(c.state.track!=="gang"){beat("fall",2.4);beat("down",1.8);}
      }else{
        cut("lower");c.say("Léo","You live, Tomé. The hill is mine. From tonight you collect for me.");
        cut("tome");c.say("Tomé","You’d leave me breathing?");
        cut("order");c.say("Léo","Dead men don’t pay.");
        cut("luana");c.say("Luana","Léo. Amor, listen to me.");
        cut("shout");c.say("Léo","You opened the door! Fora! Off my hill, tonight!");
        cut("luana");c.say("Luana","And where do I go?");
        cut("leo");c.say("Léo","Anywhere I’m not paying for.");
        beat("leave",4.8);
      }
      c.cue?.(done=>{end();done();c.finish(fire?"rival-kill":"rival-spare");});
    }
    if(police)c.state.steps.raidCheckpoint=RaidStage.Door;
    if(c.state.track==="gang"){
      const {x,z,heading}=c.player;
      c.state.lastPlace={x,z,yaw:heading,name:bedroomMeet.name};
    }
    c.state.flags.poolScene=true;c.save();
    stage.shot("arrival");
    if(!police&&c.state.steps.rival===10){
      if(c.state.steps.poolOutcome){outcome(c.state.steps.poolOutcome===2);return;}
      cut("choice");c.say("Luana","Look at me. I’m right here.");c.cue?.(done=>{done();decide();});return;
    }
    c.say("Léo","The yard’s gone quiet. Farofa can hear me now.");
    cut("tome");c.say("Tomé","You climbed my hill. Now look me in the eye.");
    if(c.state.track==="gang")spoken("5.35.01","tome");
    if(police){
      cut("leo");c.say("Léo","Farofa! Easy, menino. I kept your bit of the sofa.");
      cut("luana");c.say("Luana","Look at me. I’m right here.");
      beat("release",2.2);
      cut("tome");c.say("Tomé","All right. Call your captain. Ask him what time our boat leaves.");
      beat("cuffs",2.5);
      beat("custody",1.8);
      c.cue?.(done=>{
        Object.assign(c.state.flags,{tomeYielded:true,tomeKey:true,luanaFree:true,farofaFree:true,poolScene:false});
        c.state.steps.raidCheckpoint=RaidStage.After;end();c.save();done();
      });
    }else{
      cut("leo");c.say("Léo","Lu. Come here. We’re going home.");
      cut("luana");c.say("Luana","Home? A roof that leaks?");
      cut("leo");c.say("Léo","He took you.");
      cut("luana");
      if(c.state.track==="gang")spoken("5.35.02","luana");
      c.say("Luana","He didn’t take me, Léo. I opened the door. The tiles, the chain: he paid for all of it.");
      cut("leo");c.say("Léo","And Farofa?");
      cut("luana");c.say("Luana","Farofa was never part of it. Take him.");
      c.cue?.(done=>{
        done();c.choose("In the bedroom",[
          {label:"Let Tomé live",pick(){outcome(false);}},
          {label:"Raise the gun",pick(){
            cut("threat");c.say("Léo","I’m going to kill you, Tomé.");
            cut("choice");c.say("Luana","NO! Look at me. I’m right here.");
            c.cue?.(next=>{next();decide();});
          }},
        ],"Tomé watches Luana from across the room.",true);
      });
    }
  }
  const near=(c:CampaignContext)=>Math.hypot(c.player.x-bedroomMeet.x,c.player.z-bedroomMeet.z)<=1.75;
  const action:MissionAction={at:bedroomMeet,label:"Face Tomé and Luana in the bedroom",radius:1.75,use(c){if(near(c))start(c);}};
  return {action,approach(c:CampaignContext){if(near(c))start(c);},dispose:clear};
}
