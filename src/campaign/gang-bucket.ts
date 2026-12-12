// G4 · "O balde" (docs/GANG-ROUTE.md §6 G4): the undercover cop at Neblina's table. At 15:00, or at once by holding F
// at the Casa's back gate, the set-up plays (screenplay 5.04). Then the live window: Léo sits at the plastic table on
// the pool laje, feet locked, his pistol in hand, Stand (F) on screen the whole time. Fabinho walks round behind
// Neblina's chair, puts his hand under his shirt (the draw starts, +0), has the gun out 1.6 s later and fires at 2.4 s.
//   Kill first: Léo hits Fabinho between the hand and the shot. Early shot: before the hand. Both make Tiziu the ally.
//   Take the bullet: F after the draw. Léo is hit in the shoulder (bandaged for the rest of the route), Tiziu kills
//   Fabinho, Tiziu is the ally.
//   Miss: nothing. Neblina is hit in the arm (a sling to the end), Tiziu kills Fabinho, no ally.
//   Wrong man: Léo hits anyone else. Tiziu puts him down and the window starts again.
// Every branch plays the table after (5.05) and the close (5.06): Ferraz on Fabinho's phone, Sorriso the rat, the
// beach. Neblina then goes out the back way, down the beco. G5 (the boat) comes next.
// Steps (state.steps.gang): 5 stay close · 6 the set-up scene · 7 the live window · 8 the table after · 9 done.
// state.steps.gangBucket: 1 kill, 2 early, 3 bullet, 4 miss.
import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import {bowedFor,bucketHandoff,bucketMarks as M,bucketOnTable,clippersProp,fabinhoFalls,haircut,hands,holdInHand,seatOnChair,toward,type Hands} from "../story/stage/bucket";
import {casaRoofY} from "./gang-compound";
import {dressFabinho,dressWound,noWings,wounds} from "./gang-wounds";
import {backRoute,casaFrame,casaGate,frameMark,gangActive} from "./gang-places";
import {logDecision} from "./save";
import type {CampaignContext,MissionAction} from "./types";

export const G4={wait:5,scene:6,window:7,branch:8,done:9} as const;
/** 15:00 Day 1, in game minutes from 06:12. */
export const BUCKET_AT=528;
/** Fabinho's windup from the hand going under his shirt: the gun is out at `draw`, he fires at `fire` (seconds). */
export const WINDUP={draw:1.6,fire:2.4};
export type Outcome="kill"|"early"|"bullet"|"miss";
const outcomes:Outcome[]=["kill","early","bullet","miss"];
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const n=(c:CampaignContext)=>c.state.steps.gang??0;
type Mark=[number,number,number];
const spot=([x,y,z]:Mark)=>({...frameMark(casaFrame,x,z,""),y:casaRoofY()+y});
/** Léo's chair at the table's west end, facing Neblina across it. Controller yaw: forward is (sin, −cos). */
const seat={...spot(M.leo),yaw:Math.PI/2,name:"Casa do Neblina · the pool laje"};
/** Fabinho's way from where the set-up leaves him, round the tanks and the east edge, to behind Neblina's chair. */
const fabinhoPath:Mark[]=[[1.9,0,-1.2],[4.6,0,-.35],M.behind];
/** Where Biel stands once the phones are in the bucket. */
const bielMark:Mark=M.bielUp;
/** Where Léo throws himself when he takes the bullet: between Fabinho and Neblina, low. */
const lunge=spot([3.75,0,1.95]);

type Cast={neblina:CastPerson;thais:CastPerson;tiziu:CastPerson;bruna:CastPerson;biel:CastPerson;fabinho:CastPerson};
type Who="fabinho"|"tiziu"|"biel"|"neblina";
type Window={cast:Cast;gun:T.Object3D;tiziuGun:T.Object3D;bielGun:T.Object3D;props:T.Mesh[];t:number;ready:number;started:boolean;
  walk:number;hand:number;outcome?:Outcome|"wrong";at:number;sat:number;queue:{at:number;run:()=>void}[];leg:number;along:number;
  hands:Record<Who,Hands>;tiziuUp:boolean};

