import {assaultTuning,makeGuard,rivalLeft,type GuardPost} from "./coruja-crew";
import {setUiText} from "../client/ui-text";
import {mark} from "./coruja-set";
import type {CrewNav,Spot} from "./crew-nav";
import {CastPerson} from "../client/cast-person";
import {hitRaidBody,raidBodyLife,raidBodyLimit,startRaidBody} from "../client/raid-body";
import {aurelioSkins,raidEntryClear,raidEye,raidFighter,raidOpening,raidPacing,revealRaidCast,wicketSkins} from "./raid-combat";
import {holdCarbine} from "./gang-convoy-kit";
import type {CampaignContext,RivalGuardState} from "./types";

const sides=[
  {name:"Front gate road",marks:[mark(-29.5,35,"Road"),mark(-33,24,"Gatehouse")]},
  {name:"East lane",marks:[mark(40,1,"Lane"),mark(33,7,"East wicket")]},
  {name:"House doors",marks:[mark(10,-9.5,"Annex"),mark(-3,-24,"Pool door")]},
  {name:"Upper terraces",marks:[mark(15,-24,"Upper walk"),mark(-22.75,-9,"Bedroom stair")]},
];
const gangPosts=["ridge-bell","ridge-hut","ridge-cars","ridge-yard","ridge-hall","ridge-safe"];
const waveSize=3;
const skins=["coruja-rider","coruja-young","coruja-big","coruja-lieutenant"];
const gap=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.z-b.z);
type Guard=ReturnType<typeof makeGuard>;
export const gangWicketPositions=[
  {start:mark(37.7,6.45,"East landing"),entry:mark(34.1,6.1,"Inside the east wicket")},
  {start:mark(39.2,5.75,"East landing"),entry:mark(32.3,6.5,"Inside the east wicket")},
  {start:mark(38.8,6.9,"East landing"),entry:mark(33.5,7.8,"Inside the east wicket")},
];

