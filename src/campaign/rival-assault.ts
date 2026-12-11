import {assaultTuning,makeGuard,rivalLeft,type GuardPost} from "./coruja-crew";
import * as T from "three/webgpu";
import {mark} from "./coruja-set";
import type {CrewNav,Spot} from "./crew-nav";
import {CastPerson} from "../client/cast-person";
import {holdCarbine} from "./gang-convoy-kit";
import type {CampaignContext,RivalGuardState} from "./types";

const sides=[
  {name:"Front gate road",marks:[mark(-29.5,35,"Road"),mark(-33,24,"Gatehouse")]},
  {name:"East lane",marks:[mark(40,1,"Lane"),mark(33,7,"East wicket")]},
  {name:"House doors",marks:[mark(10,-9.5,"Annex"),mark(-3,-24,"Pool door")]},
  {name:"Upper terraces",marks:[mark(15,-24,"Upper walk"),mark(-22.75,-9,"Bedroom stair")]},
];
const skins=["coruja-rider","coruja-young","coruja-big","coruja-lieutenant"];
const gap=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z);
type Guard=ReturnType<typeof makeGuard>;
export const gangWicketPositions=[
  {start:mark(37.7,6.45,"East landing"),entry:mark(34.1,6.1,"Inside the east wicket")},
  {start:mark(39.2,5.75,"East landing"),entry:mark(32.3,6.5,"Inside the east wicket")},
  {start:mark(38.8,6.9,"East landing"),entry:mark(33.5,7.8,"Inside the east wicket")},
];

