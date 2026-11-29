// Where the cash goes: a gun shop and a strip club in Lapa and a paint booth in Copacabana. All three are fictional
// places dressed in code where they stand, each with a lit sign, a glowing ring to stand in and a dot on the radar.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";
import {CastPerson} from "./cast-person";
import {reais,wallet} from "./money";
import type {WeaponId} from "../gyms/combat/weapons";

type Spot={x:number;z:number};
type Placed=ReturnType<VenueKit["finish"]>;
/** What the gun shop sells, under its own names. Ammunition is two magazines for about an eighth of the price. */
export const stock:{id:WeaponId;name:string;price:number}[]=[
  {id:"knife",name:"Faca de Cozinha",price:120},{id:"sidearm",name:"Pistola .40 Sentinela",price:400},
  {id:"compact",name:"Sub Mosquito",price:1200},{id:"pump",name:"Escopeta Trovão",price:1800},
  {id:"carbine",name:"Fuzil Patrulha",price:3500},{id:"marksman",name:"Rifle Longo",price:5000},
  {id:"launcher",name:"Lança-Rojão",price:12000},
];
const ammoPrice=(price:number)=>Math.round(price*.012)*10;
// Placed against __carBlocked in the browser: the gun shop stands on the Joaquim Silva plaza facing the street, the
// club's front is the plaza end of the next block up, and the paint booth straddles one-way Xavier da Silveira.
// Each venue's local +z is the way its front faces.
const sites={gun:{x:21.3,z:19.4,yaw:-1.07},club:{x:48.9,z:48.2,yaw:-2.64},paint:{x:-1024,z:6865.5,yaw:-1.81}};
const tint={gun:0xff9a3a,club:0xff4fa8,paint:0x4aa8ff};

function glow(color:number,opacity=1){
  return new T.MeshBasicMaterial({color,toneMapped:false,...opacity<1?{transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}:{}});
}
/** A lit sign: text on a board, or a neon line with a glow round it. */
function sign(k:VenueKit,text:string,x:number,y:number,z:number,w:number,h:number,ink:string,back?:string,ry=0){
  const canvas=document.createElement("canvas");canvas.width=640;canvas.height=Math.round(640*h/w);
  const c=canvas.getContext("2d")!;
  if(back){c.fillStyle=back;c.fillRect(0,0,canvas.width,canvas.height);}
  c.font=`800 ${Math.round(canvas.height*.5)}px Inter,Arial,sans-serif`;c.textAlign="center";c.textBaseline="middle";c.fillStyle=ink;
  if(!back){c.shadowColor=ink;c.shadowBlur=canvas.height*.2;c.fillText(text,canvas.width/2,canvas.height*.54,canvas.width*.92);c.fillStyle="#fff2f8";c.shadowBlur=canvas.height*.05;}
  c.fillText(text,canvas.width/2,canvas.height*.54,canvas.width*.92);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  k.custom(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,transparent:!back}),x,y,z).rotation.y=ry;
}
function ring(k:VenueKit,color:number,x:number,z:number,r:number){
  const mesh=k.custom(new T.RingGeometry(r*.78,r,40).rotateX(-Math.PI/2),glow(color,.55),x,.12,z);
  mesh.receiveShadow=false;mesh.renderOrder=2;return mesh;
}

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

