// Maré Branca, looking in from the open stern. The two shots share one company
// and one deck. All marks below are metres from yachtShot in the berth frame.
import * as T from "three/webgpu";
import {CastPerson,people} from "../client/cast-person";
import {performer} from "../story/performance";
import {charterBerth} from "../world/marina-shore";
import {VenueKit} from "../world/venue-kit";
import {bower,reach} from "./gang-wounds";
import {yachtShot} from "./police-world";
import type {CampaignContext,ShotAsset} from "./types";

const {smoothstep,lerp}=T.MathUtils;
type Actor=NonNullable<CastPerson["actor"]>;

export function yachtParty(c:CampaignContext){
  const at=yachtShot(),deck=new T.Group();
  deck.name="Maré Branca · Pluma Dourada";
  deck.position.set(at.x,at.y+.009,at.z);deck.rotation.y=charterBerth.yaw;
  c.scene.add(deck);
  c.travel({...at,name:"Maré Branca"});
  const local=(x:number,y:number,z:number)=>deck.localToWorld(new T.Vector3(x,y,z));

  // A strand tied to the canopy. Amber bulbs and reflected afternoon light
  // carry into the covered part of the deck, where the friends are dancing.
  const k=new VenueKit();
  const mount=(i:number):[number,number,number]=>[i*.34,2.45-.22*(1-(i/9)**2),3.01];
  for(let i=-9;i<=9;i++){
    if(i<9)k.beam(0x263737,mount(i),mount(i+1),.009);
    const [x,y,z]=mount(i);
    k.box(0x4f4841,x,y-.034,z,.024,.071,.024);
    k.part("ball","light",0xffd479,x,y-.088,z,.072,.086,.072);
  }
  const string=k.finish({x:0,y:0,z:0,yaw:0});deck.add(string.group);
  const bulbs=new T.PointLight(0xffd69c,8,5),bounce=new T.PointLight(0xffeee0,4,4);
  bulbs.position.set(0,2.25,2.91);bounce.position.set(-.63,2.08,5.41);deck.add(bulbs,bounce);

  const cast:CastPerson[]=[],hidden=new Set<CastPerson>();
  function guest(skin:string,name:string,x:number,z:number,yaw:number,clip:string){
    const p=new CastPerson(skin,"finale",deck,cast.length*3.8+2);
    p.root.name=name;p.root.position.set(x,0,z);p.root.rotation.y=yaw;
    p.face=p.sceneCast=p.preload=p.forced=true;p.gesture=clip;
    p.mood={happy:.85};cast.push(p);return p;
  }
  const leo=guest("leo","Léo",-.62,4.1,1.06,"samba2");
  const bruna=guest("passista-gold","Bruna",.62,4.1,-1.06,"samba3");
  const gang=c.state.track==="gang";
  const pairs=[
    [guest("dani","Dani",-1.81,2.83,.86,"samba"),guest("nando","Nando",-.99,1.62,-.54,"clap")],
    [guest(gang?"serginho":"crew-motoboy",gang?"Tiziu":"Valmir",1.88,2.84,-.91,"clap"),
      guest(gang?"carol":"bikini-ipanema",gang?"Thaís":"Ipanema",1.03,1.55,.6,"samba4")],
    [guest("bikini-arpoador","Arpoador",-1.65,.14,.86,"samba3"),guest("bikini-copacabana","Copacabana",1.54,.04,-.92,"samba")],
  ];
  for(const [a,b] of pairs){a.perform=performer(a,()=>b);b.perform=performer(b,()=>a);}

  let shot="",time=0;
  function couple(p:CastPerson,partner:CastPerson,side:number){
    const target=new T.Vector3(),lean=bower();
    const face=performer(p,()=>{
      const head=partner.actor?.bone("head");
      if(!head||shot!=="gang-bruna-date")return partner;
      head.getWorldPosition(target);
      // Their chins tip in opposite directions as they lean together.
      target.y+=side*.066;
      return target;
    });
    const front=side<0?"right":"left",far=side<0?"left":"right";
    p.perform=(a,dt)=>{
      if(shot==="gang-bruna-date"){
        const sway=Math.sin(time*2.55),close=smoothstep(time,1.35,4.3);
        lean(a,.07+.22*close+.022*sway);
        // Léo's arm around her waist, Bruna's hand on his shoulder. Their
        // near hands move together on the same beat in front of the camera.
        reach(a,far,local(-side*.15,side<0?1.10:1.425,3.95));
        turnPalm(a,far,local(-side*.3,side<0?1.09:1.41,4.0));
        const grip=local(side*.07,1.09+.08*sway+close*.12+side*.016,4.48+.05*Math.cos(time*2.55));
        reach(a,front,grip);
        turnPalm(a,front,local(-side*.08,grip.y-deck.position.y+.018,4.47));
      }
      face(a,dt);
    };
  }
  couple(leo,bruna,-1);couple(bruna,leo,1);dressForDate(bruna);

  const status:ShotAsset=()=>cast.every(p=>p.actor?.root.visible)?"ready":cast.some(p=>p.failedLoads)?"failed":"loading";
  const from=new T.Vector3(),to=new T.Vector3(),ambientAt=new T.Vector3();
  return {
    shot(id:string,t:number){
      if(id!=="gang-yacht-party"&&id!=="gang-bruna-date")return false;
      const cut=id!==shot,date=id==="gang-bruna-date";
      shot=id;time=t;
      for(const p of people){
        if(p.kind!=="district"||p.hideBody)continue;
        const v=p.root.getWorldPosition(ambientAt);
        if(Math.hypot(v.x-at.x,v.z-at.z)<15){p.hideBody=true;hidden.add(p);}
      }
      const move=smoothstep(t,0,date?12:8);
      for(const p of [leo,bruna]){
        const side=p===leo?-1:1;
        p.root.position.x=side*(date?.232:.62);
        p.root.rotation.y=-side*(date?1.34+.09*Math.sin(t*2.55):1.06);
        p.gesture=date?"idle":p===leo?"samba2":"samba3";
      }
      if(date){
        from.copy(local(lerp(-.74,.06,move),1.52+.08*move,lerp(5.96,4.96,move)));
        to.copy(local(0,1.33+.14*move,4.13));
      }else{
        from.copy(local(lerp(6.2,.63,move),lerp(3.48,1.66,move),lerp(8.78,7.72,move)));
        to.copy(local(0,1.02,lerp(2.23,3.09,move)));
      }
      if(cut)c.shot(from,to,Infinity,status,true);
      return status()!=="loading";
    },
    dispose(){
      for(const p of hidden)p.hideBody=false;
      for(const p of cast)p.dispose();
      string.dispose();bulbs.dispose();bounce.dispose();deck.removeFromParent();
    },
  };
}

