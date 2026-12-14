// G6 · "Batismo" (docs/GANG-ROUTE.md §6): the paredão at golden hour on the party laje (screenplay 5.20), the MC at
// the boca (5.21), the baile on the quadra as free play (walk it, buy a skewer, hold F at Neide's kiosk to skip to the
// end), then the batismo at dawn: twenty seconds of fists against Biel, two soldiers and Tiziu, the count, the gun
// butt, Kauã's phone clip, two lines over black and the hospital at Leme by the knockout rule.
// Steps (state.steps.gang): 15 the paredão is going up · 16 its scene is playing · 17 the baile · 18 the batismo ·
// 19 knocked out · 20 awake at Hospital do Leme (G7 takes over). 6–14 are kept for G4 and G5.
import {courtAudio} from "../client/court-audio";
import {CastPerson} from "../client/cast-person";
import type {VenueBatches} from "../world/venue-kit";
import {swingKinds} from "../drive/street";
import {buildBaile,type Baile} from "./gang-baile-set";
import {disposeSet} from "./gang-compound";
import {frameHeading,frameMark,gangActive,neideKiosk,neideSkewers,partyEdge,quadraCentre,quadraFrame} from "./gang-places";
import {clinicExit,clinicSign} from "./gang-clinic";
import {logDecision} from "./save";
import type {CampaignContext,MissionAction,Place} from "./types";

export const G6={golden:15,scene:16,baile:17,batismo:18,out:19,hospital:20} as const;
/** Game minutes from 06:12 Day 1 (types.ts). */
export const CLOCK={golden:658,night:948,dawn:1428,day2At14:1908,deadline:2388};
/** The knockout rule (GANG-ROUTE §6 clock): the later of the batismo + 6 h and Day 2 14:00, an hour more with no
 *  ally, and never later than an hour before the 22:00 deadline. */
export const wakeMinutes=(batismo:number,ally:boolean)=>Math.min(CLOCK.deadline-60,Math.max(batismo+360,CLOCK.day2At14)+(ally?0:60));
export const COUNT=20;
const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const n=(c:CampaignContext)=>c.state.steps.gang??0;
const insideGate=frameMark(quadraFrame,4,-5.5,"Quadra · the baile");

type Fighter={p:CastPerson;slot:number;from:number;next:number;hitAt:number;end:number;struck:boolean};
type Fight={audio:ReturnType<typeof courtAudio>;t:number;phase:"intro"|"count"|"turn"|"out";count:number;fighters:Fighter[];extra:CastPerson[];said:Set<string>;queue:{at:number;run:()=>void}[];swing:number;restarts:number};

