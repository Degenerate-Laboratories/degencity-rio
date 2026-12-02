import * as T from "three/webgpu";
import { CastPerson, type Pose } from "../client/cast-person";
import { airframe } from "../client/chopper";
import { VenueKit } from "../world/venue-kit";
import { region } from "../world/regional";
import { compoundGate } from "./coruja-set";
import { dressForScene } from "./police-wardrobe";
import { marchaDrums } from "./police-drums";
import { exhibit } from "./evidence-art";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { fetchDog, waitForDog } from "./fetch";
import { berthPoint, dockHeight } from "../world/marina-shore";
import type { CampaignContext, Place } from "./types";
import { firstPost, marchLength, marchPosition, marchStart, muster, policePad, policeStation, rally, secondPost, supportVan } from "./police-places";

type Set = ReturnType<VenueKit["finish"]>;
type Prop = Pick<Set,"group"|"dispose">;
const burgundy=0x982b38, white=0xefe8d8, navy=0x233f55, blue=0x538999;
const castIds=["protester-resident","protester-teacher","protester-drummer","protester-masked","protester-retiree"];

function atBerth(x:number,z:number){
  const p=berthPoint(x,z), off=region.offset("marina");
  return {x:p.x+off.x,z:p.z+off.z};
}
export const yachtQuay:Place={...atBerth(0,7),name:"Maré Branca · quay"};
export const yachtShot=()=>({...atBerth(0,-18),y:dockHeight+region.offset("marina").y+.56});
const distance=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
function actor(group:T.Object3D,id:string,x:number,y:number,z:number,yaw:number,pose:Pose="idle",seed=1){
  const p=new CastPerson(id,"campaign",group,seed);p.root.position.set(x,y,z);p.root.rotation.y=yaw;p.pose=pose;p.face=true;
  return p;
}
function placeKit(ctx:CampaignContext,k:VenueKit, at:{x:number;z:number},yaw=0){
  const set=k.finish({...at,y:ctx.ground(at.x,at.z),yaw});ctx.scene.add(set.group);return set;
}
function stationSet(ctx:CampaignContext){
  const k=new VenueKit(), wall=0xe3ded1, floor=0xaaa99c;
  k.box(floor,0,.02,0,11,.12,9.7);k.floor(0,0,11,9.7,.08);
  k.wall(wall,0,1.8,-4.7,11,3.6,.18);k.wall(wall,-5.4,1.8,0,.18,3.6,9.6);
  k.wall(wall,5.4,1.8,0,.18,3.6,9.6);
  k.wall(wall,-3.5,1.8,4.7,3.9,3.6,.18);k.wall(wall,3.5,1.8,4.7,3.9,3.6,.18);
  k.box(navy,0,3.65,0,11.6,.22,10.3,"paint");
  for(const z of [-4.58,4.57])k.box(0x87a7a6,-2.8,.76,z,5,.14,.05,"paint");
  k.box(0x87a7a6,-5.27,.76,0,.05,.14,9,"paint");
  k.box(0x58626b,-4.55,.85,-3.84,.88,1.68,.65,"metal");
  for(const y of [.37,.86,1.36])k.box(0xd8d5c8,-4.55,y,-3.48,.27,.05,.035,"metal");
  k.box(0x526168,-3.18,1.94,-4.54,2.30,1.18,.075,"metal");
  k.box(0xb4a18c,-3.18,1.94,-4.48,2.21,1.09,.045);
  for(let i=0;i<6;i++)k.box(i%2?0xddd8bd:0xc6d0c8,-3.84+(i%3)*.63,1.67+Math.floor(i/3)*.49,-4.44,.43,.36,.025,"paint");
  k.box(0x354953,3,1.48,-4.52,1.97,.78,.04,"metal");
  k.label("CUSTÓDIA",.03,2.18,-4.51,1.5,.31,"#315569");
  k.box(blue,0,3.10,4.81,11,.86,.06,"paint");k.label("DELEGACIA • POSTO 6",0,3.14,4.86,6.5,.58,"#294e62");
  k.box(0xa17652,-2.1,.5,1,3.4,1,.75,"paint");k.block(-2.1,1,3.4,.75);
  k.box(0x393f43,-2.8,1.25,1,.56,.46,.09,"paint");k.box(0xd4bc82,-1.65,1.04,.96,.43,.06,.3,"paint");
  k.label("ATENDIMENTO",-2,1.7,-4.56,3.0,.42,"#304654");k.label("EVIDÊNCIA 7714",3,1.55,-4.48,1.5,.32,"#695a3c");
  k.box(navy,3,1.18,-4.4,.04,.12,.19,"metal");k.box(0xc2a569,3,1.09,-4.31,.10,.09,.02,"metal");
  k.box(0x85745d,3.3,.4,-3.8,2.25,.18,.55);
  // The two cells share a partition. The left door is unlocked; the player's
  // bars use one movable mesh with the same bounds used by blocks().
  for(const x of [.55,3.6])k.wall(wall,x,1.40,-2.7,.12,2.8,3.8);
  k.wall(navy,4.55,1.3,-.78,1.65,2.6,.07);k.wall(navy,1.0,1.3,-.78,.85,2.6,.07);
  for(let n=0;n<6;n++)k.box(navy,1.45+n*.14,1.35,-.78,.04,2.7,.065,"metal");
  k.block(1.82,-.78,.85,.08);
  for(const z of [-2.8,2.3]){
    k.box(white,0,3.44,z,2.2,.055,.23,"light");
    k.box(0x9a9da2,-4.1,.46,z,1.3,.13,.58,"paint");
  }
  const built=placeKit(ctx,k,policeStation);
  const gateKit=new VenueKit();
  for(let i=0;i<9;i++)gateKit.box(navy,-.62+i*.155,1.31,0,.045,2.62,.065,"metal");
  for(const y of [.15,1.17,2.5])gateKit.box(navy,0,y,0,1.40,.045,.08,"metal");
  const door=gateKit.finish({x:2.93,y:0,z:-.78,yaw:0}); built.group.add(door.group);
  const staff=[actor(built.group,"ferraz",-2.15,.08,-.1,0),actor(built.group,"police-2",-.25,.08,-1.8,.4)];
  return {built,door,staff};
}

