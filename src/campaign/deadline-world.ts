// All marks are metres in the existing concession or Alto da Coruja parcel.
import * as T from "three/webgpu";
import {lunchKiosk, workplaceMark} from "../world/copa-workplaces";
import {performer} from "../story/performance";
import {poolLanding} from "../world/coruja-site";
import {region} from "../world/regional";
import {ridge} from "./coruja-set";
import {dressForScene} from "./police-wardrobe";
import {exhibit} from "./evidence-art";
import type {CampaignContext} from "./types";
import type {WorldStage} from "./ending-film";

type Mark = [number, number, number];

function embers() {
  const group = new T.Group();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const gradient = pen.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,"white"); gradient.addColorStop(.32,"#ffffffcf"); gradient.addColorStop(1,"#ffffff00");
  pen.fillStyle = gradient; pen.fillRect(0,0,64,64);
  const map = new T.CanvasTexture(canvas);
  const tongue=document.createElement("canvas");
  tongue.width=64;tongue.height=128;
  const brush=tongue.getContext("2d")!;
  const core=brush.createLinearGradient(0,120,0,5);
  core.addColorStop(0,"#ffffe3");core.addColorStop(.34,"#ffe787df");core.addColorStop(.76,"#ff933980");core.addColorStop(1,"#fc602000");
  brush.fillStyle=core;brush.shadowBlur=4;brush.shadowColor="#ff8c32";
  brush.beginPath();brush.moveTo(34,124);
  brush.bezierCurveTo(4,121,18,90,22,75);
  brush.bezierCurveTo(34,52,19,38,35,8);
  brush.bezierCurveTo(28,41,51,45,41,77);
  brush.bezierCurveTo(61,69,56,117,34,124);brush.fill();
  const flameMap=new T.CanvasTexture(tongue);
  const particles = Array.from({length:38}, (_,i) => {
    const smoke = i >= 22;
    const material = new T.SpriteMaterial({map:smoke?map:flameMap,color:smoke?0x665b56:i%3?0xff6c19:0xffd169,
      transparent:true,depthWrite:false,blending:smoke?T.NormalBlending:T.AdditiveBlending});
    const sprite = new T.Sprite(material);
    group.add(sprite);
    return {sprite, smoke};
  });
  function update(t:number) {
    particles.forEach(({sprite,smoke},i)=>{
      const age=(i*.618+t*(smoke?.32:1.3))%1, a=i*2.4;
      const w=smoke?.35+age*1.4:.16+.24*(1-age);
      sprite.position.set(-.75+Math.cos(a)*.64+age*(smoke?.9:.15),.24+age*(smoke?3.8:1.04),4.62+Math.sin(a)*.29);
      sprite.scale.set(w,w*(smoke?1.06:2.4),1);sprite.material.opacity=Math.sin(Math.PI*age)*(smoke?.48:.96);
    });
  }
  return {group,update,dispose(){map.dispose();flameMap.dispose();for(const {sprite} of particles)sprite.material.dispose();}};
}

