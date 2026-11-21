// Chase camera. A critically damped spring follows a point behind the car, so it cannot overshoot or blow up.
// It swings toward the direction of travel in a slide, widens with speed and shakes with impact.
import RAPIER, { type World } from "@dimforge/rapier3d-compat";
import * as THREE from "three/webgpu";
import type { Car } from "../../drive/car";
import { CAR, WALL, groups } from "../../drive/math";

export class ChaseCamera {
  /** Look over the tail instead of the nose. */
  back = false;
  reduceMotion = false;
  /** Radians to swing round the car and a distance multiplier, for looking a car over. */
  orbit = 0;
  zoom = 1;
  private readonly position = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private heading = 0;
  private started = false;
  private fov = 62;
  private time = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly world: World) {}

  snap() { this.started = false; }

  update(dt: number, car: Car, at: THREE.Vector3) {
    this.time += dt;
    // Follow the nose at rest and lean toward where the car is actually going once it slides.
    const travel = car.speed > 4 ? Math.atan2(car.vel.x, -car.vel.z) : car.yaw, slide = THREE.MathUtils.clamp(car.drift * 0.55, 0, 0.55);
    let want = car.yaw + Math.atan2(Math.sin(travel - car.yaw), Math.cos(travel - car.yaw)) * slide + (this.back ? Math.PI : 0) + this.orbit;
    if (!this.started) this.heading = want;
    this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * (this.back ? 14 : 5.5));
    const speed01 = THREE.MathUtils.clamp(car.speed / 80, 0, 1), distance = (6.2 + speed01 * 1.6) * this.zoom, height = 2.1 + speed01 * 0.35;
    const target = new THREE.Vector3(at.x - Math.sin(this.heading) * distance, at.y + height, at.z + Math.cos(this.heading) * distance);
    // Pull in when a building is between the camera and the car.
    const from = { x: at.x, y: at.y + 1, z: at.z }, to = target.clone().sub(from as THREE.Vector3), length = to.length();
    const hit = this.world.castRay(new RAPIER.Ray(from, to.clone().divideScalar(length)), length, true, undefined, groups(CAR, WALL));
    if (hit && hit.timeOfImpact < length) target.lerpVectors(from as THREE.Vector3, target, Math.max(0.25, (hit.timeOfImpact - 0.3) / length));
    if (!this.started) { this.position.copy(target); this.velocity.set(0, 0, 0); this.started = true; }
    // Ride along at the car's speed first, so the spring only has to absorb acceleration and turns.
    // Without this the camera trails by twice the speed over the spring rate: ten metres at 160 km/h.
    this.position.addScaledVector(new THREE.Vector3(car.vel.x, car.vel.y, car.vel.z), dt);
    // Critically damped spring, closed form.
    const omega = 9, decay = Math.exp(-omega * dt), offset = this.position.clone().sub(target), temp = this.velocity.clone().addScaledVector(offset, omega).multiplyScalar(dt);
    this.velocity.sub(temp.clone().multiplyScalar(omega)).multiplyScalar(decay);
    this.position.copy(target).add(offset.add(temp).multiplyScalar(decay));
    if (!Number.isFinite(this.position.x) || this.position.distanceTo(target) > 60) { this.position.copy(target); this.velocity.set(0, 0, 0); }

    const shake = this.reduceMotion ? 0 : car.trauma * car.trauma * 0.5 + speed01 * speed01 * 0.02, t = this.time;
    this.camera.position.copy(this.position).add(new THREE.Vector3(Math.sin(t * 47) * shake, Math.sin(t * 61 + 1) * shake, Math.sin(t * 53 + 2) * shake));
    this.look.set(at.x + Math.sin(this.heading) * 4, at.y + 0.9, at.z - Math.cos(this.heading) * 4);
    this.camera.lookAt(this.look);
    const fov = 62 + (this.reduceMotion ? 6 : 18) * speed01 + (car.nosActive && !this.reduceMotion ? 7 : 0);
    this.fov += (fov - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
