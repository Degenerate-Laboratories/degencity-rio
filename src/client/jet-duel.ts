import * as T from "three/webgpu";
import {aircraftModel} from "../world/sandbox-aircraft";
import {region} from "../world/regional";
import {fieldLevel} from "../world/runways";
import {privateRunway as strip,privateStripHeight} from "./private-airstrip";
import {duelEffects,type DuelCue} from "./jet-duel-effects";
import type {PilotState} from "./sandbox-flight";

const clamp=T.MathUtils.clamp;
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const bearing=(from:T.Vector3,to:T.Vector3)=>Math.atan2(to.x-from.x,from.z-to.z);
const threshold=new T.Vector3(strip.x,strip.y,strip.z-strip.halfLength+110);
const approach=new T.Vector3(strip.x,55,strip.z-strip.halfLength-620);
const center=new T.Vector3(strip.x,strip.y,strip.z);
const aligned=(s:PilotState)=>Math.abs(Math.sin(s.heading))<.225;
type Result="fuel"|"caught"|"miss"|"angle"|"dive"|"early"|"paid";
const charge=.88,travel=.46;
// A separate arcade countdown for each attack. The three X presses are
// shared between both opponents, including in free flight.
const lockDuration=1.65,missileDuration=2.4,flareLimit=3;

function landed(p:T.Vector3){
  // Reclaimed runways sit over the ocean mask.
  return fieldLevel(p.x,p.z)!==undefined||privateStripHeight(p.x,p.z)!==undefined||
    (!region.isOcean(p.x,p.z)&&region.canMove(p.x,p.z,.7));
}

