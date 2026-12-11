// Standalone performances of the campaign endings. A frame is a function of the shot, its time and its speaker.
import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {isWaterPose,placeSwimmer,swimmerRipples} from "../client/swimming";
import {loadStreetActor} from "../client/street-actor";
import {partyCorner,endingCompound,type CompoundFrame} from "./ending-compound";
import {swimmerSpots,waterline} from "./courtyard-water";
import {endingRoom,type RoomKind} from "./ending-rooms";
import {createEndingBackdrop} from "./ending-backdrops";
import dogUrl from "../client/assets/home/dog.glb?url";
import bedUrl from "../client/assets/home/dog-bed.glb?url";
import bowlsUrl from "../client/assets/home/bowls.glb?url";
import partyDress from "./police-art/luana-evening.webp?url";

type SetName=RoomKind|"compound"|"chair"|"pool"|"yacht"|"crossing";
type V=[number,number,number];
type Actor=Awaited<ReturnType<typeof loadStreetActor>>;
type Mark={id:string;x:number;z:number;angle:number;clip:string;y:number;waterTime?:number};
type Shot={set:SetName;area?:CompoundFrame;cast:Mark[];eye:V;aim:V;dog?:{x:number;z:number;angle:number;sit?:boolean|number;walk?:boolean};focus?:number;night?:boolean};
type StageSet={group:T.Group;update(time:number,progress:number,area?:CompoundFrame):void;dispose():void;camera?(t:number,p:number):{eye:V;aim:V}};
const m=(id:string,x:number,z:number,angle=0,clip="idle",y=0):Mark=>({id,x,z,angle,clip,y});
const skyNight=0x334955;
const saturate=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(a:number,b:number,t:number)=>T.MathUtils.smoothstep(t,a,b);
const lerp=T.MathUtils.lerp;
const crowd=[m("guest",-2.8,.18,.68,"samba"),m("guest2",2.95,-2.12,-.32,"samba2"),m("rider",3.35,-.35,-.85,"clap"),m("big",-3.6,-2.3,.55,"samba3"),m("drummer",-.15,-6,.3,"clap")];
const comp=(set:SetName,cast:Mark[],eye:V,aim:V,extra:Partial<Shot>={}):Shot=>({set,cast,eye,aim,...extra});
const atCompound=(area:CompoundFrame,cast:Mark[],eye:V,aim:V,extra:Partial<Shot>={}):Shot=>({...comp("compound",cast,eye,aim,extra),area});
const actorSkin:Record<string,string>={leo:"leo",luana:"luana",partyLu:"luana-towel",tome:"tome",aurelio:"aurelio",valmir:"crew-motoboy",pinho:"police-2",officer:"police-1",ferraz:"ferraz",rider:"coruja-rider",lieutenant:"coruja-lieutenant",big:"coruja-big",guest:"streetwalker-avenida",guest2:"streetwalker-lapa",drummer:"protester-drummer"};
Object.assign(actorSkin,{batherA:"bikini-ipanema",batherB:"bikini-barra",batherC:"bikini-leme"});
const talker:Record<string,string>={"Léo":"leo","Luana":"luana","Tomé":"tome","Seu Aurélio":"aurelio","Aurélio":"aurelio","Ferraz":"ferraz"};
const allShots=["deadline-clock","deadline-arrival","deadline-flash","deadline-party","ransom-earn","ransom-pay","ransom-speech","ransom-party","rival-table","rival-first-choice","rival-last-choice","rival-inherits","rival-takeover","rival-chair","rival-spare-home","rival-spare-party","police-crossing","police-betrayal","police-arrest","police-cell","police-yacht"] as const;