/** Lua Vermelha: a neon front on the block's end wall, a rope and a door, and an open stage on the plaza. */
function club(k:VenueKit){
  k.box(0x17121a,-1,3,-.1,21.6,6,.4,"paint");
  k.box(0x2a0d18,6.5,1.35,.14,2,2.7,.08,"glass");k.box(0xb8865a,6.5,2.8,.16,2.3,.14,.12,"metal");
  k.part("box","paint",0x3a0f1e,6.5,3.1,1.1,3.2,.1,2.2,.12);
  k.box(0x8e1630,6.5,.02,2,1.6,.03,4,"paint");
  sign(k,"LUA VERMELHA",4.6,4.6,.16,8.2,1.4,"#ff3a7c");
  k.custom(new T.TorusGeometry(.7,.09,8,32,Math.PI*1.3),glow(0xff2a5c),-4.4,4.6,.2).rotation.z=-.6;
  k.custom(new T.BoxGeometry(21.4,.08,.08),glow(tint.club),-1,5.9,.12);
  k.custom(new T.BoxGeometry(21.4,.08,.08),glow(0x7a3cff),-1,.25,.12);
  // The rope line to the door, the bouncer's end.
  for(const x of [4.6,8.4])k.part("column","metal",0xc8a14a,x,.5,3.2,.12,1,.12);
  k.beam(0xa3122e,[4.6,.88,3.2],[8.4,.88,3.2],.04,"paint");
  // The stage: a low platform along the wall, three poles and a light rig over it.
  k.box(0x1c1a20,-6,.36,3.6,11,.72,6.4,"paint");k.block(-6,3.6,11,6.4);
  k.custom(new T.BoxGeometry(11,.06,.06),glow(tint.club),-6,.7,6.82);
  for(const x of [-9.5,-6,-2.5]){k.part("column","metal",0xe8e8ee,x,2.65,3.2,.09,3.9,.09);k.part("column","metal",0x2a2a2e,x,.78,3.2,.7,.08,.7);}
  for(const x of [-11.3,-.7]){k.part("column","metal",0x2a2a2e,x,2.6,6.6,.18,5.2,.18);k.block(x,6.6,.25,.25);}
  k.box(0x2a2a2e,-6,5.15,6.6,11,.18,.18,"metal");k.box(0x2a2a2e,-6,5.15,3.4,11,.18,.18,"metal");
  for(let i=0;i<6;i++)k.custom(new T.BoxGeometry(.3,.22,.3),glow([0xff4fa8,0x7a3cff,0xffd36a][i%3]),-10.5+i*1.8,4.95,6.6);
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
  /** A campaign scene is running: the venues are taken down and stand in no one's way. */
  quiet():boolean;
  ground(x:number,z:number):number;
  gun():{owns(id:WeaponId):boolean;grant(id:WeaponId):void;buyAmmo(id:WeaponId,mags:number):void}|undefined;
  heat():{stars:number;searching:boolean;wipe():void}|undefined;
  toast(text:string,kind?:"cash"):void;
  caption(text:string):void;
  /** The car the player sits in takes this paint. */
  repaint(color:number):void;
  spray(at:Spot):void;
  /** Gerente Duda's line when asked for work, which starts a delivery when he has one. */
  job():string;
}
type Player={mode:"foot"|"drive";x:number;z:number;heading:number;speedKmh:number};

