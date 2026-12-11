// What G4 leaves on the cast for the rest of the gang route (docs/GANG-ROUTE.md §6 G4): a gauze pad and band on Léo's
// left shoulder if he took the bullet (flags.gangShoulder), a dark sling on Neblina's left arm if Fabinho hit him
// (flags.gangSling). Both are worn by the figure in the scenes and on the hill, never by the first-person view.
// ponytail: the sling is a strap and a cradle on the arm as the clip poses it; the arm is not bent into it.
import * as T from "three/webgpu";
import type {CastPerson} from "../client/cast-person";

/** Which wounds the route has given, synced from the campaign's flags by the gang route each frame (gang.ts), so a
 *  story stage built without the save still dresses Léo and Neblina. */
export const wounds={shoulder:false,sling:false};
const gauze=new T.MeshStandardMaterial({color:0xece6d6,roughness:1});
const polish=new T.MeshStandardMaterial({color:0x09090a,roughness:.16,metalness:.15});
const cloth=new T.MeshStandardMaterial({color:0x2b3d52,roughness:.92});
const band=new T.CylinderGeometry(1,1,1,14,1,true),strap=new T.BoxGeometry(1,1,1);
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),mid=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion();
type Actor=NonNullable<CastPerson["actor"]>;

/** Lays `mesh` (unit height along y) from `from` to `to` in world space, `r` wide, under the actor's root. */
function span(root:T.Object3D,mesh:T.Mesh,from:T.Vector3,to:T.Vector3,r:number,deep=r){
  mid.copy(from).add(to).multiplyScalar(.5);
  const len=from.distanceTo(to);
  q.setFromUnitVectors(up,dir.copy(to).sub(from).normalize());
  root.worldToLocal(mesh.position.copy(mid));
  root.getWorldQuaternion(mesh.quaternion).invert().multiply(q);
  mesh.scale.set(r,len,deep);
}

/** Dresses a figure in its G4 wound, after its own `perform` each frame. `wound` says whether it is still worn. */
export function dressWound(p:CastPerson,kind:"shoulder"|"sling",wound:()=>boolean=()=>true){
  const before=p.perform;
  let on:Actor|undefined,parts:T.Mesh[]=[];
  p.perform=(actor,dt)=>{
    before?.(actor,dt);
    if(on!==actor){
      on=actor;
      parts=kind==="shoulder"?[new T.Mesh(band,gauze),new T.Mesh(strap,gauze)]:[new T.Mesh(band,cloth),new T.Mesh(strap,cloth),new T.Mesh(band,cloth)];
      for(const m of parts){m.castShadow=false;actor.root.add(m);}
    }
    const show=wound();
    for(const m of parts)m.visible=show;
    const shoulder=actor.bone("leftUpperArm"),elbow=actor.bone("leftLowerArm"),hand=actor.bone("leftHand"),neck=actor.bone("neck");
    if(!show||!shoulder||!elbow||!hand)return;
    shoulder.getWorldPosition(a);elbow.getWorldPosition(b);hand.getWorldPosition(c);
    const root=actor.root;
    if(kind==="shoulder"){
      // A band round the top of the arm and a pad over the shoulder, a little proud of the shirt.
      const top=a.clone().lerp(b,.12),low=a.clone().lerp(b,.42);
      span(root,parts[0],top,low,.068);
      const pad=a.clone().lerp(b,.05);pad.y+=.035;
      span(root,parts[1],pad.clone().addScaledVector(up,-.05),pad.addScaledVector(up,.05),.1,.12);
    }else{
      // The cradle under the forearm, the strap from it up round the back of the neck.
      const wrist=b.clone().lerp(c,.7),fore=b.clone().lerp(c,.1),cuff=[b.clone().lerp(c,.45),b.clone().lerp(c,.55)];
      span(root,parts[0],fore,wrist,.075);
      if(neck){neck.getWorldPosition(mid);const n=mid.clone();span(root,parts[1],wrist,n,.035,.012);span(root,parts[2],cuff[0],cuff[1],.085);}
    }
  };
}

/** Fabinho's tell (G4): polished black lace-up boots on a hill of slides, a shell over each foot and ankle. */
export function polishedBoots(p:CastPerson){
  const before=p.perform;
  let on:Actor|undefined,parts:T.Mesh[]=[];
  p.perform=(actor,dt)=>{
    before?.(actor,dt);
    if(on!==actor){on=actor;parts=[0,1,2,3].map(()=>new T.Mesh(strap,polish));for(const m of parts)actor.root.add(m);}
    (["left","right"] as const).forEach((side,i)=>{
      const shin=actor.bone(side+"LowerLeg"),foot=actor.bone(side+"Foot"),toes=actor.bone(side+"Toes");
      if(!shin||!foot)return;
      shin.getWorldPosition(a);foot.getWorldPosition(b);
      if(toes)toes.getWorldPosition(c);else c.copy(b).add(dir.set(0,0,.14).applyQuaternion(foot.getWorldQuaternion(q)));
      const tip=c.clone().addScaledVector(c.clone().sub(b).normalize(),.05);tip.y=Math.min(tip.y,b.y);
      span(actor.root,parts[i*2],a.clone().lerp(b,.72),b.clone().addScaledVector(up,-.04),.11,.12);
      span(actor.root,parts[i*2+1],b.clone().addScaledVector(up,-.055),tip.addScaledVector(up,-.03),.1,.075);
    });
  };
}