function block(id:string,p:number,speaker:string,time=0):Shot{
  const half= Math.PI/2;
  const groupAtDoor=[m("aurelio",-2.63,-1.08,.65),m("valmir",-2.03,-1.78,.26)];
  switch(id){
    case "deadline-clock":return comp("street",[m("leo",-.38,.40,-.31,p<.83?"phone":"idle")],[1.44,1.62,3.36],[-.08,1.19,.12],{night:true});
    case "ransom-earn":return comp("street",[m("leo",-.12,.72,.66,"texting")],[1.65,1.42,3.00],[.13,1.11,.54]);
    case "deadline-arrival":return atCompound("gate",[m("leo",-1.15,.63,1.42),m("tome",1.06,-1.95+1.6*ease(0,.56,p),-.62,p<.51?"walk":"idle"),m("rider",2.26,-2+.8*ease(.04,.55,p),-.45),m("big",.25,-2.42+.8*ease(.10,.63,p),-.60)],[.32,1.54,4.1],[.28,1.26,-.2],{focus:.30,night:true});
    case "deadline-flash":return atCompound("gate",[m("leo",0,.23,.05)],[-.08,1.51,1.83],[0,1.58,.15],{night:true});
    case "deadline-party":case "ransom-party":case "rival-spare-party":{
      const happy=id==="ransom-party",spared=id==="rival-spare-party";
      const turn=ease(.40,.69,p),settle=ease(.72,1,p);
      const bathers=swimmerSpots(time).map((spot,i)=>({
        ...m(["batherA","batherB","batherC"][i],spot.x-partyCorner.x,spot.z-partyCorner.z,spot.yaw,spot.pose,waterline),
        waterTime:spot.time,
      }));
      return atCompound("pool",[
        m("partyLu",-.60,.91,.38+(happy?-.56:.32)*settle,happy&&p>.68?"happy":"idle",.075),
        m("guest",-1.31,.14,.14+1.15*turn,happy&&p>.72?"happy":spared&&p<.31?"talk":"idle",.075),
        m("tome",9.34,-8.1,-.88,"samba2",.075),m("rider",10.30,-9.16,-.58,"clap"),
        m("guest2",7.14,-17.91,-.86,"samba"),m("big",4.28,-19.03,.22,"samba3"),
        m("drummer",4.9,-21.24,.18,"talk"),...bathers],
        [-.99-.06*p,1.61,3.15-.09*p],[.84,1.44-.06*settle,-1.68],{night:true});
    }
    case "ransom-pay":case "ransom-speech":{
      const pay=id==="ransom-pay",cross=pay?ease(.28,.83,p):1;
      const luLook=pay?-.65:p<.55?-.8:p<.76?.64:-.95;
      return atCompound("terrace",[m("leo",-1.34,.46,1.0,pay&&p>.69?"kneel":"idle"),m("tome",1.22,-.25,-.92,pay?"talk":"idle"),m("luana",.12,-.72,luLook)], [.14,1.51,3.95],[-.14,1,-.02],{dog:{x:lerp(.93,-.88,cross),z:.68,angle:pay&&cross<.96?-half:.12,walk:pay&&cross>.02&&cross<.97},focus:pay?.07:.49});
    }
    case "rival-table":{
      if(p<.45)return comp("rescue",[m("aurelio",.25,.85,-.68,"injuredIdle"),m("leo",-.62,1.03,.92)], [1.07,1.55,3.47],[0,1.34,.7],{focus:.12});
      return comp("supper",[m("aurelio",-.79,-1.13,.32,"sit"),m("valmir",.83,-1.20,-.33,"sit2"),m("leo",1.7,.34,-1.58,p>.87?"sit":"idle")],[1.00,1.71,3.97],[.06,1.08,-.48],{focus:.12});
    }
    case "rival-first-choice":case "rival-last-choice":{
      const step=id==="rival-last-choice"?ease(0,.30,p):0;
      return atCompound("entrance",[m("leo",-1.13,.57,1.13),m("tome",1.18,-.10,-.84),m("luana",-.32,-1.39+1.47*step,step?-1.1:-.22,step>0&&step<1?"walk":"idle"),...groupAtDoor],[.17,1.55,4.01],[-.15,1.16,-.18],{dog:{x:-2.32,z:-.53,angle:.36},focus:.31,night:true});
    }
    case "rival-inherits":{
      if(p<.17)return atCompound("entrance",[m("leo",-1.00+.67*p*5,.36,1.33),m("luana",-.07,-.02,-1.06,"scared"),m("tome",1.12,-.15,-.94)],[.08,1.43,3.36],[0,1.17,0],{night:true});
      if(p>.60&&p<.68)return block("rival-table",.91,speaker);
      const after=p>.68;
      return atCompound("office",[m("leo",-.62,-2.12,.12,"chairSeat"),...(after?[m("luana",1.12,-1.42,-.89,"texting")]:[m("lieutenant",.77,-1.88,-1.37,"talk")])],[-1.96,2.19,1.04],[-.04,1.02,-1.88],{focus:.04,night:p<.33||p>.55});
    }
    case "rival-takeover":{
      const before=p<.30;
      return comp("supper",[m("leo",before?1.64:.73,before?.42:-1.18,before?-1.34:.08,before?"idle":"phone"),...(before?[m("aurelio",-.77,-1.15,.39,"sit"),m("valmir",.79,-1.18,-.31,"sit2")]:p<.54?[m("lieutenant",-3.0,-.25,.8),m("big",-3.92,-1.66,.48)]:[])],before?[.68,1.67,3.82]:[-.20,1.56,2.98],[.13,1.10,-.78],{night:true,focus:.10});
    }
    case "rival-chair":return atCompound("suite",[m("leo",-1.70,.49,.04,"chairSeat"),m("partyLu",2.1,-2.3,-.29,"idle",-.20)],[.13,1.58,6.40],[.04,.91,-.18],{dog:{x:.45,z:1.70,angle:.47,sit:true},night:true});
    case "rival-spare-home":{
      if(p<.24)return atCompound("entrance",[m("leo",-1.01,.41,1.27),m("luana",.03,-.15,-.85),m("tome",1.15,-.79,-.76),...groupAtDoor],[.04,1.54,4.01],[0,1.11,-.24],{dog:{x:-1.65,z:-.65,angle:.13},night:true});
      return comp("home",[m("leo",-.62,.26,.73,"kneel")],[.39,1.05,2.79],[-.22,.74,.07],{dog:{x:.12,z:.45,angle:-1.1},night:true});
    }
    case "police-crossing":return comp("crossing",[],[0,4,9],[0,1,0]);
    case "police-betrayal":return comp("cab",[m("leo",-.61,.24,1.13),m("ferraz",1.06,-.55,-.74),m("luana",.2,-1.02,-.21),m("pinho",-1.8+.43*ease(.55,.88,p),-.68+.67*ease(.56,.92,p),.74)], [.01,1.57,1.85],[.12,1.30,-.23],{dog:{x:-1.01,z:.25,angle:1.25},focus:.15});
    case "police-arrest":return comp("booking",[m("pinho",-2.18,-.36,.83),m("officer",2.12,-.9,-1.16),m("leo",-.57,-.63+.77*ease(0,.8,p),.14,p<.5?"walk":"idle")],[1.47,1.65,3.47],[-.18,.94,-.15],{dog:{x:lerp(.93,-.07,ease(.45,.85,p)),z:.43,angle:-.68,walk:p>.45&&p<.85}});
    case "police-cell":return comp("cell",[m("leo",-.49,-1.70,.33,"sit")],[1.28,1.27,2.51],[-.20,.79,-1.13],{dog:{x:.1,z:-1.01,angle:-.61}});
    case "police-yacht":return comp("yacht",[m("tome",-1.36,.2,.73,"samba"),m("partyLu",.2,.1,.92,"samba2"),m("ferraz",1.44,.48,-.42,p>.62?"drink":"happy"),m("pinho",1.57,-2.62,-.46,"clap"),m("officer",-1.42,-2.56,.56,"clap"),m("big",-1.93,-1.30,.42,"clap"),m("rider",1.94,-1.41,-.75,"clap"),m("guest",-.72,-1.53,.55,"samba3"),m("guest2",.68,-1.50,.15,"samba"),m("drummer",-.10,-3.15,0,"clap")],[-.20,2.04,5.31],[.09,1.22,-.27],{focus:.09});
    default:throw Error("Unknown ending shot "+id);
  }
}

