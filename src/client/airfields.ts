// Local airfields for free play and the campaign. The two bases, planes and airline are fictional.
// Each centre is also the plane's resting spot. All three aprons face north.
import * as T from "three/webgpu";
import {baseSecurity} from "./base-security";
import {airlineStand} from "../world/venue-airport";
import {VenueKit} from "../world/venue-kit";
import {aircraftModel} from "../world/sandbox-aircraft";
import {gameLocale} from "./locale";
import {flyAirframe} from "./sandbox-flight";

import {sites,planeName,boardingPoint,type Stand} from "../world/aircraft-stands";
import {runways,bay,brisa,fieldLevel,distanceToRunway,lineup,type Runway} from "../world/runways";
import {runwayScene} from "./runway-scene";
import {createPrivateAirstrip,privateRunway,privateStripHeight} from "./private-airstrip";
export {airfieldStops} from "../world/aircraft-stands";

type Point={x:number;z:number};
const ink=0x26323d,amber=0xfcb72e,silver=0xaeb8b5,cream=0xf2ede0;
const jetApron={x:5,z:-16,w:38,d:58};
const footprint=(liner:boolean)=>liner?airlineStand.apron:jetApron;

// A soft projected silhouette stays under the wheels with shadows disabled.
// The same texture follows the aircraft out of the stand and into the roll.
function contactShadow(k:VenueKit,liner:boolean){
  const sheet=document.createElement("canvas");sheet.width=sheet.height=256;
  const g=sheet.getContext("2d")!;
  g.translate(128,128);
  function oval(x:number,y:number,w:number,h:number,angle:number,alpha:number){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(w,h);
    const gradient=g.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,"rgba(12,12,21,"+alpha+")");
    gradient.addColorStop(.6,"rgba(12,12,21,"+(alpha*.66)+")");
    gradient.addColorStop(1,"rgba(12,12,21,0)");
    g.fillStyle=gradient;g.fillRect(-1,-1,2,2);g.restore();
  }
  oval(0,0,liner?19:26,121,0,.85);
  for(const side of [-1,1]){
    oval(42*side,9,liner?79:56,23,side*.37,.66);
    oval(18*side,66,36,14,side*.38,.53);
    oval((liner?18:23)*side,13,8,15,0,.84);
  }
  const map=new T.CanvasTexture(sheet);
  const span=liner?34:17;
  return k.custom(new T.PlaneGeometry(span,span).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.76}),0,.04,0);
}

function gateEquipment(k:VenueKit){
  // Portão 7. Low baggage train, covered carts, tow eyes and chocks along the apron.
  for(let i=0;i<5;i++){
    const x=12.8,z=-31+i*3.4;
    k.wall(ink,x,.4,z,1.75,.28,2.83,"metal");
    k.box(amber,x,.59,z,1.81,.14,2.83,"paint");
    k.box(ink,x,.36,z-1.65,.1,.13,.75,"metal");
    for(const side of [-1,1])for(const axle of [-.86,.86]){
      k.part("column","mineral",0x212225,x+side*.86,.3,z+axle,.59,.23,.59,0,0,Math.PI/2);
      k.part("column","metal",silver,x+side*.99,.3,z+axle,.32,.04,.32,0,0,Math.PI/2);
    }
    if(i===4){
      k.box(amber,x,.86,z,1.72,.52,2.7,"paint");
      k.box(0x2e5461,x,1.52,z+.17,1.56,.87,1.45,"glass");
      k.box(cream,x,2,z+.17,1.76,.15,1.7);
      k.box(amber,x,2.16,z,.23,.19,.23,"light");
    }else{
      k.box(i%2?0xc9ccbf:0x89a8ac,x,1.28,z,1.55,1.26,2.61);
      k.box(0x244862,x-.8,1.24,z,.06,.9,2.32,"paint");
      for(const end of [-1,1])k.box(silver,x-.82,1.27,z+end*1.15,.08,1.38,.08,"metal");
    }
  }
  for(const z of [-35,-14,10]){
    k.box(ink,-12,.05,z,.54,.1,.54);
    k.part("column","paint",0xef601c,-12,.33,z,.33,.48,.33);
    k.part("column","paint",cream,-12,.43,z,.34,.12,.34);
  }
  // Covered passenger walk on the public side. Leave the sightline to the stairs clear.
  k.box(0xb5afa2,-33,-.31,-9.34,26,.46,5.4);
  for(let i=0;i<6;i++)for(const side of [-1,1]){
    const x=-22-4.55*i,z=-9.34+side*2.45;
    k.wall(silver,x,1.58,z,.2,3.5,.2,"metal");
    k.box(amber,x,.45,z,.22,.45,.22,"paint");
    k.box(cream,x,3.34,-9.34,.2,.27,5.7);
    k.box(cream,x,3.15,-9.34,.17,.09,1.78,"light");
  }
  k.box(0x276577,-33.65,3.63,-9.34,25.25,.37,5.8,"metal");
  k.box(cream,-33.65,3.83,-9.34,25.4,.11,5.94);
  k.label("MARÉ     •     07    →",-21.05,2.72,-9.34,4.42,.76,"#004759","#fff1c5",true).rotation.y=-Math.PI/2;
}

