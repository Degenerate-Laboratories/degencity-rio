// Court skin cuts use the workshop's weight-contour partitioner. The donor
// skeleton remains shared by both halves; the simulation separates its joints.
// Wounds are shader apertures in bind space (wounds/field.ts): a hit writes a site row, never geometry.
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
// @ts-expect-error The workshop shares a plain JavaScript geometry module.
import { createSeverSections } from './workshop/sever-section.js';
import reference from "../../client/assets/crowd/interior-reference.json";
import type { CombatSim, V3 } from './sim';
import type { WorkshopEffects } from './workshop-fx';
import daviFit from './assets/models/davi-organs.json';
import liaFit from './assets/models/lia-organs.json';
import { addCullAttributes, createWoundField, type WoundField } from './wounds/field';
import { linkProxies, type LinkProxies } from './wounds/proxy';
import { createSiteBook, type Site, type SiteBook } from './wounds/sites';
import { cutInterior, fitStreetInterior, releaseStreetInterior, mountInterior, restoreInterior, type InteriorPart } from './wounds/interior';
import type { Anchor, Outlet } from './wounds/bleed';

type BoneLookup=(role:string)=>THREE.Object3D | null | undefined | "";
interface Costume {id:string;root:THREE.Object3D;organs:THREE.Object3D;targetBone:BoneLookup;sourceBone:BoneLookup;street?:boolean}
function segmentFrame(a:THREE.Vector3,b:THREE.Vector3,r:number) {
  const y=b.clone().sub(a),length=y.length();y.normalize();
  const x=new THREE.Vector3().crossVectors(y,Math.abs(y.z)>.98?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1)).normalize();
  return new THREE.Matrix4().makeBasis(x,y,new THREE.Vector3().crossVectors(x,y)).scale(new THREE.Vector3(r,Math.max(.01,length),r)).setPosition(a);
}
export const injuryRoles = ['hips','chest','head','leftUpperArm','leftLowerArm','rightUpperArm','rightLowerArm','leftUpperLeg','leftLowerLeg','rightUpperLeg','rightLowerLeg'];
const keys = ['pelvis','torso','head','armL','foreL','armR','foreR','legL','shinL','legR','shinR'];
const parents = [-1,0,1,1,3,1,5,0,7,0,9];
const children = ['chest','neck',null,'leftLowerArm','leftHand','rightLowerArm','rightHand','leftLowerLeg','leftFoot','rightLowerLeg','rightFoot'];
// An opening may spread onto its own link and its neighbours along a limb or across the hips, never from the
// torso onto the head or an arm: a throat hit must not take the jaw, nor a chest opening the arm beside it.
const spread = [-1,0,-1,-1,3,-1,5,0,7,0,9];
const spreadMask = keys.map((_,i) => spread.reduce((mask,parent,j) => parent === i ? mask | 1 << j : mask, 1 << i | (spread[i] >= 0 ? 1 << spread[i] : 0)));
const vector = (v: V3) => new THREE.Vector3(v.x,v.y,v.z);
// The hit probe is never drawn; DoubleSide so a ray starting inside a thin limb still finds its skin.
const probeMaterial = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const down = new THREE.Vector3(), scratch = new THREE.Vector3(), toBind = new THREE.Matrix4(), toWorld = new THREE.Matrix4();
const outletPoint = new THREE.Vector3(), outletNormal = new THREE.Vector3();
/** Stream outlets: a wound bleeds by grade (grade 3 while the body has blood), a sever end jets for 5.2 s and drips for
 * 9 s, so a pool gathers under the stump as well as where the jet lands. Speeds are m/s at full pressure; bend turns a
 * wound's jet toward the floor (gore.js bends a cavity's flow 88%); pulse is the share of the pressure the heart drives
 * (a cut artery spurts); rate is parcels a second. A cut-away piece has no heart behind it: its end and its wounds bleed
 * out within PIECE_BLEED s. */
