import * as T from "three/webgpu";
import type {CastPerson} from "../client/cast-person";
import type {CampaignContext} from "./types";

type Actor=NonNullable<CastPerson["actor"]>;
export const bedroomReports=[2.2,2.63,3.06] as const;
export const rooftopReports=[2,3.05] as const;
export const singleReport=[1.06] as const;

/** Follow the retargeted pose, independent of the wrist axes on different cast rigs.
 * The mix owns the reports. An advancing film clock triggers each flash once. */
export function filmSidearm(c:CampaignContext,art:T.Object3D,liveAudio=false){
  const grip=new T.Vector3(),other=new T.Vector3(),tip=new T.Vector3();
  const marker=art.getObjectByName("court-muzzle");
  art.name="Film sidearm";
  let previous=-1;
  return (actor:Actor,time:number,cues:readonly number[],yaw=0)=>{
    const right=actor.bone("rightHand"),left=actor.bone("leftHand");
    if(!right||!left)return;
    if(art.parent!==actor.root)actor.root.add(art);
    actor.fist(true);
    const at=cues.findLast(cue=>cue<=time),elapsed=at===undefined?Infinity:time-at;
    const pulse=elapsed<.24?Math.sin(Math.PI*elapsed/.24)*(1-elapsed/.24):0;
    const lift=.18*pulse;
    if(lift){
      for(const side of ["left","right"]){
        const arm=actor.bone(side+"UpperArm");
        if(!arm)continue;
        const q=actor.root.getWorldQuaternion(new T.Quaternion()).premultiply(arm.parent!.getWorldQuaternion(new T.Quaternion()).invert());
        arm.quaternion.premultiply(q.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-lift)).multiply(q.invert()));
      }
    }
    right.getWorldPosition(grip);left.getWorldPosition(other);
    art.position.copy(actor.root.worldToLocal(grip.lerp(other,.42)));
    art.position.z+=.075;
    art.position.y+=.016;
    art.rotation.set(.26*pulse,yaw+Math.PI,0,"YXZ");
    if(at!==undefined&&previous<at&&elapsed<.18){
      if(marker)marker.getWorldPosition(tip);
      else art.localToWorld(tip.set(0,.075,-.25));
      c.filmFlash?.(tip,liveAudio);
    }
    previous=time;
  };
}
