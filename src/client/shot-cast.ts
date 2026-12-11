import {campaignShotCast,nearCastDistance,needsCloseMissionRig,people,type CastPerson} from "./cast-person";

const waiting:CastPerson[]=[];

/** Read the cast renderer's current camera selection, including parented actors on vehicles and sets. */
export function missingShotCast(closeOnly:boolean){
  const rangeSquared=(closeOnly?nearCastDistance:65)**2;
  waiting.length=0;
  for(const person of people){
    if(!person.wantsRig||!(closeOnly?needsCloseMissionRig(person):campaignShotCast.has(person.kind)))continue;
    if(person.hideBody||person.actor?.root.visible||closeOnly&&person.raidFallback)continue;
    if(person.inView&&person.distanceSquared<=rangeSquared)waiting.push(person);
  }
  return waiting;
}

export function recordCastWait(label:string,start:number){
  performance.measure("cast-wait:"+label,{start,end:performance.now()});
}
