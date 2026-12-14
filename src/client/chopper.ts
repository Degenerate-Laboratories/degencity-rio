// The police helicopter: out from three stars. It flies in from a distance, circles the player about 35 m up with
// its door gunner facing in, and fires bursts from a rotary gun whenever it has a clear line. It can be shot down:
// it spins in, explodes and another one comes out half a minute later if the heat is still up.
import * as T from "three/webgpu";
import {airframe} from "./assets/dopa/airframe";
export {airframe};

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

export function createChopper(scene: T.Scene, world: ChopperWorld) {
  const frame = airframe(false,true), body = frame.g;
  frame.rotorBlur(1);
  // The searchlight stays in the scene, dark when unused: adding or hiding a light makes WebGPU rebuild every
  // material in view, a stall of seconds.
  const light = new T.SpotLight(0xf2f6ff, 0, 140, 0.22, 0.5, 1.2);
  const beam=new T.Mesh(new T.CylinderGeometry(.25,6,1,20,1,true),new T.MeshBasicMaterial({
    color:0xc9e3ff,opacity:.10,transparent:true,depthWrite:false,side:T.DoubleSide,
  }));
  beam.name="Coastal patrol searchlight";beam.visible=false;
  const beamAxis=new T.Vector3(0,1,0),beamDirection=new T.Vector3();
  body.visible = false; scene.add(body, light, light.target,beam);
  const lastSeen={x:0,y:0,z:0};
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
  function spawn(at: V3, coastal:boolean) {
    // Sweep into view from the Forte on the southbound run. On the streets
    // the approach still varies from one pursuit to the next.
    const a = coastal ? 1.3 : Math.random() * Math.PI * 2;
    Object.assign(pos, { x: at.x + Math.cos(a) * 260, y: world.ground(at.x, at.z) + altitude + 40, z: at.z + Math.sin(a) * 260 });
    Object.assign(vel, { x: 0, y: 0, z: 0 });
    Object.assign(lastSeen,at);
    hp = tough; phase = "hunting"; cooldown = 5; rounds = 0; angle = a; body.visible = true;
  }

  return {
    get active() { return phase === "hunting"; },
    /** Where it is, for the radar and the rotor's sound. Undefined when it is not out. */
    get position() { return phase === "gone" ? undefined : pos; },
    /** True when its crew could see the player during the last update. */
    get spotted() { return seen; },
    /** `at` is the player's chest; `night` 0–1 lights the searchlight. */
    update(dt: number, at: V3, stars: number, speed: number, inCar: boolean, night: number, marine?:{screened:boolean;stray?:()=>V3|undefined}) {
      seen = false;
      if (phase === "gone") { if (stars >= 3 && (wait -= dt) <= 0) spawn(at,!!marine); else return; }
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
          if(!marine?.screened)Object.assign(lastSeen,at);
          const target=marine?.screened?lastSeen:at;
          const height=marine?Math.max(0,target.y):world.ground(target.x,target.z,target.y);
          goal = { x: target.x + Math.cos(angle) * orbit, y: height + altitude, z: target.z + Math.sin(angle) * orbit };
        }
        const dx = goal.x - pos.x, dy = goal.y - pos.y, dz = goal.z - pos.z, d = Math.hypot(dx, dy, dz) || 1, top = Math.min(marine?54:32, d * 0.8);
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
      light.intensity = phase === "hunting" && !marine?.screened ? 2600 * (marine?Math.max(.7,night):night) : 0;
      light.position.set(pos.x, pos.y - 1, pos.z); light.target.position.set(at.x, at.y - 1.4, at.z);
      beam.visible=!!marine&&!marine.screened&&phase==="hunting"&&light.position.distanceTo(light.target.position)<150;
      if(beam.visible){
        beam.position.copy(light.position).lerp(light.target.position,.5);
        beamDirection.subVectors(light.position,light.target.position);
        beam.scale.y=beamDirection.length();
        beam.quaternion.setFromUnitVectors(beamAxis,beamDirection.normalize());
      }
      if (phase !== "hunting") return;

      // The door gun: a burst of rounds at a few seconds' interval while it can see the player within range.
      const far = Math.hypot(at.x - pos.x, at.y - pos.y, at.z - pos.z);
      seen = !marine?.screened && far < 150 && (!!marine || sees(at));
      cooldown -= dt;
      if (rounds === 0 && cooldown <= 0 && seen && far < 115) { rounds = burstRounds; roundWait = 0; cooldown = 3.4; }
      // A burst started outside stops once the player is under a roof.
      if (rounds > 0 && (marine?.screened||world.roofed?.(at.x, at.z))) rounds = 0;
      if (rounds > 0 && (roundWait -= dt) <= 0) {
        rounds--; roundWait = 1 / 18;
        const muzzle = { x: pos.x + Math.cos(yaw) * 1.3, y: pos.y - 0.5, z: pos.z + Math.sin(yaw) * 1.3 };
        const hit = Math.random() < (inCar ? 0.1 : 0.14) * (speed > 12 ? 0.5 : 1) * Math.max(0.35, 1 - far / 160);
        world.shot(muzzle, hit ? at : marine?.stray?.() ?? { x: at.x + (Math.random() - 0.5) * 6, y: world.ground(at.x, at.z, at.y), z: at.z + (Math.random() - 0.5) * 6 });
        if (hit) world.hurt(marine ? 1.4 : inCar ? 3 : 5);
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
    clear() { phase = "gone"; body.visible = false; light.intensity = 0; beam.visible=false; wait = 0; },
    dispose() { frame.dispose(); light.removeFromParent(); light.target.removeFromParent(); beam.removeFromParent();beam.geometry.dispose();beam.material.dispose(); },
  };
}
