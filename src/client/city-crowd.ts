import * as T from "three/webgpu";
import type {Ped} from "../drive/street";
import {CastRagdoll} from "./cast-ragdoll";
import {CastPerson,civilianId} from "./cast-person";
import roster from "./assets/crowd/roster.json";

const foreground=roster.filter(r=>r.grade==="polished" && r.group!=="service");
export function createCityCrowd(parent:T.Object3D,peds:Ped[]) {
  const slots=new Map<Ped,CastPerson>();
  const facing=new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.PI), pivot=new T.Vector3();
  let runners=new Set<Ped>(),nextChoice=0;
  return {
    get size(){return slots.size;},
    person(p:Ped){return slots.get(p);},
    actors(){return [...runners].flatMap(p=>{const a=slots.get(p);return a?[{id:a.id,x:p.x,y:p.y,z:p.z,state:p.state}]:[];});},
    update(dt:number,x:number,z:number,jog:boolean) {
      nextChoice-=dt;
      if(nextChoice<=0){
        nextChoice=.45;
        const near=peds.filter(p=>!p.external && p.state==="walk" && p.spawn.speed>0)
          .map(p=>({p,d:(p.x-x)**2+(p.z-z)**2})).sort((a,b)=>a.d-b.d).slice(0,10);
        runners=new Set(near.map(n=>n.p));
      }
      const used=new Set([...runners].map(p=>slots.get(p)?.id));
      for(const [index,p] of peds.entries()){
        if(p.external)continue;
        let person=slots.get(p);
        if(p.state==="gone"){if(person){person.dispose();slots.delete(p);}continue;}
        if(!person){
          const officer=p.spawn.look<0;
          let id=officer?(p.spawn.look===-2?"army-":"police-")+(1+index%2):p.state==="ride"?"rafa":roster[p.spawn.look%roster.length].id;
          if(runners.has(p)){
            for(let i=0;used.has(id) && i<roster.length;i++)id=i<foreground.length?foreground[(p.spawn.look+i)%foreground.length].id:civilianId(p.spawn.look+i);
            used.add(id);
          }
          person=new CastPerson(id,officer?"officer":"street",parent,index);
          slots.set(p,person);person.ped=p;
          const actor=person;
          p.makeRagdoll=(world,velocity)=>{actor.ragdoll=new CastRagdoll(actor,p,world,velocity);};
        }
        p.jogging=jog && runners.has(p) && p.state==="walk";
        if(p.state==="walk" || p.state==="ride"){
          const pace=p.pace??p.spawn.speed*(p.panic>0?2.6:p.jogging?1.9:1);
          const crouched=p.mood==="cowering"||p.mood==="hiding"&&p.cover?.in;
          person.pose=p.stance && p.state==="walk"?p.stance:p.mood==="down"?((p.downFor??0)<1.5?"dive":"prone"):p.sprint&&pace>4?"sprint":p.state==="ride"?"seat":crouched?"cower":p.mood==="handsUp"?"handsUp":p.mood==="filming"?"film":pace>2?"jog":pace>0?"walk":"idle";
          person.speed=pace>0?pace/(pace>4?5.5:pace>2?3.1:1.4):1;
          person.root.position.set(p.x,p.y,p.z);person.root.rotation.set(0,Math.PI-p.heading,0);
        } else if(person.ragdoll){person.health=0;person.pose="idle";}
        else {
          const part=p.parts[0], torso=part?{p:part.translation(),q:part.rotation()}:p.pose[0];
          if(!torso)continue;
          person.pose="idle";person.health=0;
          person.root.quaternion.copy(torso.q).multiply(facing);
          person.root.position.copy(torso.p).add(pivot.set(0,-1.16,0).applyQuaternion(person.root.quaternion));
        }
      }
    },
    dispose(){for(const person of slots.values())person.dispose();slots.clear();}
  };
}
