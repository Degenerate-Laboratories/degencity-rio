// What G4 leaves on the cast for the rest of the gang route (docs/GANG-ROUTE.md §6 G4): a gauze pad and band on Léo's
// left shoulder if he took the bullet (flags.gangShoulder), a dark sling on Neblina's left arm if Fabinho hit him
// (flags.gangSling). Both are worn by the figure in the scenes and on the hill, never by the first-person view.
// Also the bucket's body work: an arm put where a hand has to be (reach), a spine bowed for the clippers, and the
// skin edits that dress Fabinho (his sandals and his rag taken off the flanelinha skin, polished boots put on).
// ponytail: the sling is a strap and a cradle on the arm as the clip poses it; the arm is not bent into it.
import * as T from "three/webgpu";
import type {CastPerson} from "../client/cast-person";

/** Which wounds the route has given, synced from the campaign's flags by the gang route each frame (gang.ts), so a
 *  story stage built without the save still dresses Léo and Neblina. */
export const wounds={shoulder:false,sling:false};
const gauze=new T.MeshStandardMaterial({color:0xece6d6,roughness:1});
const polish=new T.MeshStandardMaterial({color:0x0b0b0d,roughness:.2,metalness:.2});
const lace=new T.MeshStandardMaterial({color:0x59504a,roughness:.85});
const sole=new T.MeshStandardMaterial({color:0x1c1a18,roughness:.85});
const cloth=new T.MeshStandardMaterial({color:0x2b3d52,roughness:.92});
const band=new T.CylinderGeometry(1,1,1,14,1,true),strap=new T.BoxGeometry(1,1,1);
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),mid=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion();
const start=new T.Vector3(),axis=new T.Vector3(),atElbow=new T.Vector3(),atHand=new T.Vector3(),bend=new T.Vector3(),joint=new T.Vector3();
const boneDir=new T.Vector3(),goalDir=new T.Vector3(),boneTurn=new T.Quaternion(),boneWorld=new T.Quaternion(),parentWorld=new T.Quaternion();
const spanFrom=new T.Vector3(),spanTo=new T.Vector3(),pad=new T.Vector3(),wrist=new T.Vector3(),neckAt=new T.Vector3();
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
const at=(o:T.Object3D,out=new T.Vector3())=>o.getWorldPosition(out);

/** Turns `bone` so its child lies along `direction` (world). */
function point(bone:T.Object3D,child:T.Object3D,direction:T.Vector3){
  const from=at(child,boneDir).sub(at(bone,goalDir)).normalize();
  const turn=boneTurn.setFromUnitVectors(from,goalDir.copy(direction).normalize()).multiply(bone.getWorldQuaternion(boneWorld));
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(parentWorld).invert().multiply(turn));bone.updateWorldMatrix(false,true);
}
/** Puts one hand on `target` (world), the elbow down and out, without stretching the arm. Absolute: safe every frame. */
export function reach(actor:Actor,side:"left"|"right",target:T.Vector3){
  const arm=actor.bone(side+"UpperArm"),elbow=actor.bone(side+"LowerArm"),hand=actor.bone(side+"Hand"),other=actor.bone((side==="left"?"right":"left")+"UpperArm");
  if(!arm||!elbow||!hand)return;
  at(arm,start);at(elbow,atElbow);at(hand,atHand);axis.copy(target).sub(start);
  const first=start.distanceTo(atElbow),second=atElbow.distanceTo(atHand);
  const d=T.MathUtils.clamp(axis.length(),.001,first+second-.001);axis.normalize();
  const along=T.MathUtils.clamp((first*first+d*d-second*second)/(2*d),-first,first);
  bend.set(0,-1,0);
  if(other)bend.addScaledVector(joint.copy(start).sub(at(other,atHand)).normalize(),.6);
  bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  joint.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,first*first-along*along)));
  point(arm,elbow,joint);
  point(elbow,hand,joint.copy(start).addScaledVector(axis,d).sub(at(elbow,atElbow)));
}
/** Leans the spine forward by `angle` (radians) over whatever the clip posed: one per figure, called each frame. Only
 *  the spine and chest, which the story's gaze leaves alone; the head goes down with a gaze target. */
