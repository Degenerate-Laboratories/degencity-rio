import * as T from "three/webgpu";
import {CastPerson,civilianId,type Pose} from "./cast-person";
import {CarView,loadCarKit} from "../gyms/driving/carview";
import type {Car} from "../drive/car";
import type {Gunner} from "../drive/gunner";
import {cars,type CarSpec} from "../drive/cars";
import {dimensions,type TrafficPose} from "../world/traffic-fleet";
import roster from "./assets/crowd/roster.json";

/** The car a player is in: a city body type (drawn by the traffic batches) or a race car's spec id, its paint and lean. */
export interface NetCar {k:string;c:number;taxi?:boolean;pi?:number;ro?:number;st?:number;br?:boolean}
/**
 * What one player tells the room ten times a second: where it stands or drives, how it moves, who it is and what it
 * drives; while it throws a punch, the strike (a crowd clip) and a count that tells one from the next.
 */
export interface NetState {x:number;y:number;z:number;h:number;p:Pose;m?:string;v?:NetCar;a?:string;n?:number}
type RemoteCar={key:string;pose?:TrafficPose;view?:CarView;stub?:ReturnType<typeof stubCar>};
type Remote={person:CastPerson;model:string;car?:RemoteCar;from:NetState;to:NetState;at:number;seen:number};
const V=(o:{x:unknown;y:unknown;z:unknown})=>[o.x,o.y,o.z].every(Number.isFinite);
const poses=new Set<Pose>(["idle","walk","jog","sprint","seat","fight","punch"]),strikes=new Set(["jab","cross","hookL","hookR","upper"]);
const models=new Set(roster.map(r=>r.id));
const num=(v:unknown)=>Number.isFinite(v)?v as number:0;
function netCar(v:unknown):NetCar|undefined{
  const o=v as NetCar|undefined;
  if(typeof o?.k!=="string" || !Number.isFinite(o.c) || !(o.k in dimensions || cars.some(c=>c.id===o.k)))return;
  return {k:o.k,c:o.c,taxi:!!o.taxi,pi:num(o.pi),ro:num(o.ro),st:num(o.st),br:!!o.br};
}
/** Just enough of a sim car for CarView to draw a race car someone else drives: its pose, wheels at rest and lamps. */
function stubCar(spec:CarSpec){
  const a=spec.wheelbase*(1-spec.weightFrontBias),b=spec.wheelbase-a,y=spec.wheelR-.5;
  const wheel=(side:-1|1,z:number,front:boolean)=>({local:{x:side*spec.wheelTrack/2,y,z},front,side,flat:false,spin:0});
  const t={x:0,y:0,z:0},q=new T.Quaternion();
  return {spec,t,q,wheels:[wheel(-1,-a,true),wheel(1,-a,true),wheel(-1,b,false),wheel(1,b,false)],wheelLocal:(w:{local:object})=>w.local,
    steer:0,vLong:0,input:{brake:0},brakeLight:0,nosActive:false,backfire:0,grounded:4,speed:0,body:{translation:()=>t,rotation:()=>q}};
}
const idle={out:0} as Gunner;

/**
 * Optional online play. Joins the public room (`?room=<name>` picks another, `?solo` stays offline) and keeps trying
 * in the background with growing waits; the game never waits on it, so with no network it is the solo game.
 * Others appear as street skins; their shots are heard and seen, and frighten the local crowd.
 */
