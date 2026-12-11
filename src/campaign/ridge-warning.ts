import {CastPerson} from "../client/cast-person";
import {compoundGate,eastGate} from "./coruja-set";
import {exhibit,exhibitStreet} from "./evidence-art";
import type {CampaignContext,MissionAction} from "./types";

const gates=[compoundGate,eastGate];
const radius=9;
export const hospital={x:640.5,z:5411.5,yaw:-1.33,name:"Hospital do Leme"};
export const ridgeFilm="coruja-capture.mp4";
export const ridgeFallback="Os Corujas dragged Léo inside Alto da Coruja. He woke up at Hospital do Leme with his hand bandaged. “Well, that was a bad idea.”";
export const ridgeCaptions=[
  {from:6.15,to:11.2,text:"Tomé · You rode all this way after she told you to stay away. Look at me, Léo."},
  {from:12.1,to:14.95,text:"[Hammer blows. Léo cries out.]"},
  {from:15.05,to:18.9,text:"Tomé · This is your warning. Next time, you call."},
  {from:21.1,to:24.35,text:"Léo · Well, that was a bad idea."},
];

function eligible(c:CampaignContext){
  const f=c.state.flags;
  return !c.state.ending&&!f.ridgeCommitted&&!f.policeAssault&&!f.rivalAssault&&!f.rivalClimbing&&!f.rivalConvoy&&
    !f.ransomPaid&&!f.paymentMeeting&&!f.paymentVisit&&!f.ridgeWarned&&!f.policeDetained&&!f.convoyRiding&&
    (c.canBeCaptured?.()??true);
}
function distance(c:CampaignContext){
  return Math.min(...gates.map(g=>Math.hypot(g.x-c.player.x,g.z-c.player.z)));
}
function clearPath(c:CampaignContext,x:number,z:number,toX:number,toZ:number){
  const steps=Math.ceil(Math.hypot(toX-x,toZ-z)/.48);
  for(let i=1;i<=steps;i++){
    const u=i/steps;
    if(c.streetBlocked?.(x+(toX-x)*u,z+(toZ-z)*u,.26))return false;
  }
  return true;
}
function behind(c:CampaignContext,x:number,z:number){
  const dx=x-c.player.x,dz=z-c.player.z;
  return (dx*Math.sin(c.player.heading)-dz*Math.cos(c.player.heading))/Math.max(.01,Math.hypot(dx,dz));
}

export function ridgeWarning(){
  const frontage=exhibitStreet([{
    at:{x:638.07,z:5411.98,name:hospital.name},yaw:1.76,
    show:c=>!!c.state.flags.ridgeWarned,
    build(){
      const sign=exhibit();
      sign.box(0x31464c,0,.923,0,.081,1.846,.091);
      sign.box(0x8e9287,0,.041,0,.19,.082,.18);
      sign.box(0x203f44,0,2.05,0,1.56,.39,.07);
      sign.sign(0,2.05,.037,1.50,.33,"HOSPITAL DO LEME","#234e50","#e4efea");
      return sign;
    },
  }]);
  const crew:CastPerson[]=[];
  let time=0,retry=0;
  let swing:{person:CastPerson;left:number}|undefined;
  function clear(){
    for(const person of crew)person.dispose();
    crew.length=0;time=retry=0;swing=undefined;
  }
  function capture(c:CampaignContext){
    c.state.flags.ridgeCaptured=true;
    c.state.flags.compoundReached=true;
    c.save();
    clear();
  }
  function actions(c:CampaignContext):MissionAction[]{
    if(!time||!eligible(c)||c.player.mode!=="foot"||c.state.flags.ridgeCaptured)return [];
    return gates.map(at=>({at,label:"Surrender to Os Corujas",radius,use(ctx){
      if(eligible(ctx)&&ctx.player.mode==="foot"&&distance(ctx)<=radius)capture(ctx);
    }}));
  }
  function spawn(c:CampaignContext){
    const {x,z,heading}=c.player,y=c.ground(x,z);
    for(const [angle,range] of [[-.55,5.8],[.55,5.8],[-1.08,5.8],[1.08,5.8],[-.28,5.8],[.28,5.8],[-.11,5.1],[.11,6.8]]){
      const yaw=heading+angle;
      const px=x-range*Math.sin(yaw),pz=z+range*Math.cos(yaw),py=c.ground(px,pz);
      if(Math.abs(py-y)>3.5||crew.some(p=>Math.hypot(p.root.position.x-px,p.root.position.z-pz)<1.5)||
          !clearPath(c,px,pz,x,z)||c.streetBlocked?.(px,pz,.29))continue;
      const person=new CastPerson(crew.length?"coruja-rider":"coruja-big","coruja",c.scene,crew.length+3);
      person.root.position.set(px,py,pz);
      person.root.rotation.y=Math.atan2(x-px,z-pz);
      person.forced=true;
      person.pose="walk";
      person.speed=.79;
      crew.push(person);
      if(crew.length===2)break;
    }
  }
  function update(c:CampaignContext,dt:number){
    frontage.update(c,dt);
    if(c.state.flags.ridgeCaptured)return true;
    if(!eligible(c)||c.player.mode!=="foot"||distance(c)>radius){clear();return false;}
    time+=dt;
    if(crew.length<2&&time>.6&&(retry-=dt)<=0){spawn(c);retry=1;}
    const {x,z}=c.player;
    for(const person of crew){
      const p=person.root.position,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      const rear=behind(c,p.x,p.z)<-.4;
      if(swing?.person===person){
        if(d>1.65||!rear||!clearPath(c,p.x,p.z,x,z)){
          swing=undefined;
          person.pose="idle";
        }else if((swing.left-=dt)<=0){
          capture(c);
          return true;
        }
        continue;
      }
      if(!swing&&person.actor&&time>=3&&d<1.38&&rear&&clearPath(c,p.x,p.z,x,z)){
        swing={person,left:.24};
        person.pose="punch";
        person.swing={clip:"hookR",key:time};
        continue;
      }
      const stop=rear?1.16:1.75;
      const step=Math.min(Math.max(0,d-stop),1.63*dt);
      if(step<=0){person.pose="idle";continue;}
      const nx=p.x+(dx/d)*step,nz=p.z+(dz/d)*step;
      if(c.streetBlocked?.(nx,nz,.28)||crew.some(other=>other!==person&&Math.hypot(other.root.position.x-nx,other.root.position.z-nz)<.58)){
        person.pose="idle";
        continue;
      }
      p.set(nx,c.ground(nx,nz),nz);
      person.root.rotation.y=Math.atan2(dx,dz);
      person.pose="walk";
    }
    return false;
  }
  return {actions,update,dispose(){clear();frontage.dispose();}};
}

export function leaveHospital(c:CampaignContext){
  const {flags}=c.state;
  if(!flags.ridgeCaptured)return;
  delete flags.ridgeCaptured;
  flags.ridgeWarned=true;
  flags.ridgeBandage=true;
  flags.corujasPinned=false;
  c.state.minutes+=25;
  (c.state.notes??={})["Tomé’s warning"]="Os Corujas took me inside Alto da Coruja. I woke up at Hospital do Leme. I still need a way past that gate.";
  c.travel(hospital,hospital.yaw);
  c.recoverAtClinic?.();
  c.save();
}
