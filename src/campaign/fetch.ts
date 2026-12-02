import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import dogURL from "../client/assets/home/dog.glb?url";
import {casa, casaProps} from "../client/casa";
import {exhibit} from "./evidence-art";
import {inHouse} from "./clues";
import type {CampaignContext,Place} from "./types";

export const fetchCorner=inHouse("Home · Farofa’s corner",.45,3.2);
let dogAsset:Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>> | undefined;
export function fetchDog(){return dogAsset??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dogURL).catch(err=>{dogAsset=undefined;throw err;});}

/** The film uses world geometry and the street actors. A reload repeats only its current beat. */
export function fetchEnding(gate:Place){
  let road:ReturnType<typeof exhibit>|undefined, dog:T.Object3D|undefined, mixer:T.AnimationMixer|undefined;
  let bike:T.Group|undefined,run=0, elapsed=0, lastPhase=0, groundY=0;
  let ball:T.Mesh|undefined,homeDog:T.Object3D|undefined,homeOriginal:T.Vector3|undefined,homeYaw=0;
  function clear(){
    run++;mixer?.stopAllAction();mixer=undefined;dog=undefined;bike=undefined;road?.dispose();road=undefined;
    if(homeDog&&homeOriginal){homeDog.position.copy(homeOriginal);homeDog.rotation.y=homeYaw;}
    homeDog=undefined;homeOriginal=undefined;
    if(ball){ball.removeFromParent();ball.geometry.dispose();(ball.material as T.Material).dispose();ball=undefined;}
  }
  function roadScene(ctx:CampaignContext){
    road=exhibit();ctx.scene.add(road.root);groundY=ctx.ground(gate.x,gate.z);
    road.root.position.set(gate.x,groundY,gate.z);
    bike=road.vehicle("bike",0x693025);bike.position.set(1.7,0,1.0);
    const tome=road.actor("tome",0,0,Math.PI), luana=road.actor("luana",0,0,Math.PI);
    for(const [i,p] of [tome,luana].entries()){
      bike.add(p.root);p.root.position.set(0,.04,.14+i*.53);p.pose="seat";p.face=false;
    }
    const id=run;
    void fetchDog().then(asset=>{
      if(run!==id||!road)return;
      dog=clone(asset.scene);road.root.add(dog);
      mixer=new T.AnimationMixer(dog);const clip=T.AnimationClip.findByName(asset.animations,"walk");if(clip)mixer.clipAction(clip).setEffectiveTimeScale(1.5).play();
    }).catch(()=>{});
    ctx.shot({x:gate.x-3.4,y:groundY+1.42,z:gate.z+4.5},{x:gate.x+1.4,y:groundY+.86,z:gate.z+.2},5.5);
    ctx.say("Tomé","You worked. Good.");ctx.say("Léo","Lu? The bike’s this way. Lu!");
  }
  function homeScene(ctx:CampaignContext){
    const root=casaProps.root;if(!root)return;
    homeDog=casaProps.dog;
    if(homeDog){homeOriginal=homeDog.position.clone();homeYaw=homeDog.rotation.y;homeDog.visible=true;}
    ball=new T.Mesh(new T.SphereGeometry(.064,14,10),new T.MeshStandardMaterial({color:0xd4ba65}));
    ball.name="Farofa’s tennis ball";root.add(ball);
    const camera=inHouse("Living room",-.64,1.02), look=inHouse("Farofa",.48,2.93);
    ctx.shot({...camera,y:casa.y+.83},{...look,y:casa.y+.36},6.6);
    ctx.say("Léo","One more? You just brought it back. Tá bom. One more.");
  }
  function update(ctx:CampaignContext,dt:number){
    const phase=ctx.state.steps.fetchPhase??0;
    if(phase!==lastPhase){clear();lastPhase=phase;elapsed=0;if(phase===1)roadScene(ctx);if(phase===3)homeScene(ctx);}
    if(phase===1){
      elapsed+=dt;const distance=Math.max(0,elapsed-1.65)*1.95;
      if(bike){bike.position.set(1.7+distance*.29,0,1-distance);bike.position.y=ctx.ground(gate.x+bike.position.x,gate.z+bike.position.z)-groundY;bike.rotation.y=-.27;}
      if(dog){
        const t=elapsed<4.1?Math.max(0,elapsed-.8):Math.max(0,3.3-(elapsed-4.1)*1.35);
        dog.position.set(.62+t*.43,0,1.6-t);dog.position.y=ctx.ground(gate.x+dog.position.x,gate.z+dog.position.z)-groundY;
        dog.rotation.y=elapsed<4.1?2.77:-.40;mixer?.update(dt);
      }
      if(elapsed>=7.1){ctx.state.steps.fetchPhase=2;ctx.say("Nando","That dog ran after them, then came right back to you. Bring him home, irmão.");ctx.save();}
    }else if(phase===3){
      elapsed+=dt;const t=Math.min(1,elapsed/1.15);
      if(ball){ball.position.set(-.63+t*2.28,.13+Math.sin(t*Math.PI)*.74,2.23+t*.66);}
      if(homeDog&&homeOriginal){
        const chase=elapsed<3.15?Math.min(1,Math.max(0,(elapsed-.45)/1.6)):Math.max(0,1-(elapsed-3.15)/1.8);
        homeDog.position.lerpVectors(homeOriginal,new T.Vector3(1.61,0,2.85),chase);
        homeDog.rotation.y=elapsed<3.15?1.75:-1.75;
        if(ball&&elapsed>=3.15)ball.position.set(homeDog.position.x-.24,.28,homeDog.position.z-.14);
      }
      if(elapsed>=5.05&&!ctx.state.flags.lastPet){ctx.state.flags.lastPet=true;casaProps.pet();ctx.save();}
      if(elapsed>=6.3){clear();ctx.finish("Fetch");}
    }
  }
  return {update,dispose:clear};
}
