import {mixGain,onMix} from "./audio-mix";
import * as T from "three/webgpu";
import {SoundScape} from "../../vendor/coast/audio/SoundScape.js";
import type {BoatPose} from "../world/boat-motion";
import {booted} from "../world/booted";

/** WaterPro v2 recorded soundscape: spatial surf, wash and backwash along the nearest shore, wind, palms,
 * birds and gulls. The mixer opens its own audio context on the Play gesture. */
export function createSoundscape() {
  const sound=new SoundScape({baseUrl:new URL("./sound/coast/",document.baseURI).href,host:{}});
  // WaterPro squares the input. Keep its authored trim while scaling the output linearly.
  const trim=sound.volume;
  onMix(()=>sound.setMasterVolume(trim*Math.sqrt(mixGain("ambience"))));
  // The shore recordings are 1.7 MB. Until the first frame is up the mixer is told they are still on their way.
  const mixer=sound as unknown as {_want(name:string):unknown},want=mixer._want.bind(sound);let fetching=false;
  mixer._want=name=>fetching?want(name):undefined;
  void booted.then(()=>{fetching=true;});
  const forward=new T.Vector3(),up=new T.Vector3();
  let under=false;
  return {
    resume(){void sound.resume();},
    mute(){sound.setMuted(true);},
    /** `coast`: distance to the nearest shore, unit direction toward it, and whether the listener is over water. */
    update(dt:number,camera:T.Camera,coast:{distance:number;x:number;z:number;afloat:boolean},waterHeight:number,atlantic:boolean,harbor:boolean,audible:boolean,hour=15,boat?:BoatPose){
      sound.setMuted(!audible);
      const depth=coast.afloat?waterHeight-camera.position.y:0,submerged=depth>.05;
      if(submerged!==under){if(submerged)sound.submerge();else sound.emerge();under=submerged;}
      camera.getWorldDirection(forward);up.set(0,1,0).applyQuaternion(camera.quaternion);
      sound.update(dt,{listener:{position:camera.position,forward,up},underwater:submerged?1:0,depthBelowSurface:Math.max(0,depth),
        coastDistance:coast.afloat?coast.distance:-coast.distance,distanceToShore:coast.distance,shoreDirection:coast,
        // Open Atlantic beaches break hard; the bay and the marina only lap.
        surfIntensity:atlantic?.7:.2,nearPier:harbor && coast.distance<60,timeOfDay:hour,
        boat:boat&&{active:true,position:boat,speed:boat.speed,rpm:Math.min(1,Math.abs(boat.speed)/(boat.hull==="speedboat"?38:29)),listenerInside:true}});
    },
    get stats(){return {running:sound.enabled,loaded:sound._buffers.size,failed:sound._failed};},
    // No dispose: closing the mixer while its sounds are still decoding throws. The page releases the audio context.
  };
}
