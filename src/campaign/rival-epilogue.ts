// After the player's pool choice the existing voiced mix continues at the real house, bar and compound.
import * as T from "three/webgpu";
import {clone} from "three/addons/utils/SkeletonUtils.js";
import {casa,casaProps} from "../client/casa";
import {CastPerson} from "../client/cast-person";
import {VenueKit} from "../world/venue-kit";
import {region} from "../world/regional";
import {officeLanding,poolLanding} from "../world/coruja-site";
import {inHouse} from "./clues";
import {mark} from "./coruja-set";
import {suiteLevel} from "./coruja-house";
import {fetchDog,waitForDog} from "./fetch";
import {installStudyFurniture} from "./ending-backdrops";
import {dressForScene} from "./police-wardrobe";
import type {CampaignContext,Place,ShotAsset} from "./types";

export function rivalEpilogue(c:CampaignContext,openBar:()=>void,bar:Place){
  const actors:CastPerson[]=[];
  let setting="",angle="",origin:Place=bar,y=0,yaw=0,alive=true;
  let dog:T.Object3D|undefined,ready:ShotAsset|undefined,study:ReturnType<VenueKit["finish"]>|undefined;
  const local=(x:number,up:number,z:number)=>({x:origin.x+x*Math.cos(yaw)+z*Math.sin(yaw),y:y+up,z:origin.z-x*Math.sin(yaw)+z*Math.cos(yaw)});
  function actor(id:string,x:number,z:number,face:number,gesture:string,up=0){
    const p=new CastPerson(id,"finale",c.scene);actors.push(p);
    const pos=local(x,up,z);p.root.position.set(pos.x,pos.y,pos.z);p.root.rotation.y=face+yaw;p.face=p.forced=true;p.gesture=gesture;return p;
  }
  function strike(){
    for(const a of actors.splice(0))a.dispose();
    dog?.removeFromParent();dog=undefined;ready=undefined;
    study?.group.removeFromParent();study?.dispose();study=undefined;
  }
  function camera(x:number,h:number,z:number,tx:number,th:number,tz:number){
    c.shot(local(x,h,z),local(tx,th,tz),Infinity,()=>{
      const status=ready?.()??"ready";
      return actors.every(p=>p.actor?.root.visible)&&status==="ready"?"ready":
        status==="failed"||actors.some(p=>p.failedLoads)?"failed":"loading";
    },true);
  }
  function stage(id:string){
    strike();angle="";yaw=0;
    const deck=region.corujaGrade+.19;
    if(id==="rival-spare-home"){
      origin=inHouse("Farofa’s corner",0,0);y=casa.y;yaw=casa.yaw;
      c.travel(inHouse("Living room",.3,2.8));
      actor("leo",-.62,2.68,1.48,"kneel");
      ready=waitForDog(()=>casaProps.loadDog());
    }else if(id==="rival-spare-party"){
      origin=mark(-4,-19,"Pool party");y=deck+poolLanding+.075;c.travel(origin);
      actor("luana-towel",.3,0,-.65,"talk");actor("city-student",-1,.35,1.8,"idle");
      actor("tome",-5,-4.8,.8,"samba2");actor("coruja-rider",-6,-4,2.3,"clap");
    }else if(id==="rival-inherits"){
      origin=mark(6.17,-3.05,"Tomé’s office");y=deck+officeLanding+.035;c.travel(origin);
      actor("leo",-.78,-1.9,0,"idle");actor("luana",1.05,-2.2,-1.2,"texting");
      actor("coruja-lieutenant",-1.5,-.7,2.5,"idle");
    }else if(id==="rival-takeover"){
      origin=bar;c.travel(bar);openBar();y=c.ground(bar.x,bar.z);
      actor("leo",-.5,-.5,.45,"phone");
    }else if(id==="rival-chair"){
      origin=mark(-25.6,-19.8,"Tomé’s upper house");y=deck+poolLanding+suiteLevel+.075;yaw=-.93;c.travel(origin);
      const k=new VenueKit();installStudyFurniture(k);study=k.finish({x:origin.x,y,z:origin.z,yaw});c.scene.add(study.group);
      actor("leo",-1.7,.49,.04,"sit");actor("luana-towel",2.1,-2.3,-.29,"idle",-.2);
      const place=local(.45,0,1.7);
      ready=waitForDog(async()=>{
        const gltf=await fetchDog();if(!alive||setting!==id)return false;
        dog=clone(gltf.scene);dog.position.set(place.x,place.y,place.z);dog.rotation.y=.47+yaw;c.scene.add(dog);return true;
      });
    }
  }
  return {shot(id:string,_t:number,who=""){
    if(id!==setting){setting=id;stage(id);}
    for(const a of actors)dressForScene(a);
    const key=id+"/"+who;
    if(angle!==key){
      angle=key;
      switch(id){
        case "rival-spare-home":camera(.28,.96,.83,.25,.57,2.95);break;
        case "rival-spare-party":camera(-2.8,1.67,2.8,-.10,1.48,-.55);break;
        case "rival-inherits":camera(-.2,1.58,.8,who==="Luana"?1.05:-.78,1.45,-1.9);break;
        case "rival-takeover":camera(.74,1.6,1.62,-.5,1.48,-.5);break;
        case "rival-chair":camera(.13,1.58,4.2,who==="Luana"?2.1:-.95,1,-.75);break;
      }
    }
    return true;
  },dispose(){alive=false;strike();}};
}
