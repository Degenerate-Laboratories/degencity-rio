import * as T from "three/webgpu";
import {exhibit} from "./evidence-art";
import {compoundGate, eastGate, mark} from "./coruja-set";
import type {CampaignContext, MissionAction} from "./types";

export function ridgeWarning(){
  let wait=0,elapsed=0,stage=0,castReady:(()=>boolean)|undefined,set:ReturnType<typeof exhibit>|undefined;
  const release=mark(-30,30.2,"Vila do Mirante · outside the gate");
  const eligible=(c:CampaignContext)=>!c.state.ending&&!c.state.flags.ridgeCommitted&&!c.state.flags.policeAssault&&!c.state.flags.rivalAssault&&!c.state.flags.ransomPaid&&!c.state.flags.ridgeWarned&&!c.state.flags.policeDetained;
  const gates=[compoundGate,eastGate];
  const distance=(c:CampaignContext)=>Math.min(...gates.map(g=>Math.hypot(g.x-c.player.x,g.z-c.player.z)));
  function submit(c:CampaignContext){
    if(!eligible(c)||distance(c)>9)return;
    c.state.flags.ridgeCaptured=true;c.save();
  }
  function actions(c:CampaignContext):MissionAction[]{
    return eligible(c)&&wait>0?gates.map(at=>({at,label:"Surrender to Os Corujas",radius:9,use:submit})):[];
  }
  function clear(){set?.dispose();set=undefined;castReady=undefined;stage=0;elapsed=0;}
  function update(c:CampaignContext,dt:number){
    const state=c.state;
    if(!state.flags.ridgeCaptured){
      if(!eligible(c)||distance(c)>9){wait=0;return false;}
      if(!wait){c.say("Coruja lookout","Back down the road. The gate stays shut. Hands up if you're staying.");}
      wait+=dt;
      if(wait>=12)submit(c);
      if(!state.flags.ridgeCaptured)return false;
    }
    const room=mark(-8,0,"Coruja · holding room");
    const y=c.ground(room.x,room.z)+9;
    if(!set){
      set=exhibit();c.scene.add(set.root);set.root.position.set(room.x,y,room.z);
      set.box(0x181919,0,-.08,0,6,.16,6);
      set.box(0x141612,0,1.45,-2.7,6,3,.2);
      set.box(0x111312,-2.9,1.45,0,.2,3,6);
      set.box(0x171916,2.9,1.45,0,.2,3,6);
      set.box(0x0a0a09,0,3,0,6,.14,6);
      set.box(0x603c26,0,.48,-.72,.5,.12,.5);
      set.box(0x603c26,0,.83,-.96,.5,.75,.1);
      for(const x of [-.19,.19])for(const z of [-.9,-.53])set.box(0x382820,x,.21,z,.08,.45,.08);
      const leo=set.actor("leo",0,-.65,0);leo.pose="seat";leo.forced=true;
      for(const x of [-.25,.25])set.cylinder(0x6a5540,x,.61,-.67,.055,.055,.16).rotation.z=Math.PI/2;
      const tome=set.actor("tome",1.05,-1.38,-.45);tome.forced=true;tome.face=true;
      castReady=()=>!!leo.actor&&!!tome.actor;
      set.box(0x3c2e20,-.58,.72,.62,1.3,.1,.75);
      set.box(0x845937,-.64,.798,.57,.44,.055,.06);
      set.box(0x505654,-.43,.82,.57,.15,.1,.24);
      const lamp=new T.PointLight(0xffbc7e,21,5);lamp.position.set(-.65,2.4,.2);set.root.add(lamp);
      c.shot({x:room.x-.95,y:y+1.06,z:room.z+1.12},{x:room.x-.51,y:y+.8,z:room.z+.57},5);
    }
    elapsed+=dt;
    if(stage===0&&(elapsed>=1.05&&castReady?.()||elapsed>=3.4)){
      stage=1;elapsed=0;
      c.shot({x:room.x-1.42,y:y+1.51,z:room.z+1.35},{x:room.x+.34,y:y+1.12,z:room.z-.92},7);
      (c.sayNow??c.say)("Tomé","You rode all this way after she told you to stay away. Look at me, Léo.");
    }
    if(stage===1&&elapsed>=6){
      stage=2;elapsed=0;
      c.shot({x:room.x-.95,y:y+1.06,z:room.z+1.12},{x:room.x-.51,y:y+.8,z:room.z+.57},3.5);
      (c.sayNow??c.say)("Tomé","This is your warning. Next time, you call.");
    }
    if(stage<2||elapsed<3.3)return true;
    state.flags.ridgeCaptured=false;state.flags.ridgeWarned=true;state.flags.ridgeBandage=true;state.flags.corujasPinned=false;
    (state.notes??={})["Tomé’s warning"]="Os Corujas took me inside and let me out. Luana told me to find help. I need a way past that gate.";
    c.endShot?.();c.travel(release,Math.PI);
    (c.sayNow??c.say)("Léo","That's my hand. All right. I'll make the calls.");
    c.save();clear();wait=0;return true;
  }
  return {actions,update,dispose:clear};
}
