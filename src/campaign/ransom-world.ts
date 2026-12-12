// Fetch is filmed on the same pavement, gate apron, pool deck and balcony the player can visit.
import * as T from "three/webgpu";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import {casa,casaProps} from "../client/casa";
import {performer} from "../story/performance";
import {poolLanding} from "../world/coruja-site";
import {contactShadow} from "../world/traffic-art";
import {region} from "../world/regional";
import {lidoKerb} from "../world/copa-workplaces";
import {inHouse} from "./clues";
import {compoundGate,mark} from "./coruja-set";
import {exhibit} from "./evidence-art";
import {fetchDog,waitForDog} from "./fetch";
import {farofa,type DogSound} from "./dog-foley";
import type {CampaignContext,Point3} from "./types";
import type {WorldStage} from "./ending-film";

type Mark=[number,number,number];
const pool=mark(-4.1,-13.7,"Alto da Coruja · pool coping");
const home=inHouse("Santa Marta · balcony",-.7,5.65);
const street=lidoKerb;
// What Farofa is heard doing as each beat of the film opens.
const dogHeard:Record<string,[DogSound,number][]>={"ransom-pay":[["pant",.35]],"ransom-took":[["pant",.35]],"ransom-handover":[["woof",.6]],
  "ransom-release":[["barks",.75]],"ransom-embrace":[["yips",.7],["pant",.45]],"ransom-goodbye":[["woof",.55]],"ransom-home":[["pant",.5],["content",.7]]};
const gateDialogue=new Set(["ransom-offer","ransom-refusal","ransom-took","ransom-door","ransom-speech","ransom-goodbye"]);

