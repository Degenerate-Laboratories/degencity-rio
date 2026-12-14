import {aurelioSkins,raidEntryClear,raidEye,raidFighter,raidOpening,raidPacing,revealRaidCast} from "./raid-combat";
// Aurélio's assault. All distances and damage below belong to the fictional campaign.
import * as T from "three/webgpu";
import {CastPerson,civilianId} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {corujaSite,eastApproach,gateBell} from "../world/coruja-site";
import {region} from "../world/regional";
import {dimensions} from "../world/traffic-fleet";
import {exhibit} from "./evidence-art";
import {barricade,burntCar,raidLauncher,raidRocket} from "./raid-art";
import {rivalTuning} from "./coruja-crew";
import {raidEffects} from "./raid-fx";
import {warRoute} from "./war-route";
import type {CampaignContext,CampaignState,MissionAction,Point3,RivalRecovery,WeaponKit} from "./types";

export const climbTuning={
  gap:23,corner:.5,cornerBuffer:7,guideGap:14,reachMark:4,
  ahead:62,behind:34,streamRange:64,cast:40,allies:5,allySpeed:3.4,bodyRadius:.32,
  roadCrew:4,laneCrew:3,smallCrewEvery:3,launcherEvery:2,residentsPerSite:4,extraResidentEvery:8,
  engage:39,panicRange:31,panicFor:8,panicMemory:7,shelterRange:10,fleeSpeed:3.6,walkSpeed:1.05,guardSpeed:2.65,stuck:2.2,
  aimSlots:3,openingAim:1,aimHold:2.5,sightTick:.16,windup:1,firePose:.20,duck:.85,rifleCycle:3.3,rifleDamage:9,
  rocketWindup:2.3,rocketSpeed:36,rocketGap:8,trailTick:.04,blastRadius:7,blastDamage:135,blastKill:4.5,
  carRounds:16,carFuse:1.8,chainFuse:.42,chainRange:7.5,burn:28,doubleCarEvery:4,barricadeEvery:2,
  shellSpeed:5.8,shellGravity:15,carBlastScale:1.45,
  residents:5,tab:25000,
};
const t=climbTuning;
type Spot={x:number;z:number};
type Coord={m:number;o:number};
type Mark=Spot&{yaw:number;name:string};
type Model={root:T.Group;dispose():void};
type CarKind="hatch"|"sedan"|"van";
const skins=["coruja-rider","coruja-young","coruja-big","coruja-lieutenant"];
const paints=[0xb8433a,0x3f6a8f,0xd8d2c4,0x2f3b34,0xd9a441,0x6d6f73,0x8a2f52];
const kinds:CarKind[]=["hatch","sedan","van"];
const dist=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b));
const turn=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const jitter=(i:number)=>{const n=Math.sin(i*127.1+311.7)*43758.5453;return n-Math.floor(n);};
export const rivalFoot={x:1036,z:5171,name:"Morro da Babilônia · foot of the road"};
// From the trucks, skirt the outside wall. Neblina takes the lower ramp.
// Aurélio's last climb checkpoint is at the top of the stairs above it.
const wall=[[-30,42],[-24,42],[-18,42.5],[-12,39.5],[-6,39.5],[0,36],[6,32],[12,31.5],[18,31],[24,31],[30,29]];
const ramp=[[37,24],[37,18],[39.5,12]];
// Preserve the existing encounter distances and saved guide indices. Give
// pedestrians an extra metre around the masonry corner and the stair rail.
const lane=[...wall,[36,29],...ramp,[43,6],[43,0],[40,-3]];
const walkLane=[...wall,[37,29],...ramp];
const worldLane=(points:number[][])=>points.map(([x,z]):[number,number]=>[corujaSite.x+x,corujaSite.z+z]);
const lower=[[-29,40],...walkLane.slice(1),[39.5,6],[38,6]];
export const convoyWalk=worldLane([[-37.65,35.84],[-33,39],...lower]);
export const frontWalk=worldLane([[-30,30.2],[-30,36],...lower]);
export const summitWalk=worldLane([...walkLane,[42.5,10.4],[43,6],[43,0],[40,-2.8]]);
export const stairWalk=worldLane([[40,-2.8],[40,6],[38,6]]);

// A blended cross-road axis keeps a walker continuous through a vertex, even at an offset.
export function roadLine(points:Spot[]){
  const legs:{a:Spot;b:Spot;m:number;n:number;yaw:number}[]=[];
  let length=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=dist(a,b);if(n<.01)continue;
    legs.push({a,b,m:length,n,yaw:Math.atan2(b.x-a.x,b.z-a.z)});length+=n;
  }
  function at(m:number,o=0){
    m=clamp(m,0,length);
    const i=legs.findIndex(l=>m<=l.m+l.n),l=legs[i];
    if(!l)return {...points[0],yaw:0};
    const f=(m-l.m)/l.n;
    const a=turn((legs[i-1]?.yaw??l.yaw)-l.yaw),b=turn((legs[i+1]?.yaw??l.yaw)-l.yaw);
    const yaw=l.yaw+(a*(1-f)+b*f)*.5;
    return {x:l.a.x+(l.b.x-l.a.x)*f+Math.cos(yaw)*o,z:l.a.z+(l.b.z-l.a.z)*f-Math.sin(yaw)*o,yaw};
  }
  function nearest(p:Spot,lo=0,hi=length){
    let m=lo,off=Infinity;
    for(const l of legs){
      if(l.m>hi||l.m+l.n<lo)continue;
      const dx=l.b.x-l.a.x,dz=l.b.z-l.a.z;
      const f=clamp(((p.x-l.a.x)*dx+(p.z-l.a.z)*dz)/l.n**2,Math.max(0,(lo-l.m)/l.n),Math.min(1,(hi-l.m)/l.n));
      const d=(p.x-l.a.x-dx*f)**2+(p.z-l.a.z-dz*f)**2;
      if(d<off){m=l.m+l.n*f;off=d;}
    }
    return {m,off:Math.sqrt(off)};
  }
  const corners=legs.slice(1).filter((l,i)=>Math.abs(turn(l.yaw-legs[i].yaw))>=t.corner).map(l=>l.m);
  return {length,at,nearest,corners};
}

