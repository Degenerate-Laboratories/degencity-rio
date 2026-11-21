// The combat gym's sidearm in the open city. On foot, the first-person rig, its sound and its effects come
// from src/gyms/combat unchanged. A shot is one ray answered by everything the city holds: the car's physics
// world (road, loose and standing furniture, fallen bodies, wrecks), walkers, traffic, terrain and buildings.
// Whatever it reaches reacts as it does to the car: furniture breaks loose, a walker falls, a vehicle is knocked
// out of its lane, and the street's witnesses raise the heat.
import RAPIER from "@dimforge/rapier3d-compat";
import * as T from "three/webgpu";
import type { CityDrive } from "../drive/city";
import { loadModel } from "../gyms/combat/assets";
import { GymAudio } from "../gyms/combat/audio";
import type { Surface } from "../gyms/combat/court";
import { Effects } from "../gyms/combat/fx";
import { tuning } from "../gyms/combat/sim";
import { ViewModel } from "../gyms/combat/viewmodel";
import type { TrafficCar } from "../world/traffic";
import { dimensions } from "../world/traffic-fleet";

export interface GunWorld {
  drive: CityDrive;
  traffic: { near(x: number, z: number, radius: number): TrafficCar[] };
  /** Knock a traffic car out of its lane into the physics world. */
  wreck(car: TrafficCar): RAPIER.RigidBody;
  /** Buildings and walls. */
  solid(x: number, z: number, radius: number): boolean;
  ground(x: number, z: number, from: number): number;
  mayhem(points: number): void;
  muted(): boolean;
  /** Something in the air a round can strike (the police helicopter): distance along the ray, and what a hit does. */
  air?: { hit(o: V3, d: V3, reach: number): number | undefined; damage(): void };
  /** A round has been fired from here: the street reacts. */
  fired?(at: V3): void;
}
type V3 = { x: number; y: number; z: number };
const reach = 140, metal = new Set(["lamp", "signal", "sign", "hydrant", "bin", "barrier", "cart"]);
/**
 * What the player can carry. Both guns use the combat gym's sidearm model and rig; the machine pistol is the same
 * frame firing automatic from a longer magazine with a wider spread. Locked slots are shown on the wheel for later.
 */
export const arms = [
  { id: "unarmed", name: "Desarmado", magazine: 0, interval: 0, spread: 0 },
  { id: "pistol", name: "Pistola", magazine: tuning.magazine, interval: tuning.fireInterval, spread: 0.012 },
  { id: "machine", name: "Metralhadora", magazine: 30, interval: 60 / 950, spread: 0.034 },
  { id: "shotgun", name: "Escopeta", magazine: 0, interval: 0, spread: 0, locked: true },
  { id: "rifle", name: "Fuzil", magazine: 0, interval: 0, spread: 0, locked: true },
  { id: "throw", name: "Arremesso", magazine: 0, interval: 0, spread: 0, locked: true },
];

