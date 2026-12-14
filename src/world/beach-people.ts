import * as T from "three/webgpu";
import {CastPerson,civilianId} from "../client/cast-person";
import {swimRate,swimwearId} from "../client/swimming";
import {region} from "./regional";

// The beach round the player: women lying and sitting on towels on the sand, and swimmers off the shore. A 9 m grid
// decides from a hash what, if anything, is in each cell, so the same people are there each time it is passed.
const cell=9,reach=140;
const towelColors=[0xe94f37,0xf6c344,0x2fa3c9,0xffffff,0x8bc34a,0xe86fa9,0x3f51b5];
type Kind="lie"|"sit"|"swim"|"tread";
type Spot={kind:Kind;person:CastPerson;towel?:T.Object3D;x:number;z:number;yaw:number;heading:number;
  originX:number;originZ:number;direction:number;time:number;pace:number};

function hash(i:number,j:number){let h=Math.imul(i,73856093)^Math.imul(j,19349663);h=Math.imul(h^h>>>13,1274126177);return (h^h>>>16)>>>0;}
/** Waterfront cast uses the same seeded outfit selection on sand and in the surf. */
export function beachPersonSkin(h:number,kind:Kind){
  const pick=(h>>>8)%10;
  if(kind==="swim"||kind==="tread"||pick<5)return swimwearId(h,pick>=3&&pick<8);
  return civilianId(h,"beach");
}