function cashBag(){
  const bag=exhibit(),canvas=0x474537,leather=0x4a2e22;
  bag.oval(canvas,0,.08,0,.28,.11,.145);
  for(const z of [-.115,.115]){
    bag.oval(canvas,0,.13,z,.27,.115,.027);
    bag.mesh(new T.TorusGeometry(.095,.009,8,24,Math.PI),leather,0,.215,z);
  }
  for(const side of [-1,1])bag.oval(canvas,side*.24,.11,0,.045,.108,.14);
  // Two rows of five banded packets in the open holdall.
  const note=bag.panel(0,0,0,.077,.118,(ctx,w,h)=>{
    ctx.fillStyle="#91af98";ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#496f6b";ctx.lineWidth=5;ctx.strokeRect(9,10,w-18,h-20);
    for(let j=0;j<9;j++){ctx.beginPath();ctx.ellipse(w*.60,h*.48,w*.30-j*3,h*.34-j*5,.1*j,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle="#194e51";ctx.font="bold 60px Georgia";ctx.fillText("100",17,71);
    ctx.font="24px Georgia";ctx.fillText("RIO",w-72,h-25);
  });
  note.rotation.x=-Math.PI/2;
  for(let i=0;i<10;i++){
    const x=(i%5-2)*.083,z=i<5?-.058:.058,y=.203+(i%3)*.006;
    bag.box(0xa6b28c,x,y,z,.077,.05,.115);
    const top=i===0?note:note.clone();top.position.set(x,y+.0255,z);bag.root.add(top);
    bag.box(0xdfbe85,x,y+.002,z,.08,.055,.024);
  }
  return bag;
}

export function ransomWorld(ctx:CampaignContext):WorldStage {
  const scene=exhibit(),bag=cashBag();
  ctx.scene.add(scene.root);scene.root.add(bag.root);
  const fill=new T.PointLight(0xffdbac,0,7,2);
  scene.root.add(fill);
  const contactMap=contactShadow();
  const contactMat=new T.MeshBasicMaterial({map:contactMap,color:0x443a32,transparent:true,depthWrite:false,opacity:.95});
  const contactGeo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const contacts=new T.Group();
  for(const [x,z,width,depth] of [[-.86,-.045,1.34,.96],[.20,.21,1.06,.56]]){
    const shadow=new T.Mesh(contactGeo,contactMat);shadow.position.set(x,.012,z);shadow.scale.set(width,1,depth);contacts.add(shadow);
  }
  scene.root.add(contacts);
  const cast={leo:scene.actor("leo",0,0,0),luana:scene.actor("luana",0,0,0),tome:scene.actor("tome",0,0,0)};
  const friends=[scene.actor("bikini-ipanema",0,0,0),scene.actor("bikini-leme",0,0,0)];
  let houseDog:T.Object3D|undefined,houseDogVisible=false;
  type Role=keyof typeof cast;
  let gaze:Role="leo",speaking="",opening=0,beat="",heard="";
  let dog:T.Object3D|undefined,mixer:T.AnimationMixer|undefined,disposed=false;
  const dogStatus=waitForDog(async()=>{
    const asset=await fetchDog();if(disposed)return false;
    dog=clone(asset.scene);
    dog.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true;});
    scene.root.add(dog);
    mixer=new T.AnimationMixer(dog);
    const idle=T.AnimationClip.findByName(asset.animations,"idle-breathing");if(idle)mixer.clipAction(idle).play();
    return true;
  });
  dogStatus();
  const dogEyes=new T.Vector3();
  for(const [name,p] of Object.entries(cast)){
    p.root.visible=false;p.forced=true;
    p.perform=performer(p,()=>{
      if(dog && (name==="leo" && beat==="ransom-home" || name==="luana" && beat==="ransom-goodbye")){
        dogEyes.set(0,.51,.18);return dog.localToWorld(dogEyes);
      }
      const partner=cast[name==="luana"?gaze:name==="leo"||beat.startsWith("ransom-party")?"luana":"leo"];
      return partner.root.visible?partner:undefined;
    },actor=>{
      actor.vrm?.expressionManager?.setValue("aa",name===speaking?opening*.9:0);
    });
  }
  function place(role:Role,x:number,z:number,yaw:number,gesture?:string){
    const p=cast[role];p.root.visible=true;p.root.position.set(x,0,z);p.root.rotation.y=yaw;p.gesture=gesture??"idle";
  }
  function point([x,y,z]:Mark):Point3{
    const p=scene.root.localToWorld(new T.Vector3(x,y,z));return {x:p.x,y:p.y,z:p.z};
  }
  function camera(from:Mark,to:Mark,withDog=false){
    ctx.shot(point(from),point(to),90,withDog?dogStatus:undefined);
  }
  let night=false;
  function stage(id:string){
    for(const p of Object.values(cast)){p.root.visible=false;p.pose="idle";p.mood=undefined;}
    const party=id.startsWith("ransom-party"),balcony=id==="ransom-home",earn=id==="ransom-earn"||id==="ransom-notes";
    contacts.visible=balcony;
    night=party||balcony||id==="ransom-later"||id==="ransom-kitchen";
    for(const p of friends)p.root.visible=party;
    if(id==="ransom-later"||id==="ransom-kitchen")return;
    const at=earn?street:party?pool:balcony?home:compoundGate;
    if(Math.hypot(ctx.player.x-at.x,ctx.player.z-at.z)>5){
      const bike=earn?{x:at.x,z:at.z,yaw:0}:undefined;
      ctx.travel({...at,z:at.z+2.4},0,bike);
    }
    const y=balcony?casa.y:party?region.corujaGrade+.19+poolLanding:ctx.ground(at.x,at.z);
    scene.root.position.set(at.x,y,at.z);scene.root.rotation.y=balcony?casa.yaw:0;
    // Warm spill from the balcony doorway and pool lights reaches the faces.
    fill.intensity=balcony?8:party?9:gateDialogue.has(id)?14:0;
    fill.visible=fill.intensity>0;
    if(balcony)fill.position.set(.75,1.95,-1.55);
    else if(party)fill.position.set(id==="ransom-party-call"?-12.45:-.22,2.1,-.45);
    else if(gateDialogue.has(id))fill.position.set(.75,1.96,1.52);
    if(earn){
      place("leo",-.63,.1,.98);
      bag.root.position.set(0,.83,0);bag.root.rotation.y=-.1;
      if(id==="ransom-notes")camera([.48,1.52,.44],[0,1.02,0]);
      else camera([1.55,1.58,1.33],[-.46,1.23,0]);
    }else if(balcony){
      place("leo",-.63,.02,1.35,"kneel");
      camera([.30,.93,-1.02],[-.29,.58,.16],true);
    }else if(party){
      place("luana",.1,-.15,-1.74);place("tome",-13.4,-1.4,1.36);
      friends.forEach((p,i)=>{p.root.position.set(.65+i*.68,0,-1.35+i*.76);p.root.rotation.y=-1.34;p.pose="dance";});
      cast.tome.gesture=cast.luana.gesture=undefined;cast.tome.pose=cast.luana.pose="dance";cast.luana.mood={happy:.85};gaze="tome";
      if(id==="ransom-party")camera([-5.6,2.18,6.55],[-5.9,1,-.8]);
      else if(id==="ransom-party-call"){cast.tome.gesture="talk";camera([-12.29,1.59,-.86],[-13.4,1.52,-1.4]);}
      else {cast.luana.gesture="happy";camera([-1.12,1.55,.21],[.1,1.49,-.15]);}
    }else{
      place("leo",-1.13,1.02,2.0);place("tome",1.02,-.10,-.96);place("luana",2.15,-.98,-1.12);
      if(id==="ransom-release"||id==="ransom-embrace")cast.leo.gesture="kneel";
      bag.root.position.set(-.88,.54,.92);
      if(id==="ransom-pay")camera([-.09,1.57,.62],[-1.13,1.47,1.02],true);
      else if(id==="ransom-tome")camera([-.12,1.61,1.08],[1.02,1.43,-.10],true);
      else if(id==="ransom-handover")camera([-.19,1.56,4.05],[.18,.94,.43],true);
      else if(id==="ransom-release")camera([.75,1.06,4.42],[.17,.73,.40],true);
      else if(id==="ransom-embrace")camera([-1.15,.88,2.92],[-.92,.72,1.29],true);
      else if(gateDialogue.has(id)){
        place("luana",1.90,.87,-1.50);
        cast.luana.mood=id==="ransom-door"?{angry:.38}:{sad:.33};
        cast.leo.mood={sad:.52};
        if(id==="ransom-offer")camera([-.02,1.62,1.48],[-1.13,1.48,1.02],true);
        else if(id==="ransom-took")camera([-.15,1.53,1.28],[-1.13,1.50,1.02],true);
        else if(id==="ransom-refusal")camera([.56,1.54,1.46],[1.90,1.46,.87],true);
        else if(id==="ransom-door")camera([.93,1.54,1.07],[1.90,1.49,.87],true);
        else if(id==="ransom-goodbye")camera([.51,1.43,1.16],[1.90,1.42,.87],true);
        else camera([.96,1.52,1.24],[1.90,1.46,.87],true);
      }
    }
  }
  return {
    get hour(){return night?21.5:16.25;},
    shot(id,t,speaker,mouth,_cue,behindCard){
      if(id!==beat){stage(id);beat=id;}
      if(!behindCard&&heard!==id){heard=id;for(const [sound,gain] of dogHeard[id]??[])farofa(sound,gain);}
      if(id==="ransom-home"&&casaProps.dog&&!houseDog){
        houseDog=casaProps.dog;houseDogVisible=houseDog.visible;houseDog.visible=false;
      }
      speaking=speaker==="Léo"?"leo":speaker==="Luana"?"luana":speaker==="Tomé"?"tome":"";
      opening=mouth??0;
      if(id==="ransom-speech"){
        const glance=t>.30&&t<2.05;gaze=glance?"tome":"leo";
        const turn=T.MathUtils.smoothstep(t,.3,.85)-T.MathUtils.smoothstep(t,1.55,2.1);
        cast.luana.root.rotation.y=-1.50-.84*turn;
        if(cast.luana.mood)cast.luana.mood.happy=.12+.53*turn;
      }else if(!id.startsWith("ransom-party"))gaze="leo";
      bag.root.visible=["ransom-earn","ransom-notes","ransom-pay","ransom-handover","ransom-tome"].includes(id);
      if(bag.root.visible&&!id.startsWith("ransom-earn")&&id!=="ransom-notes"){
        const owner=id==="ransom-tome"?cast.tome:cast.leo,hand=owner.actor?.bone("leftHand");
        if(hand){hand.getWorldPosition(bag.root.position);scene.root.worldToLocal(bag.root.position);bag.root.position.y-=.30;}
      }
      if(dog){
        dog.visible=id==="ransom-home"||gateDialogue.has(id)||["ransom-pay","ransom-tome","ransom-handover","ransom-release","ransom-embrace"].includes(id);
        if(id==="ransom-home"){dog.position.set(.11,0,.21);dog.rotation.y=-1.52;}
        else{
          const reunion=id==="ransom-release"?Math.min(1,Math.max(0,(t-1)/1.65)):Number(id==="ransom-embrace"||gateDialogue.has(id));
          dog.position.set(.78-1.45*reunion,0,.90+.68*reunion);dog.rotation.y=id==="ransom-embrace"?-2.45:-.9;
        }
        mixer?.setTime(t);
      }
      return true;
    },
    dispose(){
      disposed=true;
      if(houseDog)houseDog.visible=houseDogVisible;
      mixer?.stopAllAction();
      dog?.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});
      contactMap.dispose();contactMat.dispose();contactGeo.dispose();
      bag.dispose();scene.dispose();
    }
  };
}
