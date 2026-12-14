// Five one-off purses. A hint points to a public meeting place. Only the
// person with the turquoise ! can offer a job. No timed leg survives a reload.
import * as T from "three/webgpu";
import {raceStarts,circuitCourse,type RaceStart} from "../world/circuits";
import {region} from "../world/regional";
import {CastPerson} from "./cast-person";
import {wallet,save,reais} from "./money";
import {gameLocale} from "./locale";
import type {Place} from "../campaign/types";

type Point={x:number;z:number};
type Player=Point&{mode:"foot"|"drive"};
const tint=0x39f2db;
export const sideColor="#39f2db";
const words=(en:string,pt:string)=>gameLocale()==="pt-BR"?pt:en;
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const site=(id:string)=>raceStarts.find(r=>r.id===id)!;
function at(r:RaceStart,side:number,back:number){
  const d=r.side*(r.half+side);
  return {x:r.x-r.fz*d-r.fx*back,z:r.z+r.fx*d-r.fz*back};
}
type Job={id:string;title:string;person:string;look:string;prize:number;venue:RaceStart;meet:Point;bank?:Point;pitch:[string,string]};
function offer(id:string,person:string,look:string,prize:number,pitch:[string,string],bank?:string):Job{
  const venue=site(id);
  return {id:"side-"+id,title:bank?"Banco Arara · "+(bank==="aterro"?"Flamengo":"Copa"):venue.name,person,look,prize,venue,
    meet:at(venue,5.5,-11.8),bank:bank?at(site(bank),30,2.8):undefined,pitch};
}
export const sideJobs=[
  offer("lapa","Bia","city-student",25000,["My dad drove this lap in his taxi. Beat the clock and the purse is yours.","Meu pai dava essa volta de táxi. Bate o tempo e a grana é sua."]),
  offer("atlantica","Beto","city-motoboy",35000,["From the fort to Leme. Every gate counts. Think you can do it?","Do Forte ao Leme. Tem que passar por todos os portais. Topa?"]),
  offer("aterro","Malú","city-office",40000,["Nobody’s beaten our Aterro time since Carnival. Give it a go.","Ninguém bate nosso tempo no Aterro desde o Carnaval. Vai tentar?"]),
  offer("tuneis","Dito","crew-boteco",45000,["The crew’s hitting Banco Arara in Copa. Match three beats, then drive my cut back here.","O bonde vai assaltar o Banco Arara em Copa. Acerte três batidas e traga minha parte de carro."],"atlantica"),
  offer("reboucas","Zeca","crew-flanelinha",55000,["The crew needs a driver for the Flamengo bank job. Three beats, then race back here.","O bonde quer motorista pro assalto no Flamengo. Três batidas e volta pra cá voando."],"aterro"),
];
const finished=(j:Job)=>save.work.done.includes(j.id);
const known=(j:Job)=>save.work.discovered?.includes(j.id);
const searchArea=(j:Job):Place=>({x:j.venue.x,z:j.venue.z,name:"Posto Onda · "+j.venue.name});
const contactPlace=(j:Job):Place=>({...j.meet,name:j.person+" · "+j.title});
const markerPlace=(j:Job):Place=>known(j)?contactPlace(j):searchArea(j);
// The race directory also pins the gantry. Only a side-job search goes to the person.
export function sideContactArrival(pin:Place){
  const job=sideJobs.find(j=>[searchArea(j),contactPlace(j)].some(p=>p.x===pin.x&&p.z===pin.z&&p.name===pin.name));
  if(!job)return;
  const at=contactPlace(job),r=job.venue;
  return {...at,x:at.x+1.8*r.fz*r.side,z:at.z-1.8*r.fx*r.side,arrivalHeading:Math.atan2(-r.fz*r.side,-r.fx*r.side)};
}
const typeName=(j:Job)=>j.bank?words("Bank robbery","Assalto a banco"):words("Time trial","Contra o relógio");
type Stage="grid"|"bank"|"beat"|"race"|"escape";
type Run={job:Job;stage:Stage;gates:Point[];index:number;left:number;beat:number;hits:number};
const clock=(seconds:number)=>Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");
const onBeat=(a:Run)=>a.beat>=.6&&a.beat<=1.25;
const timed=(a:Run)=>a.stage==="race"||a.stage==="escape";
const routes=new Map<string,{gates:Point[];limit:number}>();
// Build the ordered gates from the same road centreline as the preview laps.
// Keep the actual finish line even on short loops.
function course(j:Job){
  const cached=routes.get(j.id);if(cached)return cached;
  const plan=j.bank?undefined:circuitCourse(j.venue.id),short=j.venue.id==="lapa";
  const line:Point[]=plan?.points??region.route(j.bank!,j.meet).map(([x,z])=>({x,z}));
  const end=!plan||plan.closed?j.venue:line[line.length-1];
  const gates:Point[]=[];
  let length=0,since=0;
  for(let i=1;i<line.length;i++){
    const d=dist(line[i],line[i-1]);since+=d;length+=d;
    if(since>=(j.bank?420:short?95:235)){gates.push(line[i]);since=0;}
  }
  if(gates.length&&dist(gates[gates.length-1],end)<65)gates.pop();
  gates.push({x:end.x,z:end.z});
  const limit=Math.ceil(length/(short?11:17))+(j.bank?42:18);
  const route={gates,limit};routes.set(j.id,route);return route;
}

