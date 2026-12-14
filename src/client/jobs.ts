import {compoundGuide} from "../campaign/compound-guide";
// E11 Street Work: the job runner. One job at a time: talk to the giver (F), buy what the job needs at its shop, do the
// task, go back and get paid. A light column marks where to go next, chevrons on the road lead there and the radar
// draws the same route. Givers stand at their spots; the little shops are kiosks on the pavement.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";
import {region} from "../world/regional";
import {glow,ring,sign} from "./interiors";
import {CastPerson} from "./cast-person";
import {reais,save,wallet} from "./money";
import {coverPrice} from "./venues";
import {givers,jobHandover,jobRefusal,jobs,shopName,shops,type Job,type Line,type Spot} from "../content/jobs";
import type {WeaponId} from "../gyms/combat/weapons";

type Player={mode:"foot"|"drive";x:number;z:number;speedKmh:number;heading:number};
type Point=[number,number];
type Target={head?:string;at:Spot;text:string;color:number;worldMarker?:boolean;footpath?:Point[];raceLeg?:Point[]};
const COLOR={giver:0xffd23f,need:0xff9a3a,task:0xe5483b,back:0x4fe36a,cover:0x4aa8ff};
const css=(c:number)=>"#"+c.toString(16).padStart(6,"0");
const near=(a:Spot,b:Spot,r:number)=>Math.hypot(a.x-b.x,a.z-b.z)<r;

/** A kiosk whose front (+z) faces the nearest road: a box with a counter window, a striped awning and a lit sign. */
function kiosk(kind:"acai"|"ferragem",name:string){
  const k=new VenueKit(),[body,stripe,ink]=kind==="acai"?[0x4a1f5c,0x8e3fb0,"#e6b8ff"]:[0x3b3f45,0xd8a12a,"#ffd36b"];
  k.wall(body,0,1.4,0,2.6,2.8,1.8,"paint");k.box(0x1a1a1a,0,2.9,0,2.9,.16,2.1,"paint");
  k.box(0xffe8c8,0,1.65,.92,1.9,.9,.04,"light");k.box(0x6b5a45,0,1.1,1.1,2.2,.08,.5,"metal");
  for(let i=0;i<6;i++)k.part("box","paint",i%2?0xf3ecdc:stripe,-1.25+i*.5,2.55,1.55,.5,.06,1.1,.3);
  sign(k,name.toUpperCase(),0,3.35,.6,2.8,.55,ink,"#140d18");
  k.custom(new T.BoxGeometry(2.6,.05,.05),glow(stripe),0,2.95,1.06);
  ring(k,COLOR.need,0,1.8,.9);
  return k;
}