function apron(site:Stand){
  const k=new VenueKit(),liner=site.kind==="azul",bay=site.kind==="coral";
  const {x,z,w,d}=footprint(liner);
  k.group.name=site.name+" · "+planeName(site);
  k.box(0x696663,x,-3.05,z,w,6,d);
  k.box(0x77787a,x,-.04,z,w,.08,d);
  k.floor(x,z,w,d,0);
  const line=(x:number,z:number,w:number,d:number,color=cream)=>k.box(color,x,.013,z,w,.02,d,"paint");
  // Scored expansion joints, centreline, edge reflectors and launch chevrons.
  for(let i=x-w/2+6;i<x+w/2;i+=6)line(i,z,.026,d,0x4a4a4b);
  for(let i=z-d/2+6;i<z+d/2;i+=6)line(x,i,w,.026,0x4a4a4b);
  for(const sign of [-1,1]){
    const edge=liner?17:9;
    line(edge*sign,z,.2,d,amber);
    for(let p=9;p>=z-d/2;p-=7){
      k.box(ink,edge*sign,.036,p,.34,.07,.38,"metal");
      k.box(cream,edge*sign,.085,p,.23,.047,.27,"light");
    }
    for(let j=0;j<4;j++)line((4.2+j*1.18)*sign,z-d/2+3,.64,4);
    for(let i=0;i<3;i++)k.part("box","paint",cream,1.45*sign,.018,-15-i*5,.46,.025,4,0,sign*.8);
  }
  for(let i=-11;i>=z-d/2+5;i-=6)line(0,i,.35,3,amber);

  if(liner){
    gateEquipment(k);
    // Freestanding passenger stairs end below the forward door. Board from the bottom.
    for(let i=0;i<11;i++){
      const x=-5.54+i*.355,y=.188*(i+1);
      k.box(silver,x,y,-9.34,.37,.13,1.62,"metal");
      k.box(amber,x-.18,y+.04,-9.34,.04,.07,1.62,"paint");
      if(i%2===0)for(const dz of [-.8,.8])k.box(cream,x,y+.4,-9.34+dz,.049,1.12,.049,"paint");
    }
    k.block(-3.74,-9.34,3.87,1.64);
    for(const dz of [-.8,.8]){
      k.beam(ink,[-5.72,.075,-9.34+dz],[-1.82,2.05,-9.34+dz],.08);
      k.beam(0xef7131,[-5.72,1.06,-9.34+dz],[-1.82,3.1,-9.34+dz],.06);
      k.box(ink,-2.25,.86,-9.34+dz,.13,1.72,.13,"metal");
    }
    for(const side of [-1,1]){
      const x=side*12;
      k.wall(ink,x,1,16,.13,2,.13,"metal");
      k.wall(ink,x+4,1,16,.13,2,.13,"metal");
      k.label("MARÉ   /   PORTÃO  7",x+2,2.05,16,5,.91,"#004759","#fdf6d4",true).rotation.y=Math.PI;
    }
  }else{
    // Low hangar front along the right side. A new bay can be seen beyond the wings.
    const main=bay?0x2f546b:0x4d6654,accent=bay?0xf07b39:0xcbd3ae;
    const roof=bay?0x81939f:0x968d78;
    k.wall(main,17,3,-5,12,6,21,"paint");
    // Deep sills, edge guards and a service entrance on the public end.
    for(const dz of [-14.2,4.18]){
      k.box(ink,10.965,1.45,dz,.1,2.93,1.85,"paint");
      k.box(main,10.9,1.4,dz,.06,2.77,1.68,"paint");
      k.box(0x2d4149,10.862,2.08,dz,.032,.64,1.29,"glass");
      k.box(cream,10.843,1.14,dz+.49,.066,.074,.43,"metal");
      k.box(accent,10.69,3.08,dz,.87,.12,2.1,"paint");
    }
    for(const dz of [-13.16,3.17]){
      k.wall(ink,10.04,.56,dz,.26,1.12,.26,"paint");
      for(let h=0;h<3;h++)k.box(amber,10.04,.43+.3*h,dz,.28,.15,.28,"paint");
    }
    k.box(ink,10.92,2.33,-5,.14,4.66,15,"paint");
    for(let j=0;j<23;j++)k.box(j%7===0?0x465258:0x596467,10.812,.16+j*.194,-5,.13,.165,14.6,"metal");
    for(let j=0;j<26;j++){
      const z=-15.19+j*.812;
      k.box(silver,11.23,5.036,z,.64,.61,.079,"metal");
      k.box(j%3===0?0x547778:0x355666,10.977,5.036,z+.371,.046,.543,.712,"glass");
    }
    for(const dz of [-10.25,-7.63,7.63,10.25]){
      k.box(roof,10.76,2.36,-5+dz,.47,4.72,.39,"metal");
      k.box(accent,10.76,.85,-5+dz,.49,.29,.4,"paint");
    }
    for(let j=0;j<6;j++){
      const z=-14.54+j*3.7;
      k.box(ink,10.64,5.58,z,.83,.17,1.26,"metal");
      k.box(cream,10.36,5.54,z,.31,.14,1.13,"light");
    }
    for(const side of [-1,1]){
      k.part("box","metal",roof,17+side*3.5,6.48,-5,7.12,.27,22,0,0,-.16*side);
      for(let i=0;i<18;i++)k.part("box","metal",silver,17+side*3.5,6.63,-15.57+i*1.24,7.13,.069,.055,0,0,-.16*side);
    }
    k.box(roof,17,6.31,-5,6.5,.86,21.8,"metal");
    k.box(cream,17,5.16,5.56,12,.45,.16,"paint");
    k.box(accent,17,4.79,5.56,12,.23,.16,"paint");
    k.label(bay?"DOPA  /  HANGAR 23":"HANGAR   06",17,3.33,5.57,8.44,1.66);
    k.label(bay?"BASE AÉREA   /   CORAL":"BASE AÉREA   /   BRISA",10.57,3.49,-5,8.94,1.19,bay?"#173851":"#1b3e32","#f9edce",true).rotation.y=-Math.PI/2;
    // One site has a glass observation room, the other has an orange windsock.
    if(bay){
      k.wall(0xc8c7b5,17,4.42,-24,5,8.84,5);
      k.box(ink,17,8.8,-24,7,.4,7,"metal");
      k.box(ink,14.45,1.44,-24,.19,2.88,1.85,"paint");
      k.box(silver,14.3,3.07,-24,1.28,.22,2.44,"metal");
      for(let i=0;i<4;i++){
        k.box(main,17,4+i*1.17,-24,5.08,.17,5.08,"paint");
        k.box(0x26373e,14.477,4.48+i*1.17,-24,.081,.46,2.37,"glass");
      }
      k.box(accent,17,8.34,-24,5.16,.48,5.16,"paint");
      k.box(0x376276,17,10.23,-24,6.1,2.66,6.1,"glass");
      for(let i=0;i<5;i++)for(const side of [-1,1]){
        k.box(silver,17+side*3.08,10.26,-27+i*1.5,.09,2.61,.09,"metal");
        k.box(silver,14+i*1.5,10.26,-24+side*3.08,.09,2.61,.09,"metal");
      }
      k.box(ink,17,11.69,-24,7.8,.46,7.8,"metal");
      k.box(accent,17,11.67,-24,7.91,.27,7.91,"paint");
      k.beam(silver,[17,11.7,-24],[17,15,-24],.07);
      k.box(cream,17,15,-24,.26,.3,.26,"light");
    }else{
      k.wall(silver,13,4.32,-22,.14,8.64,.14,"metal");
      for(let i=0;i<7;i++){
        const w=1.05-.072*i;
        k.part("column","paint",i%2?cream:0xeb5431,13+i*.58,8.62-i*.066,-22,w,.62,w,0,0,1.456);
      }
    }
  }
  // Dashed approach leads to the boarding ring in both daylight and rain.
  const gate=boardingPoint(site);
  for(let i=1;i<6;i++)line(gate.x-site.x-i*1.88,gate.z-site.z,.97,.18,0x7ae2cc);
  const marker=k.custom(new T.RingGeometry(.81,1.02,32),new T.MeshBasicMaterial({color:0x67ffe0,transparent:true,opacity:.85,toneMapped:false}),gate.x-site.x,.04,gate.z-site.z);
  marker.rotation.x=-Math.PI/2;
  const shadow=contactShadow(k,liner);
  return {...k.finish({...site,yaw:0}),marker,shadow};
}