function rallyStage(){
  const k=new VenueKit();
  k.box(0x4e4842,0,.38,-2.6,6.8,.72,3.5);k.block(0,-2.6,6.8,3.5);
  k.box(burgundy,0,1.88,-4.3,6.6,2.65,.09,"paint");
  k.label("MARÉ CHEIA",0,2.33,-4.23,5.55,.85,"#982b38","#fff3cb");
  k.label("LICENÇA PRA QUEM TRABALHA",0,1.55,-4.23,5.6,.46,"#982b38","#f2eacb");
  for(const x of [-2.8,2.8]){
    k.box(0x292c31,x,1.28,-2.2,.74,1.05,.62);
    k.part("column","metal",0x151a22,x,1.20,-1.88,.42,.08,.42,Math.PI/2);
  }
  k.beam(0x575a5e,[0,.74,-2.25],[0,2.24,-2.25],.033);
  return k;
}
function vehicleSet(ctx:CampaignContext, at:{x:number;z:number},kind:"sound"|"support"|"armour"|"escort",yaw=0):Prop {
  const art=exhibit();
  const vehicle=art.vehicle(kind==="armour"?"blindado":kind==="escort"?"viatura":"van",
    kind==="support"?0x4d7395:kind==="sound"?0xddc692:navy);
  vehicle.rotation.y=Math.PI;
  if(kind==="sound"){
    for(const x of [-.67,.67]){
      const cabinet=art.box(0x323234,x,2.35,-.30,.49,.78,.57);
      for(const y of [2.19,2.47]){
        const cone=art.cylinder(0x555456,0,y,0,.15,.13,.045);
        cone.position.set(x,y,cabinet.position.z+.30);cone.rotation.x=Math.PI/2;
      }
    }
    art.box(burgundy,0,2.02,-.3,1.86,.13,2.5);
    for(const side of [-1,1]){
      const banner=art.sign(side*.965,1.13,-.67,2.45,.47,"MARCHA MARÉ CHEIA","#942f39","#fff3cf");
      banner.rotation.y=side*Math.PI/2;
    }
  }else if(kind==="support"){
    for(const side of [-1,1]){
      const panel=art.sign(side*.965,1.2,-.66,1.8,.39,"EQUIPE DE APOIO","#315272","#fff2cc");
      panel.rotation.y=side*Math.PI/2;
    }
  }else{
    art.box(0x536eb2,0,kind==="armour"?2.06:1.49,.45,.75,.13,.23);
  }
  art.root.position.set(at.x,ctx.ground(at.x,at.z),at.z);art.root.rotation.y=yaw;ctx.scene.add(art.root);
  return {group:art.root,dispose:art.dispose};
}
function banners(){
  const k=new VenueKit();
  k.box(0x94774c,0,1.1,0,.04,2.2,.04);
  k.box(burgundy,.36,2.07,0,.74,.42,.035,"paint");k.label("MARÉ",.36,2.07,.02,.68,.28,"#982b38","#fff7d6");
  return k;
}

