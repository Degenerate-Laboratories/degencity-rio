import {exhibit} from "./evidence-art";
import {sitLift} from "../client/cast-person";
import {region} from "../world/regional";
import {crashSite} from "./clues";
import type {CampaignContext} from "./types";

// The last shot echoes the first clue. Léo now carries the bag down the same street.
export function courierEnding(){
  let set:ReturnType<typeof exhibit>|undefined,elapsed=0;
  let from={x:0,z:0},along={x:0,z:1};
  function update(c:CampaignContext,dt:number){
    if(!set){
      const road=region.nearbyRoad(crashSite.x,crashSite.z,true);
      const seg=road.s;
      if(seg){
        along={x:(seg.b[0]-seg.a[0])/seg.length,z:(seg.b[1]-seg.a[1])/seg.length};
        from={x:seg.a[0]+(seg.b[0]-seg.a[0])*road.t-along.x*9,z:seg.a[1]+(seg.b[1]-seg.a[1])*road.t-along.z*9};
      }else from={...crashSite};
      c.travel({...from,name:"Voluntários · dawn"});
      const y=c.ground(from.x,from.z);
      set=exhibit();c.scene.add(set.root);
      set.root.rotation.y=Math.atan2(-along.x,-along.z);
      set.vehicle("bike",0xaa3f2b);
      const leo=set.actor("leo",0,sitLift,Math.PI);leo.pose="seat";leo.forced=true;
      set.box(0x72432a,0,.78,.65,.44,.31,.46);
      set.box(0xbc9a76,0,.79,.65,.07,.32,.47);
      c.shot({x:from.x+along.x*12+along.z*4,y:y+1.45,z:from.z+along.z*12-along.x*4},
        {x:from.x+along.x*10,y:y+.86,z:from.z+along.z*10},6.2);
    }
    elapsed+=dt;
    const x=from.x+along.x*elapsed*3.5,z=from.z+along.z*elapsed*3.5;
    set.root.position.set(x,c.ground(x,z),z);
    if(elapsed>=6)c.finish("deadline");
  }
  return {update,dispose(){set?.dispose();set=undefined;}};
}
