import RAPIER from "@dimforge/rapier3d-compat";
import * as T from "three/webgpu";
import type { CityDrive } from "../drive/city";
import { loadModel } from "../gyms/combat/assets";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import armsUrl from "./assets/leo-arms.glb?url";
import { bindMix } from "./audio-mix";
import { GymAudio } from "../gyms/combat/audio";
import type { Surface } from "../gyms/combat/court";
import { Effects } from "../gyms/combat/fx";
import { tuning } from "../gyms/combat/sim";
import { ViewModel } from "../gyms/combat/viewmodel";
import { Spring } from "../gyms/combat/spring";
import { createFpFists } from "./fp-fists";
import type {Blow,createCityInjuries} from "./city-injury";
import type { CastPerson } from "./cast-person";
import { loadCourtArmory } from "../gyms/combat/court-armory";
import { courtWeaponNames, firearmSlots, weaponChoices, weapons, type WeaponId } from "../gyms/combat/weapons";
import type { TrafficCar } from "../world/traffic";
import type { Witness } from "./heat";
import { dimensions } from "../world/traffic-fleet";
import {stock} from "../content/city-armory";
import type {WeaponKit} from "../campaign/types";

export interface GunWorld {
  drive: CityDrive;
  injuries:Awaited<ReturnType<typeof createCityInjuries>>;
  traffic: { near(x: number, z: number, radius: number): TrafficCar[] };
  /** Knock a traffic car out of its lane into the physics world. */
  wreck(car: TrafficCar): RAPIER.RigidBody;
  /** Buildings and walls. */
  solid(x: number, z: number, radius: number, y:number): boolean;
  /** Entry and exit of the first venue wall, as fractions of a shot segment. */
  wallSpan?(ax:number, az:number, bx:number, bz:number): {enter:number;exit:number} | undefined;
  magnify(value:number): void;
  ground(x: number, z: number, from: number): number;
  /** A blast: how many people (not officers) it killed. */
  boom(at: V3): number | void;
  mayhem(points: number, who?: Witness): void;
  muted(): boolean;
  /** Something in the air a round can strike (the police helicopter): distance along the ray, and what a hit does. */
  air?: { hit(o: V3, d: V3, reach: number): number | undefined; damage(): void };
  /** A round has been fired from here: the street reacts. */
  fired?(at: V3): void;
  canFire?(id:WeaponId):boolean;
  roundImpact?(at:V3):void;
  castHit?(person:CastPerson,at:V3,killed:boolean):void;
  /** A punch landed on someone still standing: they answer it. */
  punched?(person: CastPerson): void;
}
type V3 = { x: number; y: number; z: number };
// People already counted as hurt, so a second round into the same one adds nothing more until it dies (or is up again
// at full health after a restart).
const hurtOnce = new WeakSet<CastPerson>();
const metal = new Set(["lamp", "signal", "sign", "hydrant", "bin", "barrier", "cart"]);
// Bare fists: each strike lands at its clip's contact, within arm's reach. A head blow counts half as much again, not four
// times, and bruises.
const fist = { reach: 1.4, damage: 12, head: 1.5 }, blow: Blow = { quiet: true, blunt: true };
// Slot 0 is unarmed, the slot the campaign holds the player to.
const order = [...firearmSlots, ...weaponChoices.map(([id])=>id).filter(id=>!firearmSlots.includes(id))];
interface Arm { id: string; icon: string; weapon?: WeaponId; name: string; magazine: number }
export const arms: Arm[] = [
  { id: "unarmed", icon:"unarmed", name: "Unarmed", magazine: 0 },
  ...order.map(id => {
    const profile = weapons[id];
    let icon = "long";
    if (profile.blade) icon = "blade";
    else if (profile.blast) icon = "launcher";
    else if (id === "minigun") icon = "rotary";
    else if (profile.pellets > 1) icon = "shotgun";
    else if (profile.length < 0.56) icon = profile.automatic ? "machine" : "pistol";
    return { id: id === "sidearm" ? "pistol" : id, icon, weapon: id,
      name: stock.find(s => s.id === id)?.name ?? courtWeaponNames[id] ?? profile.label, magazine: profile.magazine };
  }),
];

