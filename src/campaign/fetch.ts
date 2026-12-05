import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import dogURL from "../client/assets/home/dog.glb?url";
import {farofa,type DogSound} from "./dog-foley";
import {CastPerson} from "../client/cast-person";
import {casa, casaProps} from "../client/casa";
import {exhibit} from "./evidence-art";
import {inHouse} from "./clues";
import type {CampaignContext,Place,ShotAsset} from "./types";

export const fetchCorner=inHouse("Home · Farofa’s corner",.45,3.2);
let dogAsset:Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>> | undefined;
export function fetchDog(){return dogAsset??=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(dogURL).catch(err=>{dogAsset=undefined;throw err;});}

/** While a shot is covered, a lost download can recover even though its story clock is stopped. */
export function waitForDog(load:()=>Promise<boolean>):ShotAsset{
  let state:ReturnType<ShotAsset>="loading",loading=false,retry=0;
  return ()=>{
    if(state!=="ready"&&!loading&&performance.now()>=retry){
      loading=true;
      void load().then(loaded=>{state=loaded?"ready":"failed";},()=>{state="failed";})
        .finally(()=>{loading=false;retry=performance.now()+2000;});
    }
    return state;
  };
}

/** The film uses world geometry and the street actors. A reload repeats only its current beat. */
export function fetchEnding(gate:Place){
  let road:ReturnType<typeof exhibit>|undefined, dog:T.Object3D|undefined, mixer:T.AnimationMixer|undefined;
  let run=0, elapsed=0, lastPhase=0, groundY=0;
  let ball:T.Object3D|undefined,ballStart:T.Vector3|undefined,leo:CastPerson|undefined;
  const fetchTarget=new T.Vector3(1.35,0,3.13),handStart=new T.Vector3(-.47,.55,2.65);
  let homeDog:T.Object3D|undefined,homeOriginal:T.Vector3|undefined,homeYaw=0;
  function clear(){
    run++;mixer?.stopAllAction();mixer=undefined;dog=undefined;road?.dispose();road=undefined;
    if(homeDog&&homeOriginal){homeDog.position.copy(homeOriginal);homeDog.rotation.y=homeYaw;}
    homeDog=undefined;homeOriginal=undefined;
    if(ball&&ballStart)ball.position.copy(ballStart);ball=undefined;ballStart=undefined;leo?.dispose();leo=undefined;
  }
  function roadScene(ctx:CampaignContext){
    road=exhibit();ctx.scene.add(road.root);groundY=ctx.ground(gate.x,gate.z);
    road.root.position.set(gate.x,groundY,gate.z);
    const tome=road.actor("tome",.3,.2,Math.PI),luana=road.actor("luana",1.45,1.6,.6);
    tome.forced=luana.forced=true;
    const id=run;
    const dogStatus=waitForDog(async()=>{
      const asset=await fetchDog();
      if(run!==id||!road)return false;
      dog=clone(asset.scene);road.root.add(dog);
      mixer=new T.AnimationMixer(dog);const clip=T.AnimationClip.findByName(asset.animations,"walk");if(clip)mixer.clipAction(clip).setEffectiveTimeScale(1.5).play();
      return true;
    });
    dogStatus();
    ctx.shot({x:gate.x+3.68,y:groundY+1.48,z:gate.z+4.43},{x:gate.x+.65,y:groundY+1.04,z:gate.z+1.7},3.8,dogStatus);
    (ctx.sayNow??ctx.say)("Tomé","You worked. Good.");

  }
  function homeScene(ctx:CampaignContext){
    const root=casaProps.root;if(!root)return;
    homeDog=casaProps.dog;
    if(homeDog){homeOriginal=homeDog.position.clone();homeYaw=homeDog.rotation.y;homeDog.visible=true;}
    ball=casaProps.ball;ballStart=ball?.position.clone();
    leo=new CastPerson("leo","story",root,22);
    leo.root.position.set(-.62,0,2.68);leo.root.rotation.y=1.48;leo.forced=leo.face=true;leo.gesture="kneel";
    const camera=inHouse("Living room",.28,.83), look=inHouse("Farofa and Léo",.25,2.95);
    ctx.shot({...camera,y:casa.y+.96},{...look,y:casa.y+.57},7.2,waitForDog(()=>casaProps.loadDog()));
    (ctx.sayNow??ctx.say)("Léo","One more? You just brought it back. Tá bom. One more.");
  }
  function update(ctx:CampaignContext,dt:number){
    const phase=ctx.state.steps.fetchPhase??0;
    if(phase!==lastPhase){clear();lastPhase=phase;elapsed=0;if(phase===1)roadScene(ctx);if(phase===3)homeScene(ctx);}
    // Farofa is a happy dog: he is heard at each thing he does.
    const heard=(at:number,sound:DogSound,gain?:number)=>{if(elapsed<at&&elapsed+dt>=at)farofa(sound,gain);};
    if(phase===1){
      heard(.15,"barks");heard(1.9,"yips");heard(2.9,"pant",.5);
      elapsed+=dt;
      if(dog){
        const t=Math.min(1,elapsed/2.3);
        dog.position.set(1.2-t*.74,0,.9+t*1.55);
        dog.position.y=ctx.ground(gate.x+dog.position.x,gate.z+dog.position.z)-groundY;
        dog.rotation.y=-.45;mixer?.update(dt);
      }
      if(elapsed>=3.8){
        clear();ctx.state.steps.fetchPhase=4;ctx.state.flags.gondolaChase=true;ctx.save();
      }
    }else if(phase===4&&ctx.state.flags.gondolaDone){
      ctx.state.steps.fetchPhase=2;ctx.save();
    }else if(phase===3){
      heard(.05,"pant",.5);heard(1,"play");heard(3.05,"woof");heard(4.2,"yips",.6);heard(5.05,"content");
      elapsed+=dt;const t=Math.min(1,Math.max(0,(elapsed-.9)/.96));
      const wrist=leo?.actor?.bone("rightHand");
      if(elapsed<.90&&wrist&&casaProps.root)casaProps.root.worldToLocal(wrist.getWorldPosition(handStart));
      if(ball){ball.position.lerpVectors(handStart,fetchTarget,t);ball.position.y+=Math.sin(t*Math.PI)*.49+.052*t;}
      if(homeDog&&homeOriginal){
        const chase=elapsed<3.15?Math.min(1,Math.max(0,(elapsed-.95)/1.35)):Math.max(0,1-(elapsed-3.15)/1.8);
        homeDog.position.lerpVectors(homeOriginal,fetchTarget,chase);
        homeDog.rotation.y=elapsed<3.15?1.75:-1.75;
        if(ball&&elapsed>=3.15)ball.position.set(homeDog.position.x-.24,.28,homeDog.position.z-.14);
      }
      if(elapsed>=5.05&&!ctx.state.flags.lastPet){ctx.state.flags.lastPet=true;casaProps.pet();ctx.save();}
      if(elapsed>=6.3)ctx.finish("ransom");
    }
  }
  return {update,dispose:clear};
}
