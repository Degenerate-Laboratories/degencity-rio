import {setUiText} from "../client/ui-text";
// The column's run from Leme up Morro da Babilônia to the compound gate, fought from the helicopter door.
// Coruja crews hold the corners: riflemen fire on the helicopter, and men with rocket launchers work on the tank.
// Residents are in the same lanes. Léo loses the run if the tank burns or if he hits too many residents.
// All numbers here are game tuning for the fictional raid.
import * as T from "three/webgpu";
import {CastPerson,civilianId,people} from "../client/cast-person";
import {armRaidBody,clearRaidBodies,convoyFalls,hasRaidBody,hitRaidBody,raidBystander,startRaidBody} from "../client/raid-body";
import {exhibit} from "./evidence-art";
import {holdCarbine} from "./gang-convoy-kit";
import {raidEntryClear,raidFighter,raidOpening,raidPacing,revealRaidCast} from "./raid-combat";
import {createRaidFronts} from "./raid-fronts";
import {raidEffects} from "./raid-fx";
import {barricade,burntCar,raidLauncher,raidRocket,raidTankWreck,wallBreach} from "./raid-art";
import type {CampaignContext,Point3} from "./types";

export type RaidPath={length:number;gate:number;at(d:number):{x:number;z:number;yaw:number}};
type Spot={x:number;z:number};
export const runTuning={
  /** Where the first crew waits, and where the lanes of the morro begin, in metres along the route. */
  firstContact:395,foot:850,halfway:1030,
  /** Metres between crews on the Leme streets and on the morro. */
  streetGap:58,morroGap:24,
  /** Column speed in metres per second. */
  streetSpeed:9,morroSpeed:5.2,
  /** What one rocket takes off the tank's armour, of 100. */
  rocket:6,
  /** Rockets a patrol car takes. */
  escort:2,
  /** Residents Léo may hit before Bastos calls the raid off. */
  residents:6,
  /** A crew opens fire once it can see the tank this close, and gives up this far behind it. */
  engage:70,behind:42,openingRifles:2,rifles:3,
};
const gangSkins=["coruja-rider","coruja-young","coruja-big","coruja-rider","coruja-young","coruja-lieutenant"];
const carPaint=[0xb8433a,0x3f6a8f,0xd8d2c4,0x2f3b34,0xd9a441,0x6d6f73,0x8a2f52];
const charred=new T.MeshStandardMaterial({color:0x17140f,roughness:1});

type Model={root:T.Group;dispose():void};
type Gang={p:CastPerson;roof:boolean;marker:T.Mesh;rpg:boolean;wait:number;flash:number;aiming:number;dead:boolean;spot:Spot;out:number;moving:boolean};
type Resident={p:CastPerson;home:Spot;along:Spot;walk:number;turn:number;scared:number;down:boolean};
type Car={art:ReturnType<typeof exhibit>;kind:"hatch"|"sedan"|"van";wreck?:Model;at:T.Vector3;health:number;blown:boolean;lift:number;vy:number;roll:number;spin:number;fuse:number};
type Site={roadblock?:boolean;challenged?:boolean;warned?:boolean;m:number;index:number;gang:Gang[];residents:Resident[];cars:Car[];cover?:Model;built:boolean;shelled:number;seen:boolean;look:number};
type Rocket={mesh:T.Group;model:Model;p:T.Vector3;v:T.Vector3;target:number;miss?:T.Vector3;smoke:number;life:number};