export async function createCityGun(scene: T.Scene, camera: T.PerspectiveCamera, canvas: HTMLCanvasElement, world: GunWorld) {
  const audio = new GymAudio(node => bindMix(node, "effects")), [sidearm, armory, player] = await Promise.all([
    loadModel("p226"), loadCourtArmory(), new GLTFLoader().loadAsync(armsUrl), audio.load(),
  ]);
  const hands = sidearm.scene.getObjectByName("FPArms") as T.SkinnedMesh;
  const leo = player.scene.getObjectByName("LeoArms") as T.Mesh;
  hands.geometry.dispose();
  for(const material of [hands.material].flat())material.dispose();
  hands.geometry = leo.geometry;
  hands.material = leo.material;
  hands.name = "Léo · first-person arms";
  const view = new ViewModel(sidearm.scene, armory), lights = [0, 1].map(() => new T.PointLight(0xffc27a, 0, 9, 1.8));
  scene.add(camera, ...lights);
  camera.add(view.root);
  const fx = new Effects(scene, lights), fists = await createFpFists(view.root);
  // The head: a small kick when a fist lands, a snap when a walker's lands on the player.
  const jolt = [0, 1, 2].map(() => new Spring(160, .55, 2));
  fx.mountFlash(0, view.muzzleNode, 0.44);
  // The city has no second first-person rig. Share that existing shadowless
  // light between visible impacts instead of changing the scene's light count.
  const pulse=lights[1],reduceFlash=matchMedia("(prefers-reduced-motion: reduce)");
  let pulseTime=0,pulsePeak=0,pulseScore=0,pulseSpan=0;
  function lightImpact(at:V3,large=false){
    if(reduceFlash.matches)return;
    const dx=at.x-camera.position.x,dy=at.y-camera.position.y,dz=at.z-camera.position.z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2<2||d2>95*95)return;
    const score=(large?6:1)/(16+d2);
    if(score<pulseScore)return;
    pulseScore=score;pulseTime=pulseSpan=large?.31:.105;
    pulsePeak=large?53:9;
    pulse.position.set(at.x,at.y+(large?.75:0),at.z);
    pulse.intensity=pulsePeak;
  }
  const street = world.drive.sim.street, physics = world.drive.sim.world, near = camera.near;
  // The player starts with nothing and buys weapons: the slots owned, the rounds in each magazine and the spare rounds.
  const owned = new Set([0]), rounds = arms.map(() => 0), reserve = arms.map(() => 0);
  const slot = (id: WeaponId) => arms.findIndex(a => a.weapon === id);
  let held = 0, ammo = 0, cooldown = 0, reload = 0, reloadSpan = 0, reloadEmpty = false, trigger = false, aiming = false, aim = 0, lookX = 0, lookY = 0, armed = false;
  let queued = false, sinceShot = 1, landing = -1, guarded = false, lowered = false, low = 0;
  // The strike thrown last (its name, a count that tells one from the next, seconds since and when it lands), for the blow,
  // for others online and for checks.
  const thrown = { name: "", n: 0, ago: 9, contact: 0 };
  const direction = new T.Vector3();
  const o = new T.Vector3(), d = new T.Vector3(), muzzle = new T.Vector3(), up = new T.Vector3();

  const scope = document.getElementById("rifle-scope")!;
  const powerLabel = scope.querySelector("b")!;
  let power = 8, breath = 0, steady = 1, boltLeft = 0;
  const shiftKeys = new Set<string>();
  const rifle = () => arms[held].weapon === "marksman";
  function lowerScope() {
    aiming = false;
    aim = 0;
    shiftKeys.clear();
    scope.hidden = true;
    world.magnify(1);
  }
  const loseInput = () => { queued = trigger = false; lowerScope(); };
  const lockChanged = () => { if (!locked()) loseInput(); };
  const locked = () => document.pointerLockElement === canvas;
  const press = (event: MouseEvent) => { if (!armed || !locked()) return; if (event.button === 0) {trigger = true; queued=true;} if (event.button === 2 && held) aiming = true; audio.resume(); };
  const release = (event: MouseEvent) => { if (event.button === 0) trigger = false; if (event.button === 2) aiming = false; };
  const move = (event: MouseEvent) => { if (locked()) { lookX += event.movementX; lookY += event.movementY; } };
  const key = (event: KeyboardEvent) => {
    if (event.code === "KeyR" && armed && !event.repeat) startReload();
    if (locked() && armed && (event.code === "ShiftLeft" || event.code === "ShiftRight")) shiftKeys.add(event.code);
  };
  const keyUp = (event: KeyboardEvent) => { shiftKeys.delete(event.code); };
  const zoom = (event: WheelEvent) => {
    if (!armed || !aiming || !rifle() || !locked() || !event.deltaY) return;
    event.stopPropagation();
    event.preventDefault();
    power = event.deltaY < 0 ? 16 : 8;
    powerLabel.textContent = power + "×";
  };
  canvas.addEventListener("wheel",zoom,{passive:false});
  window.addEventListener("keyup",keyUp);
  window.addEventListener("blur",loseInput);
  document.addEventListener("pointerlockchange",lockChanged);
  const menu = (event: Event) => event.preventDefault();
  canvas.addEventListener("mousedown", press); window.addEventListener("mouseup", release); document.addEventListener("mousemove", move);
  window.addEventListener("keydown", key); canvas.addEventListener("contextmenu", menu);

  function startReload() {
    const id=arms[held].weapon;
    if (!id||world.canFire?.(id)===false) return;
    const w=weapons[id];
    if (w.blade || reload>0 || ammo>=w.magazine+w.chamber || !reserve[held]) return;
    reloadEmpty = ammo === 0; reload = reloadSpan = reloadEmpty ? w.reloadEmpty : w.reload;
    audio.reload(reloadEmpty, reloadSpan);
  }

  /** The nearest thing along the ray, and what to do to it. A `melee` blow shoves nothing and knocks nothing over. */
  function trace(reach: number, damage: number, blade:boolean, melee = false, rotary = false, mounted = false) {
    let best = reach, normal: V3 = { x: -d.x, y: -d.y, z: -d.z }, surface: Surface = "concrete", act: (() => void) | undefined;
    const at = (t: number): V3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });
    // 1. The physics world.
    const hit = physics.castRayAndGetNormal(new RAPIER.Ray(o, d), best, true);
    if (hit) {
      // The road itself is a collider with no body.
      const body = hit.collider.parent(), handle = body?.handle, point = at(hit.timeOfImpact);
      best = hit.timeOfImpact; normal = hit.normal;
      const prop = body ? street.props.findIndex(p => !p.gone && p.body.handle === handle) : -1;
      const fallen = prop < 0 && street.peds.find(p => p.parts.some(part => part.handle === handle));
      if (body && prop >= 0) {
        const kind = street.props[prop].kind;
        surface = metal.has(kind) ? "metal" : "wood";
        act = melee ? undefined : () => {
          if (street.knockProp(prop, { x: d.x * 5, y: 2.5, z: d.z * 5 })) world.mayhem(kind === "lamp" || kind === "signal" ? 2 : 1, "police");
          else body.applyImpulseAtPoint({ x: d.x * 30, y: d.y * 30 + 8, z: d.z * 30 }, point, true);
        };
      } else if (body?.isDynamic()) {
        const owner=world.injuries.pieceOwner(body.handle);
        const castBody=fallen || owner;
        surface = castBody ? "body" : "metal";
        act = () => {
          if(!melee)body.applyImpulseAtPoint({x:d.x*(castBody?25:220),y:d.y*25+(castBody?6:40),z:d.z*(castBody?25:220)},point,true);
          if(fallen)world.injuries.hitPed(fallen,point,d,damage,blade,melee?blow:undefined);
          else if(owner){
            const before=owner.health;
            const killed=world.injuries.hit(owner,point,d,damage,blade,melee?blow:undefined);
            if(owner.health<before)world.castHit?.(owner,point,killed);
          }
        };
      }
    }
    // 2. Indoor walls, which the samples of 5. would step over.
    const wall=mounted?undefined:world.wallSpan?.(o.x,o.z,o.x+d.x*best,o.z+d.z*best);
    const wallEntry=wall && best*wall.enter, wallExit=wall && best*wall.exit;
    if(wallEntry!==undefined){best=wallEntry;surface="plaster";normal={x:-d.x,y:0,z:-d.z};act=undefined;}
    const castHit=world.injuries.trace(o,d,best,mounted);
    if(castHit){
      best=castHit.distance;surface="body";normal={x:-d.x,y:-d.y,z:-d.z};
      const point=at(best);
      act=()=>{
        // The mounted impact pass accounts for residents once, including direct
        // contact that would otherwise have continued to the scenery behind them.
        if(mounted&&castHit.person.kind!=="coruja")return;
        const b:Blow|undefined=melee?{...blow,zone:castHit.role===2?"head":"body",strike:thrown.name}:undefined;
        // A person hurt is 8 the first time and 14 in all once killed; an officer hurt is 15 (heat counts one down).
        const person=castHit.person,cop=person.kind==="officer"||(person.ped?.spawn.look??0)<0,first=!hurtOnce.has(person)||person.health>=100;
        if(!melee)hurtOnce.add(person);
        const health=person.health,killed=world.injuries.hit(person,point,d,damage*(melee?Math.min(castHit.scale,fist.head):castHit.scale),blade,b,mounted?"mounted":undefined);
        if(person.health<health)world.castHit?.(person,point,killed);
        if(killed){if(!cop&&person.kind!=="coruja")world.mayhem(first?14:6);}
        else if(melee && person.health>0)world.punched?.(person);
        else if(!melee && first && person.health>0 && person.kind!=="coruja")world.mayhem(cop?15:8,cop?"known":"any");
        guarded=!!b?.blocked;
      };
    }
    // 3. Traffic: a box each, in its own frame. Near the race car a traffic car is also a physics body, which the ray
    // above has already hit on its surface, so cars are looked up by centre up to 9 m past that hit.
    for (const car of world.traffic.near(o.x, o.z, best + 9)) {
      const size = dimensions[car.type], fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
      const rel = { x: o.x - car.x, y: o.y - car.y - size.height / 2, z: o.z - car.z };
      const lo = [rel.x * fz - rel.z * fx, rel.y, rel.x * fx + rel.z * fz], ld = [d.x * fz - d.z * fx, d.y, d.x * fx + d.z * fz], half = [size.width / 2, size.height / 2, size.length / 2];
      let enter = 0, exit = best;
      for (let k = 0; k < 3; k++) {
        const a = (-half[k] - lo[k]) / (ld[k] || 1e-9), b = (half[k] - lo[k]) / (ld[k] || 1e-9);
        enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
      }
      if (enter >= exit) continue;
      best = enter; surface = "metal"; normal = { x: -d.x, y: 0, z: -d.z };
      // A light vehicle is shoved off its line by the hit. Lorries, the armoured unit and the tank shrug a pistol off.
      // The shove is sized for the fleet table's mass and scaled to the body's own, so every car moves as far as that.
      act = (!rotary && size.mass > 3000) || melee ? undefined : () => { const body = world.wreck(car), k = body.collider(0).mass() / size.mass * (rotary ? 8 : 1); body.applyImpulseAtPoint({ x: d.x * 260 * k, y: 60 * k, z: d.z * 260 * k }, at(enter), true); };
    }
    // 4. The helicopter, a sphere in the air.
    const aloft = world.air?.hit(o, d, best);
    if (aloft !== undefined) { best = aloft; surface = "metal"; normal = { x: -d.x, y: -d.y, z: -d.z }; act = () => world.air!.damage(); }
    // 5. Terrain and buildings, which are not in the physics world.
    // ponytail: a building is solid at any height, so a shot over a low wall stops at it. Give walls heights when cover matters.
    for (let t = 1; t < best; t += 0.6) {
      const p = at(t), ground = world.ground(p.x, p.z, p.y + 1);
      if (p.y > ground && ((mounted && p.y > ground+3.3) || !world.solid(p.x, p.z, 0.05,p.y))) continue;
      best = t; surface = p.y <= ground ? "concrete" : "plaster"; act = undefined;
      normal = p.y <= ground ? { x: 0, y: 1, z: 0 } : { x: -d.x, y: 0, z: -d.z };
      break;
    }
    const exit = wall && wallExit !== undefined && wallEntry === best && surface === "plaster" &&
      wall.exit < 1 && wallExit - best <= .45 ? wallExit : undefined;
    return { point: at(best), normal, surface, act, struck: best < reach, metres: best, exit,
      direct:mounted&&castHit?.distance===best?castHit.person:undefined };
  }

  /** One round along the view, or straight at `target` for a scripted check. */
  function fire(target?: V3) {
    const id=arms[held].weapon;
    if (!id || world.canFire?.(id)===false) return;
    const w=weapons[id];
    audio.volume=world.muted()?0:.8;
    if (!w.blade && ammo===0) { audio.dry(); trigger=false; startReload(); return; }
    if (id === "marksman" && boltLeft > 0) return;
    if (!w.blade) ammo--;
    sinceShot=0;
    camera.getWorldPosition(o); camera.getWorldDirection(direction);
    if (target) direction.set(target.x-o.x,target.y-o.y,target.z-o.z).normalize();
    view.muzzleWorld(muzzle);
    if(w.blade) {view.swing();audio.swing();}
    else {
      view.fire(ammo===0,aim);
      if (id === "marksman") {
        audio.rifleShot();
        boltLeft = w.interval;
        jolt[0].v += aim > .88 ? .35 : 1.25;
      } else audio.playerShot(w.tone);
      fx.flash(0,muzzle,18);
    }
    let result="nothing";
    for(let i=0;i<w.pellets;i++) {
      d.copy(direction);
      const spread=target || id==="marksman" && aim>=.88?0:.012*w.spread*(1-.7*aim);
      if(spread) d.set(d.x+(Math.random()-.5)*spread,d.y+(Math.random()-.5)*spread,d.z+(Math.random()-.5)*spread).normalize();
      const shot=trace(w.reach,w.damage,w.blade,false,id==="minigun");
      if(!w.blade)fx.tracer(muzzle,shot.point,false);
      if(shot.struck) {
        fx.impact(shot.point,shot.normal,shot.surface);
        if(i===0)audio.impact(shot.surface,shot.point);
        result=shot.surface+" at "+shot.metres.toFixed(1)+" m";shot.act?.();
        if(!w.blade)world.roundImpact?.(shot.point);
      }
      // The venue system knows both faces of a partition. Continue once from just beyond it.
      if(id==="marksman" && shot.exit!==undefined) {
        const start=shot.exit+.055;
        o.addScaledVector(d,start);
        const beyond=trace(w.reach-start,w.damage,false);
        if(beyond.struck){
          fx.impact(beyond.point,beyond.normal,beyond.surface);
          beyond.act?.();
          world.roundImpact?.(beyond.point);
          result+=" → "+beyond.surface+" at "+(start+beyond.metres).toFixed(1)+" m";
        }
        o.addScaledVector(d,-start);
      }
      if(w.blast) {const killed=world.boom(shot.point);if(killed)world.mayhem(14*killed);audio.blast(shot.point);}
    }
    if (!w.blade) world.fired?.(o);
    return result;
  }

  /** A fist landing along the view, or straight at `target` for a scripted check: a thud on a body, a whoosh on a miss. */
  function punch(target?: V3) {
    audio.volume=world.muted()?0:.8;
    camera.getWorldPosition(o); camera.getWorldDirection(d);
    if (target) d.set(target.x-o.x,target.y-o.y,target.z-o.z).normalize();
    const shot=trace(fist.reach,fist.damage,false,true);
    if(!shot.struck){audio.swing();return "nothing";}
    jolt[0].v+=.3;guarded=false;
    shot.act?.();
    // Into a guard it lands on forearms: a duller, lower knock.
    if(shot.surface==="body")audio.play(guarded?"impact_soft_medium":"impact_punch_medium",guarded?.65:.8,shot.point,.1,guarded?.8:1);
    else {audio.swing();audio.impact(shot.surface,shot.point);}
    return shot.surface+" at "+shot.metres.toFixed(1)+" m"+(guarded?" blocked":"");
  }

  function throwStrike() { const s=fists.strike(); Object.assign(thrown,{name:s.name,n:thrown.n+1,ago:0,contact:s.contact}); return s; }

  function equip(i:number) {
    if(!arms[i] || i===held || !owned.has(i))return;
    lowerScope();
    power=8;powerLabel.textContent="8×";
    rounds[held]=ammo;held=i;ammo=rounds[i];cooldown=reload=aim=0;queued=trigger=aiming=false;landing=-1;fists.cancel();
    const id=arms[i].weapon;
    if(id)view.equip(id);else view.bare();
  }
  view.bare();
  return {
    /** Seated at a table: the gun rests low in the lap until Léo aims or fires. */
    get lowered() { return lowered; },
    set lowered(on: boolean) { lowered = on; },
    get ammo() { return ammo; },
    /** The wheel's slots, with rounds left in each magazine and spare. Slots not owned are locked. */
    weapons() { return arms.map((a, i) => ({ id: a.id, icon:a.icon, name: a.name, magazine: a.magazine || undefined, ammo: i === held ? ammo : rounds[i], reserve: reserve[i], locked: !owned.has(i) })); },
    get held() { return held; },
    /** A gun in hand, not bare hands or a blade. */
    get firearm() { const id=arms[held].weapon; return !!id && !weapons[id].blade; },
    /** Aiming down the sights. */
    get aiming() { return aiming; },
    get scoped() { return !scope.hidden; },
    /** Take an owned weapon from the wheel. Its magazine is as it was left. */
    equip,
    /** Equip the weapon with a full magazine and add spare magazines. */
    grant(id: WeaponId, spareMagazines = 2) {
      const i=slot(id);
      owned.add(i);rounds[i]=arms[i].magazine;reserve[i]+=arms[i].magazine*spareMagazines;
      if(i===held)ammo=rounds[i];else equip(i);
    },
    /** Spare magazines for a weapon already owned. */
    buyAmmo(id: WeaponId, mags: number) { const i=slot(id); if(owned.has(i))reserve[i]+=arms[i].magazine*mags; },
    draw(id:WeaponId){equip(slot(id));},
    owns: (id: WeaponId) => owned.has(slot(id)),
    /** Knocked down: every weapon and round is lost. */
    strip() { landing=-1; equip(0); owned.clear(); owned.add(0); rounds.fill(0); reserve.fill(0); ammo=0; },
    /** What is owned, for the save: each weapon's magazine and spare rounds. */
    kit() { return [...owned].filter(i=>i).map(i=>({ id: arms[i].weapon!, ammo: i===held?ammo:rounds[i], reserve: reserve[i] })); },
    /** Back from the save: unknown ids are skipped, rounds clamped; the player starts with fists out. */
    restore(kit:WeaponKit) {
      for(const k of kit){const i=slot(k.id as WeaponId);if(i<1)continue;owned.add(i);
        rounds[i]=Math.max(0,Math.min(arms[i].magazine+weapons[arms[i].weapon!].chamber,Math.round(+k.ammo||0)));reserve[i]=Math.max(0,Math.round(+k.reserve||0));}
    },
    /** A restart in place: the same weapons and rounds, with nothing half done. */
    reset() { loseInput();boltLeft=0;reload=cooldown=aim=0;landing=-1;fists.cancel(); },
    blastLight(at:V3){lightImpact(at,true);},
    filmFlash(at:V3,liveAudio:boolean){
      fx.worldFlash(at);
      if(liveAudio){
        audio.volume=world.muted()?0:.8;
        if(audio.audible)audio.opponentShot(at);
      }
    },
    /** Someone else's round: its report from where it was fired and its streak to where it went. */
    incoming(from: V3, to: V3) {
      audio.volume = world.muted() ? 0 : 0.8;
      if(audio.audible)audio.opponentShot(from);
      fx.worldFlash(from);lightImpact(from);
      fx.tracer(from, to, true);
      if (Math.hypot(to.x - o.x, to.y - o.y, to.z - o.z) > 1.5) fx.impact(to, { x: 0, y: 1, z: 0 }, "concrete");
    },
    /** One round now, along the view or at a point. Returns what it struck, for scripted checks. */
    shoot: fire,
    mountedRound(eye:V3,dir:V3,port:V3,scenery?:(origin:V3,direction:V3,limit:number)=>number|undefined){
      o.copy(eye);d.copy(dir);muzzle.copy(port);
      const w=weapons.minigun,shot=trace(w.reach,w.damage,false,false,true,true);
      const distance=scenery?.(o,d,shot.metres);
      audio.volume=world.muted()?0:.72;
      audio.playerShot(w.tone);
      if(distance!==undefined){
        const point={x:o.x+d.x*distance,y:o.y+d.y*distance,z:o.z+d.z*distance};
        fx.tracer(muzzle,point,true);
        return {...point,bystanders:0};
      }
      fx.tracer(muzzle,shot.point,true);
      if(!shot.struck)return;
      shot.act?.();
      fx.impact(shot.point,shot.normal,shot.surface,3);
      return {x:shot.point.x,y:shot.point.y,z:shot.point.z,bystanders:world.injuries.raidImpact(shot.point,d,shot.direct)};
    },
    /** One strike now, landing at once, as `shoot`. */
    punch(target?: V3) { throwStrike(); return punch(target); },
    fists,
    /** The strike thrown last. */
    thrown,
    /** A walker's punch lands on the player. */
    struck() {
      audio.volume=world.muted()?0:.8; audio.hurt();
      const side=Math.random()<.5?-1:1;jolt[0].v+=.85;jolt[1].v+=side*1.3;jolt[2].v+=side;
    },
    /** `onFoot` shows the weapon and takes the trigger. In a car it is put away. */
    update(dt: number, onFoot: boolean) {
      // A phone in the hand (fp-phone.ts) shows the arms where the fists are put away, in a story scene.
      const ready = onFoot || !!fists.pose;
      if (armed !== ready) { armed = ready; loseInput(); landing = -1; fists.cancel(); camera.near = ready ? 0.03 : near; camera.updateProjectionMatrix(); }
      if(!locked() || fists.pose) { queued=trigger=aiming=false; }
      const id=arms[held].weapon, hunting=id==="marksman";
      const previousBolt=boltLeft;
      boltLeft=Math.max(0,boltLeft-dt);
      const boltTravel=weapons.marksman.interval;
      if(hunting && armed && previousBolt>boltTravel*.72 && boltLeft<=boltTravel*.72)audio.bolt();
      const cycling=boltLeft>boltTravel*.12 && boltLeft<boltTravel*.82;
      const wantsAim=armed && aiming && reload<=0 && !(hunting && cycling);
      if(hunting) {
        aim=T.MathUtils.clamp(aim+(wantsAim ? dt/.17 : -dt/.085),0,1);
        const scale=1/(1-aim*(1-1/power));
        world.magnify(scale);
        scope.hidden=aim<.88;
        breath+=dt;
        steady=T.MathUtils.damp(steady,shiftKeys.size ? .055 : 1,9,dt);
        camera.rotateX(Math.sin(breath*1.63)*.0022*aim*steady);
        camera.rotateY(Math.sin(breath*.82)*.0015*aim*steady);
      } else aim+=((wantsAim?1:0)-aim)*Math.min(1,dt/tuning.adsTime*2);
      view.root.visible = armed && !!scope.hidden;
      sinceShot+=dt;thrown.ago+=dt;
      if(view.rotor)view.rotor.rotation.z+=dt*30*Math.exp(-7*sinceShot);
      if(id) {
        const w=weapons[id];
        if(reload>0 && (reload-=dt)<=0){const take=Math.min(w.magazine+(reloadEmpty?0:w.chamber)-ammo,reserve[held]);ammo+=take;reserve[held]-=take;}
        cooldown-=dt;
        while(armed && (queued || trigger && w.automatic) && cooldown<=0 && reload<=0 && (!hunting || boltLeft<=0)) {
          fire();queued=false;cooldown+=w.interval;
        }
        cooldown=Math.max(0,cooldown);
      } else {
        cooldown=Math.max(0,cooldown-dt);
        while(armed && (queued || trigger) && cooldown<=0) {
          const s=throwStrike();landing=s.contact;queued=false;cooldown+=s.interval;
          // A brawler in the way may see it coming and cover up.
          camera.getWorldPosition(o); camera.getWorldDirection(d); world.injuries.brace(o,d,fist.reach+.3);
        }
        if(landing>=0 && (landing-=dt)<0){landing=-1;punch();}
      }
      view.update({
        boltProgress: boltLeft ? 1-boltLeft/boltTravel : 0,
        dt, fov: camera.fov, aim, sprint: 0, low: low = T.MathUtils.damp(low, lowered && !aiming && sinceShot > 1.5 ? 1 : 0, 6, dt), reduce: 1, bobX: 0, bobY: 0, bobRoll: 0, lookX, lookY,
        reloading: reload > 0, reloadProgress: reloadSpan ? 1 - reload / reloadSpan : 0, reloadEmpty, empty: ammo === 0,
      });
      fists.update(dt, armed && !id);
      const [pitch, yaw, roll] = jolt.map(j => j.step(dt));
      // The view rocks a little with the boxer's chest.
      if (armed) { camera.rotateY(yaw); camera.rotateX(pitch); camera.rotateZ(roll - fists.sway * .04); }
      lookX = lookY = 0;
      if(pulseTime>0){
        pulseTime=Math.max(0,pulseTime-dt);
        pulse.intensity=pulsePeak*(pulseTime/pulseSpan)**2;
        pulseScore=pulseTime?pulseScore*Math.exp(-dt*16):0;
      }
      fx.update(dt, { debris: [] } as never, 1);
      audio.listen(camera.getWorldPosition(o), camera.getWorldDirection(d), up.set(0, 1, 0).applyQuaternion(camera.quaternion));
    },
    dispose() {
      canvas.removeEventListener("mousedown", press); window.removeEventListener("mouseup", release); document.removeEventListener("mousemove", move);
      window.removeEventListener("keydown", key); canvas.removeEventListener("contextmenu", menu);
      canvas.removeEventListener("wheel",zoom); window.removeEventListener("keyup",keyUp);
      window.removeEventListener("blur",loseInput); document.removeEventListener("pointerlockchange",lockChanged);
      lowerScope(); audio.dispose(); view.root.removeFromParent();
    },
  };
}
