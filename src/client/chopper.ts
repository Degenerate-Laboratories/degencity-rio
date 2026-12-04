// The police helicopter: out from three stars. It flies in from a distance, circles the player about 35 m up with
// its door gunner facing in, and fires bursts from a rotary gun whenever it has a clear line. It can be shot down:
// it spins in, explodes and another one comes out half a minute later if the heat is still up. A low-poly airframe
// drawn in code, white with a navy band and no markings.
import * as T from "three/webgpu";

type V3 = { x: number; y: number; z: number };
export interface ChopperWorld {
  ground(x: number, z: number, from?: number): number;
  /** Buildings and walls in plan. */
  solid(x: number, z: number, radius: number): boolean;
  /** Under a roof the crew can neither see nor hit anyone. */
  roofed?(x: number, z: number): boolean;
  /** A round's streak and report, from the gun to where it went. */
  shot(from: V3, to: V3): void;
  hurt(amount: number): void;
  boom(at: V3): void;
  /** Shot down: worth heat. */
  downed(): void;
}
const tough = 24, burstRounds = 14, orbit = 36, altitude = 34;
/** ponytail: buildings are taken to stand under 30 m, so the helicopter sees over anything at that height. Give
 * buildings heights when this matters. */
const roofs = 30;

export function airframe(openDoor=false) {
  const g = new T.Group(), white = new T.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.35, metalness: 0.3 });
  const navy = new T.MeshStandardMaterial({ color: 0x15264d, roughness: 0.45, metalness: 0.3 }), dark = new T.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.6, metalness: 0.5 });
  const glass = new T.MeshStandardMaterial({ color: 0x0b1420, roughness: 0.05, metalness: 0.9, envMapIntensity: 2 });
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if(openDoor){
    // Enclose the cockpit and tail bulkhead. The cabin between them has a floor, roof and open starboard side.
    add(new T.SphereGeometry(1,16,12).scale(1.14,1.02,1.15),white,0,.02,-1.42);
    add(new T.SphereGeometry(1,16,12).scale(1.12,.98,1.20),white,0,0,1.50);
    add(new T.BoxGeometry(2.28,.16,2.9),white,0,.97,0);
    add(new T.BoxGeometry(2.28,.16,3.1),navy,0,-.80,0);
    add(new T.BoxGeometry(.12,1.7,2.8),navy,-1.05,.08,0);
    for(const z of [-1.16,1.12])add(new T.BoxGeometry(.12,1.79,.13),dark,1.05,.10,z);
    add(new T.BoxGeometry(.65,.14,.72),dark,.30,-.28,.03);
  }else add(new T.SphereGeometry(1, 14, 10).scale(1.15, 1.05, 2.3), white, 0, 0, 0);
  add(new T.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.85, 1.3).rotateX(-Math.PI / 2.6), glass, 0, 0.15, -1.35);
  if(!openDoor)add(new T.BoxGeometry(2.36, 0.34, 3.6), navy, 0, -0.25, 0.1);
  add(new T.CylinderGeometry(0.14, 0.3, 5.2, 8).rotateX(Math.PI / 2), white, 0, 0.25, 4.3);
  add(new T.BoxGeometry(0.1, 1.3, 0.8), navy, 0, 0.85, 6.6);
  add(new T.BoxGeometry(1.6, 0.08, 0.5), navy, 0, 0.3, 6.1);
  for (const side of [-1, 1]) {
    add(new T.BoxGeometry(0.1, 0.1, 3.4), dark, side * 0.95, -1.35, 0);
    add(new T.BoxGeometry(0.08, 0.5, 0.08), dark, side * 0.85, -1.1, -0.8);
    add(new T.BoxGeometry(0.08, 0.5, 0.08), dark, side * 0.85, -1.1, 0.9);
  }
  add(new T.CylinderGeometry(0.12, 0.16, 0.5, 8), dark, 0, 1.25, 0);
  const rotor = new T.Group(), blade = new T.BoxGeometry(0.32, 0.04, 9.6);
  rotor.add(new T.Mesh(blade, dark), new T.Mesh(blade.clone().rotateY(Math.PI / 2), dark));
  rotor.position.y = 1.5; g.add(rotor);
  const tail = new T.Group();
  tail.add(new T.Mesh(new T.BoxGeometry(0.04, 1.5, 0.16), dark), new T.Mesh(new T.BoxGeometry(0.04, 0.16, 1.5), dark));
  tail.position.set(0.12, 0.9, 6.8); g.add(tail);
  const red = new T.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false }), blue = new T.MeshBasicMaterial({ color: 0x2a6bff, toneMapped: false });
  const beacons = [add(new T.SphereGeometry(0.12, 6, 4), red, -0.5, -0.8, -1.6), add(new T.SphereGeometry(0.12, 6, 4), blue, 0.5, -0.8, -1.6)];
  return { g, rotor, tail, beacons, parts: [white, navy, dark, glass, red, blue] };
}