export function bower(){
  const names=["spine","chest"],base=names.map(()=>new T.Quaternion()),wrote=names.map(()=>new T.Quaternion());
  const left=new T.Vector3(),right=new T.Vector3(),turn=new T.Quaternion(),world=new T.Quaternion(),parent=new T.Quaternion();
  let on:Actor|undefined;
  return (actor:Actor,angle:number)=>{
    const l=actor.bone("leftUpperArm"),r=actor.bone("rightUpperArm");
    if(!l||!r)return;
    at(l,left).sub(at(r,right)).normalize();
    for(let i=0;i<names.length;i++){
      const bone=actor.bone(names[i]);if(!bone)continue;
      // The mixer leaves a bone alone while its clip holds it still: start from the clip's pose, not last frame's bow.
      if(on===actor&&bone.quaternion.equals(wrote[i]))bone.quaternion.copy(base[i]);else base[i].copy(bone.quaternion);
      turn.setFromAxisAngle(left,angle/names.length);
      bone.getWorldQuaternion(world).premultiply(turn);
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(parent).invert().multiply(world));
      bone.updateWorldMatrix(false,true);wrote[i].copy(bone.quaternion);
    }
    on=actor;
  };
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
      const worn=parts;
      actor.onDispose(()=>{for(const mesh of worn)mesh.removeFromParent();if(on===actor){on=undefined;parts=[];}});
    }
    const show=wound();
    for(const m of parts)m.visible=show;
    const shoulder=actor.bone("leftUpperArm"),elbow=actor.bone("leftLowerArm"),hand=actor.bone("leftHand"),neck=actor.bone("neck");
    if(!show||!shoulder||!elbow||!hand)return;
    shoulder.getWorldPosition(a);elbow.getWorldPosition(b);hand.getWorldPosition(c);
    const root=actor.root;
    if(kind==="shoulder"){
      // A band round the top of the arm and a pad over the shoulder, a little proud of the shirt.
      span(root,parts[0],spanFrom.copy(a).lerp(b,.12),spanTo.copy(a).lerp(b,.42),.068);
      pad.copy(a).lerp(b,.05);pad.y+=.035;
      span(root,parts[1],spanFrom.copy(pad).addScaledVector(up,-.05),spanTo.copy(pad).addScaledVector(up,.05),.1,.12);
    }else{
      // The cradle under the forearm, the strap from it up round the back of the neck.
      wrist.copy(b).lerp(c,.7);
      span(root,parts[0],spanFrom.copy(b).lerp(c,.1),wrist,.075);
      if(neck){
        span(root,parts[1],wrist,neck.getWorldPosition(neckAt),.035,.012);
        span(root,parts[2],spanFrom.copy(b).lerp(c,.45),spanTo.copy(b).lerp(c,.55),.085);
      }
    }
  };
}

const humanoid=["hips","spine","chest","upperChest","neck","head","leftShoulder","rightShoulder","leftUpperArm","rightUpperArm","leftLowerArm",
  "rightLowerArm","leftHand","rightHand","leftUpperLeg","rightUpperLeg","leftLowerLeg","rightLowerLeg","leftFoot","rightFoot","leftToes","rightToes"];
type Rest=(name:string)=>T.Vector3|undefined;
/**
 * Takes part of a freshly loaded skin out of sight, once: every vertex `hide` picks (given its strongest bone's
 * humanoid name, if it has one, and where it sits as bound) is pulled onto the rest point it returns, weighted wholly
 * to that bone, so a picked patch skins to a single point inside the body. The edit belongs to this actor.
 */