const OUTLETS: Record<string, Outlet> = {
  1: { life: 1.5, speed: 2, bend: 0.6, size: 0.68, pulse: 0.2, rate: 60 },
  2: { life: 3.3, speed: 4.1, bend: 0.6, size: 1, pulse: 0.35, rate: 60 },
  3: { life: Infinity, speed: 4.1, bend: 0.88, size: 1, pulse: 0.45, rate: 60 },
  sever: { life: 5.2, speed: 4.1, bend: 0, size: 1.18, pulse: 0.8, rate: 60 },
  drip: { life: 9, speed: 0.25, bend: 0.88, size: 0.7, pulse: 0, rate: 12 },
  piece: { life: 1.1, speed: 1.6, bend: 0.3, size: 0.8, pulse: 0, rate: 60 },
  pieceDrip: { life: 2.6, speed: 0.2, bend: 0.88, size: 0.45, pulse: 0, rate: 5 },
};
const PIECE_BLEED = 2;

export class DestructibleBody {
  readonly severed = new Set<number>();
  bloodRemaining = 1;
  wounds = 0;
  private readonly sections: ReturnType<typeof createSeverSections>;
  /** Per-opponent wound uniforms (its own skin material) and the sites written into them. */
  readonly field: WoundField;
  readonly book: SiteBook;
  private readonly intact = new Map<THREE.SkinnedMesh,{geometry:THREE.BufferGeometry;material:THREE.Material|THREE.Material[]}>();
  private readonly original = new Map<THREE.SkinnedMesh, THREE.BufferGeometry>();
  private readonly skins: {mesh: THREE.SkinnedMesh; proxies: LinkProxies}[] = [];
  private readonly warmCaps: THREE.Mesh[] = [];
  /** The baked anatomy, one skinned draw per segment, shown only while a deep site of its link is within reach. */
  readonly anatomy: InteriorPart[];
  private readonly boneLink: number[];
  private readonly linkBone: number[];
  private warming = false;
  private readonly loose = new Map<THREE.Object3D, {source: THREE.Object3D; offset: THREE.Vector3}>();
  private readonly restPositions = new Map<THREE.Object3D, THREE.Vector3>();
  private readonly organs: {mesh: THREE.Mesh; parent: THREE.Object3D; matrix: THREE.Matrix4; half: number[]; body?: RAPIER.RigidBody}[] = [];
  private world?: RAPIER.World;
  /** Hits and cuts since the last update: their sprays and outlets go to the court's blood streams there; outlets of
   * sites cut away with a piece, to be ended there; and the links that have left with a piece. */
  private readonly bleeds: {id: number; anchor: Anchor; outlet?: Outlet; grade: number}[] = [];
  private readonly ending: number[] = [];
  private looseLinks = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly probe = new THREE.Mesh();