export function createGangBaile(play:(c:CampaignContext,from:string,through:string,done:()=>void)=>void,batches:VenueBatches,partyReady:()=>boolean){
  let set:Baile|undefined,fight:Fight|undefined,hud:HTMLElement|undefined,cover:HTMLElement|undefined;
  const said=new Set<string>();let drawnAt=-99;
  let sign:ReturnType<typeof clinicSign>|undefined;
  let cancelWake:(()=>void)|undefined;
  function line(c:CampaignContext,id:string){return c.sayLine?.(id)??0;}
  function dressing(c:CampaignContext,canBuild:boolean){
    const before=set;
    const step=n(c),mode=c.state.flags.gangBaile?(step===G6.baile?"night":step===G6.batismo||step===G6.out?"dawn":undefined):undefined;
    const near=c.state.track==="gang"&&gap(c.player,quadraCentre)<(set?155:130);
    if(set&&(set.mode!==mode||!near)){if(!fight||!near){disposeSet(set);set=undefined;}}
    if(!set&&mode&&near&&canBuild){set=buildBaile(c,mode,batches);c.scene.add(set.group);}
    if(set!==before)batches.update(c.player.x,c.player.z);
  }
  function showHud(text?:string){
    if(!text){hud?.remove();hud=undefined;return;}
    if(!hud){
      hud=document.body.appendChild(Object.assign(document.createElement("div"),{id:"batismo-count"}));
      hud.style.cssText="position:fixed;top:104px;left:50%;transform:translateX(-50%);font:700 22px ui-monospace,monospace;color:#fff;text-shadow:0 2px 4px #000;letter-spacing:.06em;pointer-events:none;z-index:6";
    }
    if(hud.textContent!==text)hud.textContent=text;
  }
  function black(on:boolean){
    if(!on){cover?.remove();cover=undefined;return;}
    const host=document.getElementById("hud")??document.body;
    cover??=Object.assign(document.createElement("div"),{id:"batismo-black"});
    host.append(cover);
  }

  // --- the golden hour and the MC (stories), then the night ---------------------------------------------------------
  function goldenHour(c:CampaignContext){
    c.state.steps.gang=G6.scene;c.state.minutes=Math.max(c.state.minutes,CLOCK.golden);c.save();
    if(!partyReady())return;
    play(c,"5.20","5.21",()=>{
      c.state.minutes=Math.max(c.state.minutes,CLOCK.night);
      c.state.flags.gangBaile=true;c.state.steps.gang=G6.baile;
      (c.state.notes??={})["Neblina"]="The baile on the quadra tonight. Walk it, or hold F at Neide's kiosk to skip to the end of the night.";
      logDecision(c.state,"gang:baile","The paredão went up at sundown; the baile is on");
      c.travel({...insideGate},frameHeading(quadraFrame),c.state.bikePlace);c.save();
    });
  }
  function toDawn(c:CampaignContext,skipped:boolean){
    c.state.steps.gang=G6.batismo;c.state.minutes=Math.max(c.state.minutes,CLOCK.dawn);
    logDecision(c.state,"gang:batismo",skipped?"Skipped the baile at Neide's kiosk":"Stayed to the end of the baile");
    c.save();
    if(skipped)c.clip?.("","06:00 · the end of the night");
  }

  // --- the batismo ------------------------------------------------------------------------------------------------
  function startFight(c:CampaignContext){
    if(!set||set.mode!=="dawn")return;
    c.armory?.equip?.(0);
    const centre=quadraCentre,biel=set.named.biel,tiziu=set.named.tiziu;
    // Léo in the middle of the court, facing Biel; the two soldiers come off the walls.
    c.travel({...centre,name:"Quadra · the batismo"},Math.atan2(biel.root.position.x-centre.x,-(biel.root.position.z-centre.z)),c.state.bikePlace);
    const extra=(["protester-masked","local-flanelinha"] as const).map((id,i)=>{
      const at=frameMark(quadraFrame,i?4:-6,i?3.5:-4.5,""),p=new CastPerson(id,"campaign",c.scene,931+i);
      p.root.position.set(at.x,c.ground(at.x,at.z),at.z);p.pose="fight";p.forced=true;return p;
    });
    const fighters=[biel,...extra,tiziu].map((p,i)=>({p,slot:i,from:i===3?6:0,next:1+i*.7,hitAt:0,end:0,struck:true}));
    for(const {p} of fighters)p.sceneCast=true;
    fight={audio:courtAudio(c.player),t:0,phase:"intro",count:0,fighters,extra,said:new Set(),queue:[],swing:0,restarts:0};
    const f=fight;
    const chain=(ids:string[],then:()=>void,at=f.t+.4)=>{
      if(!ids.length){f.queue.push({at,run:then});return;}
      f.queue.push({at,run(){const s=line(c,ids[0]);chain(ids.slice(1),then,f.t+s+.3);}});
    };
    chain(["5.22.01","5.22.02","5.22.03"],()=>{f.phase="count";f.count=0;});
  }
  function hit(c:CampaignContext){
    const health=c.health?.()??100,amount=Math.min(6+Math.random()*3,health-1);
    if(amount>0)c.hurt?.(amount);
    c.struck?.();
  }
  function fightUpdate(c:CampaignContext,dt:number){
    const f=fight!;f.t+=dt;
    for(const q of f.queue.splice(0))if(q.at<=f.t)q.run();else f.queue.push(q);
    const me={x:c.player.x,z:c.player.z};
    if(f.phase!=="out")f.audio?.update(f.phase==="count");
    if(f.phase==="count"){
      f.count+=dt;
      showHud(`BATISMO  0:${String(Math.min(COUNT,Math.floor(f.count))).padStart(2,"0")} / 0:${COUNT}`);
      if(f.count>=4&&!f.said.has("04")){f.said.add("04");line(c,"5.22.04");}
      if(f.count>=9&&c.state.flags.gangShoulder&&!f.said.has("05")){f.said.add("05");line(c,"5.22.05");}
      // A gun out on the court: Biel takes it back and the count starts again.
      if(c.armory?.firearm){c.armory.equip?.(0);line(c,"5.22.06");f.count=0;f.restarts++;}
      if(f.count>=COUNT){
        f.phase="turn";showHud();
        const lines=["5.22.07","5.22.08"];
        let at=f.t+.3;
        for(const id of lines){const when=at;f.queue.push({at:when,run(){line(c,id);}});at+=2.6;}
        f.queue.push({at,run(){gunButt(c);}});
      }
    }
    // The four come at him from four sides; at most two swing at once.
    let swinging=0;
    for(const fi of f.fighters)if(fi.p.pose==="punch")swinging++;
    for(const fi of f.fighters){
      const p=fi.p,pos=p.root.position;
      p.health=Math.max(p.health,60);p.forced=true;
      if(f.phase!=="count"||f.count<fi.from){
        if(f.phase==="turn"&&p.pose!=="idle"){p.pose="idle";}
        p.root.rotation.y=Math.atan2(me.x-pos.x,me.z-pos.z);
        continue;
      }
      const a=fi.slot*Math.PI/2+.4+f.t*.15,want={x:me.x+Math.sin(a)*1.2,z:me.z+Math.cos(a)*1.2};
      const dx=want.x-pos.x,dz=want.z-pos.z,d=Math.hypot(dx,dz),toMe=gap(me,pos);
      if(d>.3&&p.pose!=="punch"){const step=Math.min(d,(d>3?3.6:2)*dt);pos.x+=dx/d*step;pos.z+=dz/d*step;pos.y=c.ground(pos.x,pos.z);p.pose=d>3?"jog":toMe<1.8?"fight":"walk";}
      else if(p.pose!=="punch")p.pose="fight";
      p.root.rotation.y=Math.atan2(me.x-pos.x,me.z-pos.z);
      if(p.pose==="punch"){
        if(!fi.struck&&f.t>=fi.hitAt){fi.struck=true;if(toMe<1.7){f.audio?.hit(pos);hit(c);}}
        if(f.t>=fi.end)p.pose="fight";
      }else if(toMe<1.8&&f.t>=fi.next&&swinging<2){
        const k=Math.floor(Math.random()*swingKinds.length),kind=swingKinds[k];
        p.swing={clip:kind.clip,key:++f.swing};p.pose="punch";swinging++;
        f.audio?.swing(pos,kind.hits[0]);
        fi.hitAt=f.t+kind.hits[0];fi.end=f.t+kind.end;fi.struck=false;fi.next=f.t+kind.end+.5+Math.random()*1.3;
      }
    }
  }
  function gunButt(c:CampaignContext){
    const f=fight;if(!f||f.phase==="out")return;
    f.phase="out";f.audio?.out();c.struck?.();c.hurt?.(Math.max(0,(c.health?.()??100)-1));
    c.state.steps.gang=G6.out;c.save();
    black(true);
    c.clip?.("gang-batismo.mp4","Kauã's phone: the last floodlight against a grey dawn, Bruna shouting from the wall, Neblina's watch going in and out of focus.");
    c.cue?.(done=>{
      const current=()=>fight===f&&gangActive(c.state)&&n(c)===G6.out;
      if(!current()){done();return;}
      black(true);
      const a=line(c,"5.22.09");
      let timer=setTimeout(()=>{
        if(!current()){cancelWake=undefined;done();return;}
        const b=line(c,"5.22.10");
        timer=setTimeout(()=>{cancelWake=undefined;if(current())knockout(c);done();},b*1000+700);
      },a*1000+500);
      cancelWake=()=>{clearTimeout(timer);cancelWake=undefined;done();};
    });
  }
  function knockout(c:CampaignContext){
    const ally=!!c.state.flags.gangAlly,at=c.state.minutes;
    c.state.minutes=wakeMinutes(Math.min(at,CLOCK.dawn+60),ally);
    delete c.state.flags.gangBaile;c.state.flags.gangBatismo=true;c.state.flags.gangBandage=true;
    c.state.steps.gang=G6.hospital;
    (c.state.notes??={})["Neblina"]="Léo woke up at Hospital do Leme. The crew is waiting outside.";
    logDecision(c.state,"gang:hospital","Woke at Hospital do Leme"+(ally?"":" · no ally, Tiziu's belt: an hour longer"));
    endFight();black(false);
    c.travel(clinicExit,clinicExit.yaw);c.recoverAtClinic?.();c.save();
    c.notice("Hospital do Leme · "+clock(c.state.minutes));
  }
  function endFight(){
    if(!fight)return;
    fight.audio?.dispose();
    for(const {p} of fight.fighters)p.sceneCast=false;
    for(const p of fight.extra)p.dispose();
    fight=undefined;showHud();
  }
  const clock=(m:number)=>{const t=(m+372)%1440;return `Day ${m+372>=1440?2:1} · ${String(Math.floor(t/60)).padStart(2,"0")}:${String(Math.floor(t%60)).padStart(2,"0")}`;};

  function at(step:number,place:Place,label:string,run:(c:CampaignContext)=>void,radius=3,hold?:number):MissionAction{
    return {at:place,label,radius,holdSeconds:hold,use(c){
      if(!gangActive(c.state)||n(c)!==step||gap(c.player,place)>radius)return;
      if(c.player.mode!=="foot"){c.notice("Get out and walk.");return;}
      run(c);c.save();
    }};
  }
  return {
    objective(c:CampaignContext):MissionAction|undefined{
      switch(n(c)){
        case G6.golden:case G6.scene:return at(n(c),partyEdge,"Go up to the party laje · soundcheck at golden hour",goldenHour,4);
        case G6.baile:return at(G6.baile,neideKiosk,"Hold F to leave the baile · wait until morning",c=>toDawn(c,true),1.8,1.2);
        case G6.batismo:case G6.out:return {at:quadraCentre,label:"Batismo · take it for twenty seconds",radius:30,use(){}};
      }
    },
    actions(c:CampaignContext):MissionAction[]{
      if(n(c)!==G6.baile)return [];
      return [{at:neideSkewers,radius:1.5,label:"Buy a churrasquinho · R$ 10",use(c){
        if(!c.spend(10)){c.notice("Ten reais. You don't have it.");return;}
        c.notice("Neide hands over a skewer off the grill. R$ 10.");
      }}];
    },
    update(c:CampaignContext,dt:number,canBuild:boolean){
      dressing(c,canBuild);
      set?.pulse(dt);
      const step=n(c);
      const atClinic=c.state.track==="gang"&&(step===G6.hospital||step===G6.hospital+1)&&gap(c.player,clinicExit)<90;
      if(atClinic&&!sign&&canBuild)sign=clinicSign(c);
      if(!atClinic&&sign){sign.dispose();sign=undefined;}
      if(step===G6.scene){if(!c.scenePending&&gap(c.player,partyEdge)<4)goldenHour(c);return;}
      if(step===G6.baile){
        // The night runs on its own clock; at dawn the batismo starts whether he skipped or stayed.
        if(c.state.minutes>=CLOCK.dawn){toDawn(c,false);return;}
        const onCourt=gap(c.player,quadraCentre)<15;
        if(onCourt&&!said.has("gate")){said.add("gate");c.armory?.equip?.(0);line(c,"5.91.01");}
        if(onCourt&&c.armory?.firearm&&performance.now()/1000-drawnAt>8){drawnAt=performance.now()/1000;c.armory.equip?.(0);line(c,"5.91.04");}
        if(set){
          const b=set.named.bruna.root.position,t=set.named.tiziu.root.position;
          if(gap(c.player,b)<3.5&&!said.has("bruna")){said.add("bruna");line(c,"5.91.02");}
          if(gap(c.player,t)<4&&!said.has("tiziu")){said.add("tiziu");line(c,"5.91.03");}
        }
        return;
      }
      if(step===G6.batismo){
        if(!fight&&set?.mode==="dawn"&&!c.scenePending&&c.player.mode==="foot"&&gap(c.player,quadraCentre)<15)startFight(c);
        if(fight)fightUpdate(c,dt);
        return;
      }
      if(step===G6.out){
        if(fight)fightUpdate(c,dt);
        // A reload after the gun butt: he wakes in Leme.
        else knockout(c);
      }
    },
    blocks:(x:number,z:number,r:number)=>set?.blocks(x,z,r)??false,
    inspect:()=>({baile:set?{mode:set.mode,crowd:set.crowd.length,projector:!!set.projector,floods:set.floods.length}:undefined,
      fight:fight?{phase:fight.phase,count:+fight.count.toFixed(2),fighters:fight.fighters.map(f=>({id:f.p.id,pose:f.p.pose})),restarts:fight.restarts}:undefined}),
    dispose(){
      cancelWake?.();sign?.dispose();sign=undefined;
      endFight();black(false);
      if(set){disposeSet(set);set=undefined;}
    },
  };
}