export function createPoliceWorld(){
  const drums=marchaDrums();
  let station:ReturnType<typeof stationSet>|undefined, locked=false;
  let parade:{root:T.Group;people:CastPerson[];boards:Set[];sets:Prop[];support:CastPerson[];truck:Prop;arrest:CastPerson[]; elapsed:number;groundAt:number} |undefined;
  let convoy:Prop|undefined, backup:Prop|undefined, chopper:ReturnType<typeof airframe>|undefined;
  let finalCast:CastPerson[]=[],currentLeg=-1;
  let convoyPath:ReturnType<typeof motorPoolRoute>|undefined;
  let previousGround=0, shoveIn=0;
  let farofa:T.Object3D|undefined,mixer:T.AnimationMixer|undefined;
  let dogTake=0;
  function bringFarofa(ctx:CampaignContext, pos:{x:number;y:number;z:number}, roaming:boolean){
    const take=++dogTake;
    farofa?.removeFromParent();mixer?.stopAllAction();farofa=undefined;mixer=undefined;
    const ready=waitForDog(async()=>{
      const gltf=await fetchDog();
      if(take!==dogTake)return false;
      farofa=clone(gltf.scene);farofa.position.set(pos.x,pos.y,pos.z);farofa.rotation.y=.85;
      ctx.scene.add(farofa);
      mixer=new T.AnimationMixer(farofa);
      const clip=gltf.animations.find(a=>a.name.includes(roaming?"playing":"breathing"));
      if(clip)mixer.clipAction(clip).play();
      return true;
    });
    ready();
    return ready;
  }

  function progress(ctx:CampaignContext){
    return Math.min(marchLength-18,Math.max(36,(ctx.state.steps.policeMarchDistance??36)));
  }
  function organiser(ctx:CampaignContext){
    return {...marchPosition(progress(ctx),-.95),name:"Ícaro · blue folder"};
  }
  function clearParade(){
    drums.stop();
    if(!parade)return;
    for(const actor of [...parade.people,...parade.support,...parade.arrest])actor.dispose();
    for(const s of [...parade.boards,...parade.sets,parade.truck])s.dispose();
    parade.root.removeFromParent();parade=undefined;
  }
  function startParade(ctx:CampaignContext){
    const root=new T.Group();root.name="Marcha Maré Cheia · 40 marchers";ctx.scene.add(root);
    const people=Array.from({length:40},(_,i)=>actor(root,castIds[i%5],0,0,0,0,"walk",i*1.913));
    const boards=Array.from({length:5},()=>{const s=banners().finish({x:0,y:0,z:0,yaw:0});root.add(s.group);return s;});
    const truck=vehicleSet(ctx,marchStart,"sound");
    const stage=placeKit(ctx,rallyStage(),rally);
    const van=vehicleSet(ctx,supportVan,"support",supportVanYaw());
    const support=[actor(stage.group,"city-student",-1.15,.76,-2.25,.1),actor(stage.group,"protester-retiree",1.5,.76,-2.15,-.2)];
    for(const [post,a,b] of [[firstPost,"protester-teacher","protester-retiree"],[secondPost,"protester-drummer","protester-resident"]] as const){
      support.push(actor(root,a,post.x-1,ctx.ground(post.x-1,post.z),post.z,Math.PI/2),actor(root,b,post.x+1,ctx.ground(post.x+1,post.z),post.z,-Math.PI/2));
    }
    parade={root,people,boards,sets:[stage,van],truck,support,arrest:[],elapsed:0,groundAt:0};
  }
  function supportVanYaw(){return marchPosition(marchLength-26).yaw;}
  function march(ctx:CampaignContext,dt:number){
    const p=parade!;p.elapsed+=dt;p.groundAt-=dt;
    let d=progress(ctx);
    const stage=ctx.state.steps.policeStep??0;
    if(stage>=5 && stage<=8)d=Math.min(marchLength-18,d+dt*1.42);
    ctx.state.steps.policeMarchDistance=d;
    const sample=p.groundAt<=0;if(sample)p.groundAt=.35;
    for(let i=0;i<p.people.length;i++){
      const row=Math.floor(i/4),lane=i===0?-.95:((i%4)-1.5)*1.23;
      const a=i===0?organiser(ctx):marchPosition(d-row*1.74+Math.sin(i)*.25,lane);
      const actor=p.people[i], at=actor.root.position;
      at.set(a.x,sample?ctx.ground(a.x,a.z):at.y,a.z);actor.root.rotation.y=a.yaw;
      actor.pose=stage<5?"idle":d<marchLength-18&&stage<=8?"walk":i%7===0?"dance":"idle";
      dressForScene(actor);
      if(i%8===1){const board=p.boards[Math.floor(i/8)].group;board.position.copy(at);board.rotation.set(.03*Math.sin(p.elapsed*2.3+i),a.yaw, .065*Math.sin(p.elapsed*2.2+i));}
    }
    for(const person of p.support)dressForScene(person);
    const truck=marchPosition(Math.min(marchLength-12,d+7.5),-.4);
    p.truck.group.position.set(truck.x,ctx.ground(truck.x,truck.z),truck.z);p.truck.group.rotation.y=truck.yaw;
    drums.update(dt,distance(ctx.player,truck),!!ctx.soundEnabled?.()&&!ctx.state.flags.policeFramed);
    if(ctx.state.flags.policeFramed){
      if(!p.arrest.length){
        p.arrest.push(actor(p.root,"police-2",rally.x-.7,ctx.ground(rally.x-.7,rally.z),rally.z,1.3));
        p.arrest.push(actor(p.root,"protester-resident",rally.x+.55,ctx.ground(rally.x+.55,rally.z),rally.z,-1.3,"handsUp"));
      }
      const at=p.people.find(a=>distance(ctx.player,a.root.position)<1.4);
      shoveIn-=dt;
      if(at && shoveIn<=0 && ctx.player.mode==="foot"){
        shoveIn=5;at.pose="punch";ctx.hurt?.(2);ctx.say("Marcher","He's the one who spoke to Pinho. Get out of our march!");
      }
    }
  }
  function clearConvoy(){convoy?.dispose();backup?.dispose();convoy=backup=undefined;}
  function update(ctx:CampaignContext,dt:number,showParade:boolean,detained:boolean,enRoute:boolean){
    locked=detained;
    if(distance(ctx.player,policeStation)<95){station??=stationSet(ctx);station.door.group.position.x=locked?2.93:1.53;}
    else if(station){station.staff.forEach(p=>p.dispose());station.door.dispose();station.built.dispose();station=undefined;}
    const marchVisible=ctx.state.opening==="routes" && (showParade||ctx.state.flags.policeFramed) && distance(ctx.player,secondPost)<340;
    if(marchVisible){if(!parade)startParade(ctx);march(ctx,dt);}else clearParade();
    const marshaling=ctx.state.steps.policeStep===10;
    if(enRoute)convoyPath??=motorPoolRoute();
    let metres=ctx.state.steps.policeConvoyDistance??0;
    if(!enRoute)metres=0;
    // If Léo beats the column to the gate, stage the armoured vehicle arriving
    // round its last bend. The gate only opens once it actually reaches the end.
    if(enRoute&&convoyPath&&distance(ctx.player,compoundGate)<30)metres=Math.max(metres,convoyPath.length-35);
    let nose=enRoute&&convoyPath?convoyPath.at(metres):{...muster,yaw:0};
    const gap=distance(ctx.player,nose);
    if(enRoute&&convoyPath&&gap<90){
      // The lead driver eases off for a player who takes a hairpin slowly.
      metres=Math.min(convoyPath.length,metres+dt*(gap>45?4.5:9.5));
      ctx.state.steps.policeConvoyDistance=metres;
      nose=convoyPath.at(metres);
    }
    if((marshaling||enRoute) && !ctx.state.flags.policeClosed && gap<210){
      if(!convoy){convoy=vehicleSet(ctx,nose,"armour");backup=ctx.state.flags.policeFramed?vehicleSet(ctx,nose,"escort"):undefined;}
      convoy.group.position.set(nose.x,ctx.ground(nose.x,nose.z),nose.z);convoy.group.rotation.y=nose.yaw;
      if(backup){const b=convoyPath?.at(Math.max(0,metres-9))??{x:nose.x-5,z:nose.z-4,yaw:nose.yaw};backup.group.position.set(b.x,ctx.ground(b.x,b.z),b.z);backup.group.rotation.y=b.yaw;}
    }else if(convoy)clearConvoy();
    if(ctx.state.ending && (currentLeg>=0||finalCast.length))clearEnding();
  }
  function ensureHeli(ctx:CampaignContext){
    if(!chopper){chopper=airframe();ctx.scene.add(chopper.g);}
    return chopper;
  }
  function positionCast(ctx:CampaignContext,id:string,x:number,y:number,z:number,yaw:number,pose:Pose="idle"){
    let p=finalCast.find(person=>person.id===id);
    if(!p){p=actor(ctx.scene,id,x,y,z,yaw,pose,0);p.forced=true;finalCast.push(p);}
    p.root.position.set(x,y,z);p.root.rotation.set(0,yaw,0);p.pose=pose;
    p.root.visible=true;p.hideBody=false;p.preload=false;
    return p;
  }
  function prepareDeparture(ctx:CampaignContext){
    if(currentLeg!==-1||finalCast.length)return;
    // Keep the close-up cast warm while Léo is still crossing the courtyard.
    for(const id of ["luana-towel","tome","ferraz"]){
      const person=positionCast(ctx,id,policePad.x,ctx.ground(policePad.x,policePad.z),policePad.z,0);
      person.hideBody=true;person.preload=true;
    }
  }
  function betrayal(ctx:CampaignContext){
    // Terrace level outside the office. Profile framing lets the kiss and
    // the pendant read between Ferraz's outstretched hand and the pool.
    const at={x:policePad.x-5.7,z:policePad.z+1.8};
    currentLeg=2;const y=ctx.ground(at.x,at.z);
    positionCast(ctx,"luana-towel",at.x-.58,y,at.z,.5*Math.PI);
    positionCast(ctx,"tome",at.x+.58,y,at.z,-.5*Math.PI);
    positionCast(ctx,"ferraz",at.x+1.65,y,at.z+.35,-.9*Math.PI);
    return {...at,y};
  }
  function kiss(t:number){
    if(currentLeg!==2)return;
    const [lu,tome]=finalCast;dressForScene(lu);
    const a=Math.max(0,Math.min(1,(t-.8)/1.2)),ease=a*a*(3-2*a);
    lu.root.position.x=policePad.x-5.7-.58+.48*ease;
    tome.root.position.x=policePad.x-5.7+.58-.48*ease;
    lu.root.position.y=tome.root.position.y+.09*ease;
    lu.root.rotation.x=.09*ease;tome.root.rotation.x=-.12*ease;
  }
  function boardHelicopter(ctx:CampaignContext){
    ++dogTake;farofa?.removeFromParent();mixer?.stopAllAction();farofa=undefined;mixer=undefined;
    currentLeg=0; const h=ensureHeli(ctx);previousGround=ctx.ground(policePad.x,policePad.z);
    h.g.position.set(policePad.x,previousGround+1.4,policePad.z);h.g.rotation.y=-.45;
    const dog=bringFarofa(ctx,{x:policePad.x-2.9,y:previousGround,z:policePad.z+3.1},false);
    const marks=[["ferraz",-3.7,1.6],["luana-towel",-2.5,.9],["tome",-2.0,2.6]] as const;
    for(const [id,dx,dz] of marks)positionCast(ctx,id,policePad.x+dx,previousGround,policePad.z+dz,Math.atan2(-dx,-dz));
    return dog;
  }
  function party(ctx:CampaignContext){
    currentLeg=1;
    const h=ensureHeli(ctx),stern=yachtShot();
    h.g.position.set(stern.x,stern.y+4.7,stern.z);h.g.rotation.y=-.47;
    const paw=atBerth(.7,-15.1),dog=bringFarofa(ctx,{...paw,y:stern.y},true);
    const marks=[["ferraz",-.7,-24],["luana-towel",1,-16.9],["tome",-.3,-16.3],["protester-drummer",-1.6,-17.4]] as const;
    for(const [id,x,z] of marks){const p=atBerth(x,z);positionCast(ctx,id,p.x,stern.y,p.z,x-.5,"dance");}
    return dog;
  }
  function finale(ctx:CampaignContext,flight:boolean,t:number){
    if(!chopper)return;
    for(const a of finalCast)dressForScene(a);
    mixer?.setTime(t);if(farofa)farofa.visible=!flight||t<=2.5;
    chopper.rotor.rotation.y=t*31;chopper.tail.rotation.x=t*37;
    chopper.beacons.forEach((m,i)=>m.visible=Math.floor(t*4+i)%2===0);
    if(flight){
      if(t>2.5)for(const a of finalCast)a.hideBody=true;
      const lift=Math.max(0,t-2.5);chopper.g.position.set(policePad.x+lift*.85,previousGround+1.4+lift*1.55,policePad.z-lift*1.9);
    }else{
      const stern=yachtShot(),at=atBerth(0,-11.4);
      chopper.g.position.set(at.x,stern.y+2.8+Math.max(0,6-t)*.85+.12*Math.sin(t*1.6),at.z);
    }
  }
  function clearEnding(){
    ++dogTake;farofa?.removeFromParent();mixer?.stopAllAction();farofa=undefined;mixer=undefined;
    for(const a of finalCast)a.dispose();finalCast=[];currentLeg=-1;
    if(chopper){chopper.g.removeFromParent();chopper.g.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});chopper.parts.forEach(m=>m.dispose());chopper=undefined;}
  }
  function convoyReady(ctx:CampaignContext){
    return !!convoyPath&&(ctx.state.steps.policeConvoyDistance??0)>=convoyPath.length-12;
  }
  return {organiser,update,convoyReady,hurtStaff:()=>station?.staff.some(person=>person.health<100)??false,prepareDeparture,betrayal,kiss,boardHelicopter,party,finale,
    blocks(x:number,z:number,r:number){
      if(!station)return false;
      const door=station.door.group.position;
      return station.built.blocks(x,z,r) || (Math.abs(x-policeStation.x-door.x)<.7+r && Math.abs(z-policeStation.z-door.z)<.04+r);
    },
    heightAt(x:number,z:number){return station?.built.heightAt(x,z);},
    dispose(){clearParade();clearEnding();clearConvoy();if(station){station.staff.forEach(p=>p.dispose());station.door.dispose();station.built.dispose();station=undefined;}}
  };
}

// The convoy and the player's road guidance use the same city road graph.
function motorPoolRoute(){
  const points=region.route(muster,compoundGate);
  const legs:{x:number;z:number;dx:number;dz:number;start:number;length:number}[]=[];
  let total=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,length=Math.hypot(dx,dz);
    if(length<.01)continue;
    legs.push({x,z,dx:dx/length,dz:dz/length,start:total,length});total+=length;
  }
  return {length:total,at(distance:number){
    const d=Math.max(0,Math.min(total,distance)),leg=legs.find(l=>l.start+l.length>=d);
    return leg?{x:leg.x+leg.dx*(d-leg.start),z:leg.z+leg.dz*(d-leg.start),yaw:Math.atan2(leg.dx,leg.dz)}:{...muster,yaw:0};
  }};
}