export async function createCityGun(scene: T.Scene, camera: T.PerspectiveCamera, canvas: HTMLCanvasElement, world: GunWorld) {
  const audio = new GymAudio(), [sidearm] = await Promise.all([loadModel("p226"), audio.load()]);
  const view = new ViewModel(sidearm.scene), lights = [0, 1].map(() => new T.PointLight(0xffc27a, 0, 9, 1.8));
  scene.add(camera, ...lights);
  camera.add(view.root);
  const fx = new Effects(scene, lights);
  fx.mountFlash(0, view.muzzleNode, 0.44);
  const street = world.drive.sim.street, physics = world.drive.sim.world, near = camera.near;
  const rounds = arms.map(a => a.magazine);
  let held = 1, ammo = rounds[held], cooldown = 0, reload = 0, reloadSpan = 0, reloadEmpty = false, trigger = false, aiming = false, aim = 0, lookX = 0, lookY = 0, armed = false;
  const o = new T.Vector3(), d = new T.Vector3(), muzzle = new T.Vector3(), up = new T.Vector3();

  const locked = () => document.pointerLockElement === canvas;
  const press = (event: MouseEvent) => { if (!armed || !locked()) return; if (event.button === 0) trigger = true; if (event.button === 2) aiming = true; audio.resume(); };
  const release = (event: MouseEvent) => { if (event.button === 0) trigger = false; if (event.button === 2) aiming = false; };
  const move = (event: MouseEvent) => { if (locked()) { lookX += event.movementX; lookY += event.movementY; } };
  const key = (event: KeyboardEvent) => { if (event.code === "KeyR" && armed && !event.repeat) startReload(); };
  const menu = (event: Event) => event.preventDefault();
  canvas.addEventListener("mousedown", press); window.addEventListener("mouseup", release); document.addEventListener("mousemove", move);
  window.addEventListener("keydown", key); canvas.addEventListener("contextmenu", menu);

  function startReload() {
    if (reload > 0 || ammo === arms[held].magazine) return;
    reloadEmpty = ammo === 0; reload = reloadSpan = reloadEmpty ? tuning.reloadEmpty : tuning.reload;
    audio.reload(reloadEmpty, reloadSpan);
  }

  /** The nearest thing along the ray, and what to do to it. */
  function trace() {
    let best = reach, normal: V3 = { x: -d.x, y: -d.y, z: -d.z }, surface: Surface = "concrete", act: (() => void) | undefined;
    const at = (t: number): V3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });
    // 1. The physics world.
    const hit = physics.castRayAndGetNormal(new RAPIER.Ray(o, d), best, true);
    if (hit) {
      // The road itself is a collider with no body.
      const body = hit.collider.parent(), handle = body?.handle, point = at(hit.timeOfImpact);
      best = hit.timeOfImpact; normal = hit.normal;
      const prop = body ? street.props.findIndex(p => !p.gone && p.body.handle === handle) : -1;
      const fallen = prop < 0 && street.peds.some(p => p.parts.some(part => part.handle === handle));
      if (body && prop >= 0) {
        const kind = street.props[prop].kind;
        surface = metal.has(kind) ? "metal" : "wood";
        act = () => {
          if (street.knockProp(prop, { x: d.x * 5, y: 2.5, z: d.z * 5 })) world.mayhem(kind === "lamp" || kind === "signal" ? 2 : 1);
          else body.applyImpulseAtPoint({ x: d.x * 30, y: d.y * 30 + 8, z: d.z * 30 }, point, true);
        };
      } else if (body?.isDynamic()) {
        surface = fallen ? "body" : "metal";
        act = () => body.applyImpulseAtPoint({ x: d.x * (fallen ? 25 : 220), y: d.y * 25 + (fallen ? 6 : 40), z: d.z * (fallen ? 25 : 220) }, point, true);
      }
    }
    // 2. Walkers: an upright cylinder each.
    street.peds.forEach((ped, i) => {
      if (ped.state !== "walk") return;
      const dx = ped.x - o.x, dz = ped.z - o.z, flat = Math.hypot(d.x, d.z) || 1e-6, t = (dx * d.x + dz * d.z) / (flat * flat);
      if (t < 0.3 || t >= best) return;
      const y = o.y + d.y * t - ped.y;
      if (Math.hypot(o.x + d.x * t - ped.x, o.z + d.z * t - ped.z) > 0.3 || y < 0 || y > 1.78) return;
      best = t; surface = "body"; normal = { x: -d.x, y: 0, z: -d.z };
      act = () => { if (street.knockPed(i, { x: d.x * 3.5, y: 1.2, z: d.z * 3.5 })) world.mayhem(6); };
    });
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
      act = size.mass > 3000 ? undefined : () => { const body = world.wreck(car), k = body.collider(0).mass() / size.mass; body.applyImpulseAtPoint({ x: d.x * 260 * k, y: 60 * k, z: d.z * 260 * k }, at(enter), true); };
    }
    // 4. The helicopter, a sphere in the air.
    const aloft = world.air?.hit(o, d, best);
    if (aloft !== undefined) { best = aloft; surface = "metal"; normal = { x: -d.x, y: -d.y, z: -d.z }; act = () => world.air!.damage(); }
    // 5. Terrain and buildings, which are not in the physics world.
    // ponytail: a building is solid at any height, so a shot over a low wall stops at it. Give walls heights when cover matters.
    for (let t = 1; t < best; t += 0.6) {
      const p = at(t), ground = world.ground(p.x, p.z, p.y + 1);
      if (p.y > ground && !world.solid(p.x, p.z, 0.05)) continue;
      best = t; surface = p.y <= ground ? "concrete" : "plaster"; act = undefined;
      normal = p.y <= ground ? { x: 0, y: 1, z: 0 } : { x: -d.x, y: 0, z: -d.z };
      break;
    }
    return { point: at(best), normal, surface, act, struck: best < reach, metres: best };
  }

  /** One round along the view, or straight at `target` for a scripted check. */
  function fire(target?: V3) {
    if (ammo === 0) { audio.dry(); trigger = false; startReload(); return; }
    ammo--; cooldown = arms[held].interval;
    camera.getWorldPosition(o); camera.getWorldDirection(d);
    const spread = target ? 0 : arms[held].spread * (1 - 0.7 * aim);
    if (target) d.set(target.x - o.x, target.y - o.y, target.z - o.z);
    d.x += (Math.random() - 0.5) * spread; d.y += (Math.random() - 0.5) * spread; d.z += (Math.random() - 0.5) * spread; d.normalize();
    const shot = trace();
    view.fire(ammo === 0, aim);
    audio.volume = world.muted() ? 0 : 0.8;
    audio.playerShot();
    view.muzzleWorld(muzzle);
    fx.flash(0, muzzle, 18);
    fx.tracer(muzzle, shot.point, false);
    if (shot.struck) { fx.impact(shot.point, shot.normal, shot.surface); audio.impact(shot.surface, shot.point); }
    shot.act?.();
    world.mayhem(0.5);   // gunfire is heard
    world.fired?.(o);
    return shot.struck ? `${shot.surface} at ${shot.metres.toFixed(1)} m` : "nothing";
  }

  return {
    get ammo() { return ammo; },
    /** The wheel's slots, with rounds left in each magazine. */
    weapons() { return arms.map((a, i) => ({ id: a.id, name: a.name, locked: a.locked, magazine: a.magazine || undefined, ammo: i === held ? ammo : rounds[i] })); },
    get held() { return held; },
    /** Take a weapon from the wheel. Its magazine is as it was left. */
    equip(i: number) {
      if (!arms[i] || arms[i].locked || i === held) return;
      rounds[held] = ammo; held = i; ammo = rounds[i]; reload = 0; trigger = aiming = false;
    },
    /** Someone else's round: its report from where it was fired and its streak to where it went. */
    incoming(from: V3, to: V3) {
      audio.volume = world.muted() ? 0 : 0.8;
      audio.opponentShot(from);
      fx.tracer(from, to, true);
      if (Math.hypot(to.x - o.x, to.y - o.y, to.z - o.z) > 1.5) fx.impact(to, { x: 0, y: 1, z: 0 }, "concrete");
    },
    /** One round now, along the view or at a point. Returns what it struck, for scripted checks. */
    shoot: fire,
    /** `onFoot` shows the weapon and takes the trigger. In a car it is put away. */
    update(dt: number, onFoot: boolean) {
      const ready = onFoot && held !== 0;
      if (armed !== ready) { armed = ready; trigger = aiming = false; camera.near = onFoot ? 0.03 : near; camera.updateProjectionMatrix(); }
      view.root.visible = armed;
      aim += ((aiming && reload <= 0 ? 1 : 0) - aim) * Math.min(1, dt / tuning.adsTime * 2);
      cooldown -= dt;
      if (reload > 0 && (reload -= dt) <= 0) ammo = arms[held].magazine;
      if (armed && trigger && cooldown <= 0 && reload <= 0) fire();
      view.update({
        dt, fov: camera.fov, aim, sprint: 0, reduce: 1, bobX: 0, bobY: 0, bobRoll: 0, lookX, lookY,
        reloading: reload > 0, reloadProgress: reloadSpan ? 1 - reload / reloadSpan : 0, reloadEmpty, empty: ammo === 0,
      });
      lookX = lookY = 0;
      fx.update(dt, { debris: [] } as never, 1);
      audio.listen(camera.getWorldPosition(o), camera.getWorldDirection(d), up.set(0, 1, 0).applyQuaternion(camera.quaternion));
    },
    dispose() {
      canvas.removeEventListener("mousedown", press); window.removeEventListener("mouseup", release); document.removeEventListener("mousemove", move);
      window.removeEventListener("keydown", key); canvas.removeEventListener("contextmenu", menu);
      view.root.removeFromParent();
    },
  };
}
