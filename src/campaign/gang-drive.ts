// G2 "Carro errado" (docs/GANG-ROUTE.md §6): Léo drives Thaís and Bruna and the week's takings from Pluma Dourada to
// the quadra in the crew's old sedan. Two Coruja bikes and a silver hatchback come off Djalma Ulrich behind it; each
// girl leans out of her own window and fires at a chaser on her side within 25 m. The gunfire brings two stars, and the
// police stop at the boca: crossing its box clears the heat. The girls' health is the car's.
import * as T from "three/webgpu";
import {CastPerson} from "../client/cast-person";
import {createWeaponArt} from "../gyms/combat/weapon-art";
import type {TrafficPose} from "../world/traffic-fleet";
import {bocaBox,driveRoute,plumaKerb,quadraKerb,speedBump,viaturaStop} from "./gang-places";
import type {CampaignContext} from "./types";

/** The crew's old four-door: the car shop's plain `barca` body in dull silver, with an ordinary commuter's tune. */
export const gangCar={model:"barca",paint:0x8e9193};
const ALONGSIDE=14,SIDE_RANGE=25,CAR_HEALTH=100,SEAT_Y=.25,LEAN_OUT=.6,LEAN_UP=.32;
/** Where a failed drive starts again: the club kerb, the Figueiredo corner, the police phase on Siqueira Campos. */
export const drivePoints=[
  plumaKerb,
  {x:-574,z:6266,yaw:-.53,name:"Figueiredo de Magalhães corner"},
  {x:-858,z:5703,yaw:1.6,name:"Siqueira Campos"},
  {x:-830,z:5615,yaw:-.66,name:"Ladeira dos Tabajaras · past the boca"},
];
/** The same corner is used by a retry, a reload and the return pin in the phone. */
export const driveCheckpoint=(s:CampaignContext["state"])=>s.steps.gang===3?3:Math.min(s.steps.gangCheckpoint??0,2);
// The bark scene (screenplay 5.90): line ids by event.
const bark={start:"5.90.01",left:"5.90.02",right:"5.90.03",incoming:"5.90.04",miss:"5.90.05",countRounds:"5.90.06",brunaHit:"5.90.07",
  one:"5.90.08",two:"5.90.09",three:"5.90.10",carBehind:"5.90.11",ramChance:"5.90.12",reload:"5.90.13",trunk:"5.90.14",swerve:"5.90.15",
  crash:"5.90.16",speedBump:"5.90.17",yellow:"5.90.18",arm:"5.90.19",sirenB:"5.90.20",sirenT:"5.90.21",line:"5.90.22",wrong:"5.90.23",
  outOfCar:"5.90.24",beach:"5.90.25",kiosk:"5.90.26",inland:"5.90.27",horn:"5.90.28"} as const;

type Chaser={kind:"bike"|"hatch";pose:TrafficPose;rider?:CastPerson;health:number;lag:number;side:number;wide:number;weave:number;cool:number;down:number;lost:boolean};
type Girl={who:"Thaís"|"Bruna";side:-1|1;p:CastPerson;gun:T.Object3D;cool:number;shots:number;reload:number;aim:number;hits:number};
type TrailPoint={x:number;z:number;yaw:number;s:number};
const pose=(type:TrafficPose["type"],paint:number):TrafficPose=>({x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:0,wheelAngle:0,type,taxi:false,paint,braking:false,signal:0,badge:0,driverTaken:true});