let mapped:ReturnType<typeof mapClimb>|undefined;
function mapClimb(){
  const routed=region.route(rivalFoot,{x:gateBell[0],z:gateBell[1]}).map(([x,z])=>({x,z}));
  const walk=lane.map(([x,z])=>({x:x+corujaSite.x,z:z+corujaSite.z}));
  const road=roadLine([rivalFoot,...routed]);
  const path=roadLine([rivalFoot,...routed,...walk,eastApproach]),top=road.length;
  const stops=[0,top/2,top,path.length];
  const names=[rivalFoot.name,"Morro da Babilônia · halfway","Morro da Babilônia · top of the road",eastApproach.name];
  const marks:Mark[]=stops.map((m,i)=>{
    const p=path.at(m);return {...p,yaw:i===3?eastApproach.yaw:Math.PI-p.yaw,name:names[i]};
  });
  const guides:number[]=[];
  for(let i=1;i<stops.length;i++){
    // Mark the bends as well as the recovery points, so the next pin stays on the street ahead.
    const start=stops[i-1],end=stops[i];
    for(const corner of [...path.corners.filter(m=>m>start+t.reachMark&&m<end-t.reachMark),end]){
      const a=guides.at(-1)??0,n=Math.ceil((corner-a)/t.guideGap);
      for(let j=1;j<=n;j++)guides.push(j===n?corner:a+(corner-a)*j/n);
    }
  }
  const sites:number[]=[];
  for(const [start,end] of [[0,top],[top,path.length]]){
    const edge=t.cornerBuffer,anchors=[start+edge,...path.corners.filter(m=>m>start+2*edge&&m<end-2*edge),end-edge];
    let previous=anchors[0];sites.push(previous);
    for(const mark of anchors.slice(1)){
      if(mark-previous<edge)continue;
      const n=Math.max(1,Math.round((mark-previous)/t.gap));
      for(let j=1;j<=n;j++)sites.push(j===n?mark:previous+(mark-previous)*j/n);
      previous=mark;
    }
  }
  return {path,top,stops,marks,guides,sites,roadPoints:routed.length};
}
export const rivalMap=()=>mapped??=mapClimb();

export function rivalMission(s?:CampaignState){
  return !!(s&&warRoute(s)&&!s.ending&&(s.flags.rivalClimbing||s.flags.rivalAssault));
}

export function saveRivalRecovery(s:CampaignState,kit:WeaponKit,cash:number,at:Mark,foot=false){
  const {rivalRecovery,...state}=s;
  const snap={campaign:structuredClone({...state,lastPlace:at}),kit:structuredClone(kit),cash};
  s.rivalRecovery={foot:foot?snap:rivalRecovery?.foot??snap,last:snap};
}

export function resetRivalClimb(s:CampaignState){
  for(const key of ["ridgeEast","ridgeFront","gateCrushed","ridgeCommitted","ridgeCaptured","ridgeNoiseOff","ridgeSafe",
    "gondolaChase","gondolaDone","rivalAssault","rivalAlarm","luanaFree","farofaFree","poolPhotoTaken","tomeKey","poolScene"])
    delete s.flags[key];
  for(const key of Object.keys(s.steps))if(/^(morro:|ridge-|safeSeconds|poolOutcome|rivalClimb|rivalCompoundStop|rivalRetry|rivalYardWaves|rivalWavePending|rivalReliefSerial)/.test(key))delete s.steps[key];
  delete s.rivalPeople;delete s.rivalGuards;
  Object.assign(s.steps,{rival:9,rivalResidents:0,rivalCorujas:rivalTuning.crew,rivalPosts:0});
  s.flags.rivalClimbing=true;
}

// A prepared or older save uses its current inventory for the synthetic foot checkpoint.
export function seedRivalRecovery(s:CampaignState,kit:WeaponKit,cash:number,last:Mark){
  if(s.track==="gang"){saveRivalRecovery(s,kit,cash,last,true);return;}
  const {marks,guides,stops}=rivalMap(),foot=structuredClone(s);
  resetRivalClimb(foot);
  saveRivalRecovery(foot,kit,cash,marks[0],true);
  s.rivalRecovery=foot.rivalRecovery;
  const stop=s.steps.rivalClimbStop??0;
  if(s.flags.rivalClimbing&&stop)s.steps.rivalClimbGuide=guides.indexOf(stops[stop])+1;
  saveRivalRecovery(s,kit,cash,last);
}

