import * as T from "three/webgpu";
import {castBatches,loadCastLods} from "./cast-lod";
import {loadStreetActor} from "./street-actor";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {isWaterPose,placeSwimmer,swimCycle,swimDuration,swimmerRipples,swimwear,swimwearId,type WaterPose} from "./swimming";
import {roster} from "./street-roster";
import {forgetRaidBody,hasRaidBody,poseRaidBody,raidFlinchTime,stepRaidBodies} from "./raid-body";
import type {Ped} from "../drive/street";
import type {CastRagdoll} from "./cast-ragdoll";
import {chairCycle,type ChairClip,type MotorcycleClip} from "./seated-clip";
import type {CityInjury} from "./city-injury";

/**
 * `cower`, `handsUp` and `film` are a frightened walker's reactions; `fight` and `punch` a brawler's guard and swing (its
 * clip in `swing`), `ko` and `getUp` one knocked down by a fist.
 */
/** The baked "sit" clip (the "seat" pose) drops the hips this far below standing: callers placed for standing hips add it back. */
export const sitLift=.43;
export type Pose="idle"|"walk"|"jog"|"sprint"|"dive"|"runDive"|"prone"|"crawl"|"rise"|"duck"|"crouch"|"lie"|"sit"|WaterPose|"seat"|"dance"|"cower"|"handsUp"|"film"|"aim"|"fire"|"runGun"|"kneel"|"cover"|"fight"|"punch"|"ko"|"getUp";
/** A one-shot crowd clip, replayed from its start whenever `key` changes. */
export type Act={clip:string;key:number};
type Actor=Awaited<ReturnType<typeof loadStreetActor>>;
// Standing walkers each keep one ambient clip, picked from their seed; the baked idle is one of them.
const reactions=["body","hit2","hit3"], groundIdle=["lie","lie2","lie3","lie4"], samba=["samba","samba2","samba3"];
const ambient=["idle","idle","phone","texting","look","talk","talk2","argue","happy","drink","wait","clap"];
function clipFor(pose:Pose,person:CastPerson,actor:Actor) {
  const v=person.variant,hurt=person.health>0&&person.health<70;
  if(person.flinch>0&&person.health>0)return person.react?.clip??reactions[v%3];
  if(person.gesture&&actor.has(person.gesture))return person.gesture;
  if(hurt&&(pose==="walk"||pose==="jog"))return pose==="jog"?"injuredRun":"injuredWalk";
  if(hurt&&pose==="idle")return "injuredIdle";
  // Officers and soldiers carry rifles: never a phone call in a firefight.
  if(person.kind==="officer")switch(pose){
    case "walk":return "rifleWalk";
    case "jog":case "runGun":return "rifleRun";
    case "fire":return "rifleFire";
    case "kneel":return "rifleKneel";
    case "cover":return "cover";
    case "cower":case "handsUp":case "film":case "dance":case "seat":case "idle":case "aim":return "rifleAim";
  }
  switch(pose){
    case "runDive":return "dive";
    case "walk":case "jog":case "sprint":case "dive":case "prone":case "rise":case "crouch":return pose;
    case "crawl":return v%2?"crawl":"crawl2";
    case "duck":return "ducking";
    case "lie":return groundIdle[v%4];
    case "sit":return v%2?"sit":"sit2";
    case "fight":case "ko":case "getUp":return pose;
    case "punch":return person.swing?.clip??"cross";
    case "cower":return v%2?"terrified":"scared";
    case "handsUp":return "handsUp";
    case "film":return "texting";
    case "dance":return samba[v%3];
    case "seat":return person.motorcycleClip??"sit";
    default:return person.kind==="story"?"idle":person.id.includes("grandma")&&v%2?"old":ambient[v%ambient.length];
  }
}
// Jam rules: these skins stay out of every public crowd (only the flagged-off clubs use them).
// Os Corujas stay out with them: the story places its gangsters by id.
export const adultOnly=new Set(["streetwalker","homeless-streetwalker","stripper","corujas"]);
const civilian=roster.filter(r=>r.group!=="service"&&!adultOnly.has(r.group));
export function civilianId(seed:number,group?:string) {
  const choices=group?civilian.filter(r=>r.group===group):civilian;
  return choices[Math.abs(Math.floor(seed))%choices.length].id;
}
export const people=new Set<CastPerson>();
export const liveMissionCast=new Set(["campaign","finale","guest","rival ally","gang ally","passenger","player"]);
export const campaignShotCast=new Set([...liveMissionCast,"story","story passenger","coruja","officer"]);
export const nearCastDistance=12;
const nearCastSquared=nearCastDistance**2;
export const castAttempts=3;
const paradeExtra=(person:CastPerson)=>person.kind==="campaign"&&!person.forced&&person.id.startsWith("protester-");
export const needsCloseMissionRig=(person:CastPerson)=>person.sceneCast||person.raidDetail||
  liveMissionCast.has(person.kind)&&!paradeExtra(person)||person.kind==="coruja"&&person.forced;