export function disposeObject(root:T.Object3D) {
  const maps=new Set<T.Texture>(), mats=new Set<T.Material>(), geos=new Set<T.BufferGeometry>();
  root.traverse(n=>{if(n instanceof T.Mesh){geos.add(n.geometry);for(const mat of [n.material].flat())mats.add(mat);}});
  for(const mat of mats){for(const x of Object.values(mat))if(x instanceof T.Texture)maps.add(x);mat.dispose();}
  geos.forEach(g=>g.dispose());maps.forEach(t=>t.dispose());root.removeFromParent();
}

const gltf=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export async function dogActor(){
  const asset=await gltf.loadAsync(dogUrl),root=new T.Group();root.add(asset.scene);
  const mixer=new T.AnimationMixer(asset.scene);
  const idle=mixer.clipAction(asset.animations.find(c=>c.name==="idle-breathing")!);
  const walk=mixer.clipAction(asset.animations.find(c=>c.name==="walk")!);idle.play();walk.play();
  const bone=(n:string)=>asset.scene.getObjectByName(T.PropertyBinding.sanitizeNodeName("DEF-"+n)) as T.Bone|undefined;
  const q=new T.Quaternion(),from=new T.Vector3(),to=new T.Vector3(),v=new T.Vector3(),inv=new T.Quaternion();
  const basis=new T.Quaternion();
  const posed=new Map<T.Object3D,{p:T.Vector3;q:T.Quaternion}>();
  function turn(name:string,end:string,direction:V){
    const a=bone(name),b=bone(end);if(!a||!b)return;
    if(!posed.has(a))posed.set(a,{p:a.position.clone(),q:a.quaternion.clone()});
    from.subVectors(b.getWorldPosition(v),a.getWorldPosition(to)).normalize();
    q.setFromUnitVectors(from,to.set(...direction).applyQuaternion(basis).normalize()).multiply(a.getWorldQuaternion(inv));
    a.quaternion.copy(a.parent!.getWorldQuaternion(inv).invert().multiply(q));a.updateWorldMatrix(false,true);
  }
  return {root,at(mark:NonNullable<Shot["dog"]>,time:number){
    for(const [b,base] of posed){b.position.copy(base.p);b.quaternion.copy(base.q);}posed.clear();
    root.position.set(0,0,0);root.rotation.y=0;root.updateWorldMatrix(true,true);
    idle.setEffectiveWeight(mark.walk?0:1);walk.setEffectiveWeight(mark.walk?1:0);mixer.setTime(time);
    if(mark.sit){
      const hips=bone("spine.004"),head=bone("spine.011");
      if(hips&&head){
        root.getWorldQuaternion(basis);
        const sign=Math.sign(root.worldToLocal(head.getWorldPosition(v)).z-root.worldToLocal(hips.getWorldPosition(from)).z)||1;
        posed.set(hips,{p:hips.position.clone(),q:hips.quaternion.clone()});
        hips.getWorldPosition(v);v.y-=.26;hips.position.copy(hips.parent!.worldToLocal(v));hips.updateWorldMatrix(false,true);
        turn("spine.006","spine.007",[0,.60,.80*sign]);
        for(const [side,x] of [["L",-.10],["R",.10]] as const){
          turn("thigh."+side,"shin."+side,[x,-.33,sign*.91]);turn("shin."+side,"foot."+side,[x,-.37,-sign*.9]);
          turn("front_thigh."+side,"front_shin."+side,[x,-.95,sign*.04]);
          turn("front_shin."+side,"front_foot."+side,[x,-.93,sign*.18]);
        }
        turn("spine.010","spine.011",[0,-.31,sign*.95]);
      }
    }
    if(typeof mark.sit==="number"&&mark.sit<1){
      for(const [bone,base] of posed){
        bone.position.lerp(base.p,1-mark.sit);bone.quaternion.slerp(base.q,1-mark.sit);
      }
    }
    root.position.set(mark.x,0,mark.z);root.rotation.y=mark.angle;
  },dispose(){mixer.stopAllAction();disposeObject(root);}};
}