function build(scene:T.Scene,site:Stand){
  const plane=aircraftModel(site.kind),base=apron(site);
  const park=()=>{
    plane.root.rotation.set(0,0,0);plane.gear.visible=true;plane.gear.scale.y=1;
    base.shadow.visible=base.marker.visible=true;
    base.group.add(plane.root,base.shadow);
    base.shadow.position.set(0,.04,0);base.shadow.rotation.y=0;
    (base.shadow.material as T.MeshBasicMaterial).opacity=.76;
    plane.root.position.setScalar(0);
  };
  park();scene.add(base.group);
  return {site,plane,base,park,dispose(){plane.dispose();base.dispose();}};
}

export function createAirfields(scene:T.Scene,ground:(x:number,z:number)=>number){
  type StandModel=ReturnType<typeof build>;
  const live=new Map<Stand,StandModel>();
  const security=baseSecurity(scene,ground);
  const decks=new Map<Runway,ReturnType<typeof runwayScene>>();
  let strip:ReturnType<typeof createPrivateAirstrip>|undefined;
  let active:StandModel|undefined,time=0;
  function ensure(site:Stand){
    let m=live.get(site);
    if(!m){m=build(scene,site);live.set(site,m);}
    return m;
  }
  function find(p:Point){
    for(const site of sites){
      const g=boardingPoint(site);
      if(Math.abs(g.x-p.x)<2.85&&Math.hypot(g.x-p.x,g.z-p.z)<2.85)return site;
    }
  }
  function blocks(x:number,z:number,r:number){
    if(security.blocks(x,z,r))return true;
    for(const [strip,deck] of decks)if(distanceToRunway(strip,x,z)<150+r&&deck.blocks(x,z,r))return true;
    if(strip?.group.visible&&strip.blocks(x,z,r))return true;
    for(const station of live.values()){
      const dx=x-station.site.x,dz=z-station.site.z;
      if(Math.abs(dx)>47+r||Math.abs(dz)>58+r)continue;
      if(station.base.blocks(x,z,r))return true;
      if(active===station)continue;
      const liner=station.site.kind==="azul";
      // Leave space for the dismount camera beside the jet's boarding ring.
      const halfWidth=liner?1.56:dz<0&&dz>-5?1.54:.88;
      if(Math.abs(dx)<halfWidth+r&&Math.abs(dz)<(liner?12.92:6.32)+r)return true;
      if(liner){
        if(Math.abs(Math.abs(dx)-4.74)<1+r&&Math.abs(dz+1.72)<1.86+r)return true;
        if(Math.abs(Math.abs(dx)-2.39)<.34+r&&Math.abs(dz-2.25)<.95+r)return true;
      }else if(Math.abs(dx)<5.41+r&&Math.abs(dz-.47*Math.abs(dx))<1.34+r)return true;
    }
    return false;
  }
  return {
    security,
    update(dt:number,p:Point){
      time+=dt;
      for(const r of runways){
        const d=distanceToRunway(r,p.x,p.z);
        let deck=decks.get(r);
        if(d<1850&&!deck){
          deck=runwayScene(r);decks.set(r,deck);scene.add(deck.group);
        }
        if(deck&&d>2350){deck.dispose();decks.delete(r);}
      }
      const nearStrip=Math.hypot(p.x-privateRunway.x,p.z-privateRunway.z)<2400;
      if(nearStrip&&!strip){
        strip=createPrivateAirstrip();
        scene.add(strip.group);
      }
      if(strip)strip.group.visible=nearStrip;
      for(const site of sites){
        const d=(site.x-p.x)**2+(site.z-p.z)**2;
        if(d<400**2){
          const {base}=ensure(site);
          base.group.visible=true;
          (base.marker.material as T.MeshBasicMaterial).opacity=.7+.23*Math.sin(time*4);
        }else{
          const field=live.get(site);
          if(!field)continue;
          field.base.group.visible=false;
          if(field!==active&&d>620**2){field.dispose();live.delete(site);}
        }
      }
    },
    heightAt(x:number,z:number){
      const runway=fieldLevel(x,z)??privateStripHeight(x,z);
      if(runway!==undefined)return runway;
      for(const s of sites){
        if(s.kind==="azul"&&x>=s.x-46&&x<s.x-20&&Math.abs(z-s.z+9.34)<=2.7)return s.y-.08;
        if(Math.abs(x-s.x)>25||Math.abs(z-s.z)>58)continue;
        const p=footprint(s.kind==="azul");
        if(Math.abs(x-s.x-p.x)<=p.w/2&&Math.abs(z-s.z-p.z)<=p.d/2)return s.y;
      }
    },
    blocks,
    prompt(p:Point){
      const st=find(p);if(!st)return;
      const pt=gameLocale()==="pt-BR",liner=st.kind==="azul";
      return "F  ·  "+(pt?liner?"Roubar o avião":"Roubar o jato":liner?"Steal airliner":"Steal jet")+" · "+planeName(st);
    },
    start(p:Point,camera:T.PerspectiveCamera,land:(x:number,z:number,yaw:number)=>boolean,leave:()=>void,contract?:()=>void){
      const site=find(p);if(!site||active)return;
      const m=active=ensure(site);
      m.base.marker.visible=m.base.shadow.visible=false;
      scene.attach(m.plane.root);
      const shadow=m.base.shadow;scene.add(shadow);
      const control=flyAirframe(camera,m.plane,site.kind==="azul",planeName(site),ground,land,leave,lineup(site.kind==="brisa"?brisa:bay),site.kind==="coral"?contract:undefined);
      return {
        fixedWing:true,
        get pursuing(){return site.kind!=="azul"&&!control.crashed;},
        get crashed(){return control.crashed;},
        update(dt:number){
          const p=control.update(dt);
          if(active!==m)return p;
          if(site.kind!=="azul"&&!control.crashed)security.pursue(dt,site.kind,p,control.groundHit);
          const y=ground(p.x,p.z),height=Math.max(0,p.y-y);
          shadow.visible=!control.crashed&&height<23&&y>0;
          if(shadow.visible){
            shadow.position.set(p.x,y+.043,p.z);shadow.rotation.y=m.plane.root.rotation.y;
            (shadow.material as T.MeshBasicMaterial).opacity=.76*(1-height/23);
          }
          return p;
        },
        dispose(){control.dispose();m.park();active=undefined;}
      };
    },
    dispose(){security.dispose();for(const deck of decks.values())deck.dispose();decks.clear();strip?.dispose();for(const m of live.values())m.dispose();live.clear();}
  };
}