// One rival at a time. Each volley is a telegraphed arcade dodge challenge.
// Only rival health and the player's hull can change during this exchange.
export function createDuel(contract=true,cue?:(event:DuelCue)=>void){
  const rival=new T.Vector3();
  let heading=0,bank=0,hits=0,time=0,breakTime=0,started=false,final=false;
  let round=0,fuel=145,hull=100,close=false,threat=false,cleared=false,result:Result|undefined;
  let volley=0,startHeading=0,startHeight=0,cooldown=0,down=0;
  let flares=flareLimit,alarm=-1,nextBeep=0;
  function flaresNow(){
    if(!flares||alarm<lockDuration||down||cleared||result)return false;
    flares--;alarm=-1.8;nextBeep=0;
    cue?.("flare");
    return true;
  }
  function tickAlarm(dt:number){
    alarm+=dt;
    if(alarm>=lockDuration+missileDuration){hurt(hull);return;}
    if(alarm>=nextBeep){
      const active=alarm>=lockDuration;
      cue?.(active?"urgent":alarm>.72?"rising":"warning");
      nextBeep=alarm+(active?.19:alarm>.72?.28:.42);
    }
  }
  const needed=()=>round?21:16;
  function hurt(amount:number){
    if(result||cleared||amount<=0||!Number.isFinite(amount))return;
    hull=Math.max(0,hull-amount);
    cue?.("damage");
    if(!hull)result="caught";
  }
  function enter(s:PilotState){
    const a=s.heading+(round?-.68:.33);
    rival.set(s.position.x+Math.sin(a)*300,Math.min(635,s.position.y+(round?56:36)),s.position.z-Math.cos(a)*300);
    heading=a+(round?1.4:-1.3);bank=0;time=0;volley=-.85;hits=0;breakTime=2;
    close=threat=false;alarm=-.84;nextBeep=0;
  }
  function step(s:PilotState,dt:number,holding:boolean,previousClimb:number,floor:(x:number,z:number)=>number){
    if(result||cleared)return;
    const p=s.position;
    if(!started){
      if(!s.flying)return;
      started=true;enter(s);
    }
    if(contract){
      fuel-=dt;
      if(fuel<=0){result="fuel";return;}
    }
    if(!s.flying&&!contract&&s.speed<1.4&&landed(p)){
      cleared=true;return;
    }
    if(!s.flying&&contract){
      if(round<2)result="early";
      else if(Math.abs(p.x-strip.x)>strip.halfWidth-2||Math.abs(p.z-strip.z)>strip.halfLength-2)result="miss";
      else if(!aligned(s))result="angle";
      else if(previousClimb < -15)result="dive";
      else if(s.speed<.1)result="paid";
      return;
    }
    if(down>0){
      down=Math.max(0,down-dt);
      if(!down){
        if(round===1)enter(s);
        else cleared=!contract;
      }
      return;
    }
    if(round===2){
      if(p.distanceTo(approach)<220||p.distanceTo(center)<780)final=true;
      if(p.distanceTo(center)>1400)final=false;
      return;
    }
    time+=dt;breakTime-=dt;
    const dist=p.distanceTo(rival);
    const side=round?-1:1;
    if(dist<65&&breakTime<=0)breakTime=2.65;
    const chase=angle(bearing(rival,p)-heading);
    const rate=round?.79:.66;
    const turn=breakTime>0?side*(round?.68:.46):clamp(chase+Math.sin(time*1.7)*.24,-rate,rate);
    heading+=turn*dt;
    bank+=(-turn-bank)*Math.min(1,dt*4);
    const speed=breakTime>0?89:clamp(s.speed+(dist-175)*.4,55,220);
    rival.x+=Math.sin(heading)*speed*dt;
    rival.z-=Math.cos(heading)*speed*dt;
    const lift=Math.min(635,p.y+Math.sin(time*1.08)*(round?52:32)+12);
    rival.y=Math.max(26,floor(rival.x,rival.z)+15,rival.y+clamp(lift-rival.y,-23*dt,23*dt));
    const vertical=Math.abs(p.y-rival.y);
    close=dist<410&&vertical<26+dist*.08&&Math.abs(angle(bearing(p,rival)-s.heading))<(round?.23:.28);
    cooldown=Math.max(0,cooldown-dt);
    if(s.flying&&holding&&cooldown<=0){
      cooldown=.11;
      cue?.(close?"hit":"miss");
      if(close&&++hits>=needed()){
        round++;down=1.12;close=threat=false;volley=0;alarm=-1;
        cue?.("down");
        return;
      }
    }
    if(!s.flying)return;
    tickAlarm(dt);
    if(result)return;
    // Finish the current burst. While a missile is on screen, the
    // player only needs to respond to the countdown.
    if(alarm>=lockDuration&&volley<0)return;
    if(volley<0&&dist>680)return;
    const before=volley;
    volley+=dt;
    if(!threat&&volley>=0){
      threat=true;startHeading=s.heading;startHeight=p.y;
    }
    if(before<charge&&volley>=charge)cue?.("incoming");
    if(volley>=charge+travel){
      const evaded=Math.abs(angle(s.heading-startHeading))>.46||Math.abs(p.y-startHeight)>24;
      if(evaded)cue?.("evade");
      else hurt(round?23:20);
      threat=false;volley=round?-.85:-1.12;
    }
  }
  function target(p:T.Vector3){
    if(round<2)return rival;
    if(!final)return approach;
    return p.z<threshold.z-100?threshold:center;
  }
  return {step,target,rival,hurt,get heading(){return heading;},get bank(){return bank;},get round(){return round;},
    get tag(){return down?1:hits/needed();},get fuel(){return fuel;},get hull(){return hull;},get close(){return close;},get threat(){return threat;},
    flaresNow,get flares(){return flares;},get lock(){return clamp(alarm/lockDuration,0,1);},
    get missile(){return clamp((alarm-lockDuration)/missileDuration,0,1);},
    get cleared(){return cleared;},get down(){return down>0;},
    get started(){return started;},get result(){return result;},get final(){return final;}};
}