export function rivalAssault(ctx:CampaignContext,nav:CrewNav,posts:GuardPost[]){
  const s=ctx.state,steps=s.steps,live=new Map<Guard,{post:number;side?:string;ahead?:boolean}>();
  const t=assaultTuning(s);
  const allies=(s.track==="gang"?["protester-masked","city-student",...(s.flags.gangAlly?["serginho"]:[])]:[]).map((id,i)=>{
    const person=new CastPerson(id,"gang ally",ctx.scene,61+i);
    const {start,entry}=gangWicketPositions[i];
    person.root.position.set(start.x,ctx.ground(start.x,start.z),start.z);
    person.root.rotation.y=-Math.PI/2;
    person.root.visible=id!=="serginho"||!!s.flags.ridgeEast;
    let fitted:CastPerson["actor"],band:T.Mesh<T.CylinderGeometry,T.MeshStandardMaterial>|undefined;
    person.perform=actor=>{
      if(actor===fitted)return;
      fitted=actor;
      band?.geometry.dispose();band?.material.dispose();
      const arm=actor.bone("leftUpperArm"),elbow=actor.bone("leftLowerArm");
      if(!arm||!elbow)return;
      const sleeve=arm.worldToLocal(elbow.getWorldPosition(new T.Vector3())).multiplyScalar(.42);
      band=new T.Mesh(new T.CylinderGeometry(.09,.09,.10,16),new T.MeshStandardMaterial({color:0xfff9e7}));
      band.position.copy(sleeve);
      band.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),sleeve.normalize());
      arm.add(band);
    };
    holdCarbine(person);
    return {person,entry,fireAt:i*.6,path:[] as Spot[],routeAt:0,inside:false,dispose(){band?.geometry.dispose();band?.material.dispose();person.dispose();}};
  });
  const restoring=[...(s.rivalGuards??[])].slice(0,t.alive);
  const fallen:{g:Guard;at:number}[]=[],used=sides.map(()=>0);
  const hud=document.createElement("output");
  hud.className="raid-run rival-fight";document.getElementById("hud")!.append(hud);
  let clock=0,lastGroup=-Infinity,lastSide=-1,serial=0,group=0,side=-1,tryAt=0,initial=0,spawned=false,shooting=false,tidyAt=0,snapshotAt=0;
  let previous:Spot|undefined,forward:Spot|undefined;
  if(steps.rivalCorujas===undefined){
    steps.rivalPosts=posts.reduce((mask,p,i)=>steps[p.key]===0?mask|(1<<i):mask,0);
    const oldDown=posts.filter(p=>steps[p.key]===0).length+
      Object.keys(steps).filter(k=>k.startsWith("ridge-relief-")&&steps[k]===0).length;
    steps.rivalCorujas=Math.max(0,rivalLeft(s)-oldDown);ctx.save();
  }else steps.rivalCorujas=rivalLeft(s);
  const left=()=>steps.rivalCorujas,reserve=()=>left()-live.size;
  const eye=()=>({x:ctx.player.x,y:ctx.ground(ctx.player.x,ctx.player.z)+1.25,z:ctx.player.z});
  function entry(only=-1,except?:Guard){
    const g=nav.grid,at=eye();
    if(!g)return;
    const cell=g.nearest(at),part=g.part[cell];
    if(!part)return;
    const bodies=[...live.keys()].filter(g=>g!==except).map(g=>g.p.root.position);
    const yaw=ctx.player.heading,{x:fx,z:fz}=forward??{x:Math.sin(yaw),z:-Math.cos(yaw)};
    let best:{spot:Spot;side:number;score:number;ahead:boolean}|undefined;
    for(const [i,area] of sides.entries()){
      if(only>=0&&i!==only)continue;
      for(const mark of area.marks){
        let found=0;
        for(const {i:c,r} of g.around(mark,8)){
          if(g.part[c]!==part)continue;
          const spot=g.spot(c),d=gap(spot,at);
          if(d<6||d>49||bodies.some(body=>gap(body,spot)<1.6)||!nav.hidden(at,spot))continue;
          const ahead=((spot.x-at.x)*fx+(spot.z-at.z)*fz)/d;
          const score=Math.abs(d-17)+r*.45-ahead*8+(ahead<0?12:0)+used[i]*2.5+(i===lastSide?9:0);
          if(!best||score<best.score)best={spot,side:i,score,ahead:ahead>=0};
          if(++found>=5)break;
        }
      }
    }
    return best;
  }
  function spawn(role:GuardPost,post:number,side?:string,ahead?:boolean,before?:RivalGuardState){
    const g=makeGuard(ctx,role,nav,true);
    if(before){g.p.root.position.set(before.x,before.y,before.z);g.p.root.rotation.y=before.yaw;g.p.health=before.health;}
    live.set(g,{post,side,ahead});g.recover=()=>entry(-1,g)?.spot;spawned=true;
  }
  function retire(g:Guard,down:boolean){
    const entry=live.get(g);
    if(!entry)return;
    live.delete(g);
    if(entry.post>=0)steps.rivalPosts=(steps.rivalPosts??0)|(1<<entry.post);
    if(down){steps.rivalCorujas--;nav.forget(g.p);g.p.pose="ko";g.p.gesture=undefined;fallen.push({g,at:clock});}
    else g.dispose();
  }
  function snapshot(){
    s.rivalGuards=[...restoring,...[...live.keys()].map(({p,post})=>({
      key:post.key,x:p.root.position.x,y:p.root.position.y,z:p.root.position.z,yaw:p.root.rotation.y,health:p.health,
    }))];
  }
  function reap(){
    const size=live.size;
    for(const g of live.keys())if(g.p.health<=0)retire(g,true);
    return size!==live.size;
  }
  function update(dt:number,active:boolean,within:boolean){
    clock+=dt;spawned=false;
    let changed=reap();
    const at=eye();
    const travel=previous?gap(at,previous):0;
    forward=previous&&travel>.02&&travel<2?{x:(at.x-previous.x)/travel,z:(at.z-previous.z)/travel}:undefined;
    previous=at;
    if(fallen.length>20&&clock>=tidyAt){
      tidyAt=clock+.25;
      const i=fallen.findIndex(b=>clock-b.at>4&&nav.hidden(at,b.g.p.root.position));
      if(i>=0){fallen[i].g.dispose();fallen.splice(i,1);}
    }
    for(const g of live.keys()){
      if(active&&g.stalled>=t.recycleAfter&&gap(at,g.p.root.position)>t.recycleRange&&nav.hidden(at,g.p.root.position)){
        retire(g,false);changed=true;
      }
    }
    while(initial<posts.length&&(((steps.rivalPosts??0)&(1<<initial))||[...live.values()].some(g=>g.post===initial)))initial++;
    if(restoring.length&&reserve()>0&&live.size<t.alive){
      const before=restoring.shift()!,i=posts.findIndex(p=>p.key===before.key);
      const n=Number(before.key.slice("rival-relief-".length))||0;
      serial=Math.max(serial,n);
      spawn(posts[i]??{...before,name:"Coruja relief",skin:skins[n%skins.length],hunt:true},i,undefined,undefined,before);
    }else if(reserve()>0&&live.size<t.alive&&initial<posts.length){
      const i=initial++;spawn(posts[i],i);
    }else if(active&&reserve()>0&&live.size<t.alive&&clock>=tryAt){
      const close=[...live.keys()].filter(g=>gap(at,g.p.root.position)<t.near).length;
      const slots=Math.min(t.alive-live.size,reserve());
      if(!group&&slots>=Math.min(t.groupMin,reserve())&&clock-lastGroup>(close<t.urgentCount?t.urgentGap:t.groupGap)){
        group=Math.min(slots,close<t.urgentCount?t.groupMax:lastSide<0?t.groupMin:3);side=-1;
      }
      if(group){
        const next=entry(side)??entry();
        if(next){
          if(side!==next.side){side=next.side;used[side]++;}
          const {spot}=next;
          spawn({...spot,name:sides[side].name,key:"rival-relief-"+ ++serial,skin:skins[serial%skins.length],
            yaw:Math.atan2(at.x-spot.x,at.z-spot.z),hunt:true},-1,sides[side].name,next.ahead);
          if(--group===0){lastGroup=clock;lastSide=side;}
        }else tryAt=clock+.35;
      }
    }
    const ordered=[...live.keys()].sort((a,b)=>gap(a.p.root.position,at)-gap(b.p.root.position,at));
    let slots=t.aim;
    for(const g of ordered){g.aimToken=active&&g.aimToken>dt?g.aimToken-dt:0;if(g.aimToken)slots--;}
    for(const g of ordered){
      if(!active||slots<=0)break;
      if(g.canFire&&!g.aimToken){g.aimToken=t.aimHold;slots--;}
    }
    let raised=false;
    for(const [i,ally] of allies.entries()){
      const {person:p}=ally,here=p.root.position;
      if(s.flags.ridgeEast)p.root.visible=true;
      p.pose=p.health<=0?"ko":"idle";p.gesture=undefined;
      if(!s.flags.ridgeEast||p.health<=0)continue;
      const {entry}=ally;
      if(gap(here,entry)<1.2)ally.inside=true;
      const yaw=ctx.player.heading,lateral=(i-1)*2.8;
      const follow={x:at.x-Math.sin(yaw)*3+Math.cos(yaw)*lateral,z:at.z+Math.cos(yaw)*3+Math.sin(yaw)*lateral};
      const goal=ally.inside?follow:entry;
      if(!ally.inside||active&&gap(here,goal)>5){
        if(clock>=ally.routeAt){
          const path=nav.route(here,(g,a)=>g.nearest(goal,j=>g.part[j]===g.part[a]&&nav.free(p,g.spot(j)),6));
          if(path!==null){
            ally.path=path??[];ally.routeAt=clock+.65+i*.12;
            nav.claim(p,ally.path.at(-1)??here);
          }
        }
        const x=here.x,z=here.z;
        if(nav.advance(here,ally.path,dt,3.35)){
          p.root.rotation.y=Math.atan2(here.x-x,here.z-z);p.pose="jog";continue;
        }
      }
      nav.claim(p,here);
      if(!active)continue;
      const muzzle={x:here.x,y:here.y+1.38,z:here.z};
      const target=ordered.find(g=>g.p.health>0&&gap(here,g.p.root.position)<27&&
        !nav.hidden(muzzle,g.p.root.position));
      if(target){
        const there=target.p.root.position;
        p.root.rotation.y=Math.atan2(there.x-here.x,there.z-here.z);p.pose="aim";p.gesture="rifleAim";
        if(clock>=ally.fireAt){
          ally.fireAt=clock+1.9;
          const impact={x:there.x,y:there.y+1,z:there.z};
          ctx.incoming?.(muzzle,impact);
          target.p.health=Math.max(0,target.p.health-24);
          p.pose="fire";p.gesture="rifleFire";
        }
      }
    }
    for(const g of live.keys()){
      if(g.update(ctx,dt,active,within||!!g.post.hunt,neverBlocked))raised=true;
      if(g.shots)shooting=true;
    }
    if(changed||clock>=snapshotAt){snapshot();snapshotAt=clock+2;}
    if(changed)ctx.save();
    const label="Corujas · "+left()+" left";
    if(!hud.firstChild)hud.append(document.createTextNode(label));
    else if(hud.firstChild.nodeValue!==label)hud.firstChild.nodeValue=label;
    return raised;
  }
  return {state:s,live,update,snapshot,get left(){return left();},get reserve(){return reserve();},get clock(){return clock;},
    get spawned(){return spawned;},get shooting(){return shooting;},
    castHit(p:CastPerson){
      if(![...live.keys()].some(g=>g.p===p))return;
      reap();snapshot();ctx.save();
    },
    drop(){
      if(!left())return false;
      for(const g of live.keys())g.p.health=0;
      restoring.length=0;reap();steps.rivalCorujas=0;steps.rivalPosts=(1<<posts.length)-1;snapshot();ctx.save();return true;
    },
    dispose(){for(const ally of allies){nav.forget(ally.person);ally.dispose();}for(const g of live.keys())g.dispose();for(const {g} of fallen)g.dispose();live.clear();fallen.length=0;hud.remove();}
  };
}
const neverBlocked=()=>false; // Pathing guards use the grid's step test.