export function retryCast(person:CastPerson){
  person.failedLoads=0;
  person.retry=0;
}

export function castInScene(person:CastPerson,scene:T.Object3D,allowHiddenRoot=false){
  let parent:T.Object3D|null=allowHiddenRoot?person.root.parent:person.root;
  while(parent&&parent!==scene&&parent.visible)parent=parent.parent;
  return parent===scene;
}
export class CastPerson {
  readonly root=new T.Group();
  readonly phase:number;
  readonly variant:number;
  pose:Pose="idle";
  speed=1;
  health=100;
  /** Scripted walkers in a pedestrian-only event stay outside the vehicle hit sweep. */
  protectedFromTraffic=false;
  /** Seconds left of a flinch from a hit it survived, played as `react` (a fist's reaction or a block) when set. */
  flinch=0;
  react?:Act;
  /** Seconds a block it is covering up with still holds. */
  guard=0;
  /** The swing a brawler or a remote player is throwing, while its pose is `punch`. */
  swing?:Act;
  ped?:Ped;
  ragdoll?:CastRagdoll;
  releasePed?:()=>void;
  actor?:Actor;
  injury?:CityInjury;
  pending?:AbortController;
  pendingSkin?:string;
  retry=0;
  failedLoads=0;
  /** A scene can prepare its cast behind a closed door or before a camera cut. */
  preload=false;
  visible=false;
  forced=false;
  /** An interactive scene requires this rig even on the lowest graphics tier. */
  sceneCast=false;
  crowdLod=false;
  wantsRig=false;
  distanceSquared=Infinity;
  drawRank=Infinity;
  inView=false;
  skinnedShadow=false;
  /** Loads the skin whose face moves, where the person has one: for someone who speaks on screen. */
  face=false;
  /** A scene can dress its speaker in another rig while keeping their dialogue identity. */
  skin?:string;
  /** A mission actor can enter the water in the outfit already on their live rig. */
  keepOutfitInWater=false;
  waterTime=0;
  waterSurface?:number;
  get renderSkin(){
    const skin=this.skin??this.id;
    return this.keepOutfitInWater||!isWaterPose(this.pose)||swimwear.has(skin)?skin:swimwearId(this.variant,true);
  }
  swimAt(pose:WaterPose,x:number,z:number,yaw:number,water:number,time:number,depth=0){
    this.pose=pose;this.waterTime=time;this.waterSurface=depth>.18?undefined:water;
    placeSwimmer(this.root,pose,time,x,z,yaw,water,depth);
  }
  /** A crowd clip played in place of the pose's own, where the skin has it. */
  gesture?:string;
  /** Film time since impact. Keep the body on its final frame while the last line plays. */
  death?:{clip:"tomeFall"|"neblinaFall"|"sideFall";seconds:number;eyesClosed:number};
  /** Presented after the actor is posed. Film damage has no gameplay or ragdoll side effects. */
  filmImpacts?:{time:number;cues:readonly number[]};
  /** Seated at a table: forearms on it instead of hands on a wheel. */
  table?:boolean;
  /** Fitted furniture pose. Use the film clock for deterministic sits, rises and replays. */
  chair?:{clip:ChairClip;time?:()=>number};
  motorcycleClip?:MotorcycleClip;
  /** What a moving face holds: how much of happy, angry, sad, surprised and relaxed, each 0 to 1. */
  mood?:Record<string,number>;
  /** Run each frame on the rig once its clip is posed: a story person's face and gaze. */
  perform?:(actor:Actor,dt:number)=>void;
  /** Handed from a scripted crowd to the street sim, which now moves it and owns it. */
  adopted=false;
  /** Where an adopted walker came from, to hand it back to once it is calm. */
  home?:T.Object3D;
  hideBody=false;
  /** Armed figures (officer, coruja) leave their gun on the ground when they go down, unless this is set. */
  noDrop=false;
  damageable=true;
  raidDetail=false;
  raidArt?:T.Group;
  raidSide?:"ally"|"enemy";
  raidMarker?:T.Object3D;
  detachRaidBand?:()=>void;
  raidFallback=false;
  nextRaidPose=0;
  lastRaidPose=0;
  /** A world heading (atan2 x, z) a body with no ragdoll falls toward when it goes down; left out, it falls back. */
  fallToward?:number;
  fall=0;
  readonly position=new T.Vector3();
  readonly worldMatrix=new T.Matrix4();
  constructor(readonly id:string,readonly kind:string,parent:T.Object3D,seed=0) {
    this.phase=(Math.abs(seed)*.173)%5;
    this.variant=Math.floor(Math.abs(seed)*7.31)%9973;
    this.root.name="Rio "+kind+" · "+id;
    parent.add(this.root);people.add(this);
  }
  releaseActor(){
    this.detachRaidBand?.();
    if(this.actor){this.injury?.detachRig();this.actor.dispose();this.actor=undefined;}
    this.skinnedShadow=false;
  }
  dispose(){
    forgetRaidBody(this);
    this.pending?.abort();this.releaseActor();this.injury?.dispose();
    this.releasePed?.();if(this.ped)this.ped.makeRagdoll=undefined;
    this.root.removeFromParent();people.delete(this);
  }
}
const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),fallQ=new T.Quaternion(),view=new T.Frustum(),viewM=new T.Matrix4(),body=new T.Sphere(),eye=new T.Vector3();
/** How many people nearest the camera get the rigged model, and within what range; the graphics panel sets these. */
export const castDetail={count:24,range:38};
const axis=new T.Vector3(1,0,0),axisY=new T.Vector3(0,1,0),fallAxis=new T.Vector3(),ground=new Set<Pose>(["dive","runDive","prone","crawl","rise","lie","ko","getUp"]);
function tipOver(person:CastPerson){
  person.worldMatrix.decompose(p,q,s);p.y+=.19*person.fall;
  if(person.fallToward===undefined)q.multiply(fallQ.setFromAxisAngle(axis,-person.fall*Math.PI/2));
  else{
    // Head toward the heading: about up × that way, in the body's own frame.
    const h=person.fallToward-person.root.rotation.y;
    q.multiply(fallQ.setFromAxisAngle(fallAxis.set(Math.cos(h),0,-Math.sin(h)),person.fall*Math.PI/2));
  }
  person.worldMatrix.compose(p,q,s);
}
export async function createCastRenderer(scene:T.Scene){
  await loadCastLods();
  const batches=castBatches(scene),ripples=swimmerRipples(scene);
  let loading=0,shotLoading=0,clock=0;
  const candidates:CastPerson[]=[],staged:CastPerson[]=[],shadowNear:CastPerson[]=[];
  const byRank=(a:CastPerson,b:CastPerson)=>a.drawRank-b.drawRank;
  function request(person:CastPerson,shot:boolean,now:number){
    const skin=person.renderSkin;
    if(person.actor?.id===skin)return;
    if(person.pendingSkin!==skin&&person.pending&&!person.pending.signal.aborted){
      person.pending.abort();retryCast(person);
    }
    if(person.pending&&!person.pending.signal.aborted||person.retry>now||shot&&person.failedLoads>=castAttempts)return;
    if(shot?shotLoading>=2:loading>=2)return;
    const abort=person.pending=new AbortController();person.pendingSkin=skin;
    if(shot)shotLoading++;else loading++;
    void loadStreetActor(skin,abort.signal,person.face&&!isWaterPose(person.pose),true).then(actor=>{
      if(abort.signal.aborted||person.renderSkin!==skin){actor.dispose();return;}
      if(person.kind==="officer")actor.hold(createWeaponArt("carbine"));
      retryCast(person);
      person.releaseActor();person.actor=actor;person.nextRaidPose=clock;person.lastRaidPose=clock;scene.add(actor.root);actor.root.visible=false;
    }).catch(error=>{
      if(abort.signal.aborted)return;
      person.failedLoads++;
      person.retry=performance.now()+(shot?500*person.failedLoads:6000);
      console.warn("Cast detail unavailable",person.id,error);
    }).finally(()=>{
      if(person.pending===abort){person.pending=undefined;person.pendingSkin=undefined;}
      if(shot)shotLoading--;else loading--;
    });
  }
  return {
    update(dt:number,camera:T.Camera,cinematic=false,waterPass=false){
      clock+=dt;
      stepRaidBodies(scene,dt);
      camera.updateWorldMatrix(true,false);eye.setFromMatrixPosition(camera.matrixWorld);
      view.setFromProjectionMatrix(viewM.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
      const rangeSquared=castDetail.range**2,nearLimit=Math.min(8,castDetail.count),now=performance.now();
      candidates.length=staged.length=shadowNear.length=0;
      for(const person of people) {
        person.visible=castInScene(person,scene);
        person.wantsRig=false;
        person.inView=false;
        person.distanceSquared=Infinity;
        person.skinnedShadow=false;
        if(!person.visible){
          if(person.preload&&castInScene(person,scene,true))staged.push(person);
          continue;
        }
        person.root.updateWorldMatrix(true,false);
        person.worldMatrix.copy(person.root.matrixWorld);
        if(person.ragdoll)person.ragdoll.matrix(person.worldMatrix);
        else if(person.health<=0 && !person.ped && !hasRaidBody(person)) {
          person.fall=Math.min(1,person.fall+dt*2.8);
          tipOver(person);
        }
        person.position.setFromMatrixPosition(person.worldMatrix);
        const d=person.distanceSquared=person.position.distanceToSquared(eye);
        if(person.hideBody){
          // First-person damage uses the player's joints for impact positions. Keep the rig
          // off the draw and shadow lists, and only request it once there's damage to track.
          if(person.kind==="player"&&person.injury){
            person.wantsRig=true;
            request(person,false,now);
          }
          continue;
        }
        const story=person.kind==="story"||person.kind==="story passenger";
        const mission=!person.crowdLod&&needsCloseMissionRig(person);
        const radius=person.ragdoll||ground.has(person.pose)||person.health<=0?2.2:1.5;
        person.inView=view.intersectsSphere(body.set(p.copy(person.position).addScaledVector(axisY,.85),radius));
        const framed=cinematic&&!person.crowdLod&&campaignShotCast.has(person.kind)&&d<65**2&&person.inView;
        if(story||framed||person.sceneCast){
          person.wantsRig=true;
          request(person,true,now);
          continue;
        }
        // The chase camera needs the player's seated rig even with the crowd budget at zero.
        if(person.kind==="player"&&person.motorcycleClip){
          person.wantsRig=true;
          request(person,false,now);
          continue;
        }
        const preferred=(person.forced||mission)&&d<=25**2;
        if(d>rangeSquared&&!preferred)continue;
        // Leave room for mission cast, then take the nearest people in each priority.
        const priority=d<=nearCastSquared?(person.forced?0:mission?1:2):preferred?3:4;
        const distance=person.crowdLod?d:person.ped?.mood?d*.25:d;
        person.drawRank=priority*100_000+distance;
        candidates.push(person);
      }
      candidates.sort(byRank);
      let selected=0,near=0,dancers=0;
      for(const person of candidates){
        if(selected>=castDetail.count)break;
        const close=person.distanceSquared<=nearCastSquared;
        if(close&&near>=nearLimit||person.crowdLod&&dancers>=6)continue;
        person.wantsRig=true;
        selected++;
        if(close)near++;
        if(person.crowdLod)dancers++;
        request(person,false,now);
      }
      // Explicit look-ahead for the next hidden actor, after the on-camera cast had first use of the load slots.
      for(const person of staged){
        person.wantsRig=true;
        request(person,true,now);
      }
      for(const person of people){
        const d=person.distanceSquared;
        if(!person.wantsRig||!person.actor||!person.inView||d>24**2)continue;
        let insert=shadowNear.length;
        while(insert>0&&shadowNear[insert-1].distanceSquared>d)insert--;
        if(insert>=6)continue;
        for(let i=Math.min(5,shadowNear.length);i>insert;i--)shadowNear[i]=shadowNear[i-1];
        shadowNear[insert]=person;
      }
      for(const person of shadowNear)person.skinnedShadow=true;
      for(const person of people){
        if(!person.wantsRig){
          person.pending?.abort();if(person.actor)person.releaseActor();
        }
        const pose=person.pose,wet=isWaterPose(pose),skin=person.renderSkin;
        const loaded=person.actor;
        const actor=loaded?.id===skin&&(!wet||loaded.has(pose))?loaded:undefined;
        const raidBody=person.health<=0&&hasRaidBody(person);
        const detailedOnly=person.wantsRig&&person.raidDetail&&!person.raidFallback;
        if(detailedOnly&&!actor)person.visible=false;
        if(person.raidArt)person.raidArt.visible=person.visible;
        if(loaded){
          loaded.root.visible=!!actor&&person.visible&&!person.hideBody;
          loaded.setShadows(person.skinnedShadow);
        }
        if(!person.visible)continue;
        person.flinch-=dt;person.guard-=dt;
        const phase=clock*person.speed+person.phase;
        const d=person.distanceSquared;
        const marker=person.raidMarker;
        if(marker?.visible){
          let scale=Math.max(1,Math.min(2.6,Math.sqrt(d)/26));
          if(person.raidSide==="ally"){
            // The 0.8 m outlined cone can fill a quarter of the view at the gate.
            // Cap it near 5% of screen height and bring the tip closer to the ally.
            const fullHeight=marker.userData.fullHeight??=marker.position.y;
            p.copy(person.position).y+=1.9;
            const depth=-p.applyMatrix4(camera.matrixWorldInverse).z;
            scale=Math.min(scale,Math.max(.01,.12*depth/camera.projectionMatrix.elements[5]));
            marker.position.y=T.MathUtils.lerp(1.9,fullHeight,Math.min(1,scale));
          }
          marker.scale.setScalar(scale);
        }
        if(wet&&person.waterSurface!==undefined&&person.health>0&&!person.hideBody&&d<105**2){
          const {x,z}=person.position;
          ripples.add(x,person.waterSurface,z,person.root.rotation.y,pose,person.waterTime);
        }
        const knockout=raidBody&&!!actor?.has("ko");
        if(raidBody&&!knockout)tipOver(person);
        if(actor){
          person.worldMatrix.decompose(actor.root.position,actor.root.quaternion,actor.root.scale);
          if(person.hideBody){actor.root.updateWorldMatrix(true,true);continue;}
          const farRaid=person.raidDetail&&d>30**2&&!cinematic;
          if(!person.inView&&!person.sceneCast&&person.kind!=="story"&&!person.perform)continue;
          if(farRaid&&clock+1e-6<person.nextRaidPose)continue;
          const poseDt=farRaid?Math.min(.1,clock-person.lastRaidPose):dt;
          person.lastRaidPose=clock;person.nextRaidPose=clock+1/15;
          const chair=pose==="seat"&&person.chair;
          const clip=chair?chair.clip:wet?pose:clipFor(pose,person,actor),gait=clip==="jog"||clip==="walk"||clip==="sprint",reacting=person.flinch>0&&person.health>0;
          if(raidBody)poseRaidBody(person,actor,knockout);
          else if(person.death){
            const {clip,seconds}=person.death;
            actor.poseAt(clip,seconds,true);
          }
          else if(chair)actor.poseAt(chair.clip,chair.time?.()??1+phase%chairCycle);
          else if(wet){
            const time=pose==="waterDive"?Math.min(person.waterTime,swimDuration.waterDive-.001):person.waterTime;
            actor.poseAt(clip,time);
          }else{
            actor.play(clip,person.health<=0&&pose!=="ko"?0:gait?person.speed:1,person.phase,reacting?person.react?.key:pose==="punch"?person.swing?.key:0);
            actor.update(poseDt);
          }
          actor.fist(person.health>0&&(pose==="fight"||pose==="punch"||pose==="seat"&&(clip==="motorcycle"||clip==="braba")));
          if(person.ragdoll)person.ragdoll.pose(actor);
          else if(pose==="seat"&&!chair&&!person.motorcycleClip&&clip!=="hospital")actor.seat(person.table);
          else if(pose==="film" && person.health>0)actor.film();
          actor.root.updateWorldMatrix(true,true);
          if(!wet&&!raidBody)person.perform?.(actor,poseDt);
          actor.place(person.health>0 && !person.ragdoll);
        } else if(wet&&!person.hideBody&&view.intersectsSphere(body.set(person.position,2.2))){
          // Only beach outfits have baked low-detail water frames.
          batches.add(swimwear.has(skin)?skin:swimwearId(person.variant,true),pose,swimCycle(pose,person.waterTime),person.worldMatrix);
        } else if((!cinematic||person.raidDetail||person.crowdLod) && !person.hideBody && person.inView){
          const clip=pose==="seat"||pose==="sit"?"seat":pose==="jog"||pose==="walk"?pose:"idle";
          if(pose==="dance"){person.worldMatrix.decompose(p,q,s);p.y+=.04*Math.abs(Math.sin(phase*2));person.worldMatrix.compose(p,q,s);}
          if(person.raidDetail&&person.health>0&&person.flinch>0){
            person.worldMatrix.decompose(p,q,s);
            const recoil=Math.sin(Math.PI*Math.min(1,person.flinch/raidFlinchTime));
            p.y-=recoil*.11;q.multiply(fallQ.setFromAxisAngle(axis,-recoil*.24));
            person.worldMatrix.compose(p,q,s);
          }
          // ponytail: one down at a distance is its standing figure laid face down; a prone LOD frame if this reads badly.
          if(ground.has(pose) && person.health>0){person.worldMatrix.decompose(p,q,s);p.y+=.19;q.multiply(fallQ.setFromAxisAngle(axis,Math.PI/2));person.worldMatrix.compose(p,q,s);}
          batches.add(skin,clip,pose==="jog"?phase*1.5:phase,person.worldMatrix);
        }
      }
      batches.draw();ripples.draw(waterPass);
    }
  };
}
