import {Vector3} from "three/webgpu";
import {CastPerson} from "../../client/cast-person";
import {hasFaceRig} from "../../client/street-actor";
import {convoyFleet,convoyKerb} from "../../campaign/gang-convoy";
import {exhibit} from "../../campaign/evidence-art";
import {dressWound,wounds} from "../../campaign/gang-wounds";
import {createWeaponArt} from "../../gyms/combat/weapon-art";
import {performer} from "../performance";
import type {LineStage,SceneStage,StoryWorld} from "../types";

let set:ReturnType<typeof build>|undefined;
const heading=-1.33;
const mark=(x:number,z:number)=>({
  x:convoyKerb.x+Math.cos(heading)*x+Math.sin(heading)*z,
  z:convoyKerb.z-Math.sin(heading)*x+Math.cos(heading)*z,
});

function build(world:StoryWorld){
  const fleet=convoyFleet(world.scene),props=exhibit();
  world.scene.add(props.root);
  const at=(x:number,y:number,z:number)=>{
    const p=mark(x,z);
    return {...p,y:world.ground(p.x,p.z)+y};
  };
  const place=(object:{position:Vector3;rotation:{y:number}},x:number,y:number,z:number)=>{
    const p=at(x,y,z);object.position.set(p.x,p.y,p.z);object.rotation.y=heading;
  };
  fleet.roots.forEach((root,i)=>place(root,i<3?-3.6:-1.7+(i%2)*2.25,0,i<3?6-i*6:-10-(i-3)*2.5));
  const gun=createWeaponArt("minigun");gun.position.set(0,2.03,-1.2);gun.rotation.y=Math.PI;fleet.roots[1].add(gun);
  const cast=[
    ["leo",.5,0],["gilvan-30",-2.2,1],["carol",1.05,2],["davi-19",-2.25,6],
    ["serginho",.3,-2],["passista-gold",-2.05,-5],
  ] as const;
  const people=cast.map(([id,x,z],i)=>{
    const p=new CastPerson(id,"story",world.scene,81+i*7);
    place(p.root,x,0,z);p.root.rotation.y+=i===0?0:i===2?Math.PI:Math.PI/2;
    p.forced=true;p.face=hasFaceRig(id);p.perform=performer(p);
    return p;
  });
  const dressing=props.box(0xe9e1ce,0,0,0,.075,.027,.008);
  const wraps=props.box(0xd8d1be,0,0,0,.37,.19,.23);
  people[0].root.add(dressing,wraps);
  dressing.position.set(.044,1.665,.091);wraps.position.set(0,1.21,.027);
  dressWound(people[0],"shoulder",()=>wounds.shoulder);
  const phone=props.box(0x161b1c,0,0,0,.55,.84,.05);
  const screen=props.panel(0,0,.029,.49,.77,(ctx,w,h)=>{
    ctx.fillStyle="#e6eae3";ctx.fillRect(0,0,w,h);ctx.fillStyle="#183e38";ctx.fillRect(0,0,w,h*.18);
    ctx.font="bold 38px sans-serif";ctx.fillStyle="#fff";ctx.fillText("F.",28,h*.13);
    ctx.fillStyle="#c6dfc0";ctx.fillRect(20,h*.27,w-40,h*.40);ctx.fillStyle="#152720";
    ctx.font="29px sans-serif";ctx.fillText("Tá todo mundo em casa.",31,h*.40);ctx.fillText("Pode subir.",31,h*.53);
  });
  phone.add(screen);place(phone,1.25,1.33,2.35);phone.visible=false;
  const vest=props.box(0x384035,0,0,0,.46,.59,.14);
  const plates=props.box(0x505649,0,0,.08,.38,.38,.035);vest.add(plates);vest.visible=false;
  const shot=(x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number)=>
    ({kind:"fixed" as const,...at(x,y,z),look:at(tx,ty,tz),fov});
  return {shot,phone,vest,place,stop(){for(const p of people)p.dispose();props.dispose();fleet.dispose();}};
}

const frames=[
  [3.9,2.15,-4.5,-1.4,1.3,2.1,52],
  [.25,1.65,2.5,-2.2,1.58,1,38],
  [-.9,1.62,1.6,.5,1.59,0,36],
  [2.6,1.6,.2,1.05,1.57,2,34],
  [.4,1.66,2.45,-2.2,1.58,1,36],
  [1.0,1.65,5.2,-2.25,1.58,6,32],
  [1.1,1.88,-2.9,-3.2,1.8,-.4,47],
  [2.6,1.55,-1.8,.3,1.37,-2,39],
  [2.75,1.68,1.1,1.05,1.37,2,38],
] as const;

const lines:Record<string,LineStage>=Object.fromEntries(frames.map((frame,i)=>{
  const [x,y,z,tx,ty,tz,fov]=frame;
  const line:LineStage={beat(ctx){if(set)ctx.cut(set.shot(x,y,z,tx,ty,tz,fov));}};
  if(i===3)line.after=async ctx=>{
    if(!set)return;
    set.phone.visible=true;
    const shot=set.shot(1.25,1.33,3.35,1.25,1.33,2.35,46);
    ctx.cut(shot);await ctx.wait(2.5);
    if(set)set.phone.visible=false;
  };
  if(i>=7){
    line.when=f=>(f.gangAlly==="1")===(i===7);
    line.after=async ctx=>{
      if(!set)return;
      const vest=set.vest;
      vest.visible=true;
      const from=i===7?[.3,-1.55]:[1.05,1.48];
      let time=0;
      const stop=ctx.eachFrame(dt=>{
        const t=Math.min(1,(time+=dt)/.85);
        set?.place(vest,from[0]+(.52-from[0])*t,1.22+Math.sin(t*Math.PI)*.16,from[1]*(1-t));
      });
      await ctx.wait(.9);stop();vest.visible=false;
    };
  }
  return [`5.30.0${i+1}`,line];
}));

export const convoyStage:Record<string,SceneStage>={
  "5.30":{at:{...convoyKerb,yaw:heading},enter(world){set=build(world);},leave(){set?.stop();set=undefined;},lines},
};