export function createBeachPeople(){
  const group=new T.Group(),live=new Map<string,Spot>(),empty=new Set<string>();
  const towel=new T.BoxGeometry(.95,.02,1.9),towels=towelColors.map(color=>new T.MeshStandardMaterial({color,roughness:.95}));
  group.name="Beach people";
  // A folding beach chair for the seated clips, which sit at chair height. Built facing +Z with the seat under the hips.
  const frame=new T.MeshStandardMaterial({color:0xc9ccd0,metalness:.8,roughness:.35});
  const parts:[T.BufferGeometry,number,number,number,number,boolean][]=[
    [new T.BoxGeometry(.52,.035,.44),0,.36,.02,0,true],[new T.BoxGeometry(.52,.6,.035),0,.64,-.25,-.3,true],
    ...[-1,1].flatMap(sx=>[-1,1].map(sz=>[new T.BoxGeometry(.03,.37,.03),sx*.25,.18,sz*.2,0,false] as [T.BufferGeometry,number,number,number,number,boolean])),
  ];
  function chair(fabric:T.Material){
    const g=new T.Group();
    for(const [geo,x,y,z,tilt,cloth] of parts){const m=new T.Mesh(geo,cloth?fabric:frame);m.position.set(x,y,z);m.rotation.x=tilt;m.castShadow=true;g.add(m);}
    return g;
  }
  let wait=0;
  function decide(i:number,j:number,water:number):Spot|undefined{
    const h=hash(i,j),r=(n:number)=>(hash(h,n)%1000)/1000;
    const x=(i+.2+r(1)*.6)*cell,z=(j+.2+r(2)*.6)*cell,ground=region.terrainHeight(x,z),yaw=r(3)*Math.PI*2;
    let kind:Kind|undefined;
    if(region.sandAt(x,z)>.6 && ground>water+.25 && r(4)<.25)kind=r(5)<.7?"lie":"sit";
    else if(ground<water-.8 && ground>water-3 && r(4)<.3)kind=r(5)<.6?"swim":"tread";
    if(!kind)return;
    const person=new CastPerson(beachPersonSkin(h,kind),kind==="lie"||kind==="sit"?"sunbather":"swimmer",group,h);
    person.pose=kind;
    const direction=r(6)<.5?1:-1;
    const spot:Spot={kind,person,x,z,yaw,heading:yaw+(direction<0?Math.PI:0),originX:x,originZ:z,
      direction,time:r(7)*3,pace:.54+.27*r(8)};
    if(kind==="lie"||kind==="sit"){
      spot.towel=kind==="sit"?chair(towels[h%towels.length]):new T.Mesh(towel,towels[h%towels.length]);spot.towel.receiveShadow=true;
      spot.towel.position.set(x,ground+.01,z);spot.towel.rotation.y=yaw;group.add(spot.towel);
    }
    place(spot,water,0);
    return spot;
  }
  function place(s:Spot,water:number,dt:number){
    const root=s.person.root;
    if(s.kind==="swim"){
      const target=s.yaw+(s.direction<0?Math.PI:0);
      const turn=Math.atan2(Math.sin(target-s.heading),Math.cos(target-s.heading));
      s.heading+=T.MathUtils.clamp(turn,-2.4*dt,2.4*dt);
      const speed=s.pace*Math.max(0,Math.cos(turn)),nx=s.x+Math.sin(target)*speed*dt,nz=s.z+Math.cos(target)*speed*dt;
      const depth=water-region.terrainHeight(nx,nz);
      if(speed>0&&(depth<.78||depth>3.4||Math.hypot(nx-s.originX,nz-s.originZ)>6))s.direction=-s.direction;
      else{s.x=nx;s.z=nz;}
      s.time+=dt*swimRate(speed);
      s.person.swimAt("swim",s.x,s.z,s.heading,water,s.time);
    } else if(s.kind==="tread"){
      s.time+=dt*(.87+(s.pace-.54)*.65);
      s.person.swimAt("tread",s.x,s.z,s.yaw,water,s.time);
    } else {
      root.position.set(s.x,region.terrainHeight(s.x,s.z)+.02,s.z);root.rotation.set(0,s.yaw,0);
    }
  }
  function drop(key:string){
    const s=live.get(key);if(!s)return;
    if(!s.person.adopted)s.person.dispose();
    s.towel?.removeFromParent();live.delete(key);
  }
  return {group,
    update(dt:number,x:number,z:number,water:number,heightAt:(x:number,z:number)=>number=()=>water,boat?:{x:number;z:number}){
      if((wait-=dt)<=0){
        wait=.5;
        const ci=Math.floor(x/cell),cj=Math.floor(z/cell),n=Math.ceil(reach/cell);
        for(const key of [...live.keys(),...empty]){
          const [i,j]=key.split(",").map(Number);
          if(Math.abs(i-ci)>n+1 || Math.abs(j-cj)>n+1){drop(key);empty.delete(key);}
        }
        for(let i=ci-n;i<=ci+n;i++)for(let j=cj-n;j<=cj+n;j++){
          const key=i+","+j;
          if(live.has(key)||empty.has(key)||((i-ci)**2+(j-cj)**2)*cell*cell>reach*reach)continue;
          const s=decide(i,j,water);
          if(s)live.set(key,s);else empty.add(key);
        }
      }
      for(const s of live.values())if(s.person.health>0 && !s.person.adopted){
        const wet=s.kind==="swim"||s.kind==="tread";
        place(s,wet?heightAt(s.x,s.z):water,dt);
        if(wet&&boat&&(s.x-boat.x)**2+(s.z-boat.z)**2<=7**2){
          // Keep the whole person clear of the 9.5 m hull and the outboards. Leave
          // their cell empty until it streams out, even when Léo leaves the helm.
          const key=Math.floor(s.originX/cell)+","+Math.floor(s.originZ/cell);
          drop(key);empty.add(key);
        }
      }
    },
    stats(){return [...live.values()].map(s=>({kind:s.kind,id:s.person.id,x:s.x,z:s.z,adopted:s.person.adopted,actor:!!s.person.actor}));},
    dispose(){for(const key of [...live.keys()])drop(key);towel.dispose();parts.forEach(p=>p[0].dispose());frame.dispose();towels.forEach(m=>m.dispose());group.removeFromParent();},
  };
}
