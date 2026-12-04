// The story car: the hatchback driven along a route on rails, at the speed its corners allow up to a cruising cap.
// It starts at rest on the first point and stops on the last.
import type { Object3D } from "three/webgpu";
import { createCarArt } from "../world/driving-art";
import { CastPerson } from "../client/cast-person";
import type { CoursePoint, Ride, Seat } from "./types";

// A passenger's ride, not a lap: sideways grip, braking and pull in m/s², and the least it rolls at in m/s.
// Grip is held against the mean curve over about 32 m, so the tightest part of a street corner pulls about twice it.
const GRIP = 1.6, BRAKE = 2.5, PULL = 2, CREEP = .5;

export function createRide(scene: Object3D, points: CoursePoint[], ground: (x: number, z: number, from?: number) => number, cruise = 15, seats: Record<string,Seat> = {}): Ride {
  const n = points.length, art = createCarArt();
  scene.add(art.group);
  const actors: Record<string,string> = {"LÉO":"leo", LIA:"lia", NANDO:"nando", BIA:"bia", DANI:"dani", SERGINHO:"serginho"};
  const occupants:CastPerson[] = [];
  for (const [speaker, seat] of Object.entries(seats)) {
    const id=actors[speaker];
    if (!id) continue;
    const person=new CastPerson(id,"story passenger",art.cabin);
    person.pose="seat"; person.forced=true;
    person.root.position.set(seat==="driver" || seat==="rearLeft" ? .39 : -.39, id==="lia" ? -.41 : 0,
      seat==="driver" || seat==="front" ? .1 : -1.12);
    occupants.push(person);
  }
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))];
  const gap = (i: number) => Math.hypot(at(i + 1).x - at(i).x, at(i + 1).z - at(i).z) || 1;
  const heading = (i: number) => Math.atan2(at(i + 1).x - at(i - 1).x, -(at(i + 1).z - at(i - 1).z));
  const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  // Metres from the start to each point.
  const along = [0];
  for (let i = 0; i < n - 1; i++) along.push(along[i] + gap(i));
  const total = along[n - 1];
  // The square of the fastest each point's curve allows, then of what braking and the engine allow between points.
  // Squares, because a steady brake or pull changes speed squared evenly with distance.
  const limit = points.map((_, i) => GRIP / Math.max(1e-4, Math.abs(turn(heading(i - 2), heading(i + 2))) / (gap(i - 2) + gap(i - 1) + gap(i) + gap(i + 1))));
  limit[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) limit[i] = Math.min(limit[i], limit[i + 1] + 2 * BRAKE * gap(i));
  for (let i = 1; i < n; i++) limit[i] = Math.min(limit[i], limit[i - 1] + 2 * PULL * gap(i - 1));

  let travelled = 0, index = 0, speed = 0, y = points[0].y;
  const motion = { x: points[0].x, z: points[0].z, yaw: heading(0), vx: 0, vz: 0, yawRate: 0, steerAngle: 0, forwardSpeed: 0, distance: 0, lateralAcceleration: 0, longitudinalAcceleration: 0 };
  const part = () => (travelled - along[index]) / gap(index);
  function move(to: number) {
    if (to < travelled) index = 0;
    travelled = to;
    while (index < n - 2 && travelled >= along[index + 1]) index++;
  }
  // The speed the road allows here: the cruising cap, less for a corner or the stop ahead, and nothing at the end.
  const allowed = () => travelled >= total ? 0 : Math.min(ride.cruise, Math.max(CREEP, Math.sqrt(limit[index] + (limit[index + 1] - limit[index]) * part())));
  // Poses the car where it has got to. A `dt` of zero snaps the model there instead of easing its lean.
  function place(dt: number, before = speed) {
    const a = at(index), b = at(index + 1), t = part(), was = motion.yaw;
    motion.x = a.x + (b.x - a.x) * t;
    motion.z = a.z + (b.z - a.z) * t;
    y = a.y + (b.y - a.y) * t;
    motion.yaw = heading(index) + turn(heading(index), heading(index + 1)) * t;
    motion.yawRate = dt ? turn(was, motion.yaw) / dt : 0;
    motion.steerAngle = Math.max(-.5, Math.min(.5, motion.yawRate * 2.6 / Math.max(speed, 4)));
    motion.vx = Math.sin(motion.yaw) * speed;
    motion.vz = -Math.cos(motion.yaw) * speed;
    motion.forwardSpeed = speed;
    motion.distance = travelled;
    motion.lateralAcceleration = motion.yawRate * speed;
    motion.longitudinalAcceleration = dt ? (speed - before) / dt : 0;
    art.update(motion, { groundHeight: (x, z) => ground(x, z, y), canMove: () => true }, dt);
  }

  const ride: Ride = {
    group: art.group,
    cruise,
    get pose() { return { x: motion.x, y: y + .5, z: motion.z, yaw: motion.yaw, speed }; },
    get progress() { return travelled / total; },
    get done() { return travelled >= total; },
    jumpTo(fraction) {
      move(Math.max(0, Math.min(1, fraction)) * total);
      speed = allowed();
      place(0);
    },
    update(dt) {
      const target = allowed(), before = speed;
      speed = speed < target ? Math.min(target, speed + PULL * dt) : Math.max(target, speed - BRAKE * dt);
      move(Math.min(total, travelled + speed * dt));
      if (travelled >= total) speed = 0;
      place(dt, before);
    },
    dispose() { for(const person of occupants)person.dispose(); art.dispose(); },
  };
  place(0);
  return ride;
}