  constructor(private readonly costume: Costume) {
    const {root, targetBone} = costume;
    root.updateWorldMatrix(true,true);
    const frames: Record<string,THREE.Object3D> = {}, bindFrame: Record<string,THREE.Matrix4> = {};
    const owner = new Map<THREE.Object3D,string>();
    const segs = new Map();
    injuryRoles.forEach((role,i) => {
      const bone = targetBone(role);
      if (!bone) throw Error(`Missing destruction joint ${role}`);
      frames[keys[i]] = bone; bindFrame[keys[i]] = bone.matrixWorld.clone(); owner.set(bone,keys[i]);
      this.restPositions.set(bone,bone.position.clone());
      const a = bone.getWorldPosition(new THREE.Vector3());
      const child = children[i] && targetBone(children[i]!);
      const b = child ? child.getWorldPosition(new THREE.Vector3()) : a.clone().add(new THREE.Vector3(0,.15,0));
      segs.set(keys[i], {a,b,parent:parents[i] < 0 ? null : keys[parents[i]]});
    });
    const segOfBone = (bone: THREE.Object3D) => {
      for (let node: THREE.Object3D | null = bone; node; node = node.parent) if (owner.has(node)) return owner.get(node);
      return 'pelvis';
    };
    this.field = createWoundField();
    const skinMaterials = new Set<THREE.Material>();
    root.traverse(node => {
      if (!(node as THREE.SkinnedMesh).isSkinnedMesh) return;
      const mesh = node as THREE.SkinnedMesh, bones = mesh.skeleton.bones;
      const at = (role: string | null) => role ? bones.indexOf(targetBone(role) as THREE.Bone) : -1;
      // Still the shared template geometry here, so the proxies are built once per costume.
      const proxies = linkProxies(mesh, injuryRoles.map((role,i) => ({bone:at(role), end:at(children[i]), parent:parents[i], spread:spreadMask[i]})),
        bone => keys.indexOf(segOfBone(bones[bone])!));
      // Every opponent owns its damage geometry and wound material independently.
      this.intact.set(mesh,{geometry:mesh.geometry,material:mesh.material});
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.setAttribute('dqLink',proxies.link);
      addCullAttributes(mesh.geometry);
      this.original.set(mesh,mesh.geometry);
      mesh.material = this.field.skinMaterial(mesh.material as THREE.MeshStandardMaterial);
      skinMaterials.add(mesh.material);
      this.skins.push({mesh,proxies});
    });
    // The shells and, after a sever, their resampled pieces (sever-section clones the mesh and its material).
    this.field.track(() => {
      const list: THREE.BufferGeometry[] = [];
      root.traverse(node => {
        const mesh = node as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh && skinMaterials.has(mesh.material as THREE.Material) && mesh.geometry.getAttribute('dqCull')) list.push(mesh.geometry);
      });
      return list;
    });
    const main = this.skins.reduce((a,b) => a.mesh.geometry.attributes.position.count >= b.mesh.geometry.attributes.position.count ? a : b);
    this.skins.splice(this.skins.indexOf(main),1); this.skins.unshift(main); // sites name bones of the main shell
    this.book = createSiteBook(this.field, main.proxies.r.map((r,i) => ({r, a:main.proxies.a[i], b:main.proxies.b[i], mask:spreadMask[i]})));
    // Sections are cut in the skin's bind space (sever-section's worldBind), so a frame's bind is its bone's bind matrix
    // there, not its pose when the costume was attached: from that pose a cap, and the jet riding it, sat up to a metre
    // off the stump.
    injuryRoles.forEach((role,i) => {
      const k = main.mesh.skeleton.bones.indexOf(targetBone(role) as THREE.Bone);
      if (k >= 0) bindFrame[keys[i]] = main.mesh.skeleton.boneInverses[k].clone().invert();
    });
    const fits=new Map<string,THREE.Matrix4>();
    if(costume.street){
      injuryRoles.forEach((role,i)=>{
        const ref=reference.axes[role as keyof typeof reference.axes],proxy=main.proxies;
        const old=segmentFrame(new THREE.Vector3(...ref.a as [number,number,number]),new THREE.Vector3(...ref.b as [number,number,number]),ref.r);
        const fit=segmentFrame(proxy.a[i],proxy.b[i],Math.max(.02,proxy.r[i])).multiply(old.invert());
        fits.set(keys[i],fit);
        segs.get(keys[i]).a=proxy.a[i];segs.get(keys[i]).b=proxy.b[i];
      });
      fitStreetInterior(costume.id,fits);
    }
    this.sections = createSeverSections({donors:[root],frames,bindFrame,segs,segOfBone});
    const bones = main.mesh.skeleton.bones;
    this.boneLink = bones.map(bone => keys.indexOf(segOfBone(bone)!));
    this.linkBone = injuryRoles.map(role => bones.indexOf(targetBone(role) as THREE.Bone));
    // Mounted after the sever partitioner has collected its meshes, beside the costume root so it never does. A limb's
    // anatomy blends the skin of its own link, its parent and its children, and a thigh's also the other thigh's: the
    // inside of the groin lies nearer the other thigh's skin than its own.
    const thighs = 1 << 7 | 1 << 9;
    const follow = keys.map((_,i) => parents.reduce((mask,parent,j) => parent === i ? mask | 1 << j : mask,
      1 << i | (parents[i] >= 0 ? 1 << parents[i] : 0) | (thighs >> i & 1 ? thighs : 0)));
    const anatomy = mountInterior(costume.id,main.mesh,main.proxies.members,keys,follow,this.field.interiorMaterial());
    root.parent!.add(anatomy.group); this.anatomy = anatomy.parts;
    const interior = costume.organs.clone(true);
    if(!costume.street)root.add(interior);
    interior.updateWorldMatrix(true,true);
    for (const part of (costume.street || costume.id === 'davi' ? daviFit : liaFit).parts) {
      const mesh = interior.getObjectByName(part.id) as THREE.Mesh;
      const support = targetBone(part.supportRole);
      if (!mesh || !support) throw Error(`Missing ${costume.id} interior ${part.id}`);
      if(costume.street){
        const i=bones.indexOf(support as THREE.Bone);
        const local=main.mesh.skeleton.boneInverses[i].clone().multiply(fits.get("torso")!)
          .multiply(new THREE.Matrix4().fromArray(reference.bindFromWorld)).multiply(mesh.matrixWorld);
        support.add(mesh);local.decompose(mesh.position,mesh.quaternion,mesh.scale);
      }else support.attach(mesh);
      mesh.updateMatrix(); mesh.visible = false;
      this.organs.push({mesh,parent:support,matrix:mesh.matrix.clone(),half:part.collisionHalfExtentsM});
    }
    interior.removeFromParent();
  }

  impact(link: number, point: V3, dir: V3, amount: number, severed: boolean, blade = false, emit = true) {
    this.wounds++;
    this.openWound(link,point,dir,amount,blade,emit);
    if (!severed || this.severed.has(link)) return;
    const target = this.costume.targetBone(injuryRoles[link]), source = this.costume.sourceBone(injuryRoles[link]);
    if (!target || !source) return;
    const offset = target.getWorldPosition(new THREE.Vector3()).sub(source.getWorldPosition(new THREE.Vector3()))
      .applyQuaternion(source.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.loose.set(target,{source,offset});
    this.sections.split(keys[link]);
    this.sections.show(keys[link]).forEach((end: {frame: THREE.Object3D; local: THREE.Vector3; normal: THREE.Vector3}) => {
      const anchor: Anchor = (p,n) => {
        p.copy(end.local).applyMatrix4(end.frame.matrixWorld); n.copy(end.normal).transformDirection(end.frame.matrixWorld);
        return this.severed.has(link);
      };
      // The stump's end rides the parent link's bone and keeps the heart's pressure; the piece's end rides the cut link.
      const piece = end.frame === target ? 1 : 0;
      this.bleeds.push({id:-1 - 2 * link - piece, outlet:piece ? OUTLETS.piece : OUTLETS.sever, grade:0, anchor},
        {id:-101 - 2 * link - piece, outlet:piece ? OUTLETS.pieceDrip : OUTLETS.drip, grade:0, anchor});
    });
    // The links that leave with the piece: the cut link and every link below it. Their wounds bleed out with it.
    const loose = keys.reduce((mask,_,i) => { for (let k = i; k >= 0; k = parents[k]) if (k === link) return mask | 1 << i; return mask; },0);
    this.looseLinks |= loose;
    for (const site of this.book.sites) if (loose >> site.link & 1) this.ending.push(site.id);
    cutInterior(this.anatomy,loose,this.boneLink,this.linkBone);
    this.field.prepare();
    if (link === 1) this.field.dropViscera(true); // the organ bodies fall out below
    this.severed.add(link);
  }

  private openWound(link: number, point: V3, dir: V3, amount: number, blade: boolean, emit=true) {
    const bone = this.costume.targetBone(injuryRoles[link]);
    if (!bone) return;
    const origin = vector(point).addScaledVector(vector(dir),-.65), travel = vector(dir), ray = this.ray.ray;
    // The shot line in a skin's bind space, through the struck link's skin matrix.
    const toBindRay = (mesh: THREE.SkinnedMesh) => {
      const id = mesh.skeleton.bones.indexOf(bone as THREE.Bone);
      if (id < 0) return false;
      toBind.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse).multiply(bone.matrixWorld)
        .multiply(mesh.skeleton.boneInverses[id]).invert();
      ray.origin.copy(origin).applyMatrix4(toBind);
      ray.direction.copy(travel).transformDirection(toBind);
      this.ray.far = 1.4 * toBind.getMaxScaleOnAxis();
      return true;
    };
    let hit: {point: THREE.Vector3; normal: THREE.Vector3; vertex: number} | undefined, nearest = Infinity;
    let skin!: typeof this.skins[number], dirBind!: THREE.Vector3;
    // Cast against the struck link's proxy: the skin of the links its wounds may open (spreadMask).
    for (const entry of this.skins) {
      const {mesh,proxies} = entry;
      if (!toBindRay(mesh)) continue;
      this.probe.material = probeMaterial;
      this.probe.geometry = proxies.geometry[link];
      const bind = this.probe.geometry.getAttribute('position');
      // The first outside of skin: the proxy holds no head or arm for a torso hit, so a round that struck the chest
      // collider under the jaw (Lia's chest collider sits at her throat) opens the chest below it, not the face.
      // The face corner nearest the hit names the link and bone.
      let found: THREE.Intersection | undefined, vertex = -1;
      for (const candidate of this.ray.intersectObject(this.probe,false)) {
        const face = candidate.face;
        if (!face || candidate.distance >= nearest) continue;
        vertex = [face.a,face.b,face.c].reduce((best,v) =>
          scratch.fromBufferAttribute(bind,v).distanceToSquared(candidate.point) < scratch.fromBufferAttribute(bind,best).distanceToSquared(candidate.point) ? v : best);
        const outside = scratch.fromBufferAttribute(this.probe.geometry.getAttribute('normal'),vertex).dot(ray.direction) < 0;
        if (outside) { found = candidate; break; }
      }
      if (!found) continue;
      // The interpolated shell normal: a single cloth triangle can tilt the wound's slab by 40 degrees.
      hit = {point:found.point, normal:(found.normal ?? found.face!.normal).clone(), vertex};
      nearest = found.distance; skin = entry; dirBind = ray.direction.clone();
    }
    // Rounds strike the motion rig's colliders, and the costumes' arms hang 20-30 cm from them: a cast
    // through the whole shell would land on whatever the arm's matrix lines up. When the proxy is missed,
    // open the wound on the struck link at its shooter-facing skin vertex nearest the shot line.
    if (!hit && toBindRay(this.skins[0].mesh)) {
      skin = this.skins[0];
      const geometry = skin.mesh.geometry, bind = geometry.getAttribute('dqBind'), normal = geometry.getAttribute('normal');
      let best = -1, bestDistance = Infinity;
      for (const i of skin.proxies.members[link]) {
        if (scratch.fromBufferAttribute(normal,i).dot(ray.direction) > 0) continue;
        scratch.fromBufferAttribute(bind,i).sub(ray.origin);
        const along = scratch.dot(ray.direction), off = scratch.lengthSq() - along * along;
        if (off < bestDistance) { best = i; bestDistance = off; }
      }
      if (best >= 0) {
        hit = {point:new THREE.Vector3().fromBufferAttribute(bind,best), normal:new THREE.Vector3().fromBufferAttribute(normal,best), vertex:best};
        dirBind = ray.direction.clone();
      }
    }
    if (!hit) return;
    const n = hit.normal.transformDirection(skin.mesh.bindMatrix);
    if (n.dot(dirBind) > 0) n.negate();
    // The site belongs to the link whose skin was struck (the proxy includes the neighbours'), sized by its radius.
    const owner = skin.proxies.owner[hit.vertex], main = this.skins[0].mesh.skeleton.bones;
    const siteBone = Math.max(0,main.indexOf(skin.mesh.skeleton.bones[skin.proxies.dominant[hit.vertex]]));
    const {site,changed} = this.book.add(owner,siteBone,hit.point,n,dirBind,amount,blade);
    // World down in the bind space of the site's bone, so the skin blood runs downhill from the pose it was shot in.
    this.siteMatrix(site,toWorld).invert();
    this.field.addBlood(site.id,hit.point,n,down.set(0,-1,0).transformDirection(toWorld),this.book.stainSize(site));
    // Seeking straight to the aftermath restores the marks without replaying the spray.
    if(!emit)return;
    // Every hit sprays (gore.js: 6 + 4 parcels per grade); a new or grown site (re)starts its outlet. The outlet rides the
    // site's bone, so it follows the body walking, falling or cut away, and stops once the site is gone.
    const outlet = !changed ? undefined : this.looseLinks >> site.link & 1 ? {...OUTLETS[site.grade], life:Math.min(OUTLETS[site.grade].life,PIECE_BLEED)} : OUTLETS[site.grade];
    this.bleeds.push({id:site.id, outlet, grade:site.grade, anchor:(p,n) => {
      if (!this.book.sites.includes(site)) return false;
      p.copy(site.p).applyMatrix4(this.siteMatrix(site,toWorld)); n.copy(site.n).transformDirection(toWorld);
      return true;
    }});
  }

  /** Bind space -> world for a site: the attached-mode skin matrix of its dominant bone. */
  private siteMatrix(site: Site, out: THREE.Matrix4) {
    const mesh = this.skins[0].mesh;
    return out.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse).multiply(mesh.skeleton.bones[site.bone].matrixWorld)
      .multiply(mesh.skeleton.boneInverses[site.bone]);
  }

  siteWorld(site: Site, out = new THREE.Vector3()) {
    return out.copy(site.p).applyMatrix4(this.siteMatrix(site,toWorld));
  }

  /** Boot shows the art a fight creates later (a cut piece with its caps, the organs) so its pipelines compile
   * before Play; reset() puts it all away again. */
  warm(on: boolean) {
    if (!on) {
      for (const cap of this.warmCaps) cap.visible = false;
      this.warming = false;
      return;
    }
    this.sections.split(keys[4]);
    // reset() disposes the caps, and a pipeline nothing draws any more is released: keep hidden copies of
    // both ends so the next cut finds its pipelines.
    if (!this.warmCaps.length) for (const end of this.sections.show(keys[4])) for (const face of end.cap.children as THREE.Mesh[]) {
      const copy = new THREE.Mesh(face.geometry.clone(), face.material);
      copy.frustumCulled = false; copy.name = 'Warm section';
      end.cap.parent!.add(copy); copy.position.copy(end.cap.position); copy.quaternion.copy(end.cap.quaternion);
      this.warmCaps.push(copy);
    }
    for (const cap of this.warmCaps) cap.visible = true;
    for (const organ of this.organs) organ.mesh.visible = true;
    this.warming = true;
    for (const part of this.anatomy) { part.prepare(); part.mesh.visible = true; }
    // One wound through the chest, so the first real hit does not pay for compiling the cull code (6-12 ms).
    const chest = this.costume.targetBone('chest') as THREE.Object3D, point = chest.getWorldPosition(new THREE.Vector3());
    const front = new THREE.Vector3(0,0,1).transformDirection(this.costume.root.matrixWorld).negate();
    this.openWound(1,point,front,34,false);
  }

  followCuts() {
    for (const [bone,{source,offset}] of this.loose) {
      const point = source.getWorldPosition(new THREE.Vector3()).add(offset.clone().applyQuaternion(source.getWorldQuaternion(new THREE.Quaternion())));
      bone.position.copy(bone.parent!.worldToLocal(point));
      bone.updateWorldMatrix(false,true);
    }
  }

  update(dt: number, sim: Pick<CombatSim,"world">, scene: THREE.Scene, fx: WorkshopEffects) {
    this.world = sim.world;
    this.field.update(dt);
    this.expose();
    if (this.severed.has(1)) for (const organ of this.organs) {
      if (organ.body) continue;
      scene.attach(organ.mesh); organ.mesh.visible = true;
      const pos = organ.mesh.getWorldPosition(new THREE.Vector3()), q = organ.mesh.getWorldQuaternion(new THREE.Quaternion());
      const body = sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z)
        .setRotation(q).setLinearDamping(.35).setAngularDamping(1).setCcdEnabled(true));
      sim.world.createCollider(RAPIER.ColliderDesc.cuboid(...organ.half as [number,number,number]).setDensity(850)
        .setFriction(.8).setCollisionGroups(this.costume.street?0x00100001:0x00200001),body);
      body.setLinvel({x:(Math.random()-.5)*1.5,y:1,z:.5},true); organ.body=body;
    }
    for (const organ of this.organs) if(organ.body) {
      organ.mesh.position.copy(organ.body.translation()); organ.mesh.quaternion.copy(organ.body.rotation());
    }
    if (fx.blood) for (const bleed of this.bleeds) {
      const grade = bleed.grade;
      if (grade && bleed.anchor(outletPoint,outletNormal)) fx.streams.spray(this,outletPoint,outletNormal,6 + 4 * grade,.88 + .53 * grade,.52 + .13 * grade);
      if (bleed.outlet) fx.streams.emitter(this,bleed.id,bleed.anchor,bleed.outlet);
    }
    this.bleeds.length = 0;
    for (const id of this.ending) fx.streams.limit(this,id,PIECE_BLEED);
    this.ending.length = 0;
    if (!fx.blood || !this.wounds || this.bloodRemaining <= 0) return;
    const loss = dt * Math.min(.16,.004*this.wounds + this.severed.size*.025);
    this.bloodRemaining = Math.max(0,this.bloodRemaining-loss);
  }

  /** A segment's interior is drawn while a deep site that may open its link lies within reach of its bounds
   * (the interior aperture spans |delta| <= 1.58 reach). */
  private expose() {
    // These meshes sit beside the actor's root, so hiding a first-person body must hide them too.
    const visible = !this.costume.street || this.costume.root.visible;
    for (const part of this.anatomy) {
      part.mesh.visible = this.warming || visible && this.book.sites.some(site => site.deep
        && (site.links >> part.link & 1) === 1 && site.p.distanceTo(part.center) < part.radius + 1.6 * site.reach);
      if (part.mesh.visible) part.prepare();
    }
  }

  stats() {
    const sites = this.book.sites;
    return { wounds: sites.length, tears: this.field.sites.length, deep: sites.filter(site => site.deep).length, wet: this.field.wet,
      exposed: this.anatomy.filter(part => part.mesh.visible).map(part => part.key),
      cuts: this.severed.size, blood: this.bloodRemaining,
      organs: this.organs.filter(organ => organ.body).length,
      lowestOrgan: Math.min(Infinity, ...this.organs.filter(organ => organ.body).map(organ => organ.body!.translation().y)) };
  }

  dispose() {
    this.reset();
    const group=this.anatomy[0]?.mesh.parent;
    for(const part of this.anatomy)part.geometry.dispose();
    (this.anatomy[0]?.mesh.material as THREE.Material | undefined)?.dispose();
    group?.removeFromParent();
    for(const organ of this.organs)organ.mesh.removeFromParent();
    for(const [mesh,saved] of this.intact){
      mesh.geometry.dispose();for(const mat of [mesh.material].flat())mat.dispose();
      mesh.geometry=saved.geometry;mesh.material=saved.material;
    }
    if(this.costume.street)releaseStreetInterior(this.costume.id);
  }

  reset() {
    this.sections.reset();
    for(const [mesh,geometry] of this.original) mesh.geometry = geometry;
    this.field.clear(); this.book.clear(); this.field.dropViscera(false); restoreInterior(this.anatomy); this.expose();
    for(const [bone,position] of this.restPositions) bone.position.copy(position);
    for(const organ of this.organs) {
      if(organ.body) this.world?.removeRigidBody(organ.body); organ.body=undefined;
      organ.parent.add(organ.mesh); organ.matrix.decompose(organ.mesh.position,organ.mesh.quaternion,organ.mesh.scale);
      organ.mesh.visible=false;
    }
    this.loose.clear(); this.severed.clear(); this.wounds=0; this.bloodRemaining=1; this.bleeds.length=0; this.ending.length=0; this.looseLinks=0;
  }
}