export function playDuel(parent:T.Object3D,camera:T.PerspectiveCamera,pt:boolean,pay?:()=>void){
  const cues:DuelCue[]=[],effects=duelEffects(parent,camera);
  const duel=createDuel(!!pay,cue=>cues.push(cue)),enemy=aircraftModel("brisa"),point=new T.Vector3();
  enemy.root.name="Arara · interceptor";
  if("power" in enemy)enemy.power(.95);
  enemy.gear.visible=enemy.root.visible=false;
  parent.add(enemy.root);
  const panel=document.createElement("div");
  panel.id="jet-job";
  panel.innerHTML='<div class="jet-status"><div><strong></strong><b></b></div><progress max="1"></progress><span></span><small></small><section class="jet-alarm"><div><output></output><em></em></div><progress max="1" hidden></progress></section></div><i></i>';
  document.body.append(panel);
  const title=panel.querySelector("strong")!,meters=panel.querySelector("b")!;
  const objective=panel.querySelector("span")!,readout=panel.querySelector("small")!,pin=panel.querySelector("i")!;
  const [bar,lock]=panel.querySelectorAll("progress");
  const alarm=panel.querySelector("section")!,notice=alarm.querySelector("output")!,supply=alarm.querySelector("em")!;
  bar.setAttribute("aria-label",pt?"Casco do rival":"Rival hull");
  bar.style.setProperty("--jet","#77ffe2");
  lock.setAttribute("aria-label",pt?"Mira do rival":"Enemy lock");
  lock.style.setProperty("--jet","#ff635e");
  const endings:Record<Result,string>=pt?{
    fuel:"Sem combustível",caught:"Você foi interceptado",miss:"Pouso fora da pista",angle:"Alinhe o jato com a pista",
    dive:"Pouso brusco · solte C antes de frear",early:"Vença os dois pilotos antes de pousar",paid:"Jato entregue · +R$ 100.000"
  }:{
    fuel:"Out of fuel",caught:"Intercepted",miss:"Off the runway",angle:"Line up with the runway",
    dive:"Hard landing · release C before braking",early:"Beat both pilots before landing",paid:"Jet delivered · +R$ 100,000"
  };
  let finished=false,clock=0;
  function step(s:PilotState,dt:number,holding:boolean,previousClimb:number,floor:(x:number,z:number)=>number){
    clock+=dt;duel.step(s,dt,holding,previousClimb,floor);
  }
  function paint(s:PilotState){
    const p=s.position,r=duel.result,fight=duel.round<2;
    const fx=effects.update(clock,s,duel.rival,cues,travel,r?0:duel.missile);
    cues.length=0;
    panel.style.boxShadow=fx.damage?"inset 0 0 9vw 1vw #ff3b18ab":"";
    pin.hidden=true;
    lock.hidden=duel.lock===0||!!r;
    alarm.hidden=!!r||!fight||!duel.started||duel.down;
    panel.hidden=duel.cleared;
    enemy.root.visible=duel.started&&!duel.down&&fight&&!r&&!duel.cleared;
    if(duel.cleared)return;
    if(r){
      if(!finished){
        finished=true;
        if(r==="paid")pay?.();
        panel.dataset.state=r==="paid"?"green":"red";
        title.textContent=r==="paid"?"Ilha do Vento":!pay?(pt?"Jato perdido":"Jet lost"):pt?"Missão falhou":"Job failed";
        objective.textContent=endings[r];
        readout.textContent=r==="paid"?"Esc · Base Coral":pt?"Esc · volte à base e aperte F para tentar de novo":"Esc · return to base and press F to retry";
        bar.hidden=meters.hidden=true;
      }
      return;
    }
    enemy.root.position.copy(duel.rival);
    enemy.root.rotation.set(0,-duel.heading,duel.bank,"YXZ");
    const fuel=Math.ceil(duel.fuel);
    meters.textContent=(pt?"CASCO ":"HULL ")+Math.ceil(duel.hull)+"%"+
      (pay?"   ·   "+(pt?"COMB. ":"FUEL ")+Math.floor(fuel/60)+":"+String(fuel%60).padStart(2,"0"):"");
    title.textContent=fight?(!pay?"INTERCEPTOR ":pt?"DUELO ":"DOGFIGHT ")+(duel.round+1)+" / 2":"ILHA DO VENTO";
    bar.hidden=!duel.started||!fight||duel.down;bar.value=1-duel.tag;
    panel.dataset.state=fx.damage||duel.lock>0||duel.fuel<18?"red":duel.close||!fight||duel.down?"green":"";
    if(duel.down){
      title.textContent=pt?"RIVAL ABATIDO":"INTERCEPTOR DOWN";
      objective.textContent=duel.round===1?(pt?"Outro rival chegando":"Second rival inbound"):pay?
        (pt?"Siga para a ilha":"Head for the island"):(pt?"Céu livre":"Skies clear");
      readout.textContent=duel.round+" / 2";
      return;
    }
    if(!duel.started){
      objective.textContent=fx.damage?(pt?"Acertado · segure W para decolar":"Taking fire · hold W to take off"):(pt?"Segure W para decolar":"Hold W to take off");
      readout.textContent=pt?"No ar, vire para o rival e segure E ou clique.":"Face the rival in the air · hold E or left click to fire.";
      return;
    }
    const target=duel.target(p),dist=p.distanceTo(target),delta=angle(bearing(p,target)-s.heading);
    const horizontal=Math.abs(delta)<.05?"◆":(delta<0?"← ":"→ ")+Math.round(Math.abs(delta)*180/Math.PI)+"°";
    const dy=target.y-p.y;
    const guide=horizontal+"   ·   "+Math.round(dist)+" m   ·   "+(dy>0?"↑ ":"↓ ")+Math.round(Math.abs(dy))+" m";
    if(fight){
      const incoming=duel.lock===1;
      alarm.dataset.phase=incoming?"incoming":duel.lock?"locking":fx.flare?"safe":"ready";
      lock.value=incoming?1-duel.missile:duel.lock;
      const countdown=(Math.ceil((1-duel.missile)*missileDuration*10)/10).toFixed(1);
      notice.value=incoming?(pt?"MÍSSIL":"MISSILE")+" · "+countdown+" s":
        duel.lock?(pt?"NA MIRA":"MISSILE LOCK"):fx.flare?(pt?"DESVIADO":"DEFLECTED"):(pt?"CONTRAMEDIDAS":"COUNTERMEASURES");
      supply.textContent=duel.flares?(incoming?"X · ":"")+"FLARES "+duel.flares+" / "+flareLimit:
        pt?"SEM FLARES":"NO FLARES";
      supply.dataset.empty=String(!duel.flares);
      objective.textContent=fx.damage?(pt?"Acertado!":"Hull hit!"):
        fx.evade?(pt?"Desviou!":"Dodged!"):
        incoming?(duel.flares?(pt?"X · Solte os flares agora!":"Press X · Release flares now!"):(pt?"Derrube o rival agora!":"Finish the rival now!")):
        duel.threat?(pt?"Disparos · vire com A ou D":"Incoming fire · turn with A or D"):
        fx.score?(pt?"Acertou · continue atirando":"Hit · keep firing"):
        duel.close?(pt?"Segure E ou clique · atirar":"Hold E or left click · fire"):
        dist>410?(pt?"Aproxime-se · Shift":"Close the gap · Shift"):(pt?"Vire para o rival · segure E":"Face the rival · hold E");
      readout.textContent="Rival "+Math.round((1-duel.tag)*100)+"%   ·   "+guide;
      pin.style.borderColor=fx.score?"#fff":duel.close?"#77ffe2":"";
    }else if(!duel.final||p.z<strip.z-strip.halfLength-140){
      pin.style.borderColor="";
      objective.textContent=pt?"Siga o losango · aproxime-se a 55 m":"Follow the diamond · approach at 55 m";
      readout.textContent=guide;
    }else{
      const dx=p.x-strip.x;
      const onStrip=Math.abs(p.z-strip.z)<strip.halfLength&&Math.abs(dx)<=strip.halfWidth-2;
      objective.textContent=onStrip&&aligned(s)?(pt?"Solte C · segure S até parar":"Release C · hold S to a full stop"):
        pt?"Alinhe com a faixa central · desça com C":"Line up on the centerline · C to descend";
      readout.textContent=(pt?"Eixo ":"Centerline ")+(dx>0?"← ":"→ ")+Math.round(Math.abs(dx))+" m   ·   "+(aligned(s)?(pt?"Alinhado":"Aligned"):horizontal)+"   ·   "+Math.round(Math.abs(strip.z-p.z))+" m";
      return;
    }
    camera.updateMatrixWorld();
    // Reversed depth can give a point behind us a plausible projected Z.
    // Reject it in camera space before placing the diamond.
    point.copy(target).applyMatrix4(camera.matrixWorldInverse);
    if(point.z>=-camera.near||point.z<=-camera.far)return;
    point.applyMatrix4(camera.projectionMatrix);
    if(Math.abs(point.x)<.96&&Math.abs(point.y)<.93){
      pin.hidden=false;pin.style.left=(point.x+1)*50+"%";pin.style.top=(1-point.y)*50+"%";
    }
  }
  return {step,paint,groundHit:duel.hurt,flaresNow:duel.flaresNow,get done(){return !!duel.result;},get caught(){return duel.result==="caught";},
    get fighting(){return duel.round<2&&!duel.cleared&&!duel.result;},
    get cleared(){return duel.cleared;},dispose(){effects.dispose();panel.remove();enemy.dispose();}};
}