export async function prepareDogBed(bed:T.Group,disposed:()=>boolean){
  const [a,b]=await Promise.all([gltf.loadAsync(bedUrl),gltf.loadAsync(bowlsUrl)]);
  if(disposed()){disposeObject(a.scene);disposeObject(b.scene);return;}
  a.scene.scale.setScalar(1.86);a.scene.position.set(2.12,0,1.44);a.scene.rotation.y=-.27;
  b.scene.position.set(.48,0,2.20);bed.add(a.scene,b.scene);
  const dish=new T.Mesh(new T.SphereGeometry(.092,16,8),new T.MeshStandardMaterial({color:0x936749,roughness:.97}));
  // Sit an uneven mound in the nearer of the two enamel bowls.
  b.scene.updateWorldMatrix(true,true);let shell:T.Object3D|undefined;
  b.scene.traverse(o=>{if(!shell&&o instanceof T.Mesh&&/food.*(steel|interior)/i.test(o.name))shell=o;});
  shell??=b.scene.getObjectByProperty("isMesh",true);
  if(shell){const box=new T.Box3().setFromObject(shell);box.getCenter(dish.position);dish.position.y=box.max.y-.014;bed.worldToLocal(dish.position);}
  else dish.position.set(.37,.077,2.2);
  dish.scale.set(1,.32,1);bed.add(dish);
}
function handProps(){
  const group=new T.Group(), cash=new T.Group(),keys=new T.Group(),phone=new T.Group(),glass=new T.Group();
  const metal=new T.MeshStandardMaterial({color:0xd7ae5c,metalness:.64,roughness:.26});
  const add=(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number)=>{
    const obj=new T.Mesh(geo,mat);obj.position.set(x,y,z);parent.add(obj);return obj;
  };
  const colour=(c:number)=>new T.MeshStandardMaterial({color:c,roughness:.66});
  for(let n=0;n<4;n++){add(cash,new T.BoxGeometry(.163,.018,.082),colour(n%2?0x87a590:0xadc1a1),.005*n,.018*n,0);}
  add(cash,new T.BoxGeometry(.037,.077,.088),colour(0xe0c99c),-.011,.027,0);
  add(keys,new T.TorusGeometry(.035,.006,7,18),metal,0,0,0);
  for(const a of [-.014,.023]){const b=add(keys,new T.BoxGeometry(.016,.067,.009),metal,a,-.051,0);b.rotation.z=a*9;add(keys,new T.BoxGeometry(.026,.011,.009),metal,a,-.069,0);}
  add(phone,new T.BoxGeometry(.080,.149,.013),colour(0x25313b),0,0,0);
  const cv=document.createElement("canvas");cv.width=128;cv.height=224;const c=cv.getContext("2d")!;
  c.fillStyle="#1d3c44";c.fillRect(0,0,128,224);c.fillStyle="#f1ead6";c.textAlign="center";c.font="bold 35px sans-serif";c.fillText("21:00",64,80);
  c.font="16px sans-serif";c.fillText("NANDO",64,136);const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  add(phone,new T.PlaneGeometry(.073,.137),new T.MeshBasicMaterial({map:tex}),0,0,.008);
  add(glass,new T.CylinderGeometry(.043,.034,.135,12),colour(0xe5be61),0,.08,0);
  group.add(cash,keys,phone,glass);
  return {group,cash,keys,phone,glass};
}
function partyInk(){
  const ink=new T.MeshStandardMaterial({color:0x34433d,roughness:.95});
  const flower=new T.Group();
  for(let i=0;i<6;i++){const a=i*Math.PI/3,m=new T.Mesh(new T.TorusGeometry(.013,.0025,5,11),ink);
    m.position.set(.014*Math.cos(a),.020*Math.sin(a),0);m.scale.set(.72,1,1);m.rotation.z=a;flower.add(m);}
  return flower;
}
const trackSets=(id:string)=>{
  const sets=new Set<SetName>();const cast=new Set<string>();let dog=false;
  for(const p of [0,.2,.4,.48,.64,.76,.95]){const b=block(id,p,"");sets.add(b.set);for(const a of b.cast)cast.add(a.id);dog||=!!b.dog;}
  return {sets,cast,dog};
};
const sharedSet=(name:SetName)=>name==="pool"||name==="chair"||name==="yacht"||name==="crossing";