export function createVenues(hooks:VenueHooks){
  const group=new T.Group();group.name="Money venues";
  // The stage light hangs from the venues' own group, which is always shown, so the scene keeps the same lights
  // (and the same shaders) wherever the player goes; it is only turned up near the club.
  const stageLight=new T.PointLight(0xff7ac0,0,18,1.4);group.add(stageLight);
  const made={gun:new VenueKit(),club:new VenueKit(),paint:new VenueKit()};
  const rings={gun:ring(made.gun,tint.gun,0,3.3,1.3),stage:ring(made.club,tint.club,-6,8.6,1.3),duda:ring(made.club,tint.club,3.4,2.6,1),
    paint:ring(made.paint,tint.paint,0,0,3.2)};
  gunShop(made.gun);club(made.club);paintBooth(made.paint);
  const venues={} as Record<keyof typeof sites,Placed&{site:typeof sites.gun;placed:boolean}>;
  for(const id of ["gun","club","paint"] as const){
    const v=made[id];v.group.name={gun:"Armaria Tiro Certo",club:"Lua Vermelha",paint:"Pintura Rápida Copa"}[id];
    venues[id]={...v.finish({...sites[id],y:0}),site:sites[id],placed:false};
    venues[id].group.visible=false;group.add(venues[id].group);
  }
  /** A point in a venue's own frame, in the world. */
  const at=(id:keyof typeof sites,x:number,z:number)=>{const s=sites[id],c=Math.cos(s.yaw),n=Math.sin(s.yaw);return {x:s.x+c*x+n*z,z:s.z-n*x+c*z};};
  const spots={gun:at("gun",0,3.3),stage:at("club",-6,8.6),duda:at("club",3.4,2.6),paint:at("paint",0,0)};

  // The club's people, there while the player is near: four dancers on the stage, the bouncer and Gerente Duda.
  let crowd:{dancers:CastPerson[];duda:CastPerson;bouncer:CastPerson}|undefined;
  const turned=new Map<CastPerson,{left:number;yaw:number}>();
  function gather(){
    const parent=venues.club.group,stand=(p:CastPerson,x:number,y:number,z:number,yaw=0)=>{p.root.position.set(x,y,z);p.root.rotation.y=yaw;return p;};
    const dancers=["stripper-neon","stripper-velvet","stripper-gold","stripper-carnaval"].map((id,i)=>{
      const p=stand(new CastPerson(id,"dancer",parent,i*3+1),[-9.1,-5.6,-2.1,-4.1][i],.72,[3.6,3.6,3.6,5.6][i],i===3?0:.2-i*.2);
      p.pose="dance";return p;
    });
    crowd={dancers,duda:stand(new CastPerson("city-boteco","staff",parent,5),3.4,0,1.6,.3),bouncer:stand(new CastPerson("city-busdriver","staff",parent,0),8.9,0,2.4,-.2)};
  }
  function scatter(){if(!crowd)return;for(const p of [...crowd.dancers,crowd.duda,crowd.bouncer])p.dispose();crowd=undefined;turned.clear();}

  // The shop's counter: a panel over the game, like the phone, that the mouse can use.
  const panel=document.getElementById("shop")!;
  let shopOpen=false,focus=0;
  const rows=()=>stock.map(s=>{
    const owned=!!hooks.gun()?.owns(s.id),blade=s.id==="knife";
    const price=owned?blade?0:ammoPrice(s.price):s.price;
    return {...s,owned,price,note:owned?blade?"Já é sua":"Munição · 2 pentes":"",can:!(owned&&blade)&&wallet.cash>=price};
  });
  function draw(){
    const list=rows();
    panel.innerHTML=`<b>ARMARIA TIRO CERTO</b><span>${reais(wallet.cash)} na mão</span><div>${list.map((r,i)=>
      `<button data-i="${i}" class="${i===focus?"focus":""}"${r.can?"":" disabled"}><b>${r.name}</b><small>${r.note}</small><em>${r.owned&&r.id==="knife"?"—":reais(r.price)}</em></button>`).join("")}</div><small>↑↓ · Enter compra · Esc ou F fecha</small>`;
  }
  function buy(i:number){
    const r=rows()[i],gun=hooks.gun();
    if(!r||!gun||!r.can||!wallet.spend(r.price))return false;
    if(r.owned)gun.buyAmmo(r.id,2);else gun.grant(r.id);
    hooks.toast(r.owned?`Munição · ${r.name}`:`Comprou · ${r.name}`);draw();return true;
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
    const near=(p:Spot,r:number)=>Math.hypot(p.x-s.x,p.z-s.z)<r;
    if(s.mode==="drive"){
      if(!near(spots.paint,3.4)||s.speedKmh>12)return;
      const stars=hooks.heat()?.stars??0,cost=150+250*stars;
      return {label:`F  ·  Pintar ${reais(cost)}`,use(){
        const heat=hooks.heat();
        if(heat&&heat.stars>0&&!heat.searching){hooks.toast("Estão te vendo · some da vista primeiro");return;}
        if(!wallet.spend(cost)){hooks.toast(`Sem grana · a pintura custa ${reais(cost)}`);return;}
        const color=paints.filter(c=>c!==lastPaint)[Math.floor(Math.random()*(paints.length-1))];lastPaint=color;
        hooks.repaint(color);heat?.wipe();spray(s,color);
        hooks.toast(stars?"Carro pintado · a polícia perdeu você":"Carro pintado");
      }};
    }
    if(near(spots.gun,1.6))return {label:"F  ·  Armaria",use:()=>openShop(true)};
    if(crowd&&crowd.duda.health>0&&near(spots.duda,1.4))return {label:"F  ·  Pedir trampo",use(){
      const line=hooks.job();hooks.caption("Gerente Duda: "+line);setTimeout(()=>hooks.caption(""),4000);
    }};
    if(crowd&&near(spots.stage,2))return {label:"F  ·  Gorjeta R$ 20",use(){
      if(!wallet.spend(20)){hooks.toast("Sem grana pra gorjeta");return;}
      const far=(p:CastPerson)=>Math.hypot(p.position.x-s.x,p.position.z-s.z),d=crowd?.dancers.filter(p=>p.health>0).sort((a,b)=>far(a)-far(b))[0];
      if(d)turned.set(d,{left:5,yaw:turned.get(d)?.yaw??d.root.rotation.y});
      hooks.toast("Gorjeta · ela manda um beijo");
    }};
  }

  let time=0;
  return {
    group,spots,stock,
    get busy(){return shopOpen;},
    /** Radar dots: orange for the gun shop, pink for the club, blue for the paint booth. */
    dots:[{...spots.gun,color:"#ff9a3a",size:4.5},{...at("club",-1,3),color:"#ff4fa8",size:4.5},{...spots.paint,color:"#4aa8ff",size:4.5}],
    /** The prompt for the hint line, or nothing. */
    prompt:(s:Player)=>shopOpen?undefined:action(s)?.label,
    /** F: true when a venue took it. */
    use(s:Player){const a=action(s);a?.use();return !!a;},
    /** The club's soundsystem, while the player is within earshot. */
    party:()=>crowd?at("club",-6,3):undefined,
    close(){openShop(false);},
    /** For checks: buy stock row `i` as the panel would. */
    buy,
    update(dt:number,s:Player){
      time+=dt;
      if(hooks.quiet()){
        for(const v of Object.values(venues))v.group.visible=false;
        stageLight.intensity=0;scatter();openShop(false);return;
      }
      for(const id of ["gun","club","paint"] as const){
        const v=venues[id],d=Math.hypot(s.x-v.site.x,s.z-v.site.z),show=d<320;
        // Stood on the ground once that ground has streamed in around the player.
        if(show&&(!v.group.visible||!v.placed)){v.group.position.y=hooks.ground(v.site.x,v.site.z);v.placed=d<160;}
        v.group.visible=show;
      }
      const near=Math.hypot(s.x-sites.club.x,s.z-sites.club.z);
      venues.club.group.localToWorld(stageLight.position.set(-6,4.6,5.5));stageLight.intensity=near<160?32:0;
      if(!crowd&&near<120)gather();else if(crowd&&near>160)scatter();
      if(shopOpen&&(Math.hypot(s.x-spots.gun.x,s.z-spots.gun.z)>3||s.mode!=="foot"))openShop(false);
      const pulse=1+.08*Math.sin(time*3.2);
      for(const r of Object.values(rings))r.scale.set(pulse,1,pulse);
      // A tipped dancer turns to the player for a few seconds, then back to the room.
      for(const [p,turn] of turned){
        const local=venues.club.group.worldToLocal(new T.Vector3(s.x,0,s.z));
        p.root.rotation.y+=((turn.left-=dt)>0?Math.atan2(local.x-p.root.position.x,local.z-p.root.position.z)-p.root.rotation.y:turn.yaw-p.root.rotation.y)*Math.min(1,dt*4);
        if(turn.left<-1)turned.delete(p);
      }
      for(let i=puffs.length;i--;){
        const f=puffs[i];f.t+=dt;
        f.mesh.position.x+=f.vx*dt;f.mesh.position.z+=f.vz*dt;f.mesh.position.y+=.25*dt;f.mesh.scale.setScalar(1+f.t*2.2);
        (f.mesh.material as T.MeshBasicMaterial).opacity=.55*Math.max(0,1-f.t/1.6);
        if(f.t>1.6){f.mesh.removeFromParent();(f.mesh.material as T.Material).dispose();puffs.splice(i,1);}
      }
    },
    blocks:(x:number,z:number,r:number)=>!hooks.quiet()&&Object.values(venues).some(v=>Math.hypot(x-v.site.x,z-v.site.z)<20&&v.blocks(x,z,r)),
    dispose(){scatter();for(const v of Object.values(venues))v.dispose();group.removeFromParent();},
  };
}