/** Keep confirmed yard casualties when a checkpoint restores the player and their kit. */
export function carryYardProgress(current:CampaignState,checkpoint:RivalRecovery):RivalRecovery{
  if(!current.flags.rivalAssault||current.steps.rivalCorujas===undefined)return checkpoint;
  const campaign=structuredClone(checkpoint.campaign);
  for(const key of ["rivalCorujas","rivalPosts","rivalYardWaves","rivalWavePending","rivalReliefSerial"]){
    if(current.steps[key]!==undefined)campaign.steps[key]=current.steps[key];
  }
  campaign.rivalGuards=current.rivalGuards?.map(guard=>({...guard}));
  return {...checkpoint,campaign};
}

export function residentDown(ctx:CampaignContext,at:Point3){
  const s=ctx.state;
  if(!rivalMission(s))return;
  const count=s.steps.rivalResidents??0;
  if(count>=t.residents)return;
  s.steps.rivalResidents=count+1;
  ctx.shout?.(at,"hit");
  if(!count&&s.track==="rival")(ctx.sayNow??ctx.say)("Seu Aurélio","That was a resident, Léo. Watch who’s in front of you.");
  ctx.save();
}

export const climbBlastDamage=(metres:number)=>t.blastDamage*Math.max(0,1-metres/t.blastRadius);

type Site={m:number;i:number;slots:Slot[];props:Prop[];built:boolean};
type Slot={key:string;seed:number;home:Coord;kind:"rifle"|"launcher"|"resident";actor?:Actor;rest?:Coord;out?:boolean};
type Actor={p:CastPerson;c:Coord;goal?:Coord;stuck:number;wait:number;panic:number;seen:boolean;
  phase:"hide"|"move"|"aim"|"fire";sight:boolean;sightAt:number;heldUntil:number;marker?:T.Mesh;art?:T.Object3D;tube?:Model;rig?:CastPerson["actor"];health:number;turns:number};
type Prop={art:Model;size:{width:number;height:number;length:number};x:number;y:number;z:number;yaw:number;
  key?:string;kind?:CarKind;rounds:number;fuse:number;mine:boolean;wreck?:Model;lift:number;vy:number};
type Rocket={model:Model;p:T.Vector3;end:T.Vector3;dir:T.Vector3;trail:number};

