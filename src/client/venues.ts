import {localizeMarkup} from "./ui-text";
// Where the cash goes: a gun shop in Lapa, a paint booth in Copacabana and the indoor venues (interiors.ts), where
// Gerente Duda gives out jobs, the counter sells a meal, the club's dancers take tips and the lounge's bar pours a
// dose. All fictional places dressed in code where they stand, each with a lit sign, a glowing ring to stand in and a
// dot on the radar.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";
import {createInteriors,glow,ring,sign} from "./interiors";
import {reais,wallet} from "./money";
import type {WeaponId} from "../gyms/combat/weapons";

type Spot={x:number;z:number};
type Placed=ReturnType<VenueKit["finish"]>;
/** What the gun shop sells, under its own names. Ammunition is two magazines for about an eighth of the price. */
export const stock:{id:WeaponId;name:string;price:number}[]=[
  {id:"knife",name:"Kitchen Knife",price:120},{id:"sidearm",name:".40 Sentinel Pistol",price:400},
  {id:"compact",name:"Mosquito SMG",price:1200},{id:"pump",name:"Thunder Shotgun",price:1800},
  {id:"carbine",name:"Patrol Rifle",price:3500},{id:"marksman",name:"Long Rifle",price:5000},
  {id:"launcher",name:"Rocket Launcher",price:12000},
];
const ammoPrice=(price:number)=>Math.round(price*.012)*10;
/** What a respray that loses the police costs, by stars. Lying low at a counter is free. */
export const coverPrice=(stars:number)=>500+500*stars;
// Placed against __carBlocked in the browser: the gun shop stands on the Joaquim Silva plaza facing the street and
// the paint booth straddles one-way Xavier da Silveira. Each venue's local +z is the way its front faces.
export const sites={gun:{x:21.3,z:19.4,yaw:-1.07},paint:{x:-1024,z:6865.5,yaw:-1.81}};
export const tint={gun:0xff9a3a,paint:0x4aa8ff};

/** Armaria Tiro Certo: a kiosk shop with an awning, a lit board and a counter window. */
function gunShop(k:VenueKit){
  k.wall(0x2f3b33,0,1.6,0,6,3.2,4);k.box(0x1e2420,0,3.3,0,6.4,.2,4.4,"paint");
  k.box(0xc9b48a,0,.5,2.02,6,1,.06,"paint");
  k.box(0x161a1c,-1.6,1.3,2.04,1.3,2.5,.06,"glass");k.box(0x8a6a3a,-1.6,2.6,2.06,1.5,.12,.08,"metal");
  k.box(0xffe2b8,1.2,1.75,2.04,2.6,1.1,.06,"light");k.box(0x6b5a45,1.2,1.15,2.3,2.8,.08,.6,"metal");
  for(const x of [.4,1.2,2])k.box(0x2b2b2b,x,1.75,2.08,.5,.1,.04,"metal");
  k.part("box","paint",0xd2632a,0,2.95,2.75,6.4,.08,1.6,.32);
  for(let i=0;i<8;i++)k.part("box","paint",i%2?0xf1e6d0:0xd2632a,-2.8+i*.8,2.71,3.53,.8,.24,.04);
  sign(k,"ARMARIA TIRO CERTO",0,3.75,2.24,5.6,.8,"#2a1606","#ffb35c");
  sign(k,"armas · munição",0,3.75,-2.24,4,.6,"#2a1606","#ffb35c",Math.PI);
  k.custom(new T.BoxGeometry(5.8,.06,.06),glow(tint.gun),0,3.33,2.24);
}

/** Pintura Rápida Copa: a booth frame over the road with spray heads down both posts. */
function paintBooth(k:VenueKit){
  for(const z of [-2.6,2.6]){
    for(const x of [-4.1,4.1]){k.part("box","metal",0x2c3a4a,x,2.6,z,.36,5.2,.36);k.block(x,z,.4,.4);}
    k.box(0x2c3a4a,0,5.05,z,8.6,.5,.4,"metal");
  }
  for(const x of [-4.1,4.1]){
    k.box(0x2c3a4a,x,5.05,0,.36,.5,5.6,"metal");
    for(let i=0;i<4;i++)k.box(0xd9e4ee,x-Math.sign(x)*.22,1+i*1,0,.1,.14,.3,"metal");
    k.custom(new T.BoxGeometry(.05,4.4,.05),glow(tint.paint),x-Math.sign(x)*.2,2.6,2.4);
  }
  sign(k,"PINTURA RÁPIDA COPA",0,5.05,2.82,8,.6,"#ffffff","#1d5fa8");
  sign(k,"PINTURA RÁPIDA COPA",0,5.05,-2.82,8,.6,"#ffffff","#1d5fa8",Math.PI);
}