export type QuestList={
  items:{id:string;name:string;detail:string;place:Place;found:boolean;paid:boolean}[];
  active?:Place;cancel():void;
};
type Hooks={
  available():boolean;ground(x:number,z:number):number;driving():boolean;
  say(pt:string,en:string):void;notice(text:string,kind?:"cash"):void;
  store():void;cash():void;alarm():void;unpin():void;
};
export function createSideQuests(scene:T.Scene,h:Hooks){
  let run:Run|undefined,offerTo:Job|undefined,contact:Job|undefined,work=save.work;
  let giver:CastPerson|undefined,time=0,standing:Job|undefined,partner:CastPerson|undefined;
  // A punctuation mark inside a diamond reads without colour and costs a single sprite.
  const art=document.createElement("canvas");art.width=art.height=128;
  const paint=art.getContext("2d")!;
  paint.translate(64,64);paint.rotate(Math.PI/4);
  paint.fillStyle="#102822";paint.fillRect(-44,-44,88,88);
  paint.fillStyle=sideColor;paint.fillRect(-38,-38,76,76);paint.rotate(-Math.PI/4);
  paint.fillStyle="#102822";paint.fillRect(-7,-29,14,38);paint.fillRect(-7,17,14,13);
  const tex=new T.CanvasTexture(art);tex.colorSpace=T.SRGBColorSpace;
  const icon=new T.Sprite(new T.SpriteMaterial({map:tex,toneMapped:false,depthWrite:false}));
  icon.name="Side quest · contact";icon.visible=false;scene.add(icon);
  // A single reusable race flag above the next gate. Update its texture
  // only when the gate changes, never for the ticking clock.
  const banner=document.createElement("canvas");banner.width=320;banner.height=96;
  const ctx=banner.getContext("2d")!,map=new T.CanvasTexture(banner);
  map.colorSpace=T.SRGBColorSpace;
  const flag=new T.Sprite(new T.SpriteMaterial({map,toneMapped:false,depthWrite:false}));
  flag.name="Side quest · race gate";flag.visible=false;scene.add(flag);
  let lastLabel="";
  function gate(a:Run,p:Point,d:number){
    const finish=timed(a)&&a.index===a.gates.length-1;
    const label=finish?words("FINISH","CHEGADA"):a.stage==="grid"?words("START","LARGADA"):(a.index+1)+" / "+a.gates.length;
    if(label!==lastLabel){
      lastLabel=label;
      ctx.fillStyle=finish?"#ffd23f":sideColor;ctx.fillRect(0,0,320,96);
      ctx.fillStyle="#0b1a1b";
      for(let i=0;i<4;i++)for(let k=0;k<2;k++){
        ctx.fillRect((i%2)*16+32*k,i*16,16,16);
        ctx.fillRect(256+(i%2)*16+32*k,i*16,16,16);
      }
      ctx.textAlign="center";ctx.font="900 40px sans-serif";ctx.fillText(label,160,48,176);
      ctx.clearRect(0,64,320,32);ctx.fillStyle=finish?"#ffd23f":sideColor;
      ctx.beginPath();ctx.moveTo(130,63);ctx.lineTo(190,63);ctx.lineTo(160,96);ctx.fill();
      map.needsUpdate=true;
    }
    flag.position.set(p.x,h.ground(p.x,p.z)+4.5,p.z);flag.visible=true;
    const size=Math.min(16,Math.max(5,d*.14));flag.scale.set(size,size*.3,1);
  }
  const goal=(a:Run):Point=>a.stage==="grid"?a.job.venue:timed(a)?a.gates[a.index]:a.job.bank!;
  function line(a:Run){
    if(a.stage==="grid")return words("Drive through the start in any car or bike","Passe pela largada de carro ou moto");
    if(a.stage==="bank")return words("Meet the crew on foot at Banco Arara","Encontre o bonde a pé no Banco Arara");
    if(a.stage==="beat"){
      const cursor=Math.min(11,Math.floor(a.beat*12/1.75));
      const strip="····━━━━━···";
      return (onBeat(a)?words("F NOW","F AGORA"):words("Wait","Espere"))+"  "+strip.slice(0,cursor)+"◆"+strip.slice(cursor+1)+"  "+a.hits+"/3";
    }
    const finish=a.index===a.gates.length-1;
    return clock(Math.ceil(a.left))+" · "+(finish?words("Finish","Chegada"):words("Gate ","Portal ")+(a.index+1)+"/"+a.gates.length)+
      (h.driving()?"":words(" · Get a ride"," · Pegue um veículo"));
  }
  function cancel(alert=true){
    if(alert&&run)h.notice(words("Job stopped · return to ","Serviço interrompido · volte a ")+run.job.person);
    run=offerTo=undefined;flag.visible=false;partner?.dispose();partner=undefined;
  }
  function panel():QuestList{
    return {items:sideJobs.map(j=>({id:j.id,name:known(j)?j.person+" · "+j.title:j.venue.name,
      detail:typeName(j)+" · "+reais(j.prize),place:markerPlace(j),found:!!known(j),paid:finished(j)})),
      active:run?{...goal(run),name:line(run)}:undefined,cancel};
  }
  function target(){
    if(!run||!h.available())return;
    return {at:goal(run),text:line(run),head:run.job.title.toUpperCase()+" · "+reais(run.job.prize),color:tint};
  }
  function travelTarget(s:Player){
    if(!run||!h.available()||run.stage==="beat")return;
    const p=goal(run),wheels=run.stage!=="bank",radius=timed(run)?18:wheels?15:3;
    if(dist(s,p)<radius&&h.driving()===wheels)return;
    if(!wheels){
      const r=site(run.job.venue.id==="tuneis"?"atlantica":"aterro");
      return {at:{x:p.x-2.1*r.fx,z:p.z-2.1*r.fz,name:run.job.title},heading:r.yaw,wheels};
    }
    const next=run.gates[run.stage==="grid"?0:run.index+1];
    const heading=next?Math.atan2(next.x-p.x,p.z-next.z):run.job.venue.yaw;
    return {at:{x:p.x,z:p.z,name:run.job.title},heading,wheels};
  }
  function prompt(s:Player){
    if(!h.available()||s.mode!=="foot")return;
    if(run){
      if(run.stage==="bank"&&dist(s,goal(run))<3)return words("F · Start bank job · match three beats","F · Iniciar assalto · acerte três batidas");
      if(run.stage==="beat")return line(run);
      return;
    }
    if(!contact||dist(s,contact.meet)>3)return;
    return offerTo===contact?words("F · Accept ","F · Aceitar ")+contact.title+" · "+reais(contact.prize):
      words("F · Talk to ","F · Fale com ")+contact.person+" · "+typeName(contact);
  }
  function use(s:Player){
    if(!prompt(s))return false;
    if(run){
      if(run.stage==="bank"){run.stage="beat";run.beat=run.hits=0;return true;}
      if(!onBeat(run)){run.beat=0;h.notice(words("Off beat · wait for F NOW","Fora do ritmo · espere F AGORA"));return true;}
      run.beat=0;
      if(++run.hits===3){
        run.stage="escape";h.alarm();
        h.notice(words("Bag secured · drive through the gates!","Mala na mão · passe pelos portais!"));
      }else h.cash();
      return true;
    }
    const j=contact!;
    if(offerTo!==j){offerTo=j;h.say(j.person+": "+j.pitch[1],j.pitch[0]);return true;}
    const {gates,limit}=course(j);
    run={job:j,stage:j.bank?"bank":"grid",index:0,left:limit,beat:0,hits:0,gates};
    offerTo=undefined;h.unpin();h.notice(j.title+" · "+line(run));return true;
  }
  function update(dt:number,s:Player){
    time+=dt;
    if(work!==save.work){cancel(false);work=save.work;}
    const open=h.available();
    if(run&&(!open||finished(run.job)))cancel(false);
    let nearest:Job|undefined;
    if(open)for(const j of sideJobs)if((!run||j===run.job)&&!finished(j)&&dist(j.meet,s)<115){nearest=j;break;}
    if(nearest!==standing){
      giver?.dispose();giver=undefined;standing=nearest;
      if(nearest){
        giver=new CastPerson(nearest.look,"giver",scene,23);
        giver.root.userData.role=nearest.id;
      }
    }
    contact=undefined;icon.visible=false;
    if(nearest&&giver){
      const p=nearest.meet,d=dist(p,s),y=h.ground(p.x,p.z);
      giver.root.position.set(p.x,y,p.z);giver.root.rotation.y=Math.atan2(s.x-p.x,s.z-p.z);
      icon.position.set(p.x,y+2.32+.06*Math.sin(time*3),p.z);
      icon.scale.setScalar(Math.max(.42,d*.032));icon.visible=!run;
      if(d<3)contact=nearest;
      if(d<48&&!known(nearest)){
        (work.discovered??=[]).push(nearest.id);h.store();
        h.notice(words("Side quest found · ","Missão secundária · ")+nearest.person+" · "+nearest.title);
      }
    }
    if(contact!==offerTo)offerTo=undefined;
    flag.visible=false;
    const a=run;if(!a)return;
    const d=dist(s,goal(a));
    // The branch contact waits beside the service window, outside the route ring.
    if(a.job.bank&&d<85&&(a.stage==="bank"||a.stage==="beat")){
      const office=site(a.job.venue.id==="tuneis"?"atlantica":"aterro");
      const p=at(office,28.25,2);
      partner??=new CastPerson("crew-motoboy","giver",scene,35);
      partner.root.position.set(p.x,h.ground(p.x,p.z),p.z);
      partner.root.rotation.y=Math.atan2(s.x-p.x,s.z-p.z);
      partner.gesture=a.stage==="beat"?"talk":"wait";
    }else if(partner){partner.dispose();partner=undefined;}
    if((timed(a)||a.stage==="grid")&&d<150)gate(a,goal(a),d);
    if(a.stage==="beat"){
      if(s.mode!=="foot"||dist(s,goal(a))>3){a.stage="bank";a.hits=0;}
      else a.beat=(a.beat+dt)%1.75;
    }else if(a.stage==="grid"){
      if(h.driving()&&dist(s,goal(a))<15){a.stage="race";h.notice(words("Go! · ","Vai! · ")+clock(a.left));}
    }else if(timed(a)){
      if((a.left-=dt)<=0){h.notice(words("Time’s up · retry with ","Tempo esgotado · tente de novo com ")+a.job.person);cancel(false);return;}
      if(h.driving()&&dist(s,goal(a))<18){
        if(++a.index===a.gates.length){
          const j=a.job;cancel(false);
          if(!finished(j)){work.done.push(j.id);wallet.earn(j.prize);h.cash();h.store();
            h.notice(j.title+" · +"+reais(j.prize),"cash");}
        }else h.notice(words("Gate ","Portal ")+a.index+"/"+a.gates.length);
      }
    }
  }
  return {update,prompt,use,target,travelTarget,panel,cancel,get active(){return !!run;},
    blip(){return standing&&!run?{...standing.meet,color:sideColor,size:5}:undefined;},
    dispose(){giver?.dispose();partner?.dispose();icon.removeFromParent();tex.dispose();icon.material.dispose();
      flag.removeFromParent();map.dispose();flag.material.dispose();}};
}