function collapse(actor:Actor,hide:(bone:string|undefined,v:T.Vector3,rest:Rest,forward:number)=>[T.Vector3,string]|undefined){
  actor.root.traverse(node=>{
    const mesh=node as T.SkinnedMesh;
    if(!mesh.isSkinnedMesh)return;
    // A copy of its own: the loaded skin may be shared with the same figure elsewhere, and a new geometry is what makes
    // the renderer upload the edit.
    const {skeleton,geometry}=mesh,g=geometry.clone(),pos=g.attributes.position,index=g.attributes.skinIndex,weight=g.attributes.skinWeight;
    const slot=new Map<T.Object3D,string>(),of=new Map<string,number>(),rests=new Map<string,T.Vector3>();
    const inv=new T.Matrix4();
    for(const name of humanoid){
      const bone=actor.bone(name),i=bone?skeleton.bones.indexOf(bone as T.Bone):-1;
      if(bone&&i>=0){
        slot.set(bone,name);of.set(name,i);
        rests.set(name,new T.Vector3().setFromMatrixPosition(inv.copy(skeleton.boneInverses[i]).invert()));
      }
    }
    const rest:Rest=name=>rests.get(name);
    // Which way the skin faces as bound: toes ahead of the ankle.
    const foot=rest("leftFoot"),toes=rest("leftToes"),forward=foot&&toes&&Math.abs(toes.z-foot.z)>.01?Math.sign(toes.z-foot.z):1;
    const v=new T.Vector3();
    inv.copy(mesh.bindMatrix).invert();
    let changed=false;
    for(let i=0;i<pos.count;i++){
      let k=0;for(let m=1;m<4;m++)if(weight.getComponent(i,m)>weight.getComponent(i,k))k=m;
      v.fromBufferAttribute(pos,i).applyMatrix4(mesh.bindMatrix);
      const to=hide(slot.get(skeleton.bones[index.getComponent(i,k)]),v,rest,forward),j=to?of.get(to[1])??-1:-1;
      if(!to||j<0)continue;
      v.copy(to[0]).applyMatrix4(inv);pos.setXYZ(i,v.x,v.y,v.z);
      for(let m=0;m<4;m++){index.setComponent(i,m,m?0:j);weight.setComponent(i,m,m?0:1);}
      changed=true;
    }
    if(changed){
      mesh.geometry=g;
      actor.onDispose(()=>{mesh.geometry=geometry;g.dispose();});
    }else g.dispose();
  });
}

/** Fabinho on the flanelinha skin (G4): the orange rag out of his hand and the flip-flops off, so that what he holds
 *  is a gun and what he stands in is a pair of polished black lace-up boots on a hill of slides. */