export function deadlineWorld(ctx:CampaignContext): WorldStage {
  const set=exhibit(),fire=embers();
  ctx.scene.add(set.root);set.root.add(fire.group);
  const bike=set.vehicle("bike",0xbb3021),wreck=set.vehicle("bike",0x312a28);
  bike.position.set(-.75,0,4.62);bike.rotation.y=1.15;
  wreck.position.set(-.75,.27,4.62);wreck.rotation.set(.15,1.15,-1.22);
  const signal=set.box(0x392e28,-.72,.33,4.7,.28,.17,.25);
  const indicator=set.oval(0xff8b21,-.82,.36,4.81,.042,.042,.042);
  indicator.material.emissive.setHex(0xff650e);
  const char=new T.MeshStandardMaterial({color:0x312e30,roughness:.98});
  let scorched=false;
  const cast=new Map<string,ReturnType<typeof set.actor>>();
  const key=new T.PointLight(0xffdeb0,48,14,2);
  set.root.add(key);
  let location="",camera="",who="",opening=0,lookDown=false,hour=21;
  function actor(id:string,x:number,z:number,yaw:number,gesture="idle") {
    let p=cast.get(id);
    if(!p){
      p=set.actor(id,x,z,yaw);
      const speaker=({leo:"Léo",tome:"Tomé","luana-towel":"Luana"} as Record<string,string>)[id];
      p.perform=performer(p,()=>{
        if(id==="leo"&&lookDown)return indicator;
        const partner=id==="leo"?"tome":location==="pool"?"luana-towel":"leo";
        const other=cast.get(partner);
        return other?.root.visible?other:undefined;
      },a=>a.vrm?.expressionManager?.setValue("aa",who===speaker?opening:0));
      if(id==="luana-towel")p.mood={sad:.58};
      cast.set(id,p);
    }
    p.root.visible=true;p.forced=true;p.root.position.set(x,0,z);p.root.rotation.set(0,yaw,0);p.gesture=gesture;
    dressForScene(p);
    return p;
  }
  function point([x,y,z]:Mark){
    const a=location==="pool"?{x:ridge.x+x,z:ridge.z+z}:workplaceMark(lunchKiosk,x,z,"Quiosque da Volta");
    return {...a,y:set.root.position.y+y};
  }
  function look(id:string,eye:Mark,target:Mark){
    if(camera===id)return;
    camera=id;ctx.shot(point(eye),point(target),60,id==="kennel"?ctx.compoundDog:undefined);
  }
  function shot(scene:string,t:number,speaker?:string,mouth=0){
    who=speaker??"";opening=mouth;
    lookDown=scene==="deadline-look"||scene==="deadline-notice"||scene==="deadline-return";
    const name=scene.slice("deadline-".length),pool=["later","party","kennel","fate","last"].includes(name);
    hour=pool?23.5:name==="clock"?21:22;
    const site=pool?"pool":"kiosk";
    if(location!==site){
      location=site;
      if(pool){
        ctx.travel({...ridge,x:ridge.x-5,z:ridge.z-10,name:"Alto da Coruja · pool"});
        set.root.position.set(ridge.x,region.corujaGrade+.19+poolLanding+.075,ridge.z);
        set.root.rotation.y=0;
      }else{
        ctx.travel(workplaceMark(lunchKiosk,6,8,"Quiosque da Volta"));
        set.root.position.set(lunchKiosk.x,3.77,lunchKiosk.z);set.root.rotation.y=lunchKiosk.yaw;
      }
    }
    for(const p of cast.values()){p.root.visible=false;p.forced=false;}
    // The failed-video fallback reaches the same aftermath as the filmed landing.
    const burnt=name==="flash" && t>=3.7;
    bike.visible=!pool&&!burnt;wreck.visible=fire.group.visible=burnt;
    signal.visible=indicator.visible=!pool&&!burnt&&name!=="clock";
    key.position.set(pool?-8:-1.8,3.1,pool?-9:6.6);
    if(name==="kennel")key.position.set(23.6,ctx.ground(ridge.x+25,ridge.z+10)-set.root.position.y+2.4,11.45);
    key.color.setHex(burnt?0xff832b:0xffdeb0);key.intensity=burnt?48+8*Math.sin(t*17):54;
    if(pool){
      actor("tome",-4.55,-9.1,-1.55,"samba");
      actor("luana-towel",-4.85,-10.15,-1.8);
      actor("bikini-leme",-4.45,-11.25,-1.3,"samba2");
      actor("coruja-rider",-3.35,-12,-1.1,"samba");
      if(name==="kennel"){
        const y=ctx.ground(ridge.x+25,ridge.z+10)-set.root.position.y;
        look(name,[23.40,y+.65,10.85],[25,y+.37,10]);
      }else if(name==="last")look(name,[-6.56,1.57,-11.42],[-4.72,1.36,-10.04]);
      else if(who==="Luana"||t>=2.42)look("party-lu",[-6.05,1.54,-10.52],[-4.8,1.49,-10.1]);
      else look("party-tome",[-7.5,1.58,-8.58],[-4.54,1.37,-9.44]);
    }else if(burnt){
      const body=actor("leo",.2,4.25,.79);
      body.root.position.y=.006;
      body.death={clip:"sideFall",seconds:t-3.7,eyesClosed:T.MathUtils.smoothstep(t,4.26,5.1)};
      if(!scorched&&wreck.children.length){
        wreck.traverse(o=>{if(o instanceof T.Mesh)o.material=char;});
        scorched=true;
      }
      fire.update(t);look(name,[2.95,1.58,6.47],[.35,.56,4.22]);
    }else{
      const close=name==="clock",actorLeo=actor("leo",.2,4.25,close?-.25:.79,close?"phone":"idle");
      actorLeo.pose="idle";actorLeo.death=undefined;
      if(lookDown){actorLeo.root.rotation.y=-1.13;actorLeo.root.rotateX(.22);}

      if(close){
        if(t<5.12)look("kiosk",[-3.6,1.66,7.7],[.2,1.32,4]);
        else if(who==="Léo")look("phone-leo",[-.53,1.63,5.65],[.2,1.52,4.25]);
        else look("phone-listen",[1.55,1.54,5.78],[.18,1.37,4.3]);
      }else{
        const step=name==="arrival"?Math.max(0,1-t/1.15):0;
        actor("tome",2.25+step*.45,6.25+step*.8,-2.3,step?"walk":"idle");
        actor("coruja-big",3.45+step*.4,6.95+step*.5,-2.4,step?"walk":"idle");
        actor("coruja-rider",1.45+step*.3,7.55+step*.6,-2.7,step?"walk":"idle");
        if(name==="arrival"&&t<1.15)look("arrive-wide",[-2.45,1.65,5.65],[1.94,1.09,6.28]);
        else if(name==="arrival"&&t<4.19)look("ask-lu",[1.36,1.61,5.4],[.2,1.49,4.25]);
        else if(name==="arrival")look("answer",[.89,1.65,5.15],[2.25,1.45,6.25]);
        else if(name==="look")look("look-down",[-.82,1.67,5.34],[.19,1.47,4.26]);
        else if(name==="notice"||name==="return"||name==="memory")look("signal",[-1.65,.49,5.45],[-.65,.45,4.66]);
        else look("blast-wide",[-3.35,1.48,7.1],[.1,.99,4.7]);
      }
    }
    return name!=="kennel" || !ctx.compoundDog || ctx.compoundDog()==="ready";
  }
  return {get hour(){return hour;},shot,dispose(){set.dispose();key.dispose();fire.dispose();char.dispose();}};
}