export function gangDrive(c:CampaignContext,events:{failed(why:string):void;boca():void}){
  const s=c.state;
  let girls:Girl[]=[],chasers:Chaser[]=[],trail:TrailPoint[]=[];
  let carPose:{x:number;y:number;z:number;yaw:number}|undefined,lastSpeed=0,yawWas:number|undefined;
  let time=0,startedAt=0,countAt=0,talkUntil=0,outOfCar=0,stopped=0,wrongFor=0,lastLegDistance=Infinity,starsSeen=0,shotFired=false,heatAt=0;
  const carVel={x:0,z:0};
  let viaturaOn=false;
  const once=new Set<string>(),cooled=new Map<string,number>();
  const viatura=pose("viatura",0xf2f2f2);
  let viaturaUntil=0;
  const say=(id:string,priority=false,cooldown=0)=>{
    if(!priority&&time<talkUntil)return false;
    if(cooldown&&(cooled.get(id)??-Infinity)>time)return false;
    const seconds=c.sayLine?.(id)??0;
    talkUntil=time+Math.max(1.6,seconds+.5);
    if(cooldown)cooled.set(id,time+cooldown);
    return true;
  };
  const sayOnce=(id:string,priority=false)=>{if(once.has(id))return;if(say(id,priority))once.add(id);};
  const vehicles=()=>c.roadVehicles;
  function show(p:TrafficPose,on:boolean){
    const list=vehicles();if(!list)return;
    const i=list.indexOf(p);
    if(on&&i<0)list.push(p);else if(!on&&i>=0)list.splice(i,1);
  }
  function makeGirls(){
    if(girls.length)return;
    girls=(["Thaís","Bruna"] as const).map((who,i)=>{
      // "passenger": the car's own sweep for people in its path passes over them (as "campaign" cast, the sedan ran its
      // own passengers down the moment it moved, and they lay on the road behind it as ragdolls).
      const p=new CastPerson(who==="Thaís"?"carol":"passista-gold","passenger",c.scene,71+i);
      p.forced=true;p.pose="seat";
      const gun=createWeaponArt("sidearm");gun.visible=false;
      p.perform=actor=>{
        const hand=actor.bone("rightHand");
        if(hand&&gun.parent!==hand){hand.add(gun);gun.position.set(.02,.04,.06);gun.rotation.set(0,Math.PI/2,Math.PI/2);gun.scale.setScalar(1);}
      };
      return {who,side:(i?1:-1) as -1|1,p,gun,cool:1+i*.4,shots:0,reload:0,aim:0,hits:0};
    });
  }
  function dropGirls(){for(const g of girls){g.gun.removeFromParent();g.p.dispose();}girls=[];}
  function makeChasers(at:{x:number;z:number;yaw:number}){
    clearChasers();
    trail=[{x:at.x,z:at.z,yaw:at.yaw,s:0}];
    chasers=[
      // They come off Djalma Ulrich behind the car and close over the first seconds.
      {kind:"bike",pose:pose("bike",0x1d1d1f),health:160,lag:42,side:-1,wide:2.4,weave:7,cool:4,down:0,lost:false},
      {kind:"bike",pose:pose("bike",0x8a1f1f),health:160,lag:52,side:1,wide:2.4,weave:9,cool:5,down:0,lost:false},
      {kind:"hatch",pose:pose("hatch",0xc4c7cb),health:260,lag:64,side:1,wide:2.9,weave:11,cool:6,down:0,lost:false},
    ];
    for(const [i,ch] of chasers.entries()){
      if(ch.kind==="bike"){
        const r=new CastPerson("coruja-rider","coruja",c.scene,90+i);
        r.pose="seat";r.motorcycleClip="motorcycle";ch.rider=r;
      }
      place(ch);show(ch.pose,true);
    }
  }
  function clearChasers(){for(const ch of chasers){show(ch.pose,false);ch.rider?.dispose();}chasers=[];}
  const alive=()=>chasers.filter(ch=>ch.health>0&&!ch.lost);
  function trailAt(along:number){
    if(trail.length<2){const t=trail[0];return t?{x:t.x,z:t.z,yaw:t.yaw}:{x:0,z:0,yaw:0};}
    const end=trail[trail.length-1].s,want=Math.max(trail[0].s,Math.min(end,along));
    let i=trail.length-1;while(i>0&&trail[i-1].s>want)i--;
    const a=trail[Math.max(0,i-1)],b=trail[i],t=b.s>a.s?(want-a.s)/(b.s-a.s):0;
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:b.yaw};
  }
  function place(ch:Chaser,dt=0){
    const end=trail[trail.length-1]?.s??0;
    let x:number,z:number,yaw:number;
    if(carPose&&ch.lag<ALONGSIDE){
      // Closed up, they ride a lane over, level with the back doors: where the girls can hit them and the chase camera sees them.
      const car=carPose,fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw),rx=Math.cos(car.yaw),rz=Math.sin(car.yaw);
      x=car.x-fx*ch.lag+rx*ch.side*ch.wide;z=car.z-fz*ch.lag+rz*ch.side*ch.wide;yaw=car.yaw;
    }else{
      // Further back they keep to the road the car has driven. Before it has gone anywhere they wait behind it.
      const at=trailAt(end-ch.lag),back=end-ch.lag<(trail[0]?.s??0)?(trail[0].s-(end-ch.lag)):0;
      const fx=Math.sin(at.yaw),fz=-Math.cos(at.yaw),rx=Math.cos(at.yaw),rz=Math.sin(at.yaw);
      x=at.x-fx*back+rx*ch.side*1.1;z=at.z-fz*back+rz*ch.side*1.1;yaw=at.yaw;
    }
    // They steer for the spot rather than jump to it, so a hard swerve of the car closes on a bike.
    const p=ch.pose;
    if(dt>0&&Math.hypot(x-p.x,z-p.z)<25){
      const k=Math.min(1,dt*3.5),nx=p.x+carVel.x*dt,nz=p.z+carVel.z*dt;
      x=nx+(x-nx)*k;z=nz+(z-nz)*k;
    }
    Object.assign(p,{x,z,y:c.ground(x,z),yaw,roll:0});
  }
  function hitChaser(ch:Chaser,damage:number){
    ch.health-=damage;
    if(ch.health>0)return false;
    ch.down=0;ch.pose.roll=ch.kind==="bike"?1.35:0;ch.pose.braking=true;
    if(ch.rider){ch.rider.pose="ko";ch.rider.motorcycleClip=undefined;ch.rider.health=0;}
    return true;
  }
  /** The car Léo drives now, if it is the crew's sedan. */
  function inSedan(){const car=c.car?.();return car&&car.model===gangCar.model?car:undefined;}
  function seat(g:Girl,car:{x:number;y:number;z:number;yaw:number},firing:boolean,target?:Chaser){
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw),rx=Math.cos(car.yaw),rz=Math.sin(car.yaw);
    // Leaning out of the rear window: sat on the sill, legs inside, chest and arms out above the roof line.
    const out=firing?LEAN_OUT:.42,back=-.62;
    const x=car.x+fx*back+rx*g.side*out,z=car.z+fz*back+rz*g.side*out;
    g.p.root.position.set(x,car.y+(firing?LEAN_UP:SEAT_Y),z);
    if(firing&&target){
      g.p.pose="idle";g.p.gesture=g.aim>0?"rifleFire":"rifleAim";g.gun.visible=true;
      g.p.root.rotation.y=Math.atan2(target.pose.x-x,target.pose.z-z);
    }else{
      g.p.pose="seat";g.p.gesture=undefined;g.gun.visible=false;g.p.root.rotation.y=Math.PI-car.yaw;
    }
  }
  function fire(g:Girl,car:{x:number;y:number;z:number;yaw:number},dt:number){
    g.aim=Math.max(0,g.aim-dt);
    if(g.reload>0){g.reload-=dt;seat(g,car,false);return;}
    const rx=Math.cos(car.yaw),rz=Math.sin(car.yaw);
    const target=alive().map(ch=>({ch,d:Math.hypot(ch.pose.x-car.x,ch.pose.z-car.z),side:(ch.pose.x-car.x)*rx+(ch.pose.z-car.z)*rz}))
      .filter(t=>t.d<SIDE_RANGE&&Math.sign(t.side)===g.side&&Math.abs(t.side)>.6).sort((a,b)=>a.d-b.d)[0];
    seat(g,car,!!target,target?.ch);
    if(!target)return;
    if(target.ch.kind==="hatch")sayOnce(bark.carBehind);
    else sayOnce(g.side<0?bark.left:bark.right);
    if((g.cool-=dt)>0)return;
    g.cool=g.who==="Thaís"?1+Math.random()*.5:.8+Math.random()*.6;g.aim=.25;g.shots++;
    if(!shotFired){shotFired=true;c.wanted?.(2);if(s.steps.gangLeg===1)sayOnce(bark.kiosk,true);}
    const from={x:g.p.root.position.x,y:g.p.root.position.y+1.35,z:g.p.root.position.z};
    // Thaís hits more than Bruna; both less at range.
    const struck=Math.random()<(g.who==="Thaís"?.45:.35)*Math.max(.35,Math.min(1,1.2-target.d/SIDE_RANGE));
    const to=struck?{x:target.ch.pose.x,y:target.ch.pose.y+1,z:target.ch.pose.z}:{x:target.ch.pose.x+(Math.random()-.5)*3,y:target.ch.pose.y+.3,z:target.ch.pose.z+(Math.random()-.5)*3};
    c.incoming?.(from,to);
    if(struck){
      g.hits++;s.steps.gangHits=(s.steps.gangHits??0)+1;
      if(hitChaser(target.ch,g.who==="Thaís"?34:30)){
        if(g.who==="Bruna")say(bark.brunaHit,true);
        else say([bark.one,bark.two,bark.three][Math.min(2,(s.steps.gangThaisKills=(s.steps.gangThaisKills??0)+1)-1)],true);
      }
    }else if(g.who==="Bruna"&&Math.random()<.5&&say(bark.miss,false,14))countAt=time+2.8;
    if(g.shots%7===0){g.reload=1.6;if(g.who==="Thaís")say(bark.reload,false,15);}
  }
  function chaserFire(ch:Chaser,car:{x:number;y:number;z:number;yaw:number},dt:number){
    const d=Math.hypot(ch.pose.x-car.x,ch.pose.z-car.z);
    if(d>30||(ch.cool-=dt)>0)return;
    ch.cool=1.3+Math.random()*1.2;
    if(!shotFired){shotFired=true;c.wanted?.(2);}
    const from={x:ch.pose.x,y:ch.pose.y+1.3,z:ch.pose.z},hit=Math.random()<.3;
    const to={x:car.x+(Math.random()-.5)*(hit?1.2:5),y:car.y+(hit?1:.4),z:car.z+(Math.random()-.5)*(hit?1.2:5)};
    c.incoming?.(from,to);
    if(!hit)return;
    const health=s.steps.gangCar=Math.max(0,(s.steps.gangCar??CAR_HEALTH)-(ch.kind==="hatch"?1.8:1.4));
    const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw),behind=(ch.pose.x-car.x)*fx+(ch.pose.z-car.z)*fz<-2;
    if(health<45&&!once.has(bark.arm))sayOnce(bark.arm,true);
    else if(behind)say(bark.trunk,false,25);
    else say(bark.incoming,false,18);
  }
  function update(dt:number){
    time+=dt;
    const car=inSedan(),step=s.steps.gang??0;
    if(car){
      if(carPose&&dt>0){carVel.x=(car.x-carPose.x)/dt;carVel.z=(car.z-carPose.z)/dt;if(Math.hypot(carVel.x,carVel.z)>60)carVel.x=carVel.z=0;}
      carPose={x:car.x,y:car.y,z:car.z,yaw:car.yaw};
      const last=trail[trail.length-1];
      if(last&&Math.hypot(car.x-last.x,car.z-last.z)>1.2)trail.push({x:car.x,z:car.z,yaw:car.yaw,s:last.s+Math.hypot(car.x-last.x,car.z-last.z)});
      if(trail.length>400)trail.splice(0,trail.length-400);
    }else carVel.x=carVel.z=0;
    const kmh=Math.abs(c.player.speedKmh);
    // The girls ride in the sedan, wherever Léo has left it.
    // The chasers keep to the road behind the car: the trail it has driven. Nobody shoots until the car pulls away
    // (after a reload the world can take a minute to load around a parked sedan).
    const end=trail[trail.length-1]?.s??0,rolling=end>8;
    if(carPose){makeGirls();for(const g of girls)if(car&&step===2&&rolling&&time-startedAt>3)fire(g,carPose,dt);else seat(g,carPose,false);}
    for(const [i,ch] of chasers.entries()){
      if(ch.health<=0){
        if((ch.down+=dt)>9||Math.hypot(ch.pose.x-c.player.x,ch.pose.z-c.player.z)>140){show(ch.pose,false);ch.rider?.dispose();ch.rider=undefined;ch.lost=true;}
        else if(ch.rider&&!ch.rider.ragdoll)ch.rider.root.position.set(ch.pose.x+Math.cos(ch.pose.yaw)*1.2,ch.pose.y,ch.pose.z+Math.sin(ch.pose.yaw)*1.2);
        continue;
      }
      if(ch.lost)continue;
      // A rider knocked off his seat (any car's sweep floors whoever is in its path): the bike goes down with him. If it
      // was the sedan, at speed and close, Léo rammed him.
      if(ch.rider&&ch.rider.health<=0){
        hitChaser(ch,999);
        if(car&&kmh>15&&Math.hypot(ch.pose.x-car.x,ch.pose.z-car.z)<4.5){s.flags.gangRammed=true;say(bark.brunaHit,true);}
        continue;
      }
      // Changing sides, they drop back and cross behind the car, never through it.
      if((ch.weave-=dt)<=0){ch.weave=ch.kind==="bike"?6+Math.random()*4:12+Math.random()*6;ch.side=-ch.side as number;ch.lag=Math.max(ch.lag,7);}
      // The bikes come up level with the back doors and drop back; the hatchback sits off the rear quarter.
      const close=ch.kind==="bike"?1+3*(.5+.5*Math.sin(time*.6+i*2)):6+3*(.5+.5*Math.sin(time*.4));
      if(ch.kind==="bike")ch.wide=2.25+.45*(.5+.5*Math.sin(time*.9+i*1.7));
      const cap=(ch.kind==="bike"?33:30)*dt,moved=car?kmh/3.6*dt:0;
      // Until the car pulls away they wait where they are, behind it.
      const advance=rolling?Math.min(cap,Math.max(0,moved+Math.max(-4,Math.min(7,(ch.lag-close)*.9))*dt)):moved;
      ch.lag=Math.max(close*.6,ch.lag+moved-advance);
      if(rolling&&end<60&&ch.lag>close)ch.lag=Math.max(close,ch.lag-3*dt);
      if(ch.lag>130){ch.lost=true;show(ch.pose,false);ch.rider?.dispose();ch.rider=undefined;continue;}
      place(ch,dt);
      ch.pose.wheelAngle+=kmh/3.6*dt/.33;
      if(ch.rider){ch.rider.root.position.set(ch.pose.x,ch.pose.y+.026,ch.pose.z);ch.rider.root.rotation.set(0,Math.PI-ch.pose.yaw,0);}
      if(car&&step===2&&rolling){
        chaserFire(ch,carPose!,dt);
        // A bike alongside is knocked down by the door.
        const d=Math.hypot(ch.pose.x-car.x,ch.pose.z-car.z);
        if(ch.kind==="bike"&&d<3.2&&kmh>15){sayOnce(bark.ramChance);}
        if(ch.kind==="bike"&&d<2.3&&kmh>18){s.flags.gangRammed=true;hitChaser(ch,999);say(bark.brunaHit,true);}
      }
    }
    if(countAt&&time>countAt){countAt=0;say(bark.countRounds,true,20);}
    if(step===2&&car){
      // Leg 1 is the Atlântica from the start: the beach is on the right as soon as the car is rolling.
      if(time-startedAt>4&&kmh>15&&(s.steps.gangLeg??1)===1)sayOnce(bark.beach);
      // The police stay on the car while it is out on the avenues; only the boca clears them.
      if(shotFired&&(heatAt-=dt)<=0){heatAt=1;c.wanted?.(2);}
      // A crash: speed gone in a moment.
      if(lastSpeed-kmh>28&&lastSpeed>35){say(bark.crash,true,30);s.steps.gangCar=Math.max(0,(s.steps.gangCar??CAR_HEALTH)-6);}
      lastSpeed=kmh;
      if(yawWas!==undefined&&kmh>45){const turn=Math.abs(Math.atan2(Math.sin(car.yaw-yawWas),Math.cos(car.yaw-yawWas)))/Math.max(dt,1e-3);if(turn>1.4)say(bark.swerve,false,30);}
      yawWas=car.yaw;
      // Stopped with a chaser close, once the car is under way: a light, or a man who stops on yellow.
      const close=alive().some(ch=>Math.hypot(ch.pose.x-car.x,ch.pose.z-car.z)<30);
      if(kmh<3&&close&&end>60&&time-startedAt>8){if((stopped+=dt)>2.5&&!s.flags.gangStoppedOnYellow){s.flags.gangStoppedOnYellow=true;say(bark.yellow,true);c.save();}}else stopped=0;
      const stars=c.stars?.()??0;
      if(stars>=2&&starsSeen<2){say(bark.sirenB,true);sayOnce(bark.sirenT);}
      starsSeen=stars;
      if(!alive().length&&chasers.length&&(s.steps.gangCheckpoint??0)<2){s.steps.gangCheckpoint=2;c.save();}
      // The guided line: each corner reached moves the marker on.
      const leg=s.steps.gangLeg??1,next=driveRoute[Math.min(leg,driveRoute.length-1)],dist=Math.hypot(car.x-next.x,car.z-next.z);
      if(dist<28&&leg<driveRoute.length-1){
        s.steps.gangLeg=leg+1;lastLegDistance=Infinity;
        if(leg===1){sayOnce(bark.inland,true);s.steps.gangCheckpoint=Math.max(1,s.steps.gangCheckpoint??0);}
        c.save();
      }else{
        if(dist>lastLegDistance+.05&&kmh>20)wrongFor+=dt;else wrongFor=Math.max(0,wrongFor-dt*2);
        if(wrongFor>7){say(bark.wrong,false,25);wrongFor=0;}
        lastLegDistance=dist;
      }
      if(Math.hypot(car.x-speedBump.x,car.z-speedBump.z)<28)sayOnce(bark.speedBump);
      if(Math.hypot(car.x-bocaBox.x,car.z-bocaBox.z)<45)sayOnce(bark.horn);
      // The boca: the police line.
      if(Math.hypot(car.x-bocaBox.x,car.z-bocaBox.z)<bocaBox.r){
        const wanted=(c.stars?.()??0)>0;
        c.clearHeat?.();viaturaUntil=time+(wanted?40:20);
        if(wanted)say(bark.line,true);
        clearChasers();events.boca();
      }
    }
    // Léo out of the car with chasers alive: fifteen seconds, then the drive is lost.
    if(step===2&&!car&&carPose&&alive().length){
      if(outOfCar===0)say(bark.outOfCar,true);
      if((outOfCar+=dt)>15){outOfCar=0;events.failed("Léo left the car with the Corujas on it.");return;}
    }else outOfCar=0;
    if(step===2&&(s.steps.gangCar??CAR_HEALTH)<=0){events.failed("The sedan is shot to pieces.");return;}
    // The viatura held at the speed bump, its lights going.
    const held=time<viaturaUntil||step===3,away=Math.hypot(c.player.x-viaturaStop.x,c.player.z-viaturaStop.z);
    if(held){Object.assign(viatura,{x:viaturaStop.x,z:viaturaStop.z,y:c.ground(viaturaStop.x,viaturaStop.z),yaw:viaturaStop.yaw,flash:1+Math.floor(time*3)%2,braking:true});}
    // It pulls up only once the sedan is clear of its spot, so it never appears on top of the car.
    viaturaOn=held&&away<260&&(viaturaOn||away>14);
    show(viatura,viaturaOn);
  }
  /** A fresh run of the drive from a recovery point: a new sedan, full health, the chasers behind it (not in the police phase). */
  function start(point=driveCheckpoint(s)){
    const at=s.steps.gang===3?drivePoints[3]:drivePoints[Math.min(point,2)];
    c.travel({...at},at.yaw,s.bikePlace);
    c.spawnCar?.(gangCar.model,at,gangCar.paint,true);
    s.steps.gangCar=CAR_HEALTH;
    if(s.steps.gang===2&&point===0)s.steps.gangLeg=1;
    else if(s.steps.gang===2&&point===1)s.steps.gangLeg=2;
    else if(s.steps.gang===2)s.steps.gangLeg=3;
    trail=[];carPose={x:at.x,y:c.ground(at.x,at.z),z:at.z,yaw:at.yaw};shotFired=false;starsSeen=0;outOfCar=0;stopped=0;heatAt=0;
    if(s.steps.gang===2&&point<2)makeChasers(at);else clearChasers();
    if(s.steps.gang===2&&point>=2)c.wanted?.(2);
    once.clear();talkUntil=time+.5;startedAt=time;
    if(s.steps.gang===2&&point===0)say(bark.start,true);
    c.save();
  }
  /** Skip travel (Enter while driving): the sedan jumps to the next corner of the line, chasers and all. */
  function skip(){
    const car=inSedan(),step=s.steps.gang??0;
    if(step!==2&&step!==3)return false;
    // On foot, the skip puts Léo back behind the wheel at the last point, with the girls.
    if(!car){start();return true;}
    const leg=step===3?driveRoute.length-1:s.steps.gangLeg??1,to=driveRoute[Math.min(leg,driveRoute.length-1)];
    const after=driveRoute[Math.min(leg+1,driveRoute.length-1)],yaw=Math.atan2(after.x-to.x,-(after.z-to.z));
    // The boca is crossed on the way up the Ladeira: land past it, so the police line is passed.
    const target=leg===driveRoute.length-2?{x:-840,z:5602,yaw:-.79}:leg===driveRoute.length-1?{...quadraKerb}:{x:to.x,z:to.z,yaw};
    c.moveCar?.(target);
    if(leg===driveRoute.length-2){c.clearHeat?.();clearChasers();viaturaUntil=time+30;events.boca();}
    trail=[{x:target.x,z:target.z,yaw:target.yaw,s:0}];
    for(const ch of alive()){ch.lag=Math.max(ch.lag,14);place(ch);}
    if(step===2&&leg<driveRoute.length-1){s.steps.gangLeg=leg+1;if(leg===1)s.steps.gangCheckpoint=Math.max(1,s.steps.gangCheckpoint??0);}
    c.save();return true;
  }
  return {
    update,start,skip,
    get carPose(){return carPose;},
    get girls(){return girls.map(g=>g.p);},
    get chasers(){return chasers.map(ch=>({kind:ch.kind,x:ch.pose.x,z:ch.pose.z,health:ch.health,lost:ch.lost}));},
    /** For checks: a hit on the nearest live chaser, as one of the girls would land it. */
    leaveCar(){if(carPose)for(const g of girls)seat(g,carPose,false);},
    takeGirls(){const out=girls;girls=[];return out.map(g=>{g.gun.removeFromParent();return g.p;});},
    roadUsers(out:{x:number;y:number;z:number}[]){for(const ch of alive())out.push(ch.pose);},
    dispose(suspending=false){
      clearChasers();dropGirls();show(viatura,false);viaturaOn=false;
      // A pursuit scripted by the car job should end with the chasers.
      if(suspending&&s.steps.gang===2&&(shotFired||driveCheckpoint(s)===2)&&c.stars?.()===2)c.clearHeat?.();
    },
    get gangCarHealth(){return s.steps.gangCar??CAR_HEALTH;},
    rearm(){for(const g of girls){g.shots=0;g.reload=0;}},
    sedanIn:()=>!!inSedan(),
    hitChaser:(i:number)=>chasers[i]?hitChaser(chasers[i],999):false,
  };
}
