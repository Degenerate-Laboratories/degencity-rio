import * as T from "three/webgpu";
import {CastPerson} from "../../client/cast-person";
import {hasFaceRig} from "../../client/street-actor";
import {garagePoint,marinaGarage} from "../../world/marina-garage-plan";
import {garageInside,garageMouth} from "../../campaign/gang-boat-places";
import {dressWound,wounds} from "../../campaign/gang-wounds";
import {performer} from "../performance";
import type {SceneStage} from "../types";

type Mark=[number,number,number];
const point=([x,y,z]:Mark)=>({...garagePoint(x,z),y:marinaGarage.y+y});
const shot=(from:Mark,to:Mark,fov:number)=>({kind:"fixed" as const,...point(from),look:point(to),fov});
const wide=shot([-2.5,1.82,-3.9],[.6,1.34,1.25],52);
const onNeblina=shot([.3,1.59,.1],[1.26,1.58,2.25],35);
const onTiziu=shot([-.1,1.65,-.45],[-1.74,1.33,2.15],47);
let release:(()=>void)|undefined;

export const marinaGarageStage:Record<string,SceneStage>={
  "5.10":{
    at:garageInside,car:{...garageMouth,yaw:garageInside.yaw},hour:17.0,shot:wide,
    enter(world){
      const group=new T.Group();
      group.name="Oficina · story cast";world.scene.add(group);
      const leoMark:Mark=[.45,0,-.95],bossMark:Mark=[1.26,0,2.25],tiziuMark:Mark=[-1.74,0,2.15];
      function cast(id:string,mark:Mark,toward:Mark){
        const person=new CastPerson(id,"story",group,1510+group.children.length);
        const at=point(mark),look=point(toward);
        person.root.position.set(at.x,at.y,at.z);
        person.root.rotation.y=Math.atan2(look.x-at.x,look.z-at.z);
        person.forced=true;person.face=hasFaceRig(id);person.perform=performer(person);
        return person;
      }
      const leo=cast("leo",leoMark,bossMark),neblina=cast("davi-19",bossMark,leoMark),tiziu=cast("serginho",tiziuMark,leoMark);
      dressWound(leo,"shoulder",()=>wounds.shoulder);
      dressWound(neblina,"sling",()=>wounds.sling);
      const lamp=new T.PointLight(0xffe3b7,29,9,2),at=point([.2,2.72,.35]);
      lamp.position.set(at.x,at.y,at.z);group.add(lamp);
      release=()=>{for(const p of [leo,neblina,tiziu])p.dispose();group.removeFromParent();};
    },
    leave(){release?.();release=undefined;},
    lines:{
      "5.10.01":{shot:onNeblina,toward:"Léo"},
      "5.10.02":{shot:onTiziu,toward:"Léo"},
      "5.10.03":{shot:onNeblina,toward:"Léo"},
    },
  },
};