export function createJobs(scene:T.Scene,hooks:{
  ground(x:number,z:number):number;
  toast(text:string,kind?:"cash"):void;
  caption(text:string,en?:string):number|void;
  paid():void;
  gun():{owns(id:WeaponId):boolean}|undefined;
  /** True while the player sits in a car taken off the street. */
  stolen():boolean;
  /** Health 0–100, and back to full. */
  health():number;
  heal():void;
  /** Wanted stars, and lying low to lose them: false when refused (seen, or over two stars). */
  stars():number;
  hide():boolean;
  saved():void;
  /** The player's own look: a giver wearing it stands in another. */
  look():string;
  /** The view, for the discreet waypoint pointer over the radar. */
  camera:T.PerspectiveCamera;
  campaignTarget?():Target|null|undefined;
}){
  const group=new T.Group();group.name="Street work";scene.add(group);
  // Progress lives in the soft account's save, which main.ts writes shortly after each change.
  const job=()=>save.work.job&&jobs.find(j=>j.id===save.work.job!.id);
  /** The next job a giver has: the first of theirs not done. One at a time, so none while another is in hand. */
  const offered=(giver:string)=>save.work.job?undefined:jobs.find(j=>j.giver===giver&&!save.work.done.includes(j.id));

  // Givers: standing people, turned to the player when close.
  const people=new Map<string,CastPerson>();
  function dress(){
    for(const p of people.values())p.dispose();people.clear();
    for(const g of givers){
      const p=new CastPerson(g.look===hooks.look()?"city-office":g.look,"giver",group,g.id.length*7);
      p.root.userData.role=g.id;people.set(g.id,p);
    }
  }
  // Kiosks: placed on the ground once it has streamed in, like the gun shop.
  const stands=shops.map(s=>{
    const road=region.nearbyRoad(s.at.x,s.at.z,true),c=road.s&&{x:road.s.a[0]+(road.s.b[0]-road.s.a[0])*road.t,z:road.s.a[1]+(road.s.b[1]-road.s.a[1])*road.t};
    const yaw=c?Math.atan2(c.x-s.at.x,c.z-s.at.z):0,k=kiosk(s.kind,s.name);k.group.name=s.name;
    const placed=k.finish({x:s.at.x,y:0,z:s.at.z,yaw});placed.group.visible=false;group.add(placed.group);
    // The counter's ring, 1.8 m out in front, is where F works.
    return {shop:s,placed,counter:{x:s.at.x+Math.sin(yaw)*1.8,z:s.at.z+Math.cos(yaw)*1.8},set:false};
  });

  // The marker: a column of light and a ring on the ground.
  const light=new T.MeshBasicMaterial({transparent:true,opacity:.28,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false});
  const floor=new T.MeshBasicMaterial({transparent:true,opacity:.6,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const marker=new T.Group();marker.name="Job marker";marker.visible=false;
  const column=new T.Mesh(new T.CylinderGeometry(1,1,90,20,1,true).translate(0,44,0),light),base=new T.Mesh(new T.RingGeometry(2.2,2.8,40).rotateX(-Math.PI/2),floor);
  base.position.y=.1;base.renderOrder=2;marker.add(column,base);group.add(marker);
  // Chevrons along the road to the target, every 6 m for the next ~250 m.
  const CHEVRONS=42,arrow=new T.Shape([new T.Vector2(-.9,-.5),new T.Vector2(0,.5),new T.Vector2(.9,-.5),new T.Vector2(.9,-.05),new T.Vector2(0,.95),new T.Vector2(-.9,-.05)].reverse());
  const chevronMat=new T.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false,toneMapped:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4});
  const chevrons=new T.InstancedMesh(new T.ShapeGeometry(arrow).rotateX(Math.PI/2),chevronMat,CHEVRONS);
  chevrons.frustumCulled=false;chevrons.count=0;chevrons.renderOrder=3;group.add(chevrons);
  const stepSize=new T.Vector3(.79,1,.81),slope=new T.Quaternion(),across=new T.Vector3(1,0,0);
  const m4=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),pos=new T.Vector3(),one=new T.Vector3(1.4,1,1.4);
  // The pointer: a discreet 3D arrow floating over the bottom-left radar, turned toward the next waypoint and drawn over everything.
  const over={transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false};
  const capMat=new T.MeshBasicMaterial(over),sideMat=new T.MeshBasicMaterial(over);
  const pointerShape=new T.Shape([[0,1.15],[.8,.2],[.32,.2],[.32,-.95],[-.32,-.95],[-.32,.2],[-.8,.2]].map(([x,y])=>new T.Vector2(x,y)));
  // Drawn pointing +y and pushed out along +z; laid flat it points -z, with its thickness upward.
  const stairScale=new T.Vector3(.64,.64,.64);
  const pointer=new T.Mesh(new T.ExtrudeGeometry(pointerShape,{depth:.24,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-.12,0),[capMat,sideMat]);
  pointer.name="Job pointer";pointer.frustumCulled=false;pointer.renderOrder=999;pointer.visible=false;group.add(pointer);
  // A dark rim under it, so it reads against a sunlit wall as well as the sky.
  const rim=new T.Mesh(pointer.geometry,new T.MeshBasicMaterial({...over,color:0x111111,opacity:.7}));
  rim.scale.set(1.16,1,1.16);rim.position.set(0,-.05,-.04);rim.frustumCulled=false;rim.renderOrder=998;pointer.add(rim);
  const radarEl=typeof document!=="undefined"?document.getElementById("radar"):null;
  const view=new T.Vector3(),viewRight=new T.Vector3(),viewUp=new T.Vector3(),flat=new T.Vector3();
  const rayDir=new T.Vector3(),rayRight=new T.Vector3(),rayUp=new T.Vector3(),rayNeg=new T.Vector3();
  const rayBasis=new T.Matrix4(),tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.92),turn=new T.Quaternion();
  function aimPointer(from:Spot,to:Spot,color:number){
    const cam=hooks.camera;
    view.set(0,0,-1).applyQuaternion(cam.quaternion);
    viewRight.set(1,0,0).applyQuaternion(cam.quaternion);
    viewUp.set(0,1,0).applyQuaternion(cam.quaternion);
    const viewW=Math.max(1,window.innerWidth||1280),viewH=Math.max(1,window.innerHeight||720);
    const rect=radarEl?.getBoundingClientRect();
    const sx=rect&&rect.width>0?rect.left+rect.width*.5:98;
    const sy=rect&&rect.height>0?rect.top-26:viewH-163;
    const ndcX=(sx/viewW)*2-1,ndcY=1-(sy/viewH)*2,dist=5;
    const halfH=dist*Math.tan(T.MathUtils.degToRad(cam.fov*.5))/(cam.zoom||1),halfW=halfH*cam.aspect;
    // Placed in world space on the screen ray above the radar, then aligned to that ray so corner perspective never skews it.
    pointer.position.copy(cam.position).addScaledVector(view,dist).addScaledVector(viewRight,ndcX*halfW).addScaledVector(viewUp,ndcY*halfH);
    rayDir.subVectors(pointer.position,cam.position).normalize();
    rayRight.crossVectors(rayDir,viewUp).normalize();
    rayUp.crossVectors(rayRight,rayDir);
    rayBasis.makeBasis(rayRight,rayUp,rayNeg.copy(rayDir).negate());
    flat.set(view.x,0,view.z);
    if(flat.lengthSq()<1e-6)flat.set(viewUp.x,0,viewUp.z);
    if(flat.lengthSq()<1e-6)flat.set(0,0,-1);
    flat.normalize();
    const dx=to.x-from.x,dz=to.z-from.z;
    const fwd=dx*flat.x+dz*flat.z,right=dx*-flat.z+dz*flat.x;
    turn.setFromAxisAngle(up,Math.atan2(-right,fwd));
    pointer.quaternion.setFromRotationMatrix(rayBasis).multiply(tilt).multiply(turn);
    const pxToWorld=(2*halfH)/viewH;
    pointer.scale.setScalar(16*pxToWorld*(1+.04*Math.sin(time*4)));
    capMat.color.setHex(color);sideMat.color.setHex(color).multiplyScalar(.42);
    pointer.visible=true;
  }

  let route:Point[]=[],routeTo:Spot|undefined,routeMode:Player["mode"]|undefined,routeAt=0,time=0,talking=0,wrongWay=0;
  const say=(lines:Line[])=>{
    // Each line for 3 s, or until its recorded clip has been said, with its English under it, then clear.
    const id=++talking,line=(i:number)=>{
      if(talking!==id)return;
      if(i===lines.length){hooks.caption("");return;}
      const said=hooks.caption(lines[i][0],lines[i][1])||0;setTimeout(()=>line(i+1),Math.max(3000,said+400));
    };
    line(0);
  };
  const giverOf=(j:Job)=>givers.find(g=>g.id===j.giver)!;
  const shopSpot=(id:string)=>stands.find(s=>s.shop.id===id)?.counter;

  /** Where to go now, its colour and the HUD's instruction. */
  function target(s:Player):Target|undefined{
    const mission=hooks.campaignTarget?.();
    if(mission!==undefined)return mission??undefined;
    const j=job();
    if(!j){
      const open=givers.filter(g=>offered(g.id)).sort((a,b)=>Math.hypot(a.at.x-s.x,a.at.z-s.z)-Math.hypot(b.at.x-s.x,b.at.z-s.z))[0];
      return open&&{at:open.at,color:COLOR.giver,text:`Talk to ${open.name} · ${open.at.name}`};
    }
    const step=save.work.job!.step,t=j.task;
    // No giver takes a turn-in with the police on the player: the guidance goes to the nearest cover first, the paint
    // booth from a car or any kiosk counter. Too hot for one (a kiosk over two stars, the booth over three), it says to
    // lose stars first and comes after any that would take the player now.
    if(hooks.stars()&&(step==="back"||step==="task"&&"goto" in t&&t.who)){
      const stars=hooks.stars(),first=(most:number)=>stars>most?`Lose ${stars-most}★ first · then `:"Lose the heat · ";
      const spots=[...stands.map(st=>({at:st.counter,hot:stars>2,text:`${first(2)}lie low at ${st.shop.name}`})),
        ...(s.mode==="drive"?[{at:paint,hot:stars>3,text:`${first(3)}repaint at Pintura Rápida Copa · ${reais(coverPrice(stars))}`}]:[])];
      const c=spots.sort((a,b)=>+a.hot-+b.hot||Math.hypot(a.at.x-s.x,a.at.z-s.z)-Math.hypot(b.at.x-s.x,b.at.z-s.z))[0];
      return {at:c.at,color:COLOR.cover,text:c.text};
    }
    if(step==="need"){
      const at=j.need.shop==="armaria"?armaria:shopSpot(j.need.shop);
      return at&&{at,color:COLOR.need,text:`Buy ${j.need.label} at ${shopName(j.need.shop)} · ${reais(j.need.price)}`};
    }
    if(step==="back")return {at:giverOf(j).at,color:COLOR.back,text:`Go back to ${giverOf(j).name} · ${giverOf(j).at.name}`};
    if("boost" in t)return hooks.stolen()?{at:t.boost.to,color:COLOR.task,text:`Take the car to ${t.boost.to.name}`}
      :{at:t.boost.near,color:COLOR.task,text:`Steal a car · ${t.boost.near.name}`};
    const who=t.who&&givers.find(g=>g.id===t.who);
    return {at:t.goto,color:COLOR.task,text:who?`Bring it to ${who.name} · ${t.goto.name}`:t.take?`Pick up the ${t.take} · ${t.goto.name}`:`Go to ${t.goto.name}`};
  }
  let armaria:Spot={x:0,z:0},paint:Spot={x:0,z:0};

  function advance(step:"task"|"back",text:string){save.work.job!.step=step;hooks.toast(text);hooks.saved();}
  function finish(j:Job){
    save.work.done.push(j.id);save.work.job=undefined;wallet.earn(j.pay);hooks.paid();
    hooks.toast(`${j.title} · +${reais(j.pay)}`,"cash");say(j.close);hooks.saved();
  }

  /** What F does here, if anything. */
  function action(s:Player):{label:string;use():void}|undefined{
    if(s.mode!=="foot")return;
    const j=job();
    for(const g of givers){
      if(!near(s,g.at,2.2))continue;
      const next=offered(g.id);
      const turnIn=j&&(save.work.job!.step==="back"&&j.giver===g.id||save.work.job!.step==="task"&&"goto" in j.task&&j.task.who===g.id);
      if(turnIn&&hooks.stars())return {label:`Wanted · lose the heat before ${g.name} will talk`,use(){
        say([jobRefusal(g.name)]);
      }};
      if(next)return {label:`F  ·  Talk to ${g.name}`,use(){save.work.job={id:next.id,step:"need",bag:[]};say(next.open);hooks.toast(`Job · ${next.title}`);hooks.saved();}};
      if(j&&save.work.job!.step==="back"&&j.giver===g.id)return {label:`F  ·  Report to ${g.name}`,use:()=>finish(j)};
      if(j&&save.work.job!.step==="task"&&"goto" in j.task&&j.task.who===g.id&&(!j.task.give||save.work.job!.bag.includes(j.task.give)))
        return {label:`F  ·  Hand over to ${g.name}`,use(){save.work.job!.bag=save.work.job!.bag.filter(b=>b!==(j.task as {give?:string}).give);say([jobHandover(g.name,giverOf(j).name)]);advance("back",`Handed over · go back to ${giverOf(j).name}`);}};
    }
    for(const st of stands){
      if(!near(s,st.counter,1.6))continue;
      const shop=st.shop,need=j&&save.work.job!.step==="need"&&j.need.shop===shop.id?j.need:undefined,wanted=hooks.stars();
      if(wanted&&wanted<=2)return {label:"F  ·  Lie low",use(){
        if(hooks.hide())hooks.toast(`Lying low at ${shop.name} · stay put out of sight`);
        else hooks.toast(wanted>2?"Too hot to lie low · lose a star first":"They can see you · get out of sight first");
      }};
      if(need)return {label:`F  ·  Buy ${need.label} ${reais(need.price)}`,use(){
        if(!wallet.spend(need.price)){hooks.toast(`Not enough cash · ${reais(need.price-wallet.cash)} short`);return;}
        save.work.job!.bag.push(need.item);advance("task",`Bought ${need.label}`);
      }};
      if(shop.sells){const sells=shop.sells;return {label:`F  ·  ${sells.label} ${reais(sells.price)}`,use(){
        if(hooks.health()>=100){hooks.toast("You're already full");return;}
        if(!wallet.spend(sells.price)){hooks.toast(`Not enough cash · it costs ${reais(sells.price)}`);return;}
        hooks.heal();hooks.toast(`${sells.label} · full health`);
      }};}
      return {label:`${shop.name} · nothing for you today`,use(){}};
    }
  }

  return {
    group,
    set armaria(at:Spot){armaria=at;},
    set paint(at:Spot){paint=at;},
    dress,
    /** The route the chevrons follow, for the radar. */
    get route(){return route;},
    /** For checks and the radar. */
    get current(){const j=job();return j&&{id:j.id,step:save.work.job!.step,bag:[...save.work.job!.bag]};},
    target,
    prompt:(s:Player)=>action(s)?.label,
    use(s:Player){const a=action(s);a?.use();return !!a;},
    /** The HUD's two lines, or nothing. */
    line(s:Player){
      const t=target(s),j=job();if(!t)return;
      const head=t.head??(hooks.campaignTarget?.()?"CAMPAIGN":j?`${giverOf(j).name.toUpperCase()} · ${j.title.toUpperCase()} ${jobs.filter(o=>o.giver===j.giver).indexOf(j)+1}/${jobs.filter(o=>o.giver===j.giver).length}`:"JOB");
      return {head,text:`${t.text} · ${Math.round(Math.hypot(t.at.x-s.x,t.at.z-s.z))} m`};
    },
    /** Joining a room drops the job in hand; what is done stays done. */
    drop(){if(save.work.job){save.work.job=undefined;hooks.saved();}},
    /** New game. */
    clear(){save.work={done:[]};hooks.saved();},
    hideMarker(){marker.visible=false;pointer.visible=false;chevrons.count=0;},
    update(dt:number,s:Player,showPointer=true){
      time+=dt;
      for(const g of givers){
        const p=people.get(g.id);if(!p)continue;
        const y=hooks.ground(g.at.x,g.at.z),face=Math.hypot(s.x-g.at.x,s.z-g.at.z)<12?Math.atan2(s.x-g.at.x,-(s.z-g.at.z)):0;
        p.root.position.set(g.at.x,y,g.at.z);p.root.rotation.set(0,Math.PI-face,0);
      }
      for(const st of stands){
        const d=Math.hypot(s.x-st.shop.at.x,s.z-st.shop.at.z),show=d<320;
        if(show&&!st.set){st.placed.group.position.y=hooks.ground(st.shop.at.x,st.shop.at.z);st.set=d<160;}
        st.placed.group.visible=show;
      }
      // Tasks done by being there.
      const j=job();
      // The gun shop's own panel sells the gun: the need is met once it is owned.
      if(j&&save.work.job!.step==="need"&&j.need.shop==="armaria"&&hooks.gun()?.owns(j.need.item as WeaponId)){save.work.job!.bag.push(j.need.item);advance("task",`Bought ${j.need.label}`);}
      if(j&&save.work.job!.step==="task"){
        const t=j.task;
        if("goto" in t&&t.take&&near(s,t.goto,4)){save.work.job!.bag.push(t.take);advance("back",`Got the ${t.take} · go back to ${giverOf(j).name}`);}
        if("boost" in t&&hooks.stolen()&&s.mode==="drive"&&near(s,t.boost.to,8)&&s.speedKmh<8)advance("back",`Car delivered · go back to ${giverOf(j).name}`);
      }
      const t=target(s);
      marker.visible=!!t && t.worldMarker!==false;chevrons.count=0;
      if(!t){route=[];routeTo=undefined;pointer.visible=false;return;}
      light.color.setHex(t.color);floor.color.setHex(t.color);chevronMat.color.setHex(t.color);
      marker.position.set(t.at.x,hooks.ground(t.at.x,t.at.z),t.at.z);
      const close=Math.hypot(t.at.x-s.x,t.at.z-s.z);
      // The column is for finding it from afar; up close it would only wall off the view.
      column.visible=close>12;light.opacity=Math.min(.28,close/90);
      const pulse=1+.08*Math.sin(time*3.2);base.scale.set(pulse,1,pulse);
      // Where the player is on the route: the nearest piece of it, how far along, and how far off.
      const driving=s.mode==="drive"&&s.speedKmh>5,walk=t.footpath;
      const fixed=walk??t.raceLeg;
      if(fixed){route=fixed;routeTo=undefined;}
      const where=()=>{
        let seg=-1,off=Infinity,along=0,corner=false;
        for(let k=0;k<route.length-1;k++){
          const [ax,az]=route[k],[bx,bz]=route[k+1],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz;if(!l2)continue;
          const raw=((s.x-ax)*dx+(s.z-az)*dz)/l2,f=Math.max(0,Math.min(1,raw)),d=Math.hypot(ax+dx*f-s.x,az+dz*f-s.z);
          // Nearest to a bend of the route, beyond the piece leading into it: the player went on past the turn.
          if(d<off){off=d;seg=k;along=f*Math.sqrt(l2);corner=raw>1&&k<route.length-2;}
        }
        return {seg,off,along,corner};
      };
      const courtyard=s.mode==="foot"&&close<80?compoundGuide(s,t.at):undefined;
      if(courtyard){route=courtyard;routeTo=undefined;}
      let at=where();
      // Driving against the route for a moment (a missed turn, a U-turn) counts as leaving it.
      if(driving&&at.seg>=0){
        const [ax,az]=route[at.seg],[bx,bz]=route[at.seg+1],len=Math.hypot(bx-ax,bz-az)||1;
        const facing=(Math.sin(s.heading)*(bx-ax)-Math.cos(s.heading)*(bz-az))/len;
        wrongWay=facing<-.3?wrongWay+dt:0;
      }else wrongWay=0;
      // Boarding or leaving a vehicle changes which streets are available, even when parked
      // alongside the walking route. Speed only affects the heading used for missed turns.
      if(fixed&&!courtyard){if(close<2)route=[];}
      else if(!courtyard&&(t.worldMarker===false||close<40)){route=[];routeTo=undefined;}
      else if(!courtyard&&(routeMode!==s.mode||routeTo?.x!==t.at.x||routeTo.z!==t.at.z||(time-routeAt>.5&&(at.off>18||at.corner&&at.off>10||wrongWay>.8)))){
        routeMode=s.mode;routeTo=t.at;routeAt=time;wrongWay=0;
        const way=region.guide(s,t.at,{heading:driving?s.heading:undefined,foot:s.mode==="foot"});
        // The radar connects a stranded driver to the road. The final walk only starts on foot.
        route=[[s.x,s.z],...way];
        if(s.mode==="foot")route.push([t.at.x,t.at.z]);
        at=where();
      }
      // The pointer aims 25 m on along the route from the player's spot on it (35 m driving), or at the target.
      let aim:Spot=t.at;
      if(route.length>=2&&at.seg>=0){
        let need=at.along+(courtyard?2:driving?35:25);
        for(let k=at.seg;k<route.length-1;k++){
          const [ax,az]=route[k],[bx,bz]=route[k+1],len=Math.hypot(bx-ax,bz-az);
          if(courtyard&&need>len&&need-len<1.45){aim={x:bx,z:bz};break;}
          if(need<=len){aim={x:ax+(bx-ax)*need/(len||1),z:az+(bz-az)*need/(len||1)};break;}
          need-=len;
        }
      }
      if(showPointer)aimPointer(s,aim,t.color);else pointer.visible=false;
      if(route.length<2||at.seg<0)return;
      // Chevrons from the player's spot on the route, 6 m apart, pointing along it.
      const limit=walk?9:CHEVRONS;
      let i=at.seg,left=at.along+(courtyard?1.35:walk?3:8),n=0;
      // The initial join to the road can start on the beach or a pedestrian path.
      if(s.mode==="drive"&&i===0&&!fixed){i=1;left=8;}
      for(;i<route.length-1&&n<limit;i++){
        const [ax,az]=route[i],[bx,bz]=route[i+1],len=Math.hypot(bx-ax,bz-az);if(!len)continue;
        const yaw=Math.atan2(bx-ax,bz-az);
        q.setFromAxisAngle(up,yaw);
        if(courtyard||walk){
          const rise=hooks.ground(bx,bz)-hooks.ground(ax,az);
          q.multiply(slope.setFromAxisAngle(across,-Math.atan2(rise,len)));
        }
        for(;left<len&&n<limit;left+=courtyard?2.2:walk?3.4:6){
          const x=ax+(bx-ax)*left/len,z=az+(bz-az)*left/len;
          m4.compose(pos.set(x,hooks.ground(x,z)+(courtyard?.19:walk?.31:.08),z),q,courtyard?stairScale:walk?stepSize:one);chevrons.setMatrixAt(n++,m4);
        }
        left-=len;
      }
      chevrons.count=n;chevrons.instanceMatrix.needsUpdate=true;
    },
    /** Radar dots: givers with work in yellow, the target in its colour, kiosks in their kind's colour. */
    blips(s:Player){
      const out:{x:number;z:number;color:string;size?:number}[]=[];
      for(const st of stands)if(near(s,st.shop.at,300))out.push({...st.shop.at,color:st.shop.kind==="acai"?"#b070e0":"#cfd6d0",size:3.5});
      for(const g of givers)if(offered(g.id))out.push({...g.at,color:css(COLOR.giver),size:4.5});
      const t=target(s);if(t)out.push({...t.at,color:css(t.color),size:5.5});
      return out;
    },
  };
}