export async function createEndingStage(canvas:HTMLCanvasElement) {
  // The same WebGL 2 path is available during disconnected play and deterministic local film capture.
  const renderer=new T.WebGPURenderer({canvas,forceWebGL:true,antialias:true});
  await renderer.init();
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,16/9,.04,3600);
  const ambience=new T.HemisphereLight(0xfff0de,0xb3aaa1,1.58);
  const key=new T.DirectionalLight(0xffdeb5,2.50);key.position.set(-4.8,7.4,5);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-7,right:7,top:6.5,bottom:-5,near:.3,far:27});
  key.shadow.normalBias=.025;key.shadow.bias=-.0002;
  const rim=new T.DirectionalLight(0xabcfe4,1.22);rim.position.set(3,4,-4);scene.add(ambience,key,rim);
  const cast=new Map<string,Actor>(),world=new Map<SetName,StageSet>(),aborted=new AbortController();
  const castJobs=new Map<string,Promise<void>>(),setJobs=new Map<SetName,Promise<void>>();
  const props=handProps(),ink=partyInk();scene.add(props.group,ink);
  const jewelry=new T.Group();
  const gold=new T.MeshStandardMaterial({color:0xf6c663,roughness:.26,metalness:.50});
  for(let i=0;i<4;i++){const b=new T.Mesh(new T.TorusGeometry(.050+i%2*.004,.006,8,22),gold);b.rotation.x=1.15;b.position.y=.012*i;jewelry.add(b);}
  scene.add(jewelry);
  const bed=new T.Group();scene.add(bed);let bedReady:Promise<void>|undefined;
  const stash=new T.Group();const paper=new T.MeshStandardMaterial({color:0xe3cda5,roughness:.95});
  for(let j=0;j<4;j++){const envelope=new T.Mesh(new T.BoxGeometry(.34,.012,.20),paper);
    envelope.position.set(.44+j*.12,.84+j*.012,-1.06);envelope.rotation.y=.11*j;stash.add(envelope);}
  scene.add(stash);
  let hound:Awaited<ReturnType<typeof dogActor>>|undefined,dogReady:Promise<void>|undefined,disposed=false;
  const img=new Image();let dressReady:Promise<void>|undefined;
  const castGroup=new T.Group(),ripples=swimmerRipples(castGroup);scene.add(castGroup);
  function prepareActor(id:string){
    let job=castJobs.get(id);if(job)return job;
    job=(async()=>{
      const actor=await loadStreetActor(actorSkin[id],aborted.signal,true);
      if(disposed){actor.dispose();return;}
      try{
        if(id==="partyLu"){
          if(!dressReady){img.src=partyDress;dressReady=img.decode();}
          await dressReady;
          actor.root.traverse(o=>{if(!(o instanceof T.Mesh))return;
            for(const material of [o.material].flat() as T.MeshStandardMaterial[])if(material.map){
              material.map.source=new T.Source(img);material.map.needsUpdate=true;}});
        }
        if(disposed){actor.dispose();return;}
        actor.root.visible=false;castGroup.add(actor.root);cast.set(id,actor);
      }catch(e){actor.dispose();throw e;}
    })().catch(e=>{castJobs.delete(id);throw e;});castJobs.set(id,job);return job;
  }
  function prepareWorld(kind:SetName){
    let job=setJobs.get(kind);if(job)return job;
    job=(async()=>{
      const built:StageSet=kind==="compound"?endingCompound():sharedSet(kind)?await createEndingBackdrop(kind):await endingRoom(kind);
      if(disposed){built.dispose();return;}
      built.group.visible=false;scene.add(built.group);world.set(kind,built);
    })().catch(e=>{setJobs.delete(kind);throw e;});setJobs.set(kind,job);return job;
  }
  async function prepare(ids:string[]){
    if(disposed)throw Error("Ending stage was disposed.");
    const sets=new Set<SetName>(),models=new Set<string>();let needsDog=false;
    for(const id of ids){const b=trackSets(id);for(const s of b.sets)sets.add(s);for(const a of b.cast)models.add(a);needsDog||=b.dog;}
    const jobs=[...sets].map(prepareWorld);
    if(needsDog){dogReady??=dogActor().then(h=>{if(disposed){h.dispose();return;}hound=h;h.root.visible=false;scene.add(h.root);}).catch(e=>{dogReady=undefined;throw e;});jobs.push(dogReady);}
    if(ids.includes("rival-chair")){bedReady??=prepareDogBed(bed,()=>disposed).catch(e=>{bedReady=undefined;throw e;});jobs.push(bedReady);}
    const pending=[...models];const worker=async()=>{while(pending.length)await prepareActor(pending.pop()!);};
    await Promise.all([...jobs,...Array.from({length:Math.min(3,pending.length)},worker)]);
    if(disposed)throw Error("Ending stage was disposed.");
  }
  const eye=new T.Vector3(),aim=new T.Vector3(),temp=new T.Vector3(),joint=new T.Vector3(),q=new T.Quaternion();
  const previousBones=new Map<T.Object3D,T.Quaternion>();
  function hand(item:T.Group,who:string,bone="rightHand",y=-.02){
    const a=cast.get(who),b=a?.bone(bone);if(!a?.root.visible||!b)return;
    item.visible=true;b.getWorldPosition(item.position);item.position.y+=y;
    item.rotation.set(0,a.root.rotation.y,0);
  }
  function shot(id:string,timeInShot:number,duration:number,speaker=""){
    if(disposed)return;
    const time=Math.max(0,timeInShot),p=saturate(time/Math.max(.001,duration)),s=block(id,p,speaker,time),set=world.get(s.set);
    if(!set)throw Error("Ending shot was not prepared: "+id);
    const width=Math.max(2,Math.round(canvas.clientWidth||canvas.width)),height=Math.max(2,Math.round(canvas.clientHeight||canvas.height));
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    camera.aspect=width/height;
    let fov=s.set==="cab"?59:s.area==="suite"?37:s.area==="pool"?39:s.set==="pool"?45:35;
    castGroup.visible=true;for(const [k,v] of world)v.group.visible=k===s.set;
    set.update(time,p,s.area);
    for(const [bone,rot] of previousBones)bone.quaternion.copy(rot);previousBones.clear();
    for(const actor of cast.values())actor.root.visible=false;
    const spoken=talker[speaker]??"",speaking=spoken==="luana"&&s.cast.some(m=>m.id==="partyLu")?"partyLu":spoken;
    let onScreen:Actor|undefined;
    for(const [i,mark] of s.cast.entries()){
      const a=cast.get(mark.id);if(!a)throw Error("Missing prepared cast: "+mark.id);
      const active=mark.id===speaking,clip=mark.clip==="idle"&&active?"talk":mark.clip;
      if(isWaterPose(clip)&&mark.waterTime!==undefined){
        if(!a.has(clip))continue;
        a.root.visible=true;
        placeSwimmer(a.root,clip,mark.waterTime,mark.x,mark.z,mark.angle,mark.y);
        a.poseAt(clip,mark.waterTime);
        ripples.add(mark.x,mark.y,mark.z,mark.angle,clip,mark.waterTime);
        continue;
      }
      a.root.visible=true;a.root.position.set(mark.x,mark.y,mark.z);a.root.rotation.set(0,mark.angle,0);
      a.poseAt(a.has(clip)?clip:"idle",time+(i*.373)%1.5);
      if(mark.clip==="chairSeat"){
        // The mocap sitting clip pivots across the seat. Place the seated pelvis directly on the cushion.
        a.root.updateWorldMatrix(true,true);
        a.seat();
        const hips=a.bone("hips");
        if(hips){hips.getWorldPosition(joint);a.root.position.x+=mark.x-joint.x;a.root.position.y+=.62-joint.y;a.root.position.z+=mark.z-joint.z;}
      }
      const head=a.bone("head");
      if(head){
        previousBones.set(head,head.quaternion.clone());
        head.rotateY((active?.075:.035)*Math.sin(time*(active?2.3:.9)+i));head.rotateX((active?.028:.014)*Math.cos(time*2.9+i));
      }
      if(head&&id==="deadline-party"&&mark.id==="partyLu")head.rotateX(.13*ease(.73,1,p));
      const face=a.vrm?.expressionManager;
      if(face){const mouth=active?.08+.46*Math.abs(Math.sin(time*9.1)*Math.cos(time*5.2)) :0;
        for(const [key,value] of [["aa",mouth],["oh",mouth*.37],["blink",Math.max(0,1-Math.abs((time+i*.59)%3.93-3.52)/.102)],["happy",mark.id==="partyLu"&&id==="ransom-party"?.72:mark.id==="tome"&&s.area==="pool"?.45:0],["sad",id==="rival-chair"&&mark.id==="leo"?.50:0]] as const){
          if(face.getExpression(key))face.setValue(key,value);
        }face.update();}
      a.root.updateWorldMatrix(true,true);if(active)onScreen=a;
    }
    if(hound){hound.root.visible=!!s.dog;if(s.dog)hound.at(s.dog,time);}
    bed.visible=s.area==="suite";stash.visible=id==="rival-inherits"&&s.area==="office";
    if(stash.visible)stash.children.forEach((o,i)=>o.visible=i===0||p>.31+i*.09);
    for(const a of [props.cash,props.keys,props.phone,props.glass,jewelry,ink])a.visible=false;
    if(id==="ransom-earn"||id==="ransom-pay")hand(props.cash,id==="ransom-pay"&&p>.53?"tome":"leo");
    if(id==="deadline-clock"||id==="rival-takeover"&&p>.50)hand(props.phone,"leo","rightHand",0);
    if(id==="ransom-speech"||id==="rival-inherits"&&s.area==="office")hand(props.keys,"leo");
    if(id==="police-yacht"&&p>.6)hand(props.glass,"ferraz","rightHand",-.015);
    const lady=cast.get("partyLu");
    if(lady?.root.visible){
      hand(jewelry,"partyLu","leftHand",.050);
      const top=lady.bone("leftUpperArm"),elbow=lady.bone("leftLowerArm");if(top&&elbow){
        top.getWorldPosition(ink.position);elbow.getWorldPosition(joint);ink.position.lerp(joint,.55);
        ink.position.z+=.043;ink.position.x+=.025;ink.visible=true;ink.quaternion.copy(lady.root.getWorldQuaternion(q));
      }
    }
    eye.set(...s.eye);aim.set(...s.aim);
    if(set.camera){const c=set.camera(time,p);eye.set(...c.eye);aim.set(...c.aim);fov=38;}
    if(onScreen&&s.focus){const h=onScreen.bone("head");if(h){h.getWorldPosition(temp);temp.y-=.17;aim.lerp(temp,s.focus);eye.lerp(temp,s.focus*.30);}}
    if(s.set!=="crossing"){eye.x+=.13*(p-.5);eye.z-=s.set==="cab"?0:.16*p;}
    camera.position.copy(eye);camera.fov=fov;camera.lookAt(aim);camera.updateProjectionMatrix();
    scene.background=new T.Color(s.night?skyNight:s.set==="crossing"?0xadc7d2:0xbad0d5);
    scene.fog=s.set==="crossing"?new T.FogExp2(0xc3d3d3,.00028):null;
    const late=s.night||s.set==="yacht";
    key.color.setHex(late?0xffc18d:0xffe5c4);key.intensity=late?1.38:2.51;
    ambience.color.setHex(late?0xc4d4fa:0xfff0de);ambience.groundColor.setHex(late?0x665260:0xb3aaa1);
    ambience.intensity=late?.84:1.54;rim.color.setHex(late?0x90bce8:0xabcfe4);rim.intensity=late?1.25:1.22;
    if(s.set==="yacht")scene.background.setHex(skyNight);
    if(s.area==="pool"){
      scene.background.setHex(0x24374c);
      ambience.intensity=.32;key.color.setHex(0xb1c3ea);key.intensity=.52;rim.intensity=.63;
    }
    if(id==="deadline-flash"&&p>.34){const flash=p<.78?1:0;scene.background.setHex(flash?0xfff5d8:0x040506);
      set.group.visible=false;castGroup.visible=false;}
    ripples.draw();renderer.render(scene,camera);
  }
  function dispose(){
    if(disposed)return;disposed=true;aborted.abort();
    for(const a of cast.values())a.dispose();for(const w of world.values())w.dispose();
    hound?.dispose();for(const object of [bed,stash,props.group,ink,jewelry])disposeObject(object);
    ripples.dispose();key.shadow.dispose();renderer.dispose();scene.clear();
  }
  return {prepare,shot,dispose};
}