export function rivalClimb(c:CampaignContext){
  const {path,top,stops,marks,guides,sites:positions,roadPoints}=rivalMap(),s=c.state,steps=s.steps;
  const sites:Site[]=positions.map((m,i)=>{
    const slots:Slot[]=[],crew=m<top&&i%t.smallCrewEvery!==2?t.roadCrew:t.laneCrew;
    for(let j=0;j<crew+t.residentsPerSite+(i%t.extraResidentEvery===2?1:0);j++){
      const kind=j>=crew?"resident":j===0&&i%t.launcherEvery===0?"launcher":"rifle",seed=i*37+j*11+3;
      const side=j%2?1:-1,spread=m<top?3.6:1.35;
      slots.push({kind,seed,key:"morro:"+i+":"+j,home:{m:m+(j%4-1.5)*3.5+(kind==="resident"?2:0),o:side*(spread+jitter(seed))}});
    }
    return {m,i,slots,props:[],built:false};
  });
  const line:CastPerson[]=[],rockets:Rocket[]=[];
  const sx=new T.Vector3(),tx=new T.Vector3();
  let fx:ReturnType<typeof raidEffects>|undefined,clock=0,sightAt=0,rocketAt=0,combat=-Infinity,launcher:Actor|undefined;
  let opening:ReturnType<typeof raidOpening>|undefined,nextArrival=0;
  let launched=0,blasts=0,obstacles:Prop[]=[],lastPosition=stops[steps.rivalClimbStop??0];
  const active=()=>rivalMission(c.state)&&c.state.flags.rivalClimbing&&c.state===s;
  const queued=()=>steps.rivalRetry||steps.rivalResidents>=t.residents;
  const dirty=()=>c.save();
  const point=(p:Spot,y=0)=>({x:p.x,y:c.ground(p.x,p.z)+y,z:p.z});
  const spot=(p:Coord)=>path.at(p.m,p.o);
  function inside(p:Prop,x:number,z:number,r:number,y?:number){
    if(Math.abs(x-p.x)>p.size.length+r||Math.abs(z-p.z)>p.size.length+r)return false;
    if(y!==undefined&&(y<p.y-.15||y>p.y+p.size.height))return false;
    const dx=x-p.x,dz=z-p.z,a=Math.cos(p.yaw),b=Math.sin(p.yaw);
    return Math.abs(dx*a-dz*b)<p.size.width*.5+r&&Math.abs(dx*b+dz*a)<p.size.length*.5+r;
  }
  const blocks=(x:number,z:number,r:number,y?:number)=>obstacles.some(p=>inside(p,x,z,r,y));
  const blocked=(p:Spot,r=t.bodyRadius)=>!!c.streetBlocked?.(p.x,p.z,r)||blocks(p.x,p.z,r);
  function roadside(m:number,o:number,r:number){
    const side=Math.sign(o),width=Math.abs(o);
    let out=0;
    for(let a=.35;a<=width+.01;a+=.35){
      if(blocked(path.at(m,a*side),r))break;out=a;
    }
    return {m,o:out*side};
  }
  function seat(slot:Slot){
    const {m,o}=slot.home;
    for(const dm of [0,2,-2,4,-4])for(const sign of [1,-1]){
      const at=roadside(clamp(m+dm,1,path.length-1),o*sign,t.bodyRadius);
      if(Math.abs(at.o)>.35&&!blocked(spot(at)))return at;
    }
    const home={m:clamp(m,1,path.length-1),o:0};
    return blocked(spot(home))?undefined:home;
  }
  function spawn(slot:Slot){
    const home=slot.rest&&!blocked(spot(slot.rest))?slot.rest:seat(slot);
    if(!home){slot.out=true;return;}
    const {seed,kind}=slot,r=kind==="resident",p=new CastPerson(r?civilianId(seed):skins[seed%skins.length],r?"resident":"coruja",c.scene,seed);
    p.root.userData.rivalClimb=slot.key;
    const a:Actor={p,c:home,stuck:0,wait:jitter(seed)*1.8,panic:0,seen:false,phase:"hide",sight:false,sightAt:clock+jitter(seed)*t.sightTick,
      heldUntil:0,health:steps[slot.key]??100,turns:0};
    slot.actor=a;
    p.health=a.health;p.root.visible=false;p.raidDetail=true;p.preload=true;
    const at=spot(home);p.root.position.set(at.x,c.ground(at.x,at.z),at.z);p.root.rotation.y=at.yaw;
    p.pose=r?seed%3===0?"sit":"idle":"duck";
    if(!r){
      a.marker=raidFighter(p,"enemy");
      if(kind==="launcher"){a.tube=raidLauncher();p.raidArt!.add(a.tube.root);}
      else{
        a.art=createWeaponArt("carbine");a.art.position.set(-.16,1.1,.2);a.art.rotation.y=Math.PI;p.raidArt!.add(a.art);
      }
    }
  }
  function buildProp(site:Site){
    site.built=true;
    const {i,m}=site,road=m<top,side=i%2?1:-1;
    const add=(at:Coord,art:Model,size:Prop["size"],kind?:CarKind,slot=0)=>{
      const centre=spot(at),{x,y,z}=point(centre),yaw=centre.yaw;
      const key=kind?"morro:car:"+i+":"+slot:undefined,value=key?steps[key]??t.carRounds:t.carRounds;
      const prop:Prop={art,size,x,y,z,yaw,key,kind,rounds:Math.max(0,value),fuse:value<0?t.chainFuse:0,mine:value===-1,lift:0,vy:0};
      art.root.position.set(x,y,z);art.root.rotation.y=yaw;c.scene.add(art.root);
      site.props.push(prop);obstacles.push(prop);
      if(value===0)wreck(prop);
      if(value<0)fx?.burn(point(centre,.8),prop.fuse,.65);
    };
    if(road){
      for(const [j,dm,sign] of (i%t.doubleCarEvery===1?[[0,-4,side],[1,2,side]]:[[0,-4,side]])){
        const kind=kinds[(i+j)%kinds.length],size=dimensions[kind],at=roadside(m+dm,sign*3.9,size.width*.5+.12);
        if(Math.abs(at.o)<2.1||[-size.length*.42,size.length*.42].some(x=>blocked(path.at(at.m+x,at.o),size.width*.5)))continue;
        const art=exhibit();art.vehicle(kind,paints[(i+j)%paints.length]);add(at,art,size,kind,j);
      }
    }
    if(i%t.barricadeEvery===0){
      const at=roadside(m+4,-side*(road?4.5:2.8),.85);
      if(Math.abs(at.o)>=(road?2.5:1.75))add(at,barricade(),{width:3.1,height:1.48,length:1.05});
    }
  }
  function wreck(p:Prop){
    p.wreck=burntCar(p.kind!);p.wreck.root.position.copy(p.art.root.position);p.wreck.root.rotation.copy(p.art.root.rotation);
    p.art.root.visible=false;c.scene.add(p.wreck.root);
  }
  function despawn(slot:Slot){
    if(slot.actor?.p.health)slot.rest=slot.actor.c;
    slot.actor?.tube?.dispose();
    slot.actor?.p.dispose();slot.actor=undefined;
  }
  function clearSite(site:Site){
    site.built=false;
    for(const slot of site.slots)despawn(slot);
    for(const p of site.props){
      p.art.root.removeFromParent();p.art.dispose();p.wreck?.root.removeFromParent();p.wreck?.dispose();
      obstacles.splice(obstacles.indexOf(p),1);
    }
    site.props.length=0;
  }
  function move(a:Actor,dt:number,speed:number){
    const goal=a.goal!;
    const dm=goal.m-a.c.m,doff=goal.o-a.c.o,length=Math.hypot(dm,doff);
    if(length<.20){a.goal=undefined;a.stuck=0;return false;}
    const f=Math.min(1,speed*dt/length),here=a.p.root.position;
    for(const [m,o] of [[dm,doff],[dm,0],[0,doff]]){
      if(Math.hypot(m,o)<.03)continue;
      const next={m:a.c.m+m*f,o:a.c.o+o*f},at=spot(next),y=c.ground(at.x,at.z);
      if(blocked(at)||Math.abs(y-here.y)>.5)continue;
      a.p.root.rotation.y=Math.atan2(at.x-here.x,at.z-here.z);
      here.set(at.x,y,at.z);a.c=next;a.stuck=0;return true;
    }
    if((a.stuck+=dt)>=t.stuck){a.goal=undefined;a.wait=0;a.stuck=0;}
    return false;
  }
  function lineBlock(from:Point3,to:Point3,delta=.75,end=false){
    const span=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
    const n=Math.max(1,Math.ceil(span/delta));
    for(let i=1;i<(end?n+1:n);i++){
      const f=i/n,x=from.x+(to.x-from.x)*f,y=from.y+(to.y-from.y)*f,z=from.z+(to.z-from.z)*f;
      if(y<c.ground(x,z)+.06||c.streetBlocked?.(x,z,.05,y)||blocks(x,z,.05,y))return {x,y,z};
    }
  }
  const muzzle=(a:Actor,y=1.43)=>({x:a.p.root.position.x,y:a.p.root.position.y+y,z:a.p.root.position.z});
  const playerAim=()=>point(c.player,c.raidTargetHeight?.()??1.25);
  function shelter(a:Actor,away:number){
    const at=a.p.root.position;
    for(const p of obstacles){
      if(dist(p,at)>t.shelterRange)continue;
      const m=path.nearest(p,a.c.m-15,a.c.m+15).m,centre=path.at(m);
      const o=(p.x-centre.x)*Math.cos(centre.yaw)-(p.z-centre.z)*Math.sin(centre.yaw);
      const go={m:clamp(m+away*(p.size.length/2+.75),1,path.length-1),o};
      if(!blocked(spot(go)))return go;
    }
  }
  function chooseSpot(slot:Slot,a:Actor,push=false){
    const n=slot.seed+ ++a.turns,side=Math.sign(a.c.o)||Math.sign(slot.home.o),reach=slot.home.m<top?4.5:1.6;
    const m=clamp(push?Math.max(slot.home.m-17,a.c.m-5):slot.home.m+(jitter(n)-.5)*11,1,path.length-1);
    const o=side*(a.turns%3===0?-1:1)*(a.phase==="fire"?reach:.55+jitter(n+21)*1.2);
    a.goal=roadside(m,o,t.bodyRadius);
  }
  function launch(a:Actor){
    const from=muzzle(a,1.28),target=point(c.player,.35),model=raidRocket();
    const p=new T.Vector3(from.x,from.y,from.z),end=new T.Vector3(target.x,target.y,target.z);
    const dir=end.clone().sub(p).normalize();
    p.addScaledVector(dir,.65);model.root.position.copy(p);model.root.lookAt(end);c.scene.add(model.root);
    rockets.push({model,p,end,dir,trail:0});launched++;
    fx?.muzzle(from,{x:-dir.x,y:-dir.y,z:-dir.z},.6);
    c.incoming?.(from,p);rocketAt=clock+t.rocketGap;
  }
  function light(p:Prop,mine:boolean,chain:boolean){
    if(!p.kind||p.wreck)return;
    const fuse=chain?t.chainFuse:t.carFuse;
    // Keep the cause of the fuse that will actually go off first.
    if(p.fuse&&p.fuse<=fuse)return;
    p.fuse=fuse;p.mine=mine;steps[p.key!]=mine?-1:-2;
    fx?.burn({x:p.x,y:p.y+.8,z:p.z},fuse,.65);dirty();
  }
  function blast(at:Point3,mine:boolean,size=1){
    fx??=raidEffects(c.scene);fx.explode(at,size,c.ground(at.x,at.z));c.blastFx?.(at,true);blasts++;combat=clock;
    for(const site of sites)for(const slot of site.slots){
      const a=slot.actor;if(!a||a.p.health<=0||!a.p.root.visible)continue;
      const p=a.p.root.position,d=Math.hypot(p.x-at.x,p.y+.7-at.y,p.z-at.z);
      if(slot.kind==="resident"&&d<t.panicRange){a.panic=clock+t.panicFor;a.goal=undefined;a.wait=0;}
      if(d>=t.blastKill)continue;
      const dir=tx.set(p.x-at.x,.65,p.z-at.z).normalize();
      if(c.blastPerson)c.blastPerson(a.p,{x:p.x,y:p.y+.7,z:p.z},dir);
      else a.p.health=0;
      if(a.p.health<=0){
        a.health=steps[slot.key]=0;
        if(mine&&slot.kind==="resident")residentDown(c,at);
        dirty();
      }
    }
    for(const p of obstacles)if(p.kind&&!p.wreck&&Math.hypot(p.x-at.x,p.y+.7-at.y,p.z-at.z)<t.chainRange)light(p,mine,true);
    const player=point(c.player,.7),damage=climbBlastDamage(Math.hypot(player.x-at.x,player.y-at.y,player.z-at.z));
    if(damage>0)c.hurt?.(damage);
  }
  function round(at:Point3){
    if(!active()||queued())return;
    const p=obstacles.find(p=>p.kind&&!p.wreck&&inside(p,at.x,at.z,.12,at.y));
    if(!p||p.fuse)return;
    steps[p.key!]=--p.rounds;
    if(!p.rounds)light(p,true,false);else dirty();
  }
  function castHit(p:CastPerson){
    for(const site of sites)for(const slot of site.slots){
      const a=slot.actor;
      if(a?.p!==p)continue;
      a.health=steps[slot.key]=p.health;
      if(slot.kind==="resident"&&p.health>0){a.panic=clock+t.panicFor;c.shout?.(p.root.position,"hit");}
      dirty();return;
    }
  }
  function updateRocket(dt:number){
    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i],near=r.p.distanceTo(r.end),gap=Math.min(near,t.rocketSpeed*dt);
      const next=sx.copy(r.p).addScaledVector(r.dir,gap),hit=lineBlock(r.p,next,.28,true);
      if(hit||near<=gap+.001){r.model.root.removeFromParent();r.model.dispose();rockets.splice(i,1);blast(hit??r.end,false);if(queued())return;continue;}
      r.p.copy(next);r.model.root.position.copy(next);
      if((r.trail-=dt)<=0){fx?.trail(next);r.trail=t.trailTick;}
    }
  }
  function gunman(slot:Slot,a:Actor,dt:number,player:Point3,m:number){
    const p=a.p,at=p.root.position,rocket=slot.kind==="launcher";
    if(a.rig!==p.actor){
      if(a.art){if(p.actor)p.actor.hold(a.art);else p.raidArt!.add(a.art);}
      a.rig=p.actor;
    }
    if(p.flinch>0){if(launcher===a)launcher=undefined;a.phase="hide";a.wait=t.duck;p.pose="duck";p.gesture=undefined;return;}
    a.marker!.visible=a.seen||a.sight;
    if(!a.seen&&a.sight){a.seen=true;c.shout?.(at,"taunt");}
    if(!a.seen)return;
    const from=muzzle(a),decoy=!rocket&&line.find(ally=>{
      const target=ally.root.position;
      return (a.turns+slot.seed)%3!==0&&ally.visible&&dist(at,target)<24&&!lineBlock(from,{x:target.x,y:target.y+1.25,z:target.z});
    });
    const mark=decoy?{...decoy.root.position,y:decoy.root.position.y+1.25}:player;
    const aim=(pose:CastPerson["pose"],gesture:string)=>{
      p.root.rotation.y=Math.atan2(mark.x-at.x,mark.z-at.z);p.pose=pose;p.gesture=gesture;
    };
    a.wait-=dt;
    if(a.phase==="fire"){
      if(a.wait>0)return;
      chooseSpot(slot,a);
      if(slot.seed%3!==0)a.goal=shelter(a,a.c.m<m?-1:1)??a.goal;
      a.phase="hide";a.wait=t.duck;p.pose="duck";p.gesture=undefined;return;
    }
    if(a.phase==="aim"){
      aim(rocket?"kneel":"aim",rocket?"rifleKneel":"rifleAim");
      if(a.tube)a.tube.root.position.y=-.36;
      if(!a.sight){
        if(launcher===a)launcher=undefined;
        a.phase="move";chooseSpot(slot,a,slot.seed%3===0&&m<a.c.m-7);return;
      }
      if(a.wait>0)return;
      combat=clock;
      if(rocket){launch(a);launcher=undefined;}
      else{
        const trueAim=!decoy&&a.heldUntil>clock&&!lineBlock(from,player);
        const dx=player.x-from.x,dz=player.z-from.z,spread=(jitter(a.turns+slot.seed)<.5?-3:3)/(Math.hypot(dx,dz)||1);
        const wide={x:player.x+dz*spread,y:player.y-.55,z:player.z-dx*spread};
        const to=decoy?mark:trueAim?player:wide;
        c.incoming?.(from,trueAim?to:lineBlock(from,to)??to);
        if(trueAim)c.hurt?.(t.rifleDamage);
      }
      aim("fire","rifleFire");a.phase="fire";a.wait=t.firePose;return;
    }
    if(a.tube)a.tube.root.position.y=0;
    if(a.phase==="hide"&&a.wait>0)return;
    const push=slot.seed%3===0&&a.c.m-m>9;
    if(a.goal){
      const walking=move(a,dt,t.guardSpeed);
      p.pose=walking?"runGun":"duck";p.gesture=walking?"rifleRun":undefined;
      if(a.goal)return;
      a.wait=Math.max(a.wait,t.rifleCycle-t.windup-t.firePose-t.duck-1.1+jitter(slot.seed+a.turns)*.55);
    }
    if(a.sight&&a.wait<=0&&clock>=raidPacing.grace&&(rocket?clock>=rocketAt&&!launcher&&a.heldUntil>clock:a.heldUntil>clock)){
      a.phase="aim";a.wait=rocket?t.rocketWindup:t.windup;
      a.heldUntil=Math.max(a.heldUntil,clock+a.wait+t.firePose);
      if(rocket){launcher=a;c.shout?.(at,"launcher");}
    }else if(!a.sight||push&&a.wait<=0){
      a.phase="move";chooseSpot(slot,a,push);
    }else aim("duck","cover");
  }
  function resident(slot:Slot,a:Actor,dt:number,m:number){
    const p=a.p,at=p.root.position,r=dist(c.player,at),seed=slot.seed+a.turns;
    if(p.flinch>0){a.panic=clock+t.panicFor;return;}
    if(r<t.panicRange&&clock-combat<t.panicMemory&&a.panic<=clock){a.panic=clock+t.panicFor;a.goal=undefined;a.wait=0;}
    a.wait-=dt;
    if(a.goal){
      const running=a.panic>clock,walking=move(a,dt,running?t.fleeSpeed:t.walkSpeed);
      p.pose=walking?(running?r<4&&seed%3===0?"handsUp":"jog":"walk"):running?"cower":"idle";
      if(a.goal)return;
      a.wait=running?.8+jitter(seed)*1.6:2+jitter(seed)*4;
      if(running){p.pose="cower";c.shout?.(at,jitter(seed)<.5?"hide":"cower");}
    }
    if(a.wait>0)return;
    a.turns++;
    if(a.panic>clock){
      const side=Math.sign(a.c.o)||1,away=a.c.m<m?-1:1;
      const dest=clamp(slot.home.m+away*(4+jitter(seed)*10),1,path.length-1);
      a.goal=(seed%3===0?shelter(a,away):undefined)??roadside(dest,-side*(slot.home.m<top?4.5:1.8),t.bodyRadius);
      c.shout?.(at,r<5?"beg":"run");
    }else if(seed%3){
      a.goal=roadside(clamp(slot.home.m+(jitter(seed)-.5)*9,1,path.length-1),slot.home.o,t.bodyRadius);
    }else{p.pose=seed%2?"idle":"sit";a.wait=2+jitter(seed)*3;}
  }
  function stageAlly(m:number,dt:number){
    const n=c.state.flags.rivalSix?t.allies+1:t.allies;
    if(line.length<n){
      const p=new CastPerson(aurelioSkins[line.length],"rival ally",c.scene,57+line.length);
      const at=spot(roadside(Math.max(0,m-2-line.length*1.25),line.length%2?1.8:-1.8,t.bodyRadius));
      p.root.position.set(at.x,c.ground(at.x,at.z),at.z);raidFighter(p,"ally");line.push(p);
      return true;
    }
    for(let i=0;i<line.length;i++){
      const p=line[i],here=p.root.position,at=spot(roadside(Math.max(0,m-2-i*1.25),i%2?1.8:-1.8,t.bodyRadius));
      const d=dist(here,at);p.pose="idle";
      if(d<.7)continue;
      const f=Math.min(1,dt*t.allySpeed/d),x=here.x+(at.x-here.x)*f,z=here.z+(at.z-here.z)*f;
      if(blocked({x,z}))continue;
      p.root.rotation.y=Math.atan2(x-here.x,z-here.z);p.pose="jog";here.set(x,c.ground(x,z),z);
    }
    return false;
  }
  function advance(stop:number){
    steps.rivalClimbStop=stop;
    if(stop===stops.length-1){delete s.flags.rivalClimbing;s.flags.rivalAssault=true;}
    saveRivalRecovery(s,c.armory?.kit()??[],c.cash(),marks[stop]);
    dirty();
  }
  function progress(){
    const mark=steps.rivalClimbStop??0,next=stops[mark+1],guide=steps.rivalClimbGuide??0;
    const m=guides[guide]??path.length;
    if(c.player.mode==="foot"&&dist(c.player,path.at(m))<t.reachMark){
      steps.rivalClimbGuide=guide+1;
      if(m===next)advance(mark+1);
    }
    // The lane returns across the gate apron. Project onto this leg before considering the road below it.
    const p=path.nearest(c.player,Math.max(stops[mark],m-72),m+50);
    return p.m;
  }
  function update(dt:number){
    if(!active()||queued())return;
    opening??=raidOpening("Aurélio’s crew",20);
    opening.update(dt);
    clock+=dt;fx??=raidEffects(c.scene);
    const m=lastPosition=progress(),player=playerAim();
    if(!active())return;
    const near=sites.filter(site=>site.m>=m-t.behind&&site.m<=m+t.ahead&&dist(path.at(site.m),player)<t.streamRange)
      .sort((a,b)=>Math.abs(a.m-m)-Math.abs(b.m-m));
    for(const site of sites)if(site.built&&!near.includes(site))clearSite(site);
    // Keep enough room for the line and every nearby resident before building the next figure.
    const budget=t.cast-(s.flags.rivalSix?t.allies+1:t.allies);
    const available=near.flatMap(site=>site.slots).filter(slot=>!slot.out&&(slot.actor||steps[slot.key]!==0));
    const retained=available.filter(slot=>slot.actor&&dist(slot.actor.p.root.position,player)<t.engage);
    const slots=[...retained,...available.filter(slot=>!retained.includes(slot))].slice(0,budget);
    for(const site of near)for(const slot of site.slots)if(slot.actor&&!slots.includes(slot))despawn(slot);
    const prop=near.find(site=>!site.built);
    if(prop)buildProp(prop);
    const eyes=raidEye(c);
    const safe=(at:Point3)=>raidEntryClear(c,eyes,at,()=>[.6,1.5,2.5].every(y=>!!lineBlock(eyes,{...at,y:at.y+y})));
    if(!stageAlly(m,dt)){
      const missing=slots.find(slot=>!slot.actor&&near.some(site=>site.built&&site.slots.includes(slot))&&
        dist(spot(slot.rest??slot.home),eyes)>=raidPacing.distance);
      if(missing)spawn(missing);
      if(clock>=nextArrival)for(const slot of slots){
        const a=slot.actor;
        if(!a?.p.actor||a.p.root.visible)continue;
        // A marked doorway can be watched. Test the other shoulder and the road
        // around this site before waiting for the player to round the next bend.
        const options=[a.c,...[-7,7].flatMap(dm=>[a.c.o,-a.c.o].map(o=>roadside(a.c.m+dm,o,t.bodyRadius)))];
        const home=options.find(candidate=>{
          const at=point(spot(candidate));
          return !blocked(at)&&safe(at)&&!slots.some(other=>other.actor?.p.root.visible&&dist(other.actor.p.root.position,at)<1.3);
        });
        if(!home)continue;
        const at=spot(home);a.c=home;
        a.p.root.position.set(at.x,c.ground(at.x,at.z),at.z);a.p.root.rotation.y=at.yaw;
        revealRaidCast(a.p,eyes);nextArrival=clock+raidPacing.arrivalGap;
        break;
      }
    }
    for(const slot of slots){
      const a=slot.actor;
      if(!a||!a.p.root.visible||slot.kind==="resident"||a.p.health<=0||a.sightAt>clock)continue;
      const at=muzzle(a);
      a.sight=dist(at,player)<t.engage&&!lineBlock(at,player);a.sightAt+=t.sightTick;
    }
    if(launcher&&!slots.some(slot=>slot.actor===launcher&&launcher!.p.health>0))launcher=undefined;
    if(clock>=sightAt){
      sightAt=clock+t.sightTick;
      const visible:Actor[]=[];
      for(const slot of slots){
        const a=slot.actor;
        if(!a||!a.p.root.visible||!a.sight||a.p.health<=0||a.heldUntil>clock)continue;
        if(slot.kind==="rifle"||slot.kind==="launcher"&&!launcher&&clock>=rocketAt)visible.push(a);
      }
      const held=slots.filter(slot=>slot.actor&&slot.actor.p.health>0&&slot.actor.heldUntil>clock).length;
      visible.sort((a,b)=>dist(a.p.root.position,player)-dist(b.p.root.position,player))
        .slice(0,Math.max(0,(clock<raidPacing.opening?t.openingAim:t.aimSlots)-held)).forEach(a=>a.heldUntil=clock+t.aimHold);
    }
    for(const slot of slots){
      if(queued())return;
      const a=slot.actor;if(!a||!a.p.root.visible)continue;
      const p=a.p;
      if(p.health!==a.health){
        if(slot.kind==="resident"){a.panic=clock+t.panicFor;if(p.health>0)c.shout?.(p.root.position,"hit");}
        a.health=steps[slot.key]=p.health;dirty();
      }
      if(p.health<=0){if(a.marker)a.marker.visible=false;p.pose="ko";p.gesture=undefined;if(a.tube)a.tube.root.visible=false;if(a.art)a.art.visible=false;continue;}
      if(slot.kind==="resident")resident(slot,a,dt,m);else gunman(slot,a,dt,player,m);
    }
    if(queued())return;
    updateRocket(dt);
    for(const p of obstacles){
      if(queued())return;
      if(p.fuse&&(p.fuse=Math.max(0,p.fuse-dt))===0){
        steps[p.key!]=0;wreck(p);p.vy=t.shellSpeed;p.lift=.01;
        blast({x:p.x,y:p.y+.8,z:p.z},p.mine,t.carBlastScale);fx.burn({x:p.x,y:p.y+.7,z:p.z},t.burn,1);dirty();
      }
      if(p.lift>0){
        p.vy-=t.shellGravity*dt;p.lift=Math.max(0,p.lift+p.vy*dt);
        p.wreck!.root.position.y=p.y+p.lift;p.wreck!.root.rotation.z=p.lift*.29;
      }
    }
    fx.update(dt,c.ground);
  }
  function objective():MissionAction{
    const mark=steps.rivalClimbStop??0,m=guides[steps.rivalClimbGuide??0]??path.length,p=path.at(m);
    return {at:{...p,arrivalHeading:Math.PI-p.yaw,name:marks[mark+1].name},footpath:mark===2?summitWalk:undefined,label:
      ["Fight up the road · halfway","Fight up the road · reach the top","Follow the gold arrows around the wall to the east stair"][mark],radius:t.reachMark,use:progress};
  }
  function assist(){
    if(!active()||queued())return false;
    const mark=(steps.rivalClimbStop??0)+1;
    for(const site of sites)if(Math.abs(site.m-lastPosition)<t.ahead){
      for(const slot of site.slots)if(slot.kind!=="resident"){
        if(slot.actor)slot.actor.p.health=0;
        steps[slot.key]=0;
      }
    }
    steps.rivalClimbGuide=guides.indexOf(stops[mark])+1;
    const at=marks[mark];c.travel(at,at.yaw);advance(mark);return true;
  }
  return {update,objective,assist,blocks,round,castHit,fired(){combat=clock;},playerBlast(at:Point3){if(!queued())blast(at,true);},
    dispose(){opening?.dispose();
      for(const site of sites)clearSite(site);
      for(const p of line)p.dispose();
      for(const r of rockets){r.model.root.removeFromParent();r.model.dispose();}
      fx?.dispose();
    },
    ...(import.meta.env.DEV?{inspect:()=>({top,length:path.length,roadPoints,sites:sites.map(site=>site.m),m:lastPosition,launched,blasts,
      plannedGunmen:sites.reduce((n,site)=>n+site.slots.filter(slot=>slot.kind!=="resident").length,0),
      plannedResidents:sites.reduce((n,site)=>n+site.slots.filter(slot=>slot.kind==="resident").length,0),
      gunmen:sites.flatMap(site=>site.slots.filter(slot=>slot.kind!=="resident"&&slot.actor&&slot.actor.p.health>0)
        .map(slot=>({key:slot.key,at:slot.actor!.p.root.position,pose:slot.actor!.p.pose}))),
      residents:sites.flatMap(site=>site.slots.filter(slot=>slot.kind==="resident"&&slot.actor&&slot.actor.p.health>0)
        .map(slot=>({key:slot.key,at:slot.actor!.p.root.position}))),
      alive:line.length+sites.reduce((n,site)=>n+site.slots.filter(slot=>(slot.actor?.p.health??0)>0).length,0),
      cars:obstacles.filter(p=>p.kind).map(p=>({x:p.x,y:p.y,z:p.z,yaw:p.yaw,key:p.key,rounds:p.rounds,blown:!!p.wreck,fuse:p.fuse})),
    }),at:(m:number)=>path.at(m),blast}:{}),
  };
}
