import {noCivilianWalks} from "../world/base-zones";
import * as T from "three/webgpu";
import type {Ped} from "../drive/street";
import {hasRaidBody} from "./raid-body";
import {CastRagdoll} from "./cast-ragdoll";
import {CastPerson,adultOnly,civilianId,people} from "./cast-person";
import {swingKinds,type Street} from "../drive/street";
import {roster} from "./street-roster";

const shown=roster.filter(r=>!adultOnly.has(r.group));
const foreground=shown.filter(r=>r.grade==="polished" && r.group!=="service");
// Scripted crowds (promenade, district residents, plaza, race spectators) walk fixed rails. Near trouble they are
// handed to the street sim, so every civilian on screen reacts with the same brain.
export const scripted=new Set(["promenade","district","plaza","spectator","sunbather"]);
export function createCityCrowd(parent:T.Object3D,street:Street) {
  const peds=street.peds;
  const slots=new Map<Ped,CastPerson>();
  const facing=new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.PI), pivot=new T.Vector3();
  let runners=new Set<Ped>(),nextChoice=0;
  return {
    get size(){return slots.size;},
    person(p:Ped){return slots.get(p);},
    /** True when a wall stands between a fright at a and someone at b, who then neither hears nor sees it. */
    shield:undefined as ((ax:number,az:number,bx:number,bz:number)=>boolean)|undefined,
    /** Hand every live scripted walker within `radius` to the street sim, keeping its rig, wounds and health. */
    adopt(x:number,z:number,radius:number){
      for(const person of people){
        if(!scripted.has(person.kind) || person.adopted || person.ped || person.health<=0 || !person.visible)continue;
        const at=person.position;
        if((at.x-x)**2+(at.z-z)**2>radius*radius||this.shield?.(x,z,at.x,at.z))continue;
        // ponytail: a 12 m route along the way it faced; after the fright it walks back and paces that.
        const {x:fx,z:fz}=person.root.getWorldDirection(pivot);
        const ped=peds[street.addPed({ax:at.x,az:at.z,bx:at.x+fx*12,bz:at.z+fz*12,y:at.y,speed:1.2,look:person.variant})];
        person.adopted=true;person.ped=ped;person.home=person.root.parent??undefined;parent.attach(person.root);slots.set(ped,person);
        ped.makeRagdoll=(world,velocity)=>{person.ragdoll=new CastRagdoll(person,ped,world,velocity);};
      }
    },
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
        // Calm again and back where it was: hand it back to its own crowd (a sunbather to its towel, a walker to its route).
        if(person?.adopted && person.home && p.state==="walk" && !p.mood && p.panic<=0 && street.time-(p.scaredAt??0)>8){
          slots.delete(p);street.releasePed(p);
          person.home.attach(person.root);Object.assign(person,{adopted:false,ped:undefined,home:undefined});
          continue;
        }
        if(p.state==="gone"){if(person){if(!hasRaidBody(person))person.dispose();slots.delete(p);}continue;}
        if(!person){
          const officer=p.spawn.look<0;
          let id=officer?(p.spawn.look===-2?"army-":"police-")+(1+index%2):p.state==="ride"?"rafa":shown[p.spawn.look%shown.length].id;
          if(runners.has(p)){
            for(let i=0;used.has(id) && i<roster.length;i++)id=i<foreground.length?foreground[(p.spawn.look+i)%foreground.length].id:civilianId(p.spawn.look+i);
            used.add(id);
          }
          person=new CastPerson(id,officer?"officer":"street",parent,index);
          slots.set(p,person);person.ped=p;
          const actor=person;
          p.makeRagdoll=(world,velocity)=>{actor.ragdoll=new CastRagdoll(actor,p,world,velocity);};
        }
        person.root.visible=p.spawn.look<0||p.state!=="walk"||!noCivilianWalks(p.x,p.z);
        p.jogging=jog && runners.has(p) && p.state==="walk";
        if(p.state==="walk" || p.state==="ride"){
          const pace=p.pace??p.spawn.speed*(p.panic>0?2.6:p.jogging?1.9:1),now=street.time;
          // A brawler's swing plays from its start to its arm back at guard, the last one's recovery included.
          const swing=p.mood==="brawling"?[p.swing,p.last].find(s=>s && now>=s.at && now<s.at+swingKinds[s.k].end):undefined;
          person.swing=swing && {clip:swingKinds[swing.k].clip,key:swing.at};
          person.pose=p.stance && p.state==="walk"?p.stance:p.mood==="down"?p.ground??"prone":p.sprint&&pace>4?"sprint":p.state==="ride"?"seat":
            p.mood==="brawling"&&!pace?(swing?"punch":"fight"):p.mood==="cowering"?"cower":p.mood==="hiding"&&p.cover?.in?"crouch":p.mood==="handsUp"?"handsUp":p.mood==="filming"?"film":pace>2?"jog":pace>0?"walk":"idle";
          person.speed=pace>0 && p.mood!=="down"?pace/(pace>4?5.5:pace>2?3.1:1.4):1;
          person.root.position.set(p.x,p.y+(p.state==="ride"?.43:0),p.z);person.root.rotation.set(0,Math.PI-p.heading,0);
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
