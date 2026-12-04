import type {CastPerson} from "../client/cast-person";
import {campaignMouth} from "./voice";

/** Apply speech after locomotion has posed the actor. The line belongs to a named speaker. */
export function rivalFace(person:CastPerson,speaker:string){
  person.face=true;
  let time=person.phase;
  person.perform=(actor,dt)=>{
    const face=actor.vrm?.expressionManager;
    if(!face)return;
    time+=dt;
    const mouth=campaignMouth(speaker);
    face.setValue("aa",mouth);
    face.setValue("oh",mouth*.28);
    face.setValue("blink",Math.max(0,1-Math.abs(time%3.93-3.52)/.102));
    face.update();
  };
}