export function raidRun(ctx:CampaignContext,path:RaidPath,column:()=>T.Object3D[],shake:()=>void,options?:{residents:false;foot:number;halfway:number;ally?:boolean; roof?(x:number,z:number):number; radioBusy?():boolean; bark?(event:"launch"|"hit"|"low"):void}){
  const fx=raidEffects(ctx.scene),t=options?{...runTuning,foot:options.foot,halfway:options.halfway,firstContact:110,streetGap:75,morroGap:36}:runTuning,steps=ctx.state.steps,flags=ctx.state.flags;
  const sites:Site[]=[],rockets:Rocket[]=[],wrecked=new Set<number>(),escortHealth=new Map<number,number>();
  const fronts=options?createRaidFronts(ctx,path,at=>{
    blast(at,1.32,true,ctx.ground(at.x,at.z));
    fx.burn(at,7,.76);
  }):undefined;
  if(fronts){ctx.raidScenery=fronts.trace;ctx.raidOpening=fronts.opening;}
  const bodyScope=Symbol("column");
  const bystanderSite={scene:ctx.scene,ground:ctx.ground,blocked:ctx.streetBlocked,scope:bodyScope};
  if(options)convoyFalls.set(ctx.scene,bystanderSite);
  function armBody(p:CastPerson,edge?:Spot,weapon?:Model){
    armRaidBody(p,{scene:ctx.scene,ground:ctx.ground,blocked:ctx.streetBlocked,roof:edge?options?.roof:undefined,edge,weapon,scope:bodyScope});
  }
  const roadblock=options?path.gate-13:Infinity;
  const blocked=(x:number,z:number,r=.35)=>!!ctx.streetBlocked?.(x,z,r);
  // A fixed scatter per site, so a restart meets the same ambush.
  let seed=1;
  const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const pick=(a:number,b:number)=>a+rnd()*(b-a);
  // Crews wait a little past each corner and at even gaps between.
  {
    const marks:number[]=[];
    let last=path.at(t.firstContact).yaw;
    for(let m=t.firstContact;m<path.gate-30;m+=4){
      const yaw=path.at(m).yaw,turn=Math.abs(Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last)));
      if(turn>.55)marks.push(m+9);
      last=yaw;
    }
    for(let m=t.firstContact;m<path.gate-30;m+=m<t.foot?t.streetGap:t.morroGap)marks.push(m);
    if(options)marks.push(roadblock);
    marks.sort((a,b)=>a-b);
    let previous=-99;
    for(const m of marks)if(m===roadblock||m<path.gate-26&&m-previous>=13&&Math.abs(m-roadblock)>=13){sites.push({m,roadblock:m===roadblock,index:sites.length,gang:[],residents:[],cars:[],built:false,shelled:0,seen:false,look:0});previous=m;}
  }
  /** A clear place beside the road at `m`: `side` -1 or 1, as far out as `reach` if the building line allows. */
  function beside(m:number,side:number,reach:number):Spot|undefined{
    const p=path.at(m),rx=Math.cos(p.yaw)*side,rz=-Math.sin(p.yaw)*side;
    let clear=0;
    for(let k=2.6;k<=reach+1;k+=.5){if(blocked(p.x+rx*k,p.z+rz*k,.4))break;clear=k;}
    const out=Math.min(reach,clear-.6);
    return out>=2.6?{x:p.x+rx*out,z:p.z+rz*out}:undefined;
  }
  /** The wall behind a roadside spot: the first blocked point going out from the road. */
  function wall(m:number,side:number){
    const p=path.at(m),rx=Math.cos(p.yaw)*side,rz=-Math.sin(p.yaw)*side;
    for(let k=3;k<26;k+=.4)if(blocked(p.x+rx*k,p.z+rz*k,.2))return {x:p.x+rx*k,z:p.z+rz*k,normal:{x:-rx,z:-rz}};
  }
  function build(site:Site){
    site.built=true;seed=site.index*7919+17;
    const morro=site.m>=t.foot,crew=site.roadblock?1:morro?3+Math.floor(rnd()*2):2;
    const launchers=site.roadblock?1:morro?1:site.index%2;
    for(let i=0;i<crew;i++){
      const side=i%2?1:-1,rpg=i<launchers;
      let at=beside(site.m+pick(-7,7),side,pick(3.2,7.5))??beside(site.m+pick(-7,7),-side,pick(3.2,7.5));
      if(site.roadblock)at=path.at(site.m);
      let roof:number|undefined,roofEdge:Spot|undefined;
      if(!site.roadblock&&options?.roof&&morro&&rpg){
        const edge=wall(site.m,side)??wall(site.m,-side);
        if(edge){
          const x=edge.x-edge.normal.x*1.5,z=edge.z-edge.normal.z*1.5,y=options.roof(x,z);
          const ground=ctx.ground(path.at(site.m).x,path.at(site.m).z);
          if(y>ground+2&&y<ground+15){at={x,z};roof=y;roofEdge=edge.normal;}
        }
      }
      if(!at)continue;
      const p=new CastPerson(gangSkins[(site.index+i)%gangSkins.length],"coruja",ctx.scene,site.index*13+i*5+1);
      // He waits out of sight against the wall behind his spot and breaks cover when the tank comes into the street.
      const road=path.at(site.m),ox=at.x-road.x,oz=at.z-road.z,o=Math.hypot(ox,oz)||1;
      let door=at;
      for(let k=1;roof===undefined&&k<=7;k+=.5){const x=at.x+ox/o*k,z=at.z+oz/o*k;if(blocked(x,z,.35))break;door={x,z};}
      p.root.position.set(door.x,roof??ctx.ground(door.x,door.z),door.z);p.root.visible=false;p.gesture="rifleAim";
      const marker=raidFighter(p,"enemy",2.7);p.preload=true;p.raidFallback=!!options;
      let tube:Model|undefined;
      if(rpg){tube=raidLauncher();p.raidArt!.add(tube.root);}
      else holdCarbine(p);
      armBody(p,roofEdge,tube);
      site.gang.push({p,roof:roof!==undefined,marker,rpg,wait:options&&!rpg?1.05+i*.36:raidPacing.grace+i*.48,flash:0,aiming:0,dead:false,spot:at,out:site.roadblock?0:i*.45,moving:roof===undefined&&!site.roadblock});
    }
    if(!site.roadblock&&morro&&site.index%2===0){
      const side=rnd()<.5?1:-1,at=beside(site.m+2,side,4.2);
      if(at){
        site.cover=barricade();site.cover.root.position.set(at.x,ctx.ground(at.x,at.z),at.z);
        site.cover.root.rotation.y=path.at(site.m).yaw+Math.PI;ctx.scene.add(site.cover.root);
      }
    }
    const neighbours=site.roadblock?0:morro?3+Math.floor(rnd()*2):1+Math.floor(rnd()*2);
    for(let i=0;i<neighbours;i++){
      const along=site.m+pick(-13,13),at=beside(along,rnd()<.5?1:-1,pick(3,6.5));
      // Nobody stands in a crew's line: a resident keeps a few metres from every gunman.
      if(!at||site.gang.some(g=>Math.hypot(g.p.root.position.x-at.x,g.p.root.position.z-at.z)<3.6))continue;
      const seed=site.index*31+i*17+3,skin=civilianId(seed);
      const p=new CastPerson(options&&skin==="leo"?civilianId(seed,"local"):skin,"resident",ctx.scene,site.index*11+i*3+2);
      p.raidDetail=true;p.root.visible=false;p.preload=true;
      const yaw=path.at(along).yaw;
      p.root.position.set(at.x,ctx.ground(at.x,at.z),at.z);p.root.rotation.y=yaw+pick(-2,2);
      site.residents.push({p,home:at,along:{x:Math.sin(yaw),z:Math.cos(yaw)},walk:rnd()<.5?pick(2,5):0,turn:pick(0,6),scared:0,down:false});
    }
    for(let n=site.roadblock?0:morro?1:2;n>0;n--){
      const side=rnd()<.5?1:-1,at=beside(site.m+pick(-9,9),side,3.4);
      if(at&&!site.residents.some(r=>Math.hypot(r.home.x-at.x,r.home.z-at.z)<2.5)&&!site.cars.some(c=>Math.hypot(c.at.x-at.x,c.at.z-at.z)<5.5)){
        const art=exhibit(),kind=(["hatch","sedan","van"] as const)[Math.floor(rnd()*3)];
        art.vehicle(kind,carPaint[Math.floor(rnd()*carPaint.length)]);
        const pos=new T.Vector3(at.x,ctx.ground(at.x,at.z),at.z);
        art.root.position.copy(pos);art.root.rotation.y=path.at(site.m).yaw+(rnd()<.5?Math.PI:0);ctx.scene.add(art.root);
        site.cars.push({art,kind,at:pos,health:16,blown:false,lift:0,vy:0,roll:0,spin:0,fuse:0});
      }
    }
  }
  function clear(site:Site,keepBodies=false){
    for(const g of site.gang)if(!keepBodies||!hasRaidBody(g.p))g.p.dispose();
    for(const c of site.cars)if(c.wreck){c.wreck.root.removeFromParent();c.wreck.dispose();}
    if(site.cover){site.cover.root.removeFromParent();site.cover.dispose();site.cover=undefined;}
    for(const r of site.residents)if(!keepBodies||!hasRaidBody(r.p))r.p.dispose();
    for(const c of site.cars)c.art.dispose();
    site.gang.length=site.residents.length=site.cars.length=0;
  }
  let hurt=steps.raidResidents??0,failed:"tank"|"residents"|undefined,since=0,kills=0,hulk:Model|undefined;
  const breaches:Model[]=[];
  const armour=()=>steps.raidTank??100;
  function fail(reason:"tank"|"residents"){
    if(failed)return;
    failed=reason;since=0;
    if(reason==="tank"){
      const tank=column()[0];
      if(tank){
        const at=tank.position.clone();at.y+=1.4;fx.explode(at,2,tank.position.y);fx.burn(at,90,1.8);ctx.blastFx?.(at,true);
        if(options){
          char(tank);
          ctx.notice("Lead pickup lost · restarting from the checkpoint");
          tankMeter.value=0;setUiText(homes,"Lead pickup lost");hud.dataset.state="low";
        }else{
          hulk=raidTankWreck();hulk.root.position.copy(tank.position);hulk.root.rotation.copy(tank.rotation);ctx.scene.add(hulk.root);tank.visible=false;
        }
      }
    }
  }
  function char(vehicle:T.Object3D){
    vehicle.traverse(o=>{const mesh=o as T.Mesh;if(mesh.isMesh&&mesh.name!=="raid-marker"&&mesh.name!=="raid-ally-marker")mesh.material=charred;});
  }
  function resident(count:number,at:Point3){
    if(!count||failed)return;
    if(options?.residents===false){
      if(clock>=nextWitness){
        ctx.shout?.(at,"body",85);
        nextWitness=clock+5;
        nextShout=clock+2;
      }
      if(!flags.raidResidentLine){flags.raidResidentLine=true;ctx.notice("Resident hit · watch the crowd");}
      return;
    }
    hurt+=count;steps.raidResidents=hurt;
    for(const s of sites)for(const r of s.residents)if(Math.hypot(r.home.x-at.x,r.home.z-at.z)<40)r.scared=Math.max(r.scared,9);
    ctx.notice(hurt>=t.residents?"Too many residents hit":"Resident hit · "+hurt+" of "+t.residents);
    if(!flags.raidResidentLine){flags.raidResidentLine=true;ctx.say("Pinho","That was a resident, Léo! Red marks only!","POLICE");}
    ctx.save();
    if(hurt>=t.residents)fail("residents");
  }
  /** Something blows up at `at`. `mine` is Léo's doing: residents caught in it count against him. */
  function blast(at:Point3,size:number,mine:boolean,ground=ctx.ground(at.x,at.z)){
    fx.explode(at,size,ground);ctx.blastFx?.(at,size>1.2);
    const reach=4.2*size;
    if(options){
      let caught=0;
      for(const p of people){
        if(p.health<=0||!raidBystander(p,true))continue;
        const dx=p.position.x-at.x,dz=p.position.z-at.z;
        if(Math.hypot(dx,p.position.y+.9-at.y,dz)>=reach*.8)continue;
        armRaidBody(p,bystanderSite);
        if(hitRaidBody(p,dx,dz,p.health,"blast"))caught++;
      }
      if(mine)resident(caught,at);
    }
    for(const s of sites){
      if(!s.built)continue;
      for(const g of s.gang){
        const p=g.p,here=p.root.position;
        if(!g.dead&&p.root.visible&&Math.hypot(here.x-at.x,here.z-at.z)<reach&&(!g.roof||Math.abs(here.y-at.y)<reach)){
          hitRaidBody(p,here.x-at.x,here.z-at.z,p.health,"blast");
        }
      }
      let caught=0;
      for(const r of s.residents){
        const d=Math.hypot(r.p.root.position.x-at.x,r.p.root.position.z-at.z);
        if(d<40)r.scared=Math.max(r.scared,10);
        if(!options&&mine&&!r.down&&r.p.health>0&&r.p.root.visible&&d<reach*.8){r.p.health=0;caught++;}
      }
      resident(caught,at);
      for(const c of s.cars)if(!c.blown&&c.at.distanceTo(at as T.Vector3)<reach+1.5)c.fuse=c.fuse||.28+Math.random()*.3;
    }
  }
  function blow(car:Car,mine:boolean){
    car.blown=true;car.vy=7.5;car.spin=(Math.random()-.5)*3.4;
    car.wreck=burntCar(car.kind);car.wreck.root.position.copy(car.art.root.position);car.wreck.root.rotation.copy(car.art.root.rotation);
    ctx.scene.add(car.wreck.root);car.art.root.visible=false;
    const at={x:car.at.x,y:car.at.y+.8,z:car.at.z};
    blast(at,1.6,mine,car.at.y);fx.burn(at,75,1.25);
  }
  function wreckEscort(i:number){
    const v=column()[i];
    if(!v||wrecked.has(i))return;
    wrecked.add(i);char(v);
    const at={x:v.position.x,y:v.position.y+.8,z:v.position.z};
    blast(at,1.6,false,v.position.y);fx.burn(at,80,1.3);
    // Thrown to the kerb, so the cars behind have a way past.
    for(const side of [1,-1]){
      const x=v.position.x+Math.cos(v.rotation.y)*side*3.4,z=v.position.z-Math.sin(v.rotation.y)*side*3.4;
      if(!blocked(x,z,1)){v.position.x=x;v.position.z=z;v.rotation.y+=side*.7;v.rotation.z=.16*side;break;}
    }
    ctx.notice("Patrol car lost");
    if(!flags.raidEscortLine){flags.raidEscortLine=true;ctx.say("Pinho","We just lost a car! Léo, the rockets!","POLICE");}
  }
  function struck(i:number,at:T.Vector3){
    blast(at,.9,false);shake();
    if(i===0){
      const left=Math.max(0,armour()-t.rocket);
      steps.raidTank=left;
      if(options)options.bark?.(left<=28?"low":"hit");
      if(!options&&left<=50&&!flags.raidTankHalf){flags.raidTankHalf=true;ctx.say("Tank driver","Rockets on the hull. Armour’s at half.","POLICE");}
      if(!options&&left<=22&&!flags.raidTankLow){flags.raidTankLow=true;ctx.say("Tank driver","One more and we burn! Get them off me!","POLICE");}
      ctx.save();
      if(left<=0)fail("tank");
    }else if(i>=4){
      const left=(escortHealth.get(i)??t.escort)-1;escortHealth.set(i,left);
      if(left<=0)wreckEscort(i);
    }
  }
  const aim=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3();
  function target(i:number,out:T.Vector3){
    const v=column()[i]??column()[0];
    return out.copy(v.position).setY(v.position.y+(i?1.1:1.7));
  }
  function launch(g:Gang){
    const at=g.p.root.position,escorts=[4,5].filter(i=>!wrecked.has(i)&&column()[i]);
    const i=!options&&escorts.length&&Math.random()<.24?escorts[Math.floor(Math.random()*escorts.length)]:0;
    const model=raidRocket(),mesh=model.root;mesh.scale.setScalar(1.6);ctx.scene.add(mesh);
    const r:Rocket={mesh,model,p:new T.Vector3(at.x,at.y+1.55,at.z),v:new T.Vector3(),target:i,smoke:0,life:5};
    target(i,aim);
    if(Math.random()>.8){
      // A miss goes long and lands in the street behind.
      r.miss=aim.clone().add(new T.Vector3((Math.random()-.5)*14,0,(Math.random()-.5)*14));r.miss.y=ctx.ground(r.miss.x,r.miss.z)+.3;
    }
    r.v.copy(r.miss??aim).sub(r.p).normalize().multiplyScalar(36);
    rockets.push(r);
    fx.muzzle({x:at.x,y:at.y+1.55,z:at.z},{x:-r.v.x/36,y:.1,z:-r.v.z/36},.8); // back-blast
    ctx.incoming?.({x:at.x,y:at.y+1.55,z:at.z},{x:r.p.x+r.v.x*.2,y:r.p.y+r.v.y*.2,z:r.p.z+r.v.z*.2});
    if(options)options.bark?.("launch");
    if(!options&&!flags.raidRocketLine){flags.raidRocketLine=true;ctx.say("Tank driver","Rocket! They’ve got launchers on the corners!","POLICE");}
  }
  let cannon=3.5,recoil=0;
  /** The tank answers the nearest crew ahead with its main gun and opens the wall behind them. */
  function shell(m:number){
    const tank=column()[0];
    const site=sites.find(s=>s.seen&&s.m>m+16&&s.shelled<3&&s.gang.some(g=>!g.dead&&g.p.root.visible));
    if(!tank||!site)return false;
    const side=(site.shelled+site.index)%2?1:-1,hit=wall(site.m+(Math.random()-.5)*9,side)??wall(site.m,-side);
    if(!hit)return false;
    site.shelled++;
    const floor=ctx.ground(hit.x+hit.normal.x*1.5,hit.z+hit.normal.z*1.5);
    to.set(hit.x,floor+1.75,hit.z);
    const turret=tank.getObjectByName("turret"),muzzle=tank.getObjectByName("muzzle");
    if(turret)turret.rotation.y=Math.atan2(to.x-tank.position.x,to.z-tank.position.z)-tank.rotation.y;
    tank.updateMatrixWorld(true);
    if(muzzle)muzzle.getWorldPosition(from);
    else from.set(tank.position.x+Math.sin(tank.rotation.y)*4.6,tank.position.y+2.25,tank.position.z+Math.cos(tank.rotation.y)*4.6);
    const hole=wallBreach(3+Math.random());
    hole.root.position.set(hit.x+hit.normal.x*.12,floor,hit.z+hit.normal.z*.12);hole.root.rotation.y=Math.atan2(hit.normal.x,hit.normal.z);
    ctx.scene.add(hole.root);breaches.push(hole);
    if(breaches.length>26){const old=breaches.shift()!;old.root.removeFromParent();old.dispose();}
    const d=to.clone().sub(from).normalize();
    fx.muzzle(from,d,1.5);ctx.incoming?.(from,to);recoil=.35;
    fx.breach(to,hit.normal,4.4+Math.random());
    blast({x:to.x+hit.normal.x*.8,y:to.y,z:to.z+hit.normal.z*.8},1,false,to.y-1.75);
    if(Math.random()<.4)fx.burn({x:to.x+hit.normal.x,y:to.y-1.6,z:to.z+hit.normal.z},45,.8);
    return true;
  }
  const hud=document.createElement("div");hud.className="raid-run";hud.hidden=true;
  const tankLabel=document.createElement("span"),tankMeter=document.createElement("meter"),homes=document.createElement("span");
  tankMeter.min=0;tankMeter.max=100;tankMeter.low=30;tankMeter.high=60;tankMeter.optimum=100;tankMeter.setAttribute("aria-label",options?"Lead pickup armour":"Tank armour");
  setUiText(tankLabel, options?"Lead pickup":"Tank");hud.append(tankLabel,tankMeter,homes);document.body.append(hud);
  let live=0,launchers=0,clock=0,nextArrival=0,rifles=0;
  let opening:ReturnType<typeof raidOpening>|undefined;
  /** `m` is how far the tank's nose has come; `eye` is the door gun. `dt` is 0 while a scene holds the column. */
  // Each corner gets a call from the crew and an answer from the street.
  // Leave space for the radio, and never loop voices at the final stop.
  let nextShout=2,nextWitness=0;
  function voices(site:Site,eye:Point3,m:number){
    if(clock<nextShout||options?.radioBusy?.())return;
    const near=(p:CastPerson,reach:number)=>p.root.visible&&p.health>0&&p.root.position.distanceToSquared(eye)<reach*reach;
    if(!site.challenged){
      const caller=site.gang.find(g=>!g.dead&&near(g.p,53));
      if(!caller)return;
      ctx.shout?.(caller.p.root.position,caller.rpg&&site.index%3===0?"launcher":"taunt",86);
      site.challenged=true;
      nextShout=clock+2.15;
      return;
    }
    if(site.warned)return;
    const witness=site.residents.find(r=>!r.down&&near(r.p,41));
    if(witness){
      ctx.shout?.(witness.p.root.position,witness.p.pose==="cower"?"cower":"run",70);
    }else{
      // A voice behind a shutter if the pavement is empty.
      const shop=fronts?.nearestShop(m);
      if(shop)ctx.shout?.(shop,site.index%2?"hide":"gun",78);
      else return;
    }
    site.warned=true;
    nextShout=clock+2.4;
  }
  function update(dt:number,m:number,eye:Point3,frame:number){
    fx.update(frame,ctx.ground);
    if(failed){since+=frame;return;}
    // Two places to start again from: the foot of the morro and halfway up it. The tank is whole at each.
    if(m>=t.foot&&(steps.raidRunFrom??0)<t.foot-30){
      steps.raidRunFrom=t.foot-30;if(!options)ctx.say("Pilot","Morro ahead. They’ll be on every corner.","POLICE");ctx.save();
    }
    if(m>=t.halfway+12&&(steps.raidRunFrom??0)<t.halfway&&armour()>0){steps.raidRunFrom=t.halfway;ctx.save();}
    clock+=dt;
    fronts?.update(m,dt);
    const fighting=m<path.gate-10;
    live=launchers=rifles=0;
    if(dt&&m>=t.firstContact-(options?12:35)&&m<path.gate-45)opening??=raidOpening(options?"Marimbondos":"Police",options?20:7);
    opening?.update(dt);
    for(const site of sites){
      const ahead=site.m-m;
      if(!site.built){if(ahead<135&&ahead>-t.behind&&fighting)build(site);else continue;}
      if(ahead<-150){if(site.gang.length||site.cars.length||site.residents.length)clear(site,true);continue;}
      // A crew round a corner starts its clock when the tank comes into its street, not before.
      if(!site.seen&&ahead<t.engage&&(site.look-=frame)<=0){
        site.look=.25;
        const a=path.at(site.m),b=path.at(m),span=Math.hypot(a.x-b.x,a.z-b.z);
        site.seen=true;
        for(let d=4;d<span-4;d+=2.5)if(blocked(a.x+(b.x-a.x)*d/span,a.z+(b.z-a.z)*d/span,.2)){site.seen=false;break;}
      }
      const engaged=fighting&&(site.roadblock?ahead<=28:site.seen)&&ahead>-t.behind;
      for(const g of site.gang){
        const p=g.p,at=p.root.position;
        if(g.dead)continue;
        if(p.health<=0){
          g.dead=true;g.marker.visible=false;kills++;
          startRaidBody(p,at.x-eye.x,at.z-eye.z);
          continue;
        }
        if(!p.root.visible){
          g.out-=dt;
          // Stage the roadblock well before the stopping point, while its approach is still hidden.
          if(!dt||ahead<-10||g.out>0||clock<nextArrival||!p.actor&&!site.roadblock)continue;
          const distantRoadblock=site.roadblock&&Math.hypot(at.x-eye.x,at.y-eye.y,at.z-eye.z)>=raidPacing.distance;
          if(!distantRoadblock&&!raidEntryClear(ctx,eye,at)){
            if(!site.roadblock)continue;
            const entries=[beside(site.m+5,-1,8),beside(site.m+5,1,8),path.at(m-55)];
            const entry=entries.find(q=>q&&!blocked(q.x,q.z)&&raidEntryClear(ctx,eye,{...q,y:ctx.ground(q.x,q.z)}));
            if(!entry)continue;
            at.set(entry.x,ctx.ground(entry.x,entry.z),entry.z);g.moving=true;
          }
          revealRaidCast(p,eye);nextArrival=clock+raidPacing.arrivalGap;
        }
        const range=Math.hypot(eye.x-at.x,eye.y-at.y,eye.z-at.z);
        g.marker.visible=engaged;
        g.marker.scale.setScalar(Math.min(2.8,Math.max(1,range/26)));
        if(!engaged){g.aiming=0;p.pose="cover";p.gesture=undefined;continue;}
        live++;if(g.rpg)launchers++;
        if(p.flinch>0){
          g.aiming=0;g.wait=Math.max(g.wait,.45);p.pose="idle";p.gesture=undefined;
          continue;
        }
        if(g.moving){
          const gx=g.spot.x-at.x,gz=g.spot.z-at.z,far=Math.hypot(gx,gz),step=dt*4.6;
          if(far>step){at.x+=gx/far*step;at.z+=gz/far*step;at.y=ctx.ground(at.x,at.z);p.root.rotation.y=Math.atan2(gx,gz);p.pose="runGun";p.gesture=undefined;continue;}
          g.moving=false;
        }
        // In the pickup run, let the next visible performer take a turn while
        // the previous one recovers. Keep the reaction across several poses.
        if(options&&!g.rpg){
          g.wait-=dt;
          if(g.flash>0){g.flash-=dt;p.pose="fire";p.gesture="rifleFire";continue;}
          if(g.wait>.62){p.pose="cover";p.gesture=undefined;continue;}
        }
        const permitted=g.rpg?(g.aiming>0||!rockets.length&&!sites.some(s=>s.gang.some(other=>other!==g&&other.aiming>0&&!other.dead))):
          rifles++<(clock<raidPacing.opening?t.openingRifles:t.rifles);
        if(!permitted){p.pose="cover";p.gesture=undefined;continue;}
        if(!options||g.rpg)g.wait-=dt;
        if(g.rpg){
          target(0,aim);p.root.rotation.y=Math.atan2(aim.x-at.x,aim.z-at.z);
          if(g.aiming>0){
            // Pulse the red marker while the launcher is up.
            g.aiming-=dt;p.pose="aim";p.gesture="rifleAim";
            g.marker.scale.multiplyScalar(Math.floor(g.aiming*9)%2?1:1.5);
            if(g.aiming<=0){launch(g);g.wait=pick(6,8.5);p.pose="kneel";p.gesture=undefined;}
          }else if(g.wait<=0)g.aiming=1.9;
          else if(g.wait>1.2){p.pose="kneel";p.gesture=undefined;}
        }else{
          p.root.rotation.y=Math.atan2(eye.x-at.x,eye.z-at.z);
          p.pose="aim";p.gesture="rifleAim";
          if(g.wait<=0){
            g.wait=options?pick(1.7,2.6):pick(2.4,3.8);g.flash=.26;p.pose="fire";p.gesture="rifleFire";
            const high=Math.random()<.32,near=Math.random()<.28;
            if(high)to.set(eye.x+(near?0:pick(-3,3)),eye.y+(near?0:pick(-2,2)),eye.z+(near?0:pick(-3,3)));
            else target(1+Math.floor(Math.random()*3),to);
            ctx.incoming?.({x:at.x+Math.sin(p.root.rotation.y)*.48,y:at.y+1.37,z:at.z+Math.cos(p.root.rotation.y)*.48},to);
            if(high&&near){shake();if(options)ctx.hurt?.(1.6);}
          }
        }
      }
      for(const r of site.residents){
        const p=r.p,at=p.root.position;
        if(r.down)continue;
        if(!p.root.visible){
          if(!dt||ahead<-10||clock<nextArrival||!p.actor||!raidEntryClear(ctx,eye,at))continue;
          revealRaidCast(p,eye);nextArrival=clock+raidPacing.arrivalGap;
        }
        if(p.health<=0){r.down=true;p.pose="ko";p.gesture=undefined;continue;}
        if(live&&engaged)r.scared=Math.max(r.scared,2);
        if(r.scared>0){
          // Shooting in the lane: run for the wall, then get down.
          r.scared-=dt;
          const away=Math.hypot(at.x-r.home.x,at.z-r.home.z);
          if(away<5&&r.turn>=0){
            const sx=at.x+r.along.x*dt*4.2*(r.turn%2<1?1:-1),sz=at.z+r.along.z*dt*4.2*(r.turn%2<1?1:-1);
            if(!blocked(sx,sz,.3)){at.x=sx;at.z=sz;at.y=ctx.ground(sx,sz);p.pose="jog";p.root.rotation.y=Math.atan2(sx-r.home.x,sz-r.home.z);continue;}
          }
          p.pose="cower";continue;
        }
        if(r.walk){
          r.turn+=dt*.22;
          const swing=Math.sin(r.turn)*r.walk,x=r.home.x+r.along.x*swing,z=r.home.z+r.along.z*swing;
          if(!blocked(x,z,.3)){p.root.rotation.y=Math.atan2(r.along.x,r.along.z)+(Math.cos(r.turn)<0?Math.PI:0);at.set(x,ctx.ground(x,z),z);p.pose="walk";p.speed=.9;continue;}
        }
        p.pose="idle";
      }
      if(options&&dt&&engaged&&!site.warned)voices(site,eye,m);
      for(const c of site.cars){
        if(c.fuse>0&&!c.blown&&(c.fuse-=frame)<=0)blow(c,false);
        if(!c.blown||c.lift<0)continue;
        // The blast throws the shell up; it comes down on its side and stays there.
        c.vy-=20*frame;c.lift+=c.vy*frame;c.roll+=c.spin*frame;
        const shell=c.wreck!.root;
        if(c.lift<=0&&c.vy<0){c.lift=-1;shell.position.y=c.at.y+.04;shell.rotation.z=Math.max(-.22,Math.min(.22,c.roll));shell.rotation.x=0;}
        else{shell.position.y=c.at.y+c.lift;shell.rotation.z=c.roll;shell.rotation.x=c.roll*.4;}
      }
    }
    for(let i=rockets.length-1;i>=0&&(!options||!failed&&dt>0);i--){
      const r=rockets[i];
      const goal=r.miss??target(r.target,aim);
      if(!r.miss)r.v.copy(goal).sub(r.p).normalize().multiplyScalar(36);
      r.p.addScaledVector(r.v,dt);r.life-=dt;
      r.mesh.position.copy(r.p);r.mesh.lookAt(r.p.x+r.v.x,r.p.y+r.v.y,r.p.z+r.v.z);
      if((r.smoke-=dt)<=0){r.smoke=.035;fx.trail(r.p,.8);}
      if(r.p.distanceTo(goal)<1.6||r.life<=0){
        if(r.miss)blast(r.p,1,false);else struck(r.target,r.p);
        r.mesh.removeFromParent();r.model.dispose();rockets.splice(i,1);
      }
    }
    const tank=column()[0];
    if(recoil>0&&tank){recoil-=frame;tank.position.y+=Math.sin(recoil*30)*.03;}
    if(fighting&&m>t.firstContact-60&&(cannon-=dt)<=0){
      if(!options)cannon=shell(m)?pick(3.2,5.2):.8;
      else if(options.ally){
        const launcher=sites.filter(s=>!s.roadblock&&s.seen&&s.m>m-20&&s.m<m+65).flatMap(s=>s.gang).find(g=>g.rpg&&!g.dead&&g.p.root.visible);
        if(launcher&&column()[1]){
          const at=launcher.p.root.position;
          ctx.incoming?.(column()[1].localToWorld(from.set(-.7,2,-1.4)),to.set(at.x,at.y+1.25,at.z));
          hitRaidBody(launcher.p,to.x-from.x,to.z-from.z,35);
        }
        cannon=.8;
      }
    }
    hud.hidden=false;
    if(failed&&options)return;
    tankMeter.value=armour();
    const holding=options&&m>=roadblock-26&&api.advanceLimit<path.gate;
    setUiText(homes, holding?"Clear the launcher to reach the gate":(options?"":"Residents hit "+hurt+" / "+t.residents)+(launchers?"  ·  "+launchers+" launcher"+(launchers>1?"s":"")+" up":""));
    hud.dataset.state=launchers?"rockets":armour()<=30?"low":"";
  }
  /** A round from the door gun landed at `at`. */
  function impact(at:Point3&{bystanders:number}){
    resident(at.bystanders,at);
    fronts?.impact(at);
    for(const s of sites)for(const c of s.cars){
      if(c.blown||Math.hypot(c.at.x-at.x,c.at.z-at.z)>2.7||Math.abs(at.y-c.at.y-.8)>2.6)continue;
      if(--c.health<=0)blow(c,true);
      else if(c.health===7)fx.burn({x:c.at.x,y:c.at.y+.9,z:c.at.z},6,.5); // it catches before it goes
    }
  }
  const api={update,impact,armBody,
    speed:(m:number)=>m<t.firstContact-40?12:m<t.foot?t.streetSpeed:t.morroSpeed,
    wrecked:(i:number)=>wrecked.has(i),
    /** Set a moment after the run is lost, once the player has seen why. */
    get lost(){return failed&&since>2.6?failed:undefined;},
    get failing(){return !!failed;},
    get advanceLimit(){
      const hold=sites.find(s=>s.roadblock);
      return hold&&(!hold.built||hold.gang.some(g=>g.p.health>0))?roadblock-26:path.gate;
    },
    get live(){return live;},
    get rocketDamage(){return t.rocket;},
    get firingRifles(){return Math.min(rifles,clock<raidPacing.opening?t.openingRifles:t.rifles);},
    get kills(){return kills;},
    get fronts(){return fronts?.stats();},
    get sites(){return sites;},
    dispose(keepBodies=false){
      if(fronts&&ctx.raidScenery===fronts.trace){delete ctx.raidScenery;delete ctx.raidOpening;}
      if(convoyFalls.get(ctx.scene)===bystanderSite)convoyFalls.delete(ctx.scene);
      fronts?.dispose();
      for(const s of sites)clear(s,keepBodies);
      if(!keepBodies)clearRaidBodies(ctx.scene,bodyScope);
      for(const r of rockets){r.mesh.removeFromParent();r.model.dispose();}
      for(const b of breaches){b.root.removeFromParent();b.dispose();}
      if(hulk){hulk.root.removeFromParent();hulk.dispose();}
      rockets.length=breaches.length=0;opening?.dispose();hud.remove();fx.dispose();
    }};
  if(import.meta.env.DEV)Object.assign(globalThis,{__raidRun:options?Object.assign(api,{testRocket:()=>struck(0,target(0,new T.Vector3())),testClearRoadblock:()=>{for(const site of sites)if(site.roadblock)for(const g of site.gang)g.p.health=0;}}):api}); // read by scripts/check-raid-run.mjs
  return api;
}
