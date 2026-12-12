// The story's camera. While it holds a shot it writes the game camera's position, aim and field of view every
// frame, after the world controller, and release() hands the camera back with the field of view it had.
import type { PerspectiveCamera } from "three/webgpu";
import type { CameraRig, CarMount, Ride, Shot } from "./types";

type Triple = readonly [x: number, y: number, z: number];

/**
 * A camera on the story car, in the car's own frame in metres: x toward the driver's side (the hatchback is
 * left-hand drive, so the car's left), y up from the road under the wheels, z forward from the middle of the car.
 * The same frame as the hatchback model, whose cabin runs from the tailgate glass at z -1.78 to the foot of the
 * windshield at z 0.99, between side glass at x ±0.81 leaning in to ±0.67 under a roof at y 1.40. Front heads sit
 * about (±0.39, 1.17, 0.12), rear heads about (±0.39, 1.17, -1.12).
 */
export interface Mount {
  at: Triple;
  look: Triple;
  /** Left out, the shot uses the field of view the game had. */
  fov?: number;
  /** Stands in the world where `at` was when the cut was made, and turns to keep `look` in frame. */
  planted?: boolean;
}

export const carMounts: Record<CarMount, Mount> = {
  // On the hood, looking back through the windshield: driver and front passenger side by side.
  C1: { at: [0, 1.32, 1.35], look: [0, 1.15, 0.1] },
  // Inside the passenger-side pillar: the driver's face in three-quarter, the driver's window behind.
  C2: { at: [-0.58, 1.18, 0.52], look: [0.39, 1.15, 0.1], fov: 60 },
  // Inside the driver-side pillar, above the steering wheel: the front passenger's face, the far window behind.
  C3: { at: [0.58, 1.2, 0.56], look: [-0.39, 1.2, 0.1], fov: 60 },
  // Between the front headrests, looking back: both rear seats and the tailgate glass.
  C4: { at: [0, 1.2, -0.08], look: [0, 1.08, -1.2], fov: 68 },
  // From the rear seat beside the driver's headrest: the driver's shoulder, the wheel and the road ahead.
  C5: { at: [0.08, 1.3, -0.5], look: [0.3, 1.1, 3], fov: 68 },
  // Outside, level with the driver's window and a little ahead of it: the driver through the glass, street behind.
  C6: { at: [1.9, 1.2, 0.7], look: [0.39, 1.12, 0.1] },
  // High behind the car: its roof low in frame, the street and the city ahead of it.
  C7: { at: [0, 5.2, -10.5], look: [0, 1.4, 5] },
  // On the kerb ahead of the passenger doors at standing height: the whole car, for doors opening and closing.
  C8: { at: [-3.4, 1.65, 5.5], look: [0, 0.9, 0], planted: true },
};

export function createCameraRig(camera: PerspectiveCamera, ground: (x: number, z: number, from?: number) => number): CameraRig {
  let shot: Shot | undefined, car: Ride | undefined;
  const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  let found = camera.fov;
  let pushed = 0, moved = 0, angle = 0, planted: Triple | undefined;

  // A point in the car's frame, in the world. The ride's y is about half a metre above the road.
  function fromCar([x, y, z]: Triple): Triple {
    const { pose } = car!, sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
    return [pose.x + z * sin - x * cos, pose.y - 0.5 + y, pose.z - z * cos - x * sin];
  }

  function write(dt: number) {
    if (!shot) return;
    let at: Triple, look: Triple, fov = shot.fov;
    if (shot.kind === "fixed") {
      const dx = shot.look.x - shot.x, dy = shot.look.y - shot.y, dz = shot.look.z - shot.z, far = Math.hypot(dx, dy, dz);
      if (!reduced?.matches) pushed = Math.min(pushed + (shot.push ?? 0) * dt, Math.max(0, far - 2));
      const t = far > 0 ? pushed / far : 0;
      at = [shot.x + dx * t, shot.y + dy * t, shot.z + dz * t];
      look = [shot.look.x, shot.look.y, shot.look.z];
      const to = shot.to;
      // A scene opens on its first framing. Its dialogue line or action supplies
      // the duration and starts the move. Retain pans that follow a moving actor.
      const following = to && (shot.look.x !== to.look.x || shot.look.y !== to.look.y || shot.look.z !== to.look.z);
      if (to && shot.over !== undefined && (!reduced?.matches || following)) {
        moved += dt;
        const u = shot.over ? Math.min(1, moved / shot.over) : 1, k = u * u * (3 - 2 * u), mix = (a: number, b: number) => a + (b - a) * k;
        at = [mix(at[0], to.x), mix(at[1], to.y), mix(at[2], to.z)];
        look = [mix(look[0], to.look.x), mix(look[1], to.look.y), mix(look[2], to.look.z)];
        if (to.fov !== undefined) fov = mix(fov ?? found, to.fov);
      }
    } else if (shot.kind === "orbit") {
      if (!reduced?.matches) angle += shot.rate * dt;
      const c = shot.centre;
      at = [c.x + Math.sin(angle) * shot.radius, c.y + shot.height, c.z - Math.cos(angle) * shot.radius];
      look = [c.x, c.y, c.z];
    } else {
      if (!car) return;
      const mount = carMounts[shot.mount];
      at = mount.planted ? planted ??= fromCar(mount.at) : fromCar(mount.at);
      look = fromCar(mount.look);
      fov ??= mount.fov;
    }
    camera.position.set(at[0], Math.max(at[1], ground(at[0], at[2], at[1]) + 0.3), at[2]);
    camera.lookAt(look[0], look[1], look[2]);
    fov ??= found;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  return {
    get active() { return shot !== undefined; },
    cut(next, ride) {
      // Neighbouring lines can share one authored move. The director copies
      // the shot to give it a line duration, keeping both framing references.
      if (shot?.kind === "fixed" && shot.to && shot.over !== undefined && next.kind === "fixed" &&
          shot.look === next.look && shot.to === next.to && shot.x === next.x && shot.y === next.y && shot.z === next.z) return;
      if (!shot) found = camera.fov;
      shot = next; car = ride;
      pushed = moved = 0; planted = undefined;
      // An orbit starts from the side of the centre the camera is already on.
      if (next.kind === "orbit") angle = Math.atan2(camera.position.x - next.centre.x, next.centre.z - camera.position.z);
      write(0);
    },
    update(dt) { write(dt); },
    release() {
      if (!shot) return;
      shot = car = undefined;
      if (camera.fov !== found) { camera.fov = found; camera.updateProjectionMatrix(); }
    },
  };
}