// On passista-gold the wing tips are skinned partly to her head, partly to
// the arms. For the close-up, trim the back-piece in the costume's bind pose
// so no feathers stretch between joints when she reaches for his shoulder.
function dressForDate(p:CastPerson){
  const perform=p.perform!;
  let dressed:Actor|undefined;
  p.perform=(a,dt)=>{
    perform(a,dt);
    if(dressed===a)return;
    dressed=a;
    a.root.traverse(node=>{
      const mesh=node as T.SkinnedMesh;
      if(!mesh.isSkinnedMesh)return;
      const original=mesh.geometry,index=original.index,pos=original.attributes.position;
      if(!index)return;
      const wing=(i:number)=>{
        const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
        if(y<1.02)return false;
        if(y>1.4)return z<.01;
        return z<(x<.1?-.053:y>1.245?-.011:.01);
      };
      const kept:number[]=[];
      for(let i=0;i<index.count;i+=3){
        const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
        if(!wing(x)&&!wing(y)&&!wing(z))kept.push(x,y,z);
      }
      if(kept.length===index.count)return;
      const g=original.clone().setIndex(kept);mesh.geometry=g;
      a.onDispose(()=>{mesh.geometry=original;g.dispose();});
    });
  };
}

// Retain each wrist's roll while turning its fingers toward the other palm.
function turnPalm(actor:Actor,side:string,to:T.Vector3){
  const wrist=actor.bone(side+"Hand"),finger=actor.bone(side+"MiddleProximal");
  if(!wrist||!finger)return;
  const start=wrist.getWorldPosition(new T.Vector3());
  const direction=finger.getWorldPosition(new T.Vector3()).sub(start).normalize();
  const q=new T.Quaternion().setFromUnitVectors(direction,to.sub(start).normalize()).multiply(wrist.getWorldQuaternion(new T.Quaternion()));
  wrist.quaternion.copy(wrist.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
  wrist.updateWorldMatrix(false,true);
}