export function dressFabinho(p:CastPerson){
  const before=p.perform;
  let on:Actor|undefined;
  p.perform=(actor,dt)=>{
    before?.(actor,dt);
    if(on===actor)return;
    on=actor;
    actor.onDispose(()=>{if(on===actor)on=undefined;});
    collapse(actor,(bone,v,rest)=>{
      for(const side of ["left","right"]){
        // The rag hangs below the left hand in the T-pose, on bones of its own; the hand and fingers lie flat at
        // wrist height.
        const hand=rest(side+"Hand");
        if(hand&&(!bone||bone===side+"Hand")&&v.y<hand.y-.065&&Math.hypot(v.x-hand.x,v.z-hand.z)<.4)return [hand,side+"Hand"];
        // The bare foot and its sandal, and the skin of the ankle under the boot top.
        const foot=rest(side+"Foot");
        if(foot&&(bone===side+"Foot"||bone===side+"Toes"||bone===side+"LowerLeg"&&v.y<foot.y+.03))return [foot,side+"Foot"];
      }
    });
    boots(actor);
  };
}
/** A boot each side: the upper and sole on the foot bone, the shaft to mid-calf on the shin, fixed to the bones. */
function boots(actor:Actor){
  const fittings:T.Mesh[]=[];
  actor.onDispose(()=>{for(const mesh of fittings){mesh.removeFromParent();mesh.geometry.dispose();}});
  const forward=new T.Vector3(0,0,1).applyQuaternion(actor.root.getWorldQuaternion(new T.Quaternion())).setY(0).normalize();
  for(const side of ["left","right"]){
    const shin=actor.bone(side+"LowerLeg"),foot=actor.bone(side+"Foot"),toes=actor.bone(side+"Toes"),knee=shin&&at(shin);
    if(!shin||!foot||!knee)continue;
    const ankle=at(foot),toe=toes?at(toes):ankle.clone().addScaledVector(forward,.14),ground=ankle.y-.085;
    const f=toe.clone().sub(ankle).setY(0);if(f.lengthSq()<1e-4)f.copy(forward);f.normalize();
    const heel=ankle.clone().addScaledVector(f,-.07),tip=toe.clone().addScaledVector(f,.06),len=heel.distanceTo(tip.setY(heel.y));
    const look=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),f);
    const upper=new T.Mesh(new T.CapsuleGeometry(.05,Math.max(.05,len-.1),4,10).rotateX(Math.PI/2),polish);
    upper.position.copy(heel).lerp(tip,.5).setY(ground+.055);upper.quaternion.copy(look);upper.scale.set(.94,.79,1);
    const base=new T.Mesh(new T.BoxGeometry(.112,.026,len+.012),sole);
    base.position.copy(upper.position).setY(ground+.013);base.quaternion.copy(look);
    // The shaft: from inside the upper to a hand's width above the ankle, along the shin.
    const along=knee.clone().sub(ankle).normalize(),top=ankle.clone().addScaledVector(along,.17),bottom=ankle.clone().setY(ground+.06);
    const shaft=new T.Mesh(new T.CylinderGeometry(.052,.048,1,14),polish);
    shaft.position.copy(top).lerp(bottom,.5);shaft.quaternion.setFromUnitVectors(up,top.clone().sub(bottom).normalize());shaft.scale.set(1,top.distanceTo(bottom),1.12);
    const rim=new T.Mesh(new T.TorusGeometry(.061,.008,6,16).rotateX(Math.PI/2),sole);
    rim.position.copy(top);rim.quaternion.copy(shaft.quaternion);
    for(const m of [upper,base]){foot.attach(m);fittings.push(m);}
    for(let i=0;i<4;i++){
      const chord=new T.Mesh(new T.BoxGeometry(.066,.006,.009),lace);
      chord.position.copy(ankle).addScaledVector(f,.025+i*.018).setY(ground+.095);
      chord.quaternion.copy(look);chord.rotateY(i%2?.24:-.24);foot.attach(chord);fittings.push(chord);
    }
    for(const m of [shaft,rim]){shin.attach(m);fittings.push(m);}
  }
}

// On passista-gold the wing tips are skinned partly to her head, partly to
// the arms. For the close-up, trim the back-piece in the costume's bind pose
// so no feathers stretch between joints when she reaches for his shoulder.
export function noWings(p:CastPerson){
  const perform=p.perform;
  let dressed:Actor|undefined;
  p.perform=(a,dt)=>{
    perform?.(a,dt);
    if(dressed===a)return;
    dressed=a;
    a.root.traverse(node=>{
      const mesh=node as T.SkinnedMesh;
      if(!mesh.isSkinnedMesh)return;
      const original=mesh.geometry,index=original.index,pos=original.attributes.position;
      if(!index)return;
      const wing=(i:number)=>{
        const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
        if(y<1.02)return false;
        if(y>1.48&&x<.11)return z<-.012; // Keep the back of her hair.
        if(y>1.4)return z<.01;
        return z<(x<.1?-.053:y>1.245?-.011:.01);
      };
      const kept:number[]=[];
      for(let i=0;i<index.count;i+=3){
        const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
        if(!wing(x)&&!wing(y)&&!wing(z))kept.push(x,y,z);
      }
      if(kept.length===index.count)return;
      const g=original.clone().setIndex(kept);mesh.geometry=g;
      a.onDispose(()=>{mesh.geometry=original;g.dispose();});
    });
  };
}