export function rivalAssault(ctx:CampaignContext,nav:CrewNav,posts:GuardPost[]){
  const s=ctx.state,steps=s.steps,live=new Map<Guard,{post:number;side?:string}>();
  const t=assaultTuning(s);
  const gang=s.track==="gang";
  const garrison=gang?gangPosts.map(key=>posts.findIndex(p=>p.key===key)).filter(i=>i>=0):posts.map((_,i)=>i);
  const roster=(gang?wicketSkins:aurelioSkins).slice(0,gang?(s.flags.gangAlly?3:2):3);
  const allies=roster.map((id,i)=>{
    const person=new CastPerson(id,gang?"gang ally":"rival ally",ctx.scene,61+i);
    const {start,entry}=gangWicketPositions[i];
    person.root.position.set(start.x,ctx.ground(start.x,start.z),start.z);
    person.root.rotation.y=-Math.PI/2;
    // These are the crew waiting at the wicket before the player opens it.
    raidFighter(person,"ally");person.raidFallback=true;holdCarbine(person);
    return {person,entry,fireAt:i*.6,recoilUntil:0,path:[] as Spot[],routeAt:0,inside:false,target:undefined as Guard|undefined,sightAt:i*.07};
  });
  const decoys=allies.map(a=>a.person);
  let opening:ReturnType<typeof raidOpening>|undefined;
  let pending:{g:Guard;post:number;before?:RivalGuardState;since:number}|undefined;
  const fallen:{g:Guard;at:number}[]=[];
  const hud=document.createElement("output");
  hud.className="raid-run rival-fight";document.getElementById("hud")!.append(hud);
  let clock=0,fightTime=0,readyAt=0,serial=steps.rivalReliefSerial??0,spawned=false,shooting=false,snapshotAt=0,hudLeft=-1;
  let waveAt=0,waves=0,rounds=0,lastThreat=-Infinity;
  const ordered:Guard[]=[],positions:Spot[]=[];
  if(steps.rivalCorujas===undefined){
    steps.rivalPosts=posts.reduce((mask,p,i)=>steps[p.key]===0?mask|(1<<i):mask,0);
    const oldDown=posts.filter(p=>steps[p.key]===0).length+
      Object.keys(steps).filter(k=>k.startsWith("ridge-relief-")&&steps[k]===0).length;
    steps.rivalCorujas=Math.max(0,rivalLeft(s)-oldDown);
  }else steps.rivalCorujas=rivalLeft(s);
  if(gang&&steps.rivalYardWaves===undefined){
    // Older G9 saves counted a different set of posts. Keep their remaining total.
    steps.rivalPosts=0;steps.rivalYardWaves=0;steps.rivalWavePending=0;
  }
  const left=()=>steps.rivalCorujas,reserve=()=>left()-live.size;
  const restoring=(s.rivalGuards??[]).slice(0,Math.min(t.alive,left()));
  for(const before of restoring){
    if(before.key.startsWith("rival-relief-"))serial=Math.max(serial,Number(before.key.slice("rival-relief-".length))||0);
  }
  function stage(role:GuardPost,post:number,before?:RivalGuardState){
    const g=makeGuard(ctx,role,nav,true);
    if(before)g.p.health=before.health;
    g.p.root.visible=false;g.p.preload=true;g.decoys=decoys;
    pending={g,post,before,since:clock};
  }
  function findEntry(at:ReturnType<typeof raidEye>,includeExposed:boolean){
    const grid=nav.grid;
    const part=grid?.part[grid.nearest(at)];
    let fallback:{spot:Spot;side:number}|undefined,best=-Infinity;
    // Probe at most eight fixed approaches per attempt. Rotate the relief's preferred entry.
    if(grid&&part)for(let offset=0;offset<sides.length;offset++){
      const i=(serial+offset)%sides.length;
      for(const mark of sides[i].marks){
        const cell=grid.nearest(mark,j=>grid.part[j]===part,5);
        if(cell<0)continue;
        const spot=grid.spot(cell),distance=gap(spot,at);
        if(distance<raidPacing.distance||positions.some(body=>gap(body,spot)<1.6))continue;
        if(raidEntryClear(ctx,at,{...spot,y:ctx.ground(spot.x,spot.z)},()=>nav.hidden(at,spot)))return {spot,side:i};
        if(includeExposed&&distance>best){best=distance;fallback={spot,side:i};}
      }
    }
    if(fallback||!includeExposed)return fallback;
    // If Léo is on a disconnected deck, stage at a distant authored post.
    const post=posts.find(p=>!p.height&&gap(p,at)>=raidPacing.distance&&
      positions.every(body=>gap(body,p)>=1.6));
    if(post)return {spot:post,side:serial%sides.length};
  }
  function reveal(at:ReturnType<typeof raidEye>){
    if(!pending)return false;
    const {g,post,before,since}=pending,preferred=before??g.post;
    const height=before?Math.max(0,before.y-ctx.ground(before.x,before.z)):g.post.height??0;
    const garrisonPost=post>=0&&!before;
    const fits=(spot:Spot)=>!positions.some(body=>gap(body,spot)<1.6);
    const staged=clock-since>=2;
    if(!g.p.actor&&!staged&&gap(at,preferred)<46)return false;
    let spot:Spot|undefined,source=post<0&&!before?(serial+1)%sides.length:undefined;
    if(garrisonPost&&gap(at,preferred)>=raidPacing.distance&&fits(preferred)||
      raidEntryClear(ctx,at,{...preferred,y:ctx.ground(preferred.x,preferred.z)+height},()=>nav.hidden(at,preferred))&&fits(preferred)){
      spot=preferred;
    }else{
      const arrival=findEntry(at,staged);
      spot=arrival?.spot;source=arrival?.side;
    }
    if(!spot)return false;
    const moved=spot!==preferred;
    if(moved){g.post.height=0;g.post.hunt=true;}
    g.p.root.position.set(spot.x,ctx.ground(spot.x,spot.z)+(moved?0:height),spot.z);
    g.p.root.rotation.y=moved?Math.atan2(at.x-spot.x,at.z-spot.z):before?.yaw??g.post.yaw;
    revealRaidCast(g.p,at);
    live.set(g,{post,side:source===undefined?undefined:sides[source].name});
    g.recover=()=>findEntry(raidEye(ctx),true)?.spot;
    if(before)restoring.shift();
    pending=undefined;spawned=true;return true;
  }
  function retire(g:Guard){
    const entry=live.get(g);
    if(!entry)return;
    live.delete(g);
    if(entry.post>=0)steps.rivalPosts=(steps.rivalPosts??0)|(1<<entry.post);
    steps.rivalCorujas--;
    nav.forget(g.p);g.p.pose="ko";g.p.gesture=undefined;
    if(gang)startRaidBody(g.p,g.p.root.position.x-ctx.player.x,g.p.root.position.z-ctx.player.z);
    g.p.root.getObjectByName("raid-marker")!.visible=false;
    fallen.push({g,at:clock});
  }
  function snapshot(){
    s.rivalGuards=[...restoring,...[...live.keys()].map(({p,post})=>({
      key:post.key,x:p.root.position.x,y:p.root.position.y,z:p.root.position.z,yaw:p.root.rotation.y,health:p.health,
    }))];
  }
  function reap(){
    const size=live.size;
    for(const g of live.keys())if(g.p.health<=0)retire(g);
    return size!==live.size;
  }
  function update(dt:number,active:boolean,within:boolean){
    clock+=dt;spawned=false;
    let changed=reap();
    const at=raidEye(ctx);
    if(active){
      opening??=raidOpening(gang?"Marimbondos":"Aurélio’s crew",20);
      opening.update(dt);
      fightTime+=dt;
    }
    while(fallen.length&&(fallen.length>(gang?raidBodyLimit:4)||clock-fallen[0].at>(gang?raidBodyLife:8)))fallen.shift()!.g.dispose();
    positions.length=0;
    for(const g of live.keys())positions.push(g.p.root.position);
    if(reserve()>0&&live.size<t.alive&&clock>=readyAt){
      if(!pending&&restoring.length){
        const before=restoring[0],i=posts.findIndex(p=>p.key===before.key);
        const n=Number(before.key.slice("rival-relief-".length))||0;
        stage(posts[i]?{...posts[i]}:{...before,name:"Coruja relief",skin:skins[n%skins.length],hunt:true},i,before);
      }else if(!pending){
        let occupied=steps.rivalPosts??0;
        for(const {post} of live.values())if(post>=0)occupied|=1<<post;
        const post=garrison.find(i=>!(occupied&(1<<i)));
        if(post!==undefined&&(!gang||steps.rivalYardWaves===0)){
          stage({...posts[post]},post);
        }else if(active&&fightTime>=t.grace){
          // Keep a wave in flight across reloads. A living member is saved in rivalGuards.
          const available=t.alive-live.size;
          if(!steps.rivalWavePending&&(!gang||steps.rivalYardWaves<2)&&clock>=waveAt&&available>=Math.min(gang?waveSize:t.groupMin,reserve())){
            steps.rivalWavePending=Math.min(reserve(),available,gang?waveSize:t.groupMax);
            if(gang)steps.rivalYardWaves=steps.rivalYardWaves+1;
            waves++;
          }
          if(steps.rivalWavePending){
            const area=sides[(serial+2)%sides.length],spot=area.marks[serial%area.marks.length];
            stage({...spot,name:area.name,key:"rival-relief-"+ ++serial,skin:skins[serial%skins.length],
              yaw:Math.atan2(at.x-spot.x,at.z-spot.z),hunt:true},-1);
          }
        }
      }
      const relief=pending&&pending.post<0&&!pending.before;
      if(reveal(at)){
        readyAt=clock+raidPacing.arrivalGap;
        if(relief){
          steps.rivalReliefSerial=serial;
          if(--steps.rivalWavePending===0)waveAt=clock+(gang?4:t.groupGap);
        }
        changed=true;
      }else readyAt=clock+.25;
    }
    ordered.length=0;
    for(const g of live.keys())ordered.push(g);
    const contact=active&&fightTime>=t.grace;
    let slots=fightTime<raidPacing.opening?t.openingAim:t.aim;
    for(const g of ordered){
      g.aimToken=contact&&g.canFire&&g.aimToken>dt?g.aimToken-dt:0;
      if(g.aimToken)slots--;
    }
    for(const g of ordered){
      if(!contact||slots<=0)break;
      if(g.canFire&&!g.aimToken){g.aimToken=t.aimHold;slots--;}
    }
    let raised=false;
    for(const [i,ally] of allies.entries()){
      const {person:p}=ally,here=p.root.position;
      p.pose=p.health<=0?"ko":"idle";p.gesture=undefined;
      if(!s.flags.ridgeEast||p.health<=0)continue;
      const {entry}=ally;
      if(gap(here,entry)<1.2)ally.inside=true;
      const yaw=ctx.player.heading,lateral=(i-1)*2.8;
      const follow={x:at.x+Math.sin(yaw)*5+Math.cos(yaw)*lateral,z:at.z-Math.cos(yaw)*5+Math.sin(yaw)*lateral};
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
      if(!contact||!ally.inside)continue;
      const muzzle={x:here.x,y:here.y+1.38,z:here.z};
      if(clock>=ally.sightAt){
        ally.sightAt=clock+.22;
        ally.target=ordered.find(g=>g.p.health>0&&gap(here,g.p.root.position)<30&&
          nav.sees(muzzle,{x:g.p.root.position.x,y:g.p.root.position.y+1.25,z:g.p.root.position.z}));
      }
      const target=ally.target;
      if(target&&live.has(target)&&target.p.health>0){
        const there=target.p.root.position;
        p.root.rotation.y=Math.atan2(there.x-here.x,there.z-here.z);
        p.pose=clock<ally.recoilUntil?"fire":"aim";p.gesture=clock<ally.recoilUntil?"rifleFire":"rifleAim";
        if(clock>=ally.fireAt&&nav.sees(muzzle,{x:there.x,y:there.y+1.25,z:there.z})){
          ally.fireAt=clock+1.9;ally.recoilUntil=clock+.24;
          const impact={x:there.x,y:there.y+1,z:there.z};
          ctx.incoming?.(muzzle,impact);
          if(hitRaidBody(target.p,impact.x-muzzle.x,impact.z-muzzle.z,24)===undefined)target.p.health=Math.max(0,target.p.health-24);
          p.pose="fire";p.gesture="rifleFire";
        }
      }
    }
    for(const g of ordered){
      g.openingAccuracy=fightTime<t.grace+20?.65:1;
      if(g.update(ctx,dt,contact,within||!!g.post.hunt,neverBlocked))raised=true;
      if(g.shots)shooting=true;
      if(g.threatening)lastThreat=clock;
      rounds+=g.shots-g.bankedShots;g.bankedShots=g.shots;
    }
    if(active&&clock-lastThreat>=5)ctx.recoverHealth?.(dt*2);
    changed=reap()||changed;
    if(changed||clock>=snapshotAt){snapshot();snapshotAt=clock+2;}
    if(changed)ctx.save();
    if(hudLeft!==left()){hudLeft=left();setUiText(hud,"Corujas left: "+hudLeft);}
    return raised;
  }
  return {state:s,live,update,snapshot,get fightTime(){return fightTime;},get aimLimit(){return fightTime<raidPacing.opening?t.openingAim:t.aim;},get left(){return left();},get reserve(){return reserve();},get clock(){return clock;},
    get spawned(){return spawned;},get shooting(){return shooting;},get waves(){return gang?steps.rivalYardWaves??0:waves;},get rounds(){return rounds;},
    get positions(){return positions;},
    castHit(p:CastPerson){
      if(!ordered.some(g=>g.p===p))return;
      reap();snapshot();ctx.save();
    },
    drop(){
      if(!left())return false;
      for(const g of live.keys())g.p.health=0;
      pending?.g.dispose();pending=undefined;restoring.length=0;reap();steps.rivalCorujas=0;steps.rivalWavePending=0;steps.rivalPosts=(1<<posts.length)-1;snapshot();ctx.save();return true;
    },
    dispose(){opening?.dispose();pending?.g.dispose();for(const ally of allies){nav.forget(ally.person);ally.person.dispose();}for(const g of live.keys())g.dispose();for(const {g} of fallen)g.dispose();live.clear();fallen.length=0;hud.remove();}
  };
}
const neverBlocked=()=>false; // Pathing guards use the grid's step test.