export interface VenueHooks {
  awayAtMuster():readonly string[];
  /** A campaign scene is running: the venues are taken down and stand in no one's way. */
  quiet():boolean;
  ground(x:number,z:number):number;
  gun():{owns(id:WeaponId):boolean;grant(id:WeaponId):void;buyAmmo(id:WeaponId,mags:number):void}|undefined;
  heat():{stars:number;searching:boolean;health:number;wipe():void;heal():void;hide():boolean}|undefined;
  toast(text:string,kind?:"cash"):void;
  caption(text:string,en?:string):number|void;
  /** The car the player sits in takes this paint. */
  repaint(color:number):void;
  spray(at:Spot):void;
  /** 0 by day, 1 at night. */
  night():number;
  /** Gerente Duda's line when asked for work, which starts a delivery when he has one. */
  job():[pt:string,en:string];
}
type Player={mode:"foot"|"drive";x:number;z:number;heading:number;speedKmh:number};

export function createVenues(hooks:VenueHooks){
  const group=new T.Group();group.name="Money venues";
  const rooms=createInteriors(hooks);group.add(rooms.group);
  const made={gun:new VenueKit(),paint:new VenueKit()};
  const rings={gun:ring(made.gun,tint.gun,0,3.3,1.3),paint:ring(made.paint,tint.paint,0,0,3.2)};
  gunShop(made.gun);paintBooth(made.paint);
  const venues={} as Record<keyof typeof sites,Placed&{site:typeof sites.gun;placed:boolean}>;
  for(const id of ["gun","paint"] as const){
    const v=made[id];v.group.name={gun:"Armaria Tiro Certo",paint:"Pintura Rápida Copa"}[id];
    venues[id]={...v.finish({...sites[id],y:0}),site:sites[id],placed:false};
    venues[id].group.visible=false;group.add(venues[id].group);
  }
  /** A point in a venue's own frame, in the world. */
  const at=(id:keyof typeof sites,x:number,z:number)=>{const s=sites[id],c=Math.cos(s.yaw),n=Math.sin(s.yaw);return {x:s.x+c*x+n*z,z:s.z-n*x+c*z};};
  const spots={gun:at("gun",0,3.3),paint:at("paint",0,0),duda:rooms.spots.duda,meal:rooms.spots.meal,stage:rooms.spots.stage,dose:rooms.spots.dose};

  // The shop's counter: a panel over the game, like the phone, that the mouse can use.
  const panel=document.getElementById("shop")!;
  let shopOpen=false,focus=0;
  const rows=()=>stock.map(s=>{
    const owned=!!hooks.gun()?.owns(s.id),blade=s.id==="knife";
    const price=owned?blade?0:ammoPrice(s.price):s.price;
    return {...s,owned,price,note:owned?blade?"Already yours":"Ammo · 2 magazines":"",can:!(owned&&blade)&&wallet.cash>=price};
  });
  function draw(){
    const list=rows();
    panel.innerHTML=`<b>ARMARIA TIRO CERTO</b><span>${reais(wallet.cash)} cash</span><div>${list.map((r,i)=>
      `<button data-i="${i}" class="${i===focus?"focus":""}"${r.can?"":" disabled"}><b>${r.name}</b><small>${r.note}</small><em>${r.owned&&r.id==="knife"?"—":reais(r.price)}</em></button>`).join("")}</div><small>↑↓ · Enter buys · Esc or F closes</small>`;
    localizeMarkup(panel);
  }
  function buy(i:number){
    const r=rows()[i],gun=hooks.gun();
    if(!r||!gun||!r.can||!wallet.spend(r.price))return false;
    if(r.owned)gun.buyAmmo(r.id,2);else gun.grant(r.id);
    hooks.toast(r.owned?`Ammo · ${r.name}`:`Bought · ${r.name}`);draw();return true;
  }
  function openShop(open:boolean){
    shopOpen=open;panel.hidden=!open;
    if(open){focus=0;draw();if(document.pointerLockElement)document.exitPointerLock();}
  }
  panel.hidden=true;
  panel.addEventListener("click",event=>{const b=(event.target as HTMLElement).closest<HTMLElement>("[data-i]");if(b)buy(Number(b.dataset.i));});
  // Taken ahead of the game's own keys, as the phone's are: Esc would otherwise open the map.
  window.addEventListener("keydown",event=>{
    if(!shopOpen||event.altKey||event.metaKey||event.ctrlKey)return;
    if(!["ArrowUp","ArrowDown","Enter","Escape","KeyF"].includes(event.code))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(event.code==="Escape"||event.code==="KeyF")openShop(false);
    else if(event.code==="Enter")buy(focus);
    else {focus=(focus+(event.code==="ArrowUp"?-1:1)+stock.length)%stock.length;draw();}
  },{capture:true});

  // The booth's spray: a cloud of the new colour round the car that swells and fades.
  const puffs:{mesh:T.Mesh;t:number;vx:number;vz:number}[]=[],puffShape=new T.SphereGeometry(.5,10,8);
  function spray(where:Spot,color:number){
    const y=hooks.ground(where.x,where.z);
    for(let i=0;i<16;i++){
      const a=i/16*Math.PI*2,mesh=new T.Mesh(puffShape,new T.MeshBasicMaterial({color:i%3?color:0xf2f4f8,transparent:true,opacity:.55,depthWrite:false}));
      mesh.position.set(where.x+Math.cos(a)*2.2,y+.5+Math.random()*1.4,where.z+Math.sin(a)*2.2);
      group.add(mesh);puffs.push({mesh,t:0,vx:Math.cos(a)*.6,vz:Math.sin(a)*.6});
    }
    hooks.spray(where);
  }

  // Bright enough to show over a livery baked into one texture, which the paint tints.
  const paints=[0xe04848,0x3fa9f5,0xf2c230,0x46c46a,0xb070e0,0xff8a3a,0x2fc4b8,0xf2f2ee];
  let lastPaint=0xf2f2ee;
  type Use={label:string;use():void};
  /** What F does here, if anything. */
  function action(s:Player):Use|undefined{
    // A room switched off by a flag (src/content/flags.ts) leaves its counter spot undefined.
    const near=(p:Spot|undefined,r:number)=>!!p&&Math.hypot(p.x-s.x,p.z-s.z)<r;
    if(s.mode==="drive"){
      if(!near(spots.paint,3.4)||s.speedKmh>12)return;
      const stars=hooks.heat()?.stars??0,cost=coverPrice(stars);
      return {label:stars>3?"Too hot for a respray · lose a star first":`F  ·  Repaint ${reais(cost)}`,use(){
        const heat=hooks.heat();
        if(heat&&heat.stars>3){hooks.toast("Too hot for a respray · lose a star first");return;}
        if(heat&&heat.stars>0&&!heat.searching){hooks.toast("They can see you · get out of sight first");return;}
        if(!wallet.spend(cost)){hooks.toast(`Not enough cash · the paint job costs ${reais(cost)}`);return;}
        const color=paints.filter(c=>c!==lastPaint)[Math.floor(Math.random()*(paints.length-1))];lastPaint=color;
        hooks.repaint(color);heat?.wipe();spray(s,color);
        hooks.toast(stars?"Car repainted · the police lost you":"Car repainted");
      }};
    }
    if(near(spots.gun,1.6))return {label:"F  ·  Armaria",use:()=>openShop(true)};
    if((rooms.who("duda")?.health??0)>0&&near(spots.duda,1.4))return {label:"F  ·  Ask for work",use(){
      const [pt,en]=hooks.job(),said=hooks.caption("Gerente Duda: "+pt,en)||0;setTimeout(()=>hooks.caption(""),Math.max(4000,said+400));
    }};
    // Wanted at a bar counter: lie low in the back (free), out of sight and at two stars or fewer, which speeds the clock.
    // Hotter than that, the counter serves as usual.
    const wanted=hooks.heat()?.stars??0;
    if(wanted&&wanted<=2&&(near(spots.meal,1.3)||near(spots.dose,1.3)))return {label:"F  ·  Lie low",use(){
      if(hooks.heat()?.hide())hooks.toast("Lying low in the back · stay put out of sight");
      else hooks.toast(wanted>2?"Too hot to lie low · lose a star first":"They can see you · get out of sight first");
    }};
    // A prato feito at the counter: R$ 15, and health back to full.
    if(near(spots.meal,1.3))return {label:"F  ·  Plate lunch R$ 15",use(){
      const heat=hooks.heat();
      if(!heat||heat.health>=100){hooks.toast("You're already full");return;}
      if(!wallet.spend(15)){hooks.toast("Not enough cash · the plate costs R$ 15");return;}
      heat.heal();hooks.toast("Plate lunch · full health");
    }};
    // A dose of whisky at the club's bar: R$ 50, and health back to full.
    if(near(spots.dose,1.3))return {label:"F  ·  Shot of whisky R$ 50",use(){
      const heat=hooks.heat();
      if(!heat||heat.health>=100){hooks.toast("You've had enough");return;}
      if(!wallet.spend(50)){hooks.toast("Not enough cash · a shot costs R$ 50");return;}
      heat.heal();hooks.toast("Shot of whisky · full health");
    }};
    if(rooms.who("dancer")&&near(spots.stage,1.3))return {label:"F  ·  Tip R$ 20",use(){
      if(!wallet.spend(20)){hooks.toast("Not enough cash to tip");return;}
      rooms.tip(s);hooks.toast("Tip · she blows you a kiss");
    }};
  }

  let time=0;
  return {
    group,spots,stock,rooms,
    get busy(){return shopOpen;},
    /** Radar dots: orange for the gun shop, blue for the paint booth, each indoor venue its own. */
    dots:[{...spots.gun,color:"#ff9a3a",size:4.5},{...spots.paint,color:"#4aa8ff",size:4.5},...rooms.dots],
    /** The prompt for the hint line, or nothing. */
    prompt:(s:Player)=>shopOpen?undefined:action(s)?.label,
    /** F: true when a venue took it. */
    use(s:Player){const a=action(s);a?.use();return !!a;},
    /** The club's soundsystem, while the player is within earshot. */
    party:()=>hooks.quiet()?undefined:rooms.party(),
    close(){openShop(false);},
    /** For checks: buy stock row `i` as the panel would. */
    buy,
    update(dt:number,s:Player,view?:{x:number;z:number}){
      time+=dt;
      rooms.update(dt,s,hooks.quiet(),view);
      if(hooks.quiet()){
        for(const v of Object.values(venues))v.group.visible=false;
        openShop(false);return;
      }
      for(const id of ["gun","paint"] as const){
        const v=venues[id],d=Math.hypot(s.x-v.site.x,s.z-v.site.z),show=d<320;
        // Stood on the ground once that ground has streamed in around the player.
        if(show&&(!v.group.visible||!v.placed)){v.group.position.y=hooks.ground(v.site.x,v.site.z);v.placed=d<160;}
        v.group.visible=show;
      }
      if(shopOpen&&(Math.hypot(s.x-spots.gun.x,s.z-spots.gun.z)>3||s.mode!=="foot"))openShop(false);
      const pulse=1+.08*Math.sin(time*3.2);
      for(const r of Object.values(rings))r.scale.set(pulse,1,pulse);
      for(let i=puffs.length;i--;){
        const f=puffs[i];f.t+=dt;
        f.mesh.position.x+=f.vx*dt;f.mesh.position.z+=f.vz*dt;f.mesh.position.y+=.25*dt;f.mesh.scale.setScalar(1+f.t*2.2);
        (f.mesh.material as T.MeshBasicMaterial).opacity=.55*Math.max(0,1-f.t/1.6);
        if(f.t>1.6){f.mesh.removeFromParent();(f.mesh.material as T.Material).dispose();puffs.splice(i,1);}
      }
    },
    /** Walls and stands; `low` adds the indoor furniture, which stops people but not shots or sight. */
    blocks:(x:number,z:number,r:number,low=false)=>rooms.blocks(x,z,r,low)||!hooks.quiet()&&Object.values(venues).some(v=>Math.hypot(x-v.site.x,z-v.site.z)<20&&v.blocks(x,z,r)),
    dispose(){rooms.dispose();for(const v of Object.values(venues))v.dispose();group.removeFromParent();},
  };
}