export function createChopper(scene: T.Scene, world: ChopperWorld) {
  const frame = airframe(), body = frame.g;
  // The searchlight stays in the scene, dark when unused: adding or hiding a light makes WebGPU rebuild every
  // material in view, a stall of seconds.
  const light = new T.SpotLight(0xf2f6ff, 0, 140, 0.22, 0.5, 1.2);
  body.visible = false; scene.add(body, light, light.target);
  const pos = { x: 0, y: 0, z: 0 }, vel = { x: 0, y: 0, z: 0 };
  let phase: "gone" | "hunting" | "leaving" | "falling" = "gone", wait = 0, hp = tough, yaw = 0, spin = 0, angle = 0, cooldown = 4, rounds = 0, roundWait = 0, seen = false, blink = 0;

  function sees(to: V3) {
    if (world.roofed?.(to.x, to.z)) return false;
    const span = Math.hypot(to.x - pos.x, to.y - pos.y, to.z - pos.z);
    for (let d = 3; d < span - 1.5; d += 2) {
      const t = d / span, x = pos.x + (to.x - pos.x) * t, y = pos.y + (to.y - pos.y) * t, z = pos.z + (to.z - pos.z) * t;
      if (y < world.ground(x, z, y) + roofs && world.solid(x, z, 0.05)) return false;
    }
    return true;
  }
  function spawn(at: V3) {
    const a = Math.random() * Math.PI * 2;
    Object.assign(pos, { x: at.x + Math.cos(a) * 260, y: world.ground(at.x, at.z) + altitude + 40, z: at.z + Math.sin(a) * 260 });
    Object.assign(vel, { x: 0, y: 0, z: 0 });
    hp = tough; phase = "hunting"; cooldown = 5; rounds = 0; angle = a; body.visible = true;
  }

  return {
    get active() { return phase === "hunting"; },
    /** Where it is, for the radar and the rotor's sound. Undefined when it is not out. */
    get position() { return phase === "gone" ? undefined : pos; },
    /** True when its crew could see the player during the last update. */
    get spotted() { return seen; },
    /** `at` is the player's chest; `night` 0–1 lights the searchlight. */
    update(dt: number, at: V3, stars: number, speed: number, inCar: boolean, night: number) {
      seen = false;
      if (phase === "gone") { if (stars >= 3 && (wait -= dt) <= 0) spawn(at); else return; }
      if (phase === "hunting" && stars < 3) phase = "leaving";
      const ground = world.ground(pos.x, pos.z, pos.y);
      if (phase === "falling") {
        vel.y -= 14 * dt; spin += dt * 7;
        pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
        if (pos.y < ground + 1.2) { world.boom({ x: pos.x, y: ground, z: pos.z }); phase = "gone"; body.visible = false; wait = 30; light.intensity = 0; }
      } else {
        // Circle the player with the gunner's side (the right) turned in, or climb away once the heat drops.
        let goal: V3;
        if (phase === "leaving") {
          const dx = pos.x - at.x, dz = pos.z - at.z, d = Math.hypot(dx, dz) || 1;
          goal = { x: pos.x + dx / d * 80, y: pos.y + 10, z: pos.z + dz / d * 80 };
          if (d > 420) { phase = "gone"; body.visible = false; light.intensity = 0; wait = 6; return; }
        } else {
          angle += dt * 0.22;
          goal = { x: at.x + Math.cos(angle) * orbit, y: world.ground(at.x, at.z, at.y) + altitude, z: at.z + Math.sin(angle) * orbit };
        }
        const dx = goal.x - pos.x, dy = goal.y - pos.y, dz = goal.z - pos.z, d = Math.hypot(dx, dy, dz) || 1, top = Math.min(32, d * 0.8);
        const k = Math.min(1, dt * 0.9);
        vel.x += (dx / d * top - vel.x) * k; vel.y += (dy / d * top - vel.y) * k; vel.z += (dz / d * top - vel.z) * k;
        pos.x += vel.x * dt; pos.y = Math.max(pos.y + vel.y * dt, ground + 22); pos.z += vel.z * dt;
        const face = Math.atan2(at.x - pos.x, -(at.z - pos.z)) - Math.PI / 2;
        yaw += Math.atan2(Math.sin(face - yaw), Math.cos(face - yaw)) * Math.min(1, dt * 1.5);
      }
      // Lean into the way it is flying.
      const fx = Math.sin(yaw), fz = -Math.cos(yaw), ahead = vel.x * fx + vel.z * fz, across = vel.x * Math.cos(yaw) + vel.z * Math.sin(yaw);
      body.position.set(pos.x, pos.y, pos.z);
      body.rotation.set(-ahead * 0.012, -(yaw + spin), -across * 0.012, "YXZ");
      frame.rotor.rotation.y += dt * 42; frame.tail.rotation.x += dt * 60;
      blink += dt; frame.beacons[0].visible = blink % 0.6 < 0.3; frame.beacons[1].visible = !frame.beacons[0].visible;
      light.intensity = phase === "hunting" ? 2600 * night : 0;
      light.position.set(pos.x, pos.y - 1, pos.z); light.target.position.set(at.x, at.y - 1.4, at.z);
      if (phase !== "hunting") return;

      // The door gun: a burst of rounds at a few seconds' interval while it can see the player within range.
      const far = Math.hypot(at.x - pos.x, at.y - pos.y, at.z - pos.z);
      seen = far < 150 && sees(at);
      cooldown -= dt;
      if (rounds === 0 && cooldown <= 0 && seen && far < 115) { rounds = burstRounds; roundWait = 0; cooldown = 3.4; }
      // A burst started outside stops once the player is under a roof.
      if (rounds > 0 && world.roofed?.(at.x, at.z)) rounds = 0;
      if (rounds > 0 && (roundWait -= dt) <= 0) {
        rounds--; roundWait = 1 / 18;
        const muzzle = { x: pos.x + Math.cos(yaw) * 1.3, y: pos.y - 0.5, z: pos.z + Math.sin(yaw) * 1.3 };
        const hit = Math.random() < (inCar ? 0.1 : 0.14) * (speed > 12 ? 0.5 : 1) * Math.max(0.35, 1 - far / 160);
        world.shot(muzzle, hit ? at : { x: at.x + (Math.random() - 0.5) * 6, y: world.ground(at.x, at.z, at.y), z: at.z + (Math.random() - 0.5) * 6 });
        if (hit) world.hurt(inCar ? 3 : 5);
      }
    },
    /** The rounds left in a burst that has just started, for its sound. */
    get firing() { return rounds === burstRounds - 1; },
    /** A round from the player along a ray: the distance to the airframe if it is struck. */
    hit(o: V3, d: V3, reach: number) {
      if (phase !== "hunting" && phase !== "leaving") return undefined;
      const ox = o.x - pos.x, oy = o.y - pos.y, oz = o.z - pos.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - 2.6 * 2.6;
      const disc = b * b - c;
      if (disc < 0) return undefined;
      const t = -b - Math.sqrt(disc);
      return t > 0 && t < reach ? t : undefined;
    },
    /** One round lands on it. Enough of them bring it down. */
    damage() {
      if (phase !== "hunting" && phase !== "leaving") return;
      if (--hp <= 0) { phase = "falling"; vel.y = 2; world.downed(); }
    },
    clear() { phase = "gone"; body.visible = false; light.intensity = 0; wait = 0; },
    dispose() { body.removeFromParent(); light.removeFromParent(); light.target.removeFromParent(); frame.parts.forEach(m => m.dispose()); body.traverse(n => (n as T.Mesh).geometry?.dispose()); },
  };
}
