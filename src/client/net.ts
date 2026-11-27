import * as T from "three/webgpu";
import {CastPerson,civilianId,type Pose} from "./cast-person";

/** What one player tells the room ten times a second: where it stands or drives, and how it moves. */
export interface NetState {x:number;y:number;z:number;h:number;p:Pose;car?:boolean}
type Remote={person:CastPerson;body:T.Mesh;from:NetState;to:NetState;at:number;seen:number};
const V=(o:{x:unknown;y:unknown;z:unknown})=>[o.x,o.y,o.z].every(Number.isFinite);
const poses=new Set<Pose>(["idle","walk","jog","sprint","seat"]);

/**
 * Optional online play. Joins the public room (`?room=<name>` picks another, `?solo` stays offline) and keeps trying
 * in the background with growing waits; the game never waits on it, so with no network it is the solo game.
 * Others appear as street skins; their shots are heard and seen, and frighten the local crowd.
 */
export function createNet(scene:T.Object3D,hooks:{shot(from:T.Vector3,to:T.Vector3):void;status(online:boolean,peers:number):void}) {
  const query=new URLSearchParams(location.search);
  const room=query.get("room")??"rio",remotes=new Map<string,Remote>();
  let ws:WebSocket|undefined,wait=1000,closed=query.has("solo"),clock=0;
  const car=new T.MeshStandardMaterial({color:0x39e6ff,roughness:.5});
  const show=()=>hooks.status(ws?.readyState===WebSocket.OPEN,remotes.size);
  function connect(){
    if(closed || ws)return;
    if(!navigator.onLine){setTimeout(connect,wait);return;}
    const url=new URL("/api/room/"+encodeURIComponent(room),location.href);url.protocol=url.protocol==="https:"?"wss:":"ws:";
    try{ws=new WebSocket(url);}catch{ws=undefined;retry();return;}
    ws.onopen=()=>{wait=1000;show();};
    ws.onclose=lost;
    ws.onmessage=e=>{
      let m;try{m=JSON.parse(String(e.data));}catch{return;}
      if(typeof m?.id!=="string")return;
      if(m.t==="bye")drop(m.id);
      else if(m.t==="s" && V(m) && Number.isFinite(m.h))state(m.id,{x:m.x,y:m.y,z:m.z,h:m.h,p:poses.has(m.p)?m.p:"idle",car:!!m.car});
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
      const seed=[...id].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261);
      const person=new CastPerson(civilianId(seed),"remote",scene,seed);
      // ponytail: someone driving shows as a plain body round its seat; draw their real car once cars are networked.
      const body=new T.Mesh(new T.BoxGeometry(1.9,1.1,4.3),car);body.visible=false;scene.add(body);
      r={person,body,from:s,to:s,at:clock,seen:clock};remotes.set(id,r);show();
    }
    r.from=current(r);r.to=s;r.at=r.seen=clock;
  }
  const current=(r:Remote):NetState=>{
    const k=Math.min(1,(clock-r.at)/.1),a=r.from,b=r.to,dh=Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h));
    return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,h:a.h+dh*k,p:b.p,car:b.car};
  };
  function drop(id:string){const r=remotes.get(id);if(!r)return;r.person.dispose();r.body.removeFromParent();r.body.geometry.dispose();remotes.delete(id);show();}
  // A dropped network leaves the socket hanging in its close: let it go at once, and try again as soon as it returns.
  const offline=lost,online=()=>{if(!ws){wait=1000;connect();}};
  addEventListener("offline",offline);addEventListener("online",online);
  connect();show();
  return {
    room,
    get online(){return ws?.readyState===WebSocket.OPEN;},
    get peers(){return remotes.size;},
    send(m:object){if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));},
    update(dt:number){
      clock+=dt;
      for(const [id,r] of remotes){
        if(clock-r.seen>10){drop(id);continue;}
        const s=current(r);
        r.person.pose=s.p;r.person.speed=s.p==="jog"?1.2:1;
        r.person.root.position.set(s.x,s.y-(s.car?.55:0),s.z);r.person.root.rotation.set(0,Math.PI-s.h,0);
        r.body.visible=!!s.car;r.body.position.set(s.x,s.y,s.z);r.body.rotation.set(0,-s.h,0);
      }
    },
    dispose(){closed=true;removeEventListener("offline",offline);removeEventListener("online",online);lost();for(const id of [...remotes.keys()])drop(id);car.dispose();},
  };
}
