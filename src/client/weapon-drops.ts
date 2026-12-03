// Anyone armed who goes down drops a gun with its rounds. Walking over it takes the gun, or its rounds if Léo
// already carries one. Officers and Os Corujas carry carbines (cast-person.ts, coruja-crew.ts).
import * as T from "three/webgpu";
import { people, type CastPerson } from "./cast-person";
import { createWeaponArt } from "../gyms/combat/weapon-art";
import type { WeaponId } from "../gyms/combat/weapons";

const armed:Record<string,WeaponId>={officer:"carbine",coruja:"carbine"};
const LIFE=90, MAX=24;
type Drop={weapon:WeaponId;root:T.Object3D;ring:T.Mesh;age:number;spin:number};

export function createWeaponDrops(scene:T.Scene,take:(weapon:WeaponId)=>void){
  const seen=new WeakSet<CastPerson>(),drops:Drop[]=[];
  const glow=new T.MeshBasicMaterial({color:0xffc64a,transparent:true,opacity:.35,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const ringShape=new T.RingGeometry(.22,.5,28).rotateX(-Math.PI/2);
  const at=new T.Vector3();
  function remove(i:number){const d=drops[i];d.root.removeFromParent();d.ring.removeFromParent();drops.splice(i,1);}
  function drop(person:CastPerson,weapon:WeaponId){
    if(drops.length>=MAX)remove(0);
    person.root.getWorldPosition(at);
    const a=Math.random()*Math.PI*2,x=at.x+Math.cos(a)*.6,z=at.z+Math.sin(a)*.6;
    const root=new T.Group();root.add(createWeaponArt(weapon));root.position.set(x,at.y+.12,z);root.rotation.set(0,a,Math.PI/2);
    const ring=new T.Mesh(ringShape,glow);ring.position.set(x,at.y+.03,z);
    scene.add(root,ring);drops.push({weapon,root,ring,age:0,spin:Math.random()*6});
  }
  return {
    /** Each frame: new bodies drop their guns; Léo takes one within `reach` of `player` (0 for none). */
    update(dt:number,player:{x:number;y:number;z:number},reach:number){
      for(const p of people){
        const weapon=armed[p.kind];
        if(!weapon||seen.has(p))continue;
        if(p.health<=0||p.ped?.state==="down"){seen.add(p);if(p.root.visible)drop(p,weapon);}
      }
      for(let i=drops.length;i--;){
        const d=drops[i];d.age+=dt;
        (d.ring.material as T.MeshBasicMaterial).opacity=.25+.12*Math.sin(d.age*4+d.spin);
        if(reach&&Math.hypot(d.root.position.x-player.x,d.root.position.z-player.z)<reach&&Math.abs(d.root.position.y-player.y)<2.5){take(d.weapon);remove(i);continue;}
        if(d.age>LIFE)remove(i);
      }
    },
    get count(){return drops.length;},
    clear(){while(drops.length)remove(0);},
  };
}
