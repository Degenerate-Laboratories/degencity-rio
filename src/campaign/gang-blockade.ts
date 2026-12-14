import {createBoat} from "../world/boat";
import {boatPoint,hullClearance,type BoatPose,type BoatCoast} from "../world/boat-motion";
import {fishingBoats,flotilla,gap,heading,seaCourse} from "./gang-boat-places";
import {raidEffects} from "./raid-fx";
import type {CampaignContext} from "./types";
import type {createSurfMedia} from "../client/surf-media";

// Crossings sit between anchorages. A wave comes from alternating sides and
// commits to a line when the player approaches. It never tracks a later swerve.
const crossings=[
  {leg:1,t:.61,side:-1,offset:0},
  {leg:3,t:.52,side:1,offset:-11},
  {leg:4,t:.72,side:-1,offset:-10},
  {leg:5,t:.62,side:1,offset:0},
  {leg:6,t:.53,side:-1,offset:-12},
];
const across={throttle:1,steer:0},idle={throttle:0,steer:0};
const surface=()=>0;

export function createBlockade(c:CampaignContext,water:BoatCoast,media:ReturnType<typeof createSurfMedia>){
  const fx=raidEffects(c.scene,true);
  const moored=[...flotilla,...fishingBoats];
  let waves=0,wrecks=0,dodged=0,impacts=0;
  const boats=crossings.map(({leg,t,side,offset})=>{
    const a=seaCourse[leg-1],b=seaCourse[leg],yaw=heading(a,b);
    const centre={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw};
    const start=boatPoint(centre,side*54,0);
    const boat=createBoat(c.scene,{...start,yaw:heading(start,centre)},water,"launch");
    boat.group.name="Forte · interceptor "+leg;
    boat.group.visible=false;
    return {boat,centre,leg,side,offset,age:0,started:false,done:false,speed:0,roll:0,closest:Infinity,dodged:false};
  });
  function explode(p:BoatPose){
    const point={...boatPoint(p,0,-2.5),y:p.y+1};
    fx.explode(point,1.18,0);
    fx.burn(point,3,.68);
    c.blastFx?.(point,false);
    wrecks++;
  }
  function update(player:BoatPose,leg:number,dt:number){
    let damage=0;
    const swell=c.swell?.()??0;
    for(const run of boats){
      const {boat,centre,side,offset}=run,p=boat.pose;
      if(run.done)continue;
      if(!run.started&&leg>run.leg){run.done=true;boat.group.visible=false;continue;}
      const d=gap(player,centre);
      if(!run.started){
        boat.group.visible=d<190;
        if(leg!==run.leg||d>91||player.speed<8)continue;
        if((centre.x-player.x)*Math.sin(centre.yaw)-(centre.z-player.z)*Math.cos(centre.yaw)<20)continue;
        run.started=true;waves++;
        run.speed=Math.min(34,Math.max(18,(54-offset)*player.speed/Math.max(50,d)));
        p.speed=run.speed;
        c.notice("Patrol from the "+(side>0?"right":"left")+" · brake or swerve!");
      }
      run.age+=dt;
      // Bow lifts over the swell and settles before crossing the racing line.
      const flight=Math.max(0,Math.min(1,(run.age*run.speed-14)/23));
      const arc=Math.sin(flight*Math.PI);
      const hit=boat.update(run.roll?idle:across,dt,swell,run.speed,moored,arc*1.68);
      boat.group.rotation.x-=.24*Math.sin(flight*2*Math.PI);
      if(run.roll){
        run.roll+=dt;
        boat.group.rotation.z=side*Math.min(1.28,run.roll*2.4);
        boat.group.position.y-=Math.min(.7,run.roll*.32);
      }else{
        const clearance=hullClearance(player,p);
        run.closest=Math.min(run.closest,clearance);
        if(clearance<.32||hit>4){
          if(clearance<.32){
            if(run.dodged){dodged--;run.dodged=false;}
            impacts++;
            damage+=player.speed>40?24:17;
            player.speed*=.48;
            c.notice("Patrol collision · hull damaged");
          }
          media.play("party-impact",.82,side*.42);
          p.speed=0;run.roll=.01;
          explode(p);
        }else if(!run.dodged&&run.age*run.speed>70&&run.closest<12){
          dodged++;run.dodged=true;
        }
      }
      if(run.age>4&&(gap(p,player)>155||run.age>10)){run.done=true;boat.group.visible=false;}
    }
    if(wrecks)fx.update(dt,surface);
    return damage;
  }
  return {update,explode,stats:()=>({waves,wrecks,dodged,impacts}),dispose(){
    for(const {boat} of boats)boat.dispose();
    fx.dispose();
  }};
}