export function createNet(scene:T.Object3D,hooks:{shot(from:T.Vector3,to:T.Vector3):void;status(online:boolean,peers:number):void;
  /** Where others' city cars go to be drawn with the traffic. */
  vehicles:TrafficPose[];
  /** The sky: the player who has been in the room longest keeps everyone's hour and weather. */
  sky:{get():{hour:number;weather:string};set(hour:number,weather:string):void;release():void;night():number}}) {
  const query=new URLSearchParams(location.search);
  const room=query.get("room")??"rio",remotes=new Map<string,Remote>();
  let ws:WebSocket|undefined,wait=1000,closed=query.has("solo"),clock=0,joined=0,skyWait=0,following=0;
  const lean=new T.Euler(0,0,0,"YXZ");
  const show=()=>hooks.status(ws?.readyState===WebSocket.OPEN,remotes.size);
  function connect(){
    if(closed || ws)return;
    if(!navigator.onLine){setTimeout(connect,wait);return;}
    const url=new URL("/api/room/"+encodeURIComponent(room),location.href);url.protocol=url.protocol==="https:"?"wss:":"ws:";
    try{ws=new WebSocket(url);}catch{ws=undefined;retry();return;}
    ws.onopen=()=>{wait=1000;joined=clock;skyWait=0;show();};
    ws.onclose=lost;
    ws.onmessage=e=>{
      let m;try{m=JSON.parse(String(e.data));}catch{return;}
      if(typeof m?.id!=="string")return;
      if(m.t==="bye")drop(m.id);
      else if(m.t==="s" && V(m) && Number.isFinite(m.h))state(m.id,{x:m.x,y:m.y,z:m.z,h:m.h,p:poses.has(m.p)?m.p:"idle",m:models.has(m.m)?m.m:undefined,v:netCar(m.v),
        ...(strikes.has(m.a) && Number.isFinite(m.n) && {a:m.a,n:m.n})});
      else if(m.t==="w" && Number.isFinite(m.hr) && Number.isFinite(m.up) && ["clear","cloudy","rain"].includes(m.wx) && m.up>clock-joined){
        hooks.sky.set(m.hr,m.wx);following=clock+10;
      }
      else if(m.t==="shot" && m.from && m.to && V(m.from) && V(m.to))hooks.shot(new T.Vector3(m.from.x,m.from.y,m.from.z),new T.Vector3(m.to.x,m.to.y,m.to.z));
    };
  }
  /** The socket is gone, or as good as: forget it and the others, and try again. */
  function lost(){
    const old=ws;if(!old)return;
    old.onclose=old.onmessage=null;try{old.close();}catch{}
    ws=undefined;for(const id of [...remotes.keys()])drop(id);show();retry();
  }
  function retry(){if(!closed){setTimeout(connect,wait);wait=Math.min(wait*2,30000);}}
  function state(id:string,s:NetState){
    let r=remotes.get(id);
    if(!r){
      const model=s.m??civilianId([...id].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261));
      r={person:new CastPerson(model,"remote",scene),model,from:s,to:s,at:clock,seen:clock};remotes.set(id,r);show();
    }
    // An older client sends no model: keep its street skin.
    if(s.m && s.m!==r.model){r.person.dispose();r.person=new CastPerson(s.m,"remote",scene);r.model=s.m;}
    r.from=current(r);r.to=s;r.at=r.seen=clock;
  }
  const current=(r:Remote):NetState=>{
    const k=Math.min(1,(clock-r.at)/.1),a=r.from,b=r.to,dh=Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h));
    return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,h:a.h+dh*k,p:b.p,v:b.v,a:b.a,n:b.n};
  };
  function dropCar(r:Remote){
    const c=r.car;r.car=undefined;if(!c)return;
    if(c.pose){const i=hooks.vehicles.indexOf(c.pose);if(i>=0)hooks.vehicles.splice(i,1);}
    c.view?.group.removeFromParent();c.view=undefined;
  }
  /** Their own car as they see it: a city car joins the traffic batches, a race car gets its model once it loads. */
  function seat(r:Remote,v:NetCar){
    const c:RemoteCar={key:v.k+":"+v.c};r.car=c;
    if(v.k in dimensions){
      c.pose={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:0,wheelAngle:0,type:v.k as TrafficPose["type"],taxi:!!v.taxi,paint:v.c,braking:false,signal:0,badge:0,driverTaken:true};
      hooks.vehicles.push(c.pose);return;
    }
    const spec=cars.find(s=>s.id===v.k)!;
    void loadCarKit(spec).then(kit=>{
      if(r.car!==c)return;
      c.stub=stubCar(spec);c.view=new CarView(c.stub as unknown as Car,kit,v.c,true);scene.add(c.view.group);
    });
  }
  function drop(id:string){const r=remotes.get(id);if(!r)return;r.person.dispose();dropCar(r);remotes.delete(id);show();}
  // A dropped network leaves the socket hanging in its close: let it go at once, and try again as soon as it returns.
  const offline=lost,online=()=>{if(!ws){wait=1000;connect();}};
  addEventListener("offline",offline);addEventListener("online",online);
  connect();show();
  return {
    room,
    get online(){return ws?.readyState===WebSocket.OPEN;},
    get peers(){return remotes.size;},
    /** Others' cars drawn here, for checks. */
    get cars(){return [...remotes.values()].filter(r=>r.car?.pose||r.car?.view).map(r=>r.car!.key);},
    send(m:object){if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));},
    update(dt:number){
      clock+=dt;
      for(const [id,r] of remotes){
        if(clock-r.seen>10){drop(id);continue;}
        const s=current(r),v=s.v;
        r.person.pose=s.p;r.person.speed=s.p==="jog"?1.2:1;r.person.swing=s.a?{clip:s.a,key:s.n!}:undefined;
        r.person.root.position.set(s.x,s.y-(v?.55:0),s.z);r.person.root.rotation.set(0,Math.PI-s.h,0);
        if(r.car?.key!==(v&&v.k+":"+v.c)){dropCar(r);if(v)seat(r,v);}
        const c=r.car;if(!c || !v)continue;
        if(c.pose)Object.assign(c.pose,{x:s.x,y:s.y-.5,z:s.z,yaw:s.h,pitch:v.pi,roll:v.ro,steer:v.st,braking:v.br});
        if(c.view && c.stub){
          c.stub.t.x=s.x;c.stub.t.y=s.y;c.stub.t.z=s.z;c.stub.q.setFromEuler(lean.set(-(v.pi??0),-s.h,-(v.ro??0)));
          c.stub.steer=v.st??0;c.stub.brakeLight=v.br?1:0;c.view.night=hooks.sky.night();c.view.snap();c.view.update(1,idle,undefined,dt);
        }
      }
      if(ws?.readyState===WebSocket.OPEN && (skyWait-=dt)<=0){
        skyWait=3;const {hour,weather}=hooks.sky.get();
        ws.send(JSON.stringify({t:"w",hr:Math.round(hour*1e3)/1e3,wx:weather,up:Math.round(clock-joined)}));
      }
      if(following && clock>following){following=0;hooks.sky.release();}
    },
    dispose(){closed=true;removeEventListener("offline",offline);removeEventListener("online",online);lost();for(const id of [...remotes.keys()])drop(id);},
  };
}