export function createGangBucket(play:(c:CampaignContext,from:string,through:string,done:()=>void,flags?:Record<string,string>)=>void){
  let table:Window|undefined,busy=false,settle=0,leaving:{p:CastPerson;s:number}|undefined;
  const say=(c:CampaignContext,id:string)=>c.sayLine?.(id)??0;

  // --- the set-up, then the window ---------------------------------------------------------------------------------
  function begin(c:CampaignContext){
    delete c.state.flags.gangRoam;
    c.autosave?.("The bucket");c.state.steps.gang=G4.scene;c.state.minutes=Math.max(c.state.minutes,BUCKET_AT);c.save();
    busy=true;
    play(c,"5.04","5.04",()=>{busy=false;c.state.steps.gang=G4.window;c.save();open(c);});
  }
  function figure(c:CampaignContext,id:string,m:Mark,yaw:number,seed:number){
    // "coruja" so a round at the table costs no heat; no carbine left on the laje when one goes down.
    const p=new CastPerson(id,"coruja",c.scene,seed),at=spot(m);
    p.root.position.set(at.x,at.y,at.z);p.root.rotation.y=yaw;p.sceneCast=true;p.noDrop=true;return p;
  }
  function open(c:CampaignContext){
    close();
    const cast:Cast={
      neblina:figure(c,"davi-19",M.neblina,-Math.PI/2,401),thais:figure(c,"carol",M.thais,0,402),tiziu:figure(c,"serginho",M.tiziu,Math.PI,403),
      bruna:figure(c,"passista-gold",M.bruna,-Math.PI/2,404),biel:figure(c,"gilvan-30",bielMark,toward(bielMark,M.neblina),405),
      fabinho:figure(c,"local-flanelinha",fabinhoPath[0],toward(fabinhoPath[0],fabinhoPath[1]),406),
    };
    const cutting=()=>!table?.outcome;
    seatOnChair(cast.neblina,bowedFor(cast.neblina,cutting));
    seatOnChair(cast.thais);
    seatOnChair(cast.tiziu);
    for(const p of [cast.bruna,cast.biel,cast.fabinho])p.gesture="idle";
    noWings(cast.bruna);haircut(cast.bruna,cast.neblina,cutting);
    dressWound(cast.neblina,"sling",()=>wounds.sling);
    dressFabinho(cast.fabinho);
    // Léo's rounds wound him but never throw him: he goes down when the window says so (fabinhoDown).
    cast.fabinho.health=1000;
    const clippers=clippersProp();holdInHand(cast.bruna,clippers);
    const pistol=()=>{const g=createWeaponArt("sidearm");g.visible=false;c.scene.add(g);return g;};
    const gun=pistol(),tiziuGun=pistol(),bielGun=pistol();
    const handsOf:Record<Who,Hands>={fabinho:{},tiziu:{},biel:{},neblina:{}};
    hands(cast.fabinho,handsOf.fabinho,gun);hands(cast.tiziu,handsOf.tiziu,tiziuGun);hands(cast.biel,handsOf.biel,bielGun);hands(cast.neblina,handsOf.neblina);
    // The bucket of phones and the can on the table, as the set-up left them.
    const bucket=new T.Mesh(new T.CylinderGeometry(.16,.13,.26,16,1,true),new T.MeshStandardMaterial({color:0x2a6fb4,roughness:.6,side:T.DoubleSide}));
    const b=spot(bucketOnTable);bucket.position.set(b.x,b.y,b.z);c.scene.add(bucket);
    const can=new T.Mesh(new T.CylinderGeometry(.033,.033,.12,12),new T.MeshStandardMaterial({color:0xc81e2a,roughness:.35,metalness:.5}));
    const k=spot([2.15,.8,1.1]);can.position.set(k.x,k.y,k.z);c.scene.add(can);
    // Fabinho walks off at his own pace and waits a beat behind the chair, so the moment cannot be learned by count.
    const walk=3.4+Math.random()*1.3,wait=.5+Math.random()*1.6;
    table={cast,gun,tiziuGun,bielGun,props:[clippers,bucket,can],t:0,ready:0,started:false,walk,hand:1.2+walk+wait,at:0,sat:-9,queue:[],leg:0,along:0,
      hands:handsOf,tiziuUp:false};
    if(!c.armory?.owns("sidearm"))c.arm?.();
    if(!c.armory?.firearm)c.armory?.grant("sidearm");
    c.travel({x:seat.x,z:seat.z,name:seat.name},seat.yaw,c.state.bikePlace);
    c.seat?.({x:seat.x,y:casaRoofY(),z:seat.z,yaw:seat.yaw});
    c.clearHeat?.();
  }
  function close(){
    if(!table)return;
    for(const p of Object.values(table.cast))p.dispose();
    for(const gun of [table.gun,table.tiziuGun,table.bielGun])gun.removeFromParent();
    for(const prop of table.props){
      prop.removeFromParent();
      prop.traverse(node=>{
        const mesh=node as T.Mesh;
        if(!mesh.isMesh)return;
        mesh.geometry.dispose();
        for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])material.dispose();
      });
    }
    table=undefined;
  }
  /** Where a round leaves: the drawn pistol's muzzle end, or chest high in front of the figure. */
  const muzzle=(p:CastPerson,gun?:T.Object3D)=>{
    if(gun?.visible){const m=new T.Vector3(0,.03,-.2).applyQuaternion(gun.quaternion).add(gun.position);return {x:m.x,y:m.y,z:m.z};}
    const r=p.root.position,y=p.root.rotation.y;return {x:r.x+Math.sin(y)*.45,y:r.y+1.38,z:r.z+Math.cos(y)*.45};
  };
  const at3=(p:{x:number;y:number;z:number})=>new T.Vector3(p.x,p.y,p.z);
  const chest=(p:CastPerson,h=1.25)=>({x:p.root.position.x,y:p.root.position.y+h,z:p.root.position.z});
  const eye=()=>({x:seat.x,y:casaRoofY()+1.18,z:seat.z});
  function face(p:CastPerson,to:{x:number;z:number}){p.root.rotation.y=Math.atan2(to.x-p.root.position.x,to.z-p.root.position.z);}
  /** Tiziu out of his chair with his gun up in both hands on `target`. */
  function tiziuUp(w:Window,target:{x:number;y:number;z:number}){
    const t=w.cast.tiziu,at=spot([2.65,0,2.75]);
    if(!w.tiziuUp){w.tiziuUp=true;t.root.position.set(at.x,at.y,at.z);t.pose="idle";t.gesture="idle";}
    w.tiziuGun.visible=true;face(t,target);Object.assign(w.hands.tiziu,{mode:"aim",target:at3(target)});
  }
  /** Fabinho goes down where he stands, laid out on the open floor to the north: a wound, no blast and no ragdoll. */
  function fabinhoDown(c:CampaignContext,w:Window){
    const f=w.cast.fabinho;
    if(f.health>0){
      const at=chest(f),d={x:Math.sin(f.root.rotation.y),y:0,z:Math.cos(f.root.rotation.y)};
      c.blastPerson?.(f,at,{x:-d.x,y:0,z:-d.z},30);f.fallToward=fabinhoFalls;f.health=0;
    }
    w.gun.visible=false;f.gesture=undefined;w.hands.fabinho.mode=undefined;
  }
  /** Tiziu fires on Fabinho a beat after `delay`. */
  function tiziuKills(c:CampaignContext,w:Window,delay:number){
    w.queue.push({at:w.t+delay,run(){tiziuUp(w,chest(w.cast.fabinho));c.incoming?.(muzzle(w.cast.tiziu,w.tiziuGun),chest(w.cast.fabinho));fabinhoDown(c,w);}});
  }
  function resolve(c:CampaignContext,w:Window,outcome:Outcome|"wrong",by="Tiziu"){
    if(w.outcome)return;
    w.outcome=outcome;w.at=w.t;
    if(outcome==="wrong"){
      w.queue.push({at:w.t+1.1,run(){
        c.clip?.("",`${by} put Léo down before he could fire again. Again, from the bucket.`);
        // Again from the bucket as it was: Léo's health and magazine full, last attempt's blood gone.
        c.cue?.(done=>{
          if(table===w&&gangActive(c.state)){
            c.recoverAtClinic?.();c.clearWounds?.();c.armory?.grant("sidearm",0);c.state.steps.gang=G4.window;c.save();open(c);
          }
          done();
        });
      }});
      logDecision(c.state,"gang:bucket","Wrong man: shot at the table, Tiziu put him down");
      return;
    }
    const f=c.state.flags,code=outcomes.indexOf(outcome)+1;
    c.state.steps.gangBucket=code;
    if(outcome!=="miss")f.gangAlly=true;else delete f.gangAlly;
    if(outcome==="bullet")f.gangShoulder=true;
    if(outcome==="miss")f.gangSling=true;
    logDecision(c.state,"gang:bucket",{kill:"Shot Fabinho as he drew: Tiziu is the ally",early:"Shot Fabinho before he drew: Tiziu is the ally",
      bullet:"Took Fabinho's bullet for Neblina: Tiziu is the ally",miss:"Froze; Fabinho hit Neblina in the arm: no ally"}[outcome]);
    c.save();
    w.queue.push({at:w.t+(outcome==="bullet"?2.4:2),run(){branch(c,outcome);}});
  }
  function branch(c:CampaignContext,outcome:Outcome){
    c.seat?.();c.clearHeat?.();
    c.state.steps.gang=G4.branch;c.save();
    bucketHandoff.onEnter=close;
    busy=true;
    play(c,"5.05","5.06",()=>{busy=false;close();done(c);},{gangOutcome:outcome});
  }
  function done(c:CampaignContext){
    c.state.steps.gang=G4.done;c.clearHeat?.();
    (c.state.notes??={})["Neblina"]="Sorriso sold Neblina to Ferraz and brought Fabinho in. He has asked Bruna to the beach at Posto 5. Two cops watch the road, so it's the boat.";
    if(c.state.flags.gangAlly)c.arm?.();
    // The story put the gun away; Léo walks off the laje with it in hand ("Keep his").
    if(c.armory?.owns("sidearm"))c.armory.draw?.("sidearm");
    // Out of the Casa's back gate onto the beco, where Neblina goes down the back route.
    const next=backRoute[backRoute.length-2];
    c.travel({...casaGate},Math.atan2(next[0]-casaGate.x,-(next[1]-casaGate.z)),c.state.bikePlace);
    c.save();
    leave(c);
  }
  /** Neblina out of the back gate and down the back route, with the sling if he wears one. */
  function leave(c:CampaignContext){
    leaving?.p.dispose();
    const [x,z]=backRoute[backRoute.length-1],p=new CastPerson("davi-19","campaign",c.scene,407);
    p.root.position.set(x,c.ground(x,z),z);p.forced=true;p.pose="walk";
    dressWound(p,"sling",()=>wounds.sling);
    leaving={p,s:0};
  }
  const route=[...backRoute].reverse();
  const routeLength=route.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-route[i][0],p[1]-route[i][1]),0);
  function leavingUpdate(c:CampaignContext,dt:number){
    const l=leaving!;l.s+=dt*1.45;
    if(l.s>=routeLength||gap(c.player,l.p.root.position)>160){l.p.dispose();leaving=undefined;return;}
    let s=l.s,i=1;
    for(;i<route.length;i++){const d=Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]);if(s<=d)break;s-=d;}
    const a=route[i-1],b=route[i],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,x=a[0]+(b[0]-a[0])*s/d,z=a[1]+(b[1]-a[1])*s/d;
    l.p.root.position.set(x,c.ground(x,z),z);l.p.root.rotation.y=Math.atan2(b[0]-a[0],b[1]-a[1]);
  }

  // --- the live window ---------------------------------------------------------------------------------------------
  function windowUpdate(c:CampaignContext,dt:number){
    const w=table!;
    // The clock starts once the table's figures stand in the frame (or after six seconds, whatever has loaded).
    if(!w.started){w.ready+=dt;if(Object.values(w.cast).every(p=>p.actor)||w.ready>6)w.started=true;else return;}
    w.t+=dt;
    for(const q of w.queue.splice(0))if(q.at<=w.t)q.run();else w.queue.push(q);
    const f=w.cast.fabinho,neblina=w.cast.neblina;
    if(!w.outcome&&f.health>0){
      if(w.t>=1.2&&w.t<1.2+w.walk){
        // Round the tanks and the east edge, to behind Neblina's chair.
        const total=fabinhoPath.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-fabinhoPath[i][0],p[2]-fabinhoPath[i][2]),0);
        let s=(w.t-1.2)/w.walk*total,i=1;
        for(;i<fabinhoPath.length;i++){const d=Math.hypot(fabinhoPath[i][0]-fabinhoPath[i-1][0],fabinhoPath[i][2]-fabinhoPath[i-1][2]);if(s<=d)break;s-=d;}
        i=Math.min(i,fabinhoPath.length-1);
        const a=spot(fabinhoPath[i-1]),b=spot(fabinhoPath[i]),d=Math.hypot(b.x-a.x,b.z-a.z)||1,k=Math.min(1,s/d);
        f.root.position.set(a.x+(b.x-a.x)*k,a.y,a.z+(b.z-a.z)*k);f.root.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
        f.pose="walk";f.gesture=undefined;f.speed=total/w.walk/1.4;
      }else if(w.t>=1.2+w.walk){
        const b=spot(M.behind);f.root.position.set(b.x,b.y,b.z);face(f,neblina.root.position);f.pose="idle";
        const into=w.t-w.hand,hand=w.hands.fabinho;
        f.gesture="idle";
        // The draw: the hand under the shirt at the waistband (+0), the pistol up in both hands on Neblina (+1.6 s),
        // the shot (+2.4 s).
        if(into<0)hand.mode=undefined;
        else if(into<WINDUP.draw){hand.mode="waist";w.gun.visible=false;}
        else{hand.mode="aim";hand.target=at3(chest(neblina,1.05));w.gun.visible=true;}
        if(into>=WINDUP.fire){
          // He fires on Neblina: the arm. Tiziu kills him.
          c.incoming?.(muzzle(f,w.gun),chest(neblina,1.05));
          neblina.flinch=.7;neblina.react={clip:"hit2",key:Math.floor(w.t*100)};w.hands.neblina.mode="clutch";
          resolve(c,w,"miss");tiziuKills(c,w,.45);
        }
      }
    }
    if((w.outcome==="kill"||w.outcome==="early")&&f.health>0)fabinhoDown(c,w);
    // Gunfire on the laje brings no police: the boca's lookouts are below and nobody up here calls anyone.
    if((c.stars?.()??0)>0)c.clearHeat?.();
  }
  /** Stand (F): before the draw (his hand under the shirt at +0) Neblina says sit; after it, Léo throws himself into
   *  the line of fire. */
  function stand(c:CampaignContext){
    const w=table;if(!w||!w.started||w.outcome)return;
    const into=w.t-w.hand;
    if(into<0||w.t<1.2+w.walk){
      if(w.t-w.sat>4){w.sat=w.t;say(c,"5.92.01");}
      return;
    }
    if(into>=WINDUP.fire)return;
    // Into the line: Fabinho's round takes Léo in the shoulder.
    const f=w.cast.fabinho;
    c.seat?.({x:lunge.x,y:casaRoofY()-.4,z:lunge.z,yaw:Math.atan2(f.root.position.x-lunge.x,-(f.root.position.z-lunge.z))});
    const hit={x:lunge.x,y:casaRoofY()+.8,z:lunge.z};
    Object.assign(w.hands.fabinho,{mode:"aim",target:at3(hit)});w.gun.visible=true;
    c.incoming?.(muzzle(f,w.gun),hit);
    c.struck?.();c.hurt?.(Math.min(35,(c.health?.()??100)-1));
    resolve(c,w,"bullet");tiziuKills(c,w,.4);
  }
  return {
    objective(c:CampaignContext):MissionAction|undefined{
      switch(n(c)){
        case G4.wait:{
          const late=!c.state.flags.gangRoam&&c.state.minutes>=BUCKET_AT;
          return {at:casaGate,label:late?"15:00 · Neblina's table on the pool laje":"Stay close · Neblina's table at 15:00 · hold F at the back gate to go up now",radius:4,holdSeconds:late?undefined:1.2,use(c){
            if(!gangActive(c.state)||n(c)!==G4.wait||gap(c.player,casaGate)>4)return;
            if(c.player.mode!=="foot"){c.notice("Get out and walk.");return;}
            begin(c);
          }};
        }
        case G4.scene:case G4.branch:return {at:casaGate,label:"Neblina's table",radius:30,use(){}};
        case G4.window:return {at:{x:seat.x,z:seat.z,name:seat.name},label:"Stand",radius:4,use:stand};
      }
    },
    update(c:CampaignContext,dt:number){
      settle+=dt;
      const step=n(c);
      if(leaving)leavingUpdate(c,dt);
      if(busy||step<G4.wait||step>G4.done)return;
      if(step===G4.wait){
        // At 15:00 the crew sits down: Léo goes up if he is on the hill by the Casa.
        if(!c.state.flags.gangRoam&&c.state.minutes>=BUCKET_AT&&c.player.mode==="foot"&&gap(c.player,casaGate)<60&&!c.scenePending)begin(c);
        return;
      }
      if(step!==G4.window&&table)close();
      // A reload mid-scene, or mid-window, plays it again from the bucket; one after the window plays the table after.
      if(settle<1.5||c.scenePending)return;
      if(step===G4.scene){c.travel({...casaGate},casaGate.arrivalHeading,c.state.bikePlace);begin(c);return;}
      // The outcome is saved two seconds before the next scene. A switch or reload in that gap keeps it.
      if(step===G4.window&&table){windowUpdate(c,dt);return;}
      if(step===G4.window&&!c.state.steps.gangBucket){open(c);return;}
      if(step===G4.branch||step===G4.window){const o=outcomes[(c.state.steps.gangBucket??1)-1]??"kill";c.travel({...casaGate},casaGate.arrivalHeading,c.state.bikePlace);branch(c,o);}
    },
    castHit(c:CampaignContext,person:CastPerson){
      const w=table;if(!w||!w.started||w.outcome||n(c)!==G4.window)return;
      const cast=Object.values(w.cast);
      if(!cast.includes(person))return;
      if(person===w.cast.fabinho){
        const into=w.t-w.hand,early=w.t<1.2+w.walk||into<0;
        fabinhoDown(c,w);
        tiziuUp(w,person.root.position);
        resolve(c,w,early?"early":"kill");
        return;
      }
      // The wrong man: Tiziu (or Biel, if it was Tiziu) puts Léo down.
      const biel=person===w.cast.tiziu,by=biel?w.cast.biel:w.cast.tiziu;
      if(!biel)tiziuUp(w,eye());
      else{face(by,{x:seat.x,z:seat.z});Object.assign(w.hands.biel,{mode:"aim",target:at3(eye())});w.bielGun.visible=true;}
      c.incoming?.(muzzle(by,biel?w.bielGun:w.tiziuGun),eye());c.struck?.();c.hurt?.(Math.max(0,(c.health?.()??100)-1));
      resolve(c,w,"wrong",biel?"Biel":"Tiziu");
    },
    fired(c:CampaignContext){
      const w=table;if(!w||!w.started||w.outcome||n(c)!==G4.window)return;
      // A round goes off at the table: Fabinho is blown and goes for his gun now, or as soon as he is behind the chair.
      if(w.t<w.hand)w.hand=Math.max(w.t,1.2+w.walk);
    },
    assist(c:CampaignContext){if(n(c)!==G4.window||!table)return false;stand(c);return true;},
    inspect:()=>({bucket:table?{t:+table.t.toFixed(2),started:table.started,hand:+table.hand.toFixed(2),outcome:table.outcome,
      seat:{x:seat.x,y:casaRoofY(),z:seat.z},walk:+(1.2+table.walk).toFixed(2),sat:+table.sat.toFixed(2),
      cast:Object.fromEntries(Object.entries(table.cast).map(([k,p])=>[k,{x:+p.root.position.x.toFixed(2),y:+p.root.position.y.toFixed(2),z:+p.root.position.z.toFixed(2),pose:p.pose,gesture:p.gesture,hands:table!.hands[k as Who]?.mode,health:Math.round(p.health),loaded:!!p.actor}])),gun:table.gun.visible}:undefined,
      leaving:leaving?{x:leaving.p.root.position.x,z:leaving.p.root.position.z,s:+leaving.s.toFixed(1)}:undefined}),
    dispose(c?:CampaignContext){
      if(table&&c){
        c.seat?.();
        // The enclosed roof has no walkable way out. Leave by the same gate as the scene.
        if(gangActive(c.state))c.travel(casaGate,casaGate.arrivalHeading,c.state.bikePlace);
      }
      if(bucketHandoff.onEnter===close)bucketHandoff.onEnter=undefined;
      close();leaving?.p.dispose();leaving=undefined;busy=false;settle=0;
    },
  };
}
