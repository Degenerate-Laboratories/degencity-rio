import type {Object3D} from "three/webgpu";
import {CastPerson} from "../../client/cast-person";
import {hasFaceRig} from "../../client/street-actor";
import {convoyFleet,convoyKerb,kerbMark,parkConvoy} from "../../campaign/gang-convoy";
import {dressClinicBrow} from "../../campaign/gang-clinic";
import {convoyCrew} from "../../campaign/gang-convoy-kit";
import {exhibit} from "../../campaign/evidence-art";
import {dressWound,wounds} from "../../campaign/gang-wounds";
import {performer} from "../performance";
import type {LineStage,SceneStage,StoryWorld} from "../types";

let set:ReturnType<typeof build>|undefined;
function build(world:StoryWorld){
  const fleet=convoyFleet(world.scene),props=exhibit();
  world.scene.add(props.root);
  parkConvoy(world.ground,fleet);
  const at=(x:number,y:number,z:number)=>{
    const p=kerbMark(x,z);
    return {...p,y:world.ground(p.x,p.z)+y};
  };
  const place=(object:Object3D,x:number,z:number)=>{
    const p=at(x,0,z);object.position.set(p.x,p.y,p.z);object.rotation.y=convoyKerb.yaw;
  };
  const crew=convoyCrew(world.scene,place,true);
  const leo=new CastPerson("leo","story",world.scene,81);
  place(leo.root,.5,0);
  for(const p of [leo,...crew.people]){
    p.forced=true;p.face=hasFaceRig(p.id);
    const dress=p.perform,act=performer(p);
    p.perform=(actor,dt)=>{act(actor,dt);dress?.(actor,dt);};
  }
  dressClinicBrow(leo);
  dressWound(leo,"shoulder",()=>wounds.shoulder);
  const label=props.panel(0,1.25,-2.64,.49,.16,(ctx,w,h)=>{
    ctx.fillStyle="#2a2523";ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#e6d8af";ctx.font="bold 34px sans-serif";ctx.textAlign="center";
    ctx.fillText("PATROA",w/2,h*.69);
  });
  label.rotation.y=Math.PI;fleet.roots[1].add(label);
  const vest=props.box(0x343b31,0,0,0,.34,.077,.39);
  vest.position.set(.34,.99,-2.02);fleet.roots[1].add(vest);
  for(const x of [-.1,0,.1]){
    const pouch=props.box(0x505549,0,0,0,.079,.024,.13);
    pouch.position.set(x,.05,.04);vest.add(pouch);
  }
  const phone=props.box(0x242823,0,0,0,.18,.29,.022);
  const screen=props.panel(0,0,.012,.164,.263,(ctx,w,h)=>{
    ctx.fillStyle="#d9e5db";ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#24423b";ctx.fillRect(0,0,w,h*.2);
    ctx.fillStyle="#fff";ctx.font="bold 30px sans-serif";ctx.fillText("FERRAZ",18,h*.135);
    ctx.fillStyle="#a8d5aa";ctx.fillRect(13,h*.3,w-26,h*.4);
    ctx.fillStyle="#172f24";ctx.font="26px sans-serif";
    ctx.fillText("Tá todo mundo",26,h*.43);ctx.fillText("em casa. Pode subir.",26,h*.56);
  });
  phone.add(screen);phone.visible=false;
  const shot=(x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number)=>
    ({kind:"fixed" as const,...at(x,y,z),look:at(tx,ty,tz),fov});
  return {shot,phone,phoneShot(){
    const p=at(.87,1.33,2.3);
    phone.position.set(p.x,p.y,p.z);phone.rotation.y=convoyKerb.yaw;
    return shot(.87,1.39,2.74,.87,1.33,2.3,49);
  },stop(){leo.dispose();crew.dispose();props.dispose();fleet.dispose();}};
}

const frames={
  // Establish the crew from just beyond the street sign, clear of Léo's shoulder.
  "01":[1.23,1.78,-1.52,-1.44,1.27,1.21,56],
  "02":[.7,1.67,2.5,-.8,1.55,1,37],
  "05":[.5,1.63,2.24,-.8,1.55,1,34],
  "06":[.4,1.69,4.05,-1.1,1.59,6,34],
  // Look at the weapon from the tailgate, with Tiziu in profile.
  "08":[-1.15,1.66,-3.75,-2.35,1.57,-1.35,55],
  "09":[-.75,1.54,1.5,.95,1.44,2,44],
} as const;
const lines:Record<string,LineStage>=Object.fromEntries(Object.entries(frames).map(([id,frame])=>{
  const [x,y,z,tx,ty,tz,fov]=frame;
  const line:LineStage={beat(ctx){if(set)ctx.cut(set.shot(x,y,z,tx,ty,tz,fov));}};
  if(id==="06")line.after=async ctx=>{
    const stage=set;if(!stage)return;
    stage.phone.visible=true;ctx.cut(stage.phoneShot());await ctx.wait(2.2);stage.phone.visible=false;
  };
  if(id==="08")line.when=f=>f.gangAlly==="1";
  if(id==="09")line.after=async ctx=>{
    if(!set)return;
    ctx.cut(set.shot(-1.62,1.76,-3.46,-2.81,1.14,-1.52,37));
    await ctx.wait(1.2);
  };
  return ["5.30."+id,line];
}));

export const convoyStage:Record<string,SceneStage>={
  "5.30":{
    at:convoyKerb,car:{...kerbMark(-2,-43),yaw:convoyKerb.yaw},
    enter(world){set=build(world);},leave(){set?.stop();set=undefined;},lines,
  },
};
