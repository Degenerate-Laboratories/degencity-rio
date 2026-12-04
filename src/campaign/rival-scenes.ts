import {rivalFace} from "./rival-face";
import {CastPerson} from "../client/cast-person";
import {barCounter,barMark,ledgerDesk} from "./rival-places";
import {seatLift,boreYaw,driverSeat,tunnel,tunnelMark} from "./rival-ambush";
import type {CampaignContext,Place} from "./types";

type Point=[number,number,number];
const leader="Seu Aurélio";
const barAngles={
  wide:[[-3.28,1.7,-1.26],[-.85,1.28,-3.82]],
  aurelio:[[-1.47,1.59,-3.42],[-1,1.48,-4.57]],
  leo:[[-.58,1.58,-3.30],[-1,1.49,-2.16]],
  book:[[3.86,1.63,-3.5],[4,.81,-4.2]],
  accounts:[[3.88,1.59,-3.64],[4.65,1.5,-4.49]],
  reader:[[4.40,1.6,-4.29],[3.73,1.5,-3.13]],
} satisfies Record<string,[Point,Point]>;

export function rivalScenes(){
  let rescuing=false;
  let actors:{leo:CastPerson;boss:CastPerson}|undefined;
  function place(c:CampaignContext,leo:Place,boss:Place){
    if(!actors){
      actors={leo:new CastPerson("leo","campaign",c.scene,5),boss:new CastPerson("aurelio","rival ally",c.scene,33)};
      rivalFace(actors.boss,leader);rivalFace(actors.leo,"Léo");
    }
    for(const [p,at,other] of [[actors.leo,leo,boss],[actors.boss,boss,leo]] as const){
      p.root.position.set(at.x,c.ground(at.x,at.z),at.z);
      p.root.rotation.y=Math.atan2(other.x-at.x,other.z-at.z);
    }
    return actors;
  }
  function shot(c:CampaignContext,from:Point,to:Point,speaks:"leo"|"boss"){
    const cast=actors!;
    cast.leo.gesture=speaks==="leo"?"talk":"idle";cast.boss.gesture=speaks==="boss"?"talk":"idle";
    const xyz=([x,y,z]:Point)=>({x,y,z});
    c.shot(xyz(from),xyz(to),90,()=>cast.leo.actor&&cast.boss.actor?"ready":cast.leo.failedLoads||cast.boss.failedLoads?"failed":"loading");
  }
  function cut(c:CampaignContext,name:keyof typeof barAngles){
    c.cue?.(done=>{
      const back=name==="reader"||name==="accounts"||name==="book";
      place(c,back?barMark(3.73,-3.13,"Léo"):barCounter,back?barMark(4.9,-4.6,"Aurélio"):barMark(-1,-4.57,"Aurélio"));
      const y=c.ground(ledgerDesk.x,ledgerDesk.z);
      const point=([x,h,z]:Point):Point=>{const p=barMark(x,z,"");return [p.x,y+h,p.z];};
      const [from,to]=barAngles[name];
      shot(c,point(from),point(to),name==="reader"||name==="leo"||name==="book"?"leo":"boss");done();
    });
  }
  function dispose(){rescuing=false;actors?.leo.dispose();actors?.boss.dispose();actors=undefined;}
  function release(c:CampaignContext){c.cue?.(done=>{dispose();c.endShot?.();done();});}
  function meeting(c:CampaignContext){
    cut(c,"wide");c.say(leader,"Pull up a stool. The short one only wobbles when you owe me money.");
    cut(c,"leo");c.say("Léo","Tomé took Luana. He even took our dog. Nando said you knew him.");
    cut(c,"aurelio");c.say(leader,"See the gap on that shelf? My brother kept his cup there. Tomé charged him rent on a kitchen we already owned.");
    cut(c,"leo");c.say("Léo","What happened to your brother?");
    cut(c,"aurelio");c.say(leader,"He went to ask for a receipt. Luz has been setting one plate too many ever since.");
    cut(c,"wide");c.say(leader,"You want my people up that hill? Keep the kitchen open while they’re gone. Take this envelope to Luz.");
    release(c);
  }
  function ledger(c:CampaignContext){
    cut(c,"book");c.say("Léo","Blue cover. F., on the fifth. Every month. Is that a debt?");
    cut(c,"accounts");c.say(leader,"Turn the page. I paid for six chairs to go out to Maré Branca every Sunday. Six came back smelling of cigars.");
    cut(c,"reader");c.say("Léo","Ferraz signed for them. He sits at Tomé’s table.");
    cut(c,"accounts");c.say(leader,"And never tips. Find me a way in and I’ll give you five people who know how to keep a promise.");
    cut(c,"reader");c.say("Léo","I get Luana and Farofa out first.");
    cut(c,"accounts");c.say(leader,"Agreed. Bete’s loading bay on Aires Saldanha, eight on the second night. My vans have better manners than my stools. They leave on time.");
    release(c);
  }
  function rescue(c:CampaignContext,openDoor:()=>void){
    rescuing=true;
    function atDoor(out:boolean){
      c.cue?.(done=>{
        const pair=place(c,tunnelMark(-1.42,.68,"Léo"),out?tunnelMark(-.51,1.83,"Aurélio"):driverSeat);
        if(out)openDoor();
        else{pair.boss.pose="seat";pair.boss.root.rotation.y=Math.PI+boreYaw;pair.boss.root.position.y+=seatLift;}
        if(out)pair.boss.pose="idle";
        const y=c.ground(tunnel.x,tunnel.z);
        const point=(x:number,h:number,z:number):Point=>{const at=tunnelMark(x,z,"");return [at.x,y+h,at.z];};
        shot(c,out?point(-1.88,1.59,1.53):point(-1.69,1.50,2.04),
          out?point(-.51,1.45,1.83):point(1.24,1.55,1.46),out?"boss":"leo");
        done();
      });
    }
    atDoor(false);c.say("Léo","Give me your hand, Seu Aurélio. Leave the keys.");
    atDoor(true);c.say(leader,"You came back. All my life I’ve been telling boys to keep the change. First one ever kept his word.");
    c.say(leader,"In my back room there’s a blue book. Come read the Sundays with me.");
    release(c);
  }
  return {meeting,ledger,rescue,dispose,get playing(){return !!actors;},get rescuing(){return rescuing;}};
}
