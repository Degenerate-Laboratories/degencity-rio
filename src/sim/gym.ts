import RAPIER, { type Collider, type KinematicCharacterController, type RigidBody } from "@dimforge/rapier3d-compat";
import { vehicleCondition } from "../content/vehicle-damage";
import { gymAimTarget, gymBounds, gymCarSpawn, gymCover, gymObserver, gymSolids, gymSpawn, type Point3 } from "./gym-layout";

export const gymStepTime = 1 / 30;
const identity = { x: 0, y: 0, z: 0, w: 1 };
const standingHeight = 1.77;
const crouchingHeight = 1.1;
const radius = 0.31;
const collisionGap = 0.025;
const speedToKmh = 3.6;
const searchSeconds = [0, 12, 18, 24, 32, 42];
const clamp = (number: number, lower: number, upper: number) => Math.max(lower, Math.min(upper, number));
const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const forward = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const right = (yaw: number) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

function vehicleRotation(yaw: number) {
  const angle = (yaw + Math.PI) / 2;
  return { x: 0, y: Math.sin(angle), z: 0, w: Math.cos(angle) };
}

export type HeatPhase = "Clear" | "Investigating" | "Pursuit" | "Searching" | "Cooling";

export const gymDefaults = {
  walkSpeed: 4.3,
  sprintSpeed: 6.7,
  crouchSpeed: 2.35,
  jumpPower: 4.9,
  steerRate: 2.05,
  acceleration: 8.5,
  heatTime: 1,
};

export interface GymInput {
  move: number;
  strafe: number;
  yaw: number;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  cover: boolean;
  interact: boolean;
  brake: boolean;
}

export const idleGymInput: Readonly<GymInput> = {
  move: 0, strafe: 0, yaw: 0, sprint: false, crouch: false,
  jump: false, cover: false, interact: false, brake: false,
};

export class GymSimulation {
  readonly settings = { ...gymDefaults };
  readonly world: RAPIER.World;
  private readonly playerBody: RigidBody;
  private readonly playerCollider: Collider;
  private readonly carBody: RigidBody;
  private readonly carCollider: Collider;
  private readonly aimCollider: Collider;
  private readonly movement: KinematicCharacterController;
  private readonly carMovement: KinematicCharacterController;
  private readonly carShape = new RAPIER.Cuboid(0.85, 0.6, 1.92);
  private height = standingHeight;
  private readonly standingShape = new RAPIER.Capsule(standingHeight / 2 - radius, radius);
  private readonly crouchingShape = new RAPIER.Capsule(crouchingHeight / 2 - radius, radius);
  private fallSpeed = 0;
  private carYaw = 0;
  private crashDelay = 0;
  private nextReport = 0;
  private investigate = 0;
  private noSight = 0;
  private elapsed = 0;

  isGrounded = false;
  inCover = false;
  driving = false;
  playerSpeed = 0;
  carSpeed = 0;
  integrity = 100;
  readonly enemies = [-5, 8].map((home, i) => ({ home, x: home, z: 1 - i * 5, hp: 2, flash: 0, delay: 2 + i, alert: false, collider: undefined as Collider | undefined }));
  weapon = 0;
  holstered = false;
  ammo = [12, 18];
  health = 100;
  reloadTime = 0;
  cooldown = 0;
  flash = 0;
  incoming = 0;
  engaged = false;
  impact: Point3 | undefined;
  aimAttempts = 0;
  aimHits = 0;
  heatStars = 0;
  heatPhase: HeatPhase = "Clear";
  searchRemaining = 0;
  lastSeen = { ...gymSpawn };
  notice = "Use the cover wall, movement lanes or marked hatchback.";

  static async create() {
    await RAPIER.init();
    return new GymSimulation();
  }

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -12, z: 0 });
    this.world.timestep = gymStepTime;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(gymBounds.halfWidth + 1, 0.2, gymBounds.halfDepth + 1).setTranslation(0, -0.2, 0),
    );
    for (const { center, size, surface } of gymSolids) {
      // The court perimeter keeps free practice in-bounds even at the maximum jump setting.
      const halfHeight = surface === "wall" ? 2 : size.y / 2;
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(size.x / 2, halfHeight, size.z / 2).setTranslation(
          center.x, center.y - size.y / 2 + halfHeight, center.z,
        ),
      );
    }
    this.aimCollider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(gymAimTarget.radius, gymAimTarget.radius, 0.045)
        .setTranslation(gymAimTarget.x, gymAimTarget.y, gymAimTarget.z),
    );
    this.playerBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.playerCollider = this.world.createCollider(RAPIER.ColliderDesc.capsule(standingHeight / 2 - radius, radius), this.playerBody);
    this.movement = this.world.createCharacterController(collisionGap);
    this.movement.enableAutostep(0.22, 0.23, false);
    this.movement.enableSnapToGround(0.22);
    this.carBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.carCollider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.85, 0.6, 1.92), this.carBody);
    this.carMovement = this.world.createCharacterController(collisionGap);
    for (const enemy of this.enemies) {
      enemy.collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.32).setTranslation(enemy.x, 0.88, enemy.z));
    }
    this.reset();
  }

  destroy() {
    this.world.removeCharacterController(this.movement);
    this.world.removeCharacterController(this.carMovement);
    this.world.free();
  }

  get carPose() {
    return { ...this.carBody.translation(), y: 0, yaw: this.carYaw };
  }

  get eye() {
    const { x, y, z } = this.playerBody.translation();
    return { x, y: y + this.height / 2 - 0.13, z };
  }

  get playerPoint() {
    const { x, y, z } = this.playerBody.translation();
    return this.driving ? this.carPose : { x, y: y - this.height / 2, z };
  }

  get isCrouched() {
    return this.height === crouchingHeight && !this.driving;
  }

  get canCover() {
    const feet = this.playerPoint;
    return !this.driving && feet.z >= gymCover.z - 0.23 && feet.z <= gymCover.z + gymCover.range
      && Math.abs(feet.x - gymCover.x) <= gymCover.halfWidth && feet.y < 0.25;
  }

  get nearCar() {
    const { x, z } = this.playerPoint;
    const car = this.carPose;
    const lateral = right(car.yaw);
    const facing = forward(car.yaw);
    const dx = x - car.x;
    const dz = z - car.z;
    return Math.abs(dx * lateral.x + dz * lateral.z) < 2.03 &&
      Math.abs(dx * facing.x + dz * facing.z) < 1.75;
  }

  get kmh() {
    return Math.abs(this.carSpeed) * speedToKmh;
  }

  clipChaseCamera(anchor: Point3, desired: Point3): Point3 {
    const offset = { x: desired.x - anchor.x, y: desired.y - anchor.y, z: desired.z - anchor.z };
    const distance = Math.hypot(offset.x, offset.y, offset.z);
    if (distance < 0.001) return desired;
    const direction = { x: offset.x / distance, y: offset.y / distance, z: offset.z / distance };
    const obstruction = this.world.castRay(
      new RAPIER.Ray(anchor, direction), distance, true, undefined, undefined, this.driving ? this.carCollider : this.playerCollider,
    );
    if (!obstruction) return desired;
    const reach = Math.max(0, obstruction.timeOfImpact - 0.18);
    return { x: anchor.x + reach * direction.x, y: anchor.y + reach * direction.y, z: anchor.z + reach * direction.z };
  }

  reset() {
    this.health = 100;
    this.engaged = false;
    this.impact = undefined;
    this.weapon = this.flash = this.incoming = this.cooldown = this.reloadTime = 0;
    this.holstered = false;
    this.ammo = [12, 18];
    this.enemies.forEach((enemy, i) => {
      Object.assign(enemy, { x: enemy.home, hp: 2, alert: false, flash: 0, delay: 2 + i });
      enemy.collider!.setEnabled(true);
      enemy.collider!.setTranslation({ x: enemy.x, y: 0.88, z: enemy.z });
    });
    this.height = standingHeight;
    this.carSpeed = 0;
    this.playerSpeed = 0;
    this.carYaw = 0;
    this.integrity = 100;
    this.aimAttempts = 0;
    this.aimHits = 0;
    this.crashDelay = 0;
    this.fallSpeed = 0;
    this.isGrounded = false;
    this.inCover = false;
    this.driving = false;
    this.nextReport = 0;
    this.elapsed = 0;
    this.lastSeen = { ...gymSpawn };
    this.clearHeat();
    this.playerCollider.setShape(this.standingShape);
    this.playerCollider.setEnabled(true);
    this.putPlayer(gymSpawn);
    this.carBody.setTranslation(gymCarSpawn, true);
    this.carBody.setRotation(vehicleRotation(0), true);
    this.world.step();
    this.notice = "Use the cover wall, movement lanes or marked hatchback.";
  }

  private putPlayer(feet: Point3) {
    this.playerBody.setTranslation({ x: feet.x, y: feet.y + this.height / 2, z: feet.z }, true);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  private setCrouch(crouch: boolean) {
    if (crouch === this.isCrouched) return;
    const feet = this.playerPoint;
    if (!crouch && this.world.intersectionWithShape(
      { x: feet.x, y: feet.y + standingHeight / 2 + 0.012, z: feet.z },
      identity, this.standingShape, undefined, undefined, this.playerCollider,
    )) return;

    this.height = crouch ? crouchingHeight : standingHeight;
    this.playerCollider.setShape(crouch ? this.crouchingShape : this.standingShape);
    this.putPlayer(feet);
  }

  private toggleCover() {
    if (this.inCover) {
      this.inCover = false;
      this.notice = "Cover released.";
    } else if (this.canCover && this.isGrounded) {
      this.inCover = true;
      this.notice = "In cover. Strafe to test the edge or press Q to leave.";
    } else {
      this.notice = "Walk to the orange side of the low wall before pressing Q.";
    }
  }

  private interact() {
    if (!this.driving) {
      if (!this.nearCar || !this.isGrounded) {
        this.notice = "Stand next to the hatchback door to board.";
        return;
      }
      this.driving = true;
      this.inCover = false;
      this.playerSpeed = 0;
      this.playerCollider.setEnabled(false);
      this.notice = "Hatchback ready. Drive with WASD and brake with Space.";
      return;
    }
    if (this.kmh > 6) {
      this.notice = "Brake below 6 km/h to exit the hatchback.";
      return;
    }

    const car = this.carPose;
    const side = right(car.yaw);
    const face = forward(car.yaw);
    const offsets = [
      { x: side.x * 1.45, z: side.z * 1.45 },
      { x: side.x * -1.45, z: side.z * -1.45 },
      { x: face.x * -2.6, z: face.z * -2.6 },
    ];
    for (const delta of offsets) {
      const feet = { x: car.x + delta.x, y: 0.045, z: car.z + delta.z };
      const center = { ...feet, y: feet.y + standingHeight / 2 };
      if (Math.abs(feet.x) > gymBounds.halfWidth - 0.75 || Math.abs(feet.z) > gymBounds.halfDepth - 0.75
        || this.world.intersectionWithShape(center, identity, this.standingShape, undefined, undefined, this.playerCollider)) continue;
      this.driving = false;
      this.carSpeed = 0;
      this.height = standingHeight;
      this.playerCollider.setShape(this.standingShape);
      this.playerCollider.setEnabled(true);
      this.putPlayer(feet);
      this.notice = "Back on foot.";
      return;
    }
    this.notice = "The doors are blocked. Move the hatchback or reset the range.";
  }

  reload() {
    if (!this.driving && this.health && !this.holstered && !this.reloadTime && this.ammo[this.weapon] < [12, 18][this.weapon]) this.reloadTime = 1.15;
  }

  sight(yaw: number, pitch: number) {
    const from = this.eye;
    const heading = forward(yaw);
    const direction = { x: heading.x * Math.cos(pitch), y: Math.sin(pitch), z: heading.z * Math.cos(pitch) };
    const hit = this.world.castRay(new RAPIER.Ray(from, direction), 35, true, undefined, undefined, this.playerCollider);
    const reach = hit?.timeOfImpact ?? 35;
    return { from, direction, hit, point: { x: from.x + direction.x * reach, y: from.y + direction.y * reach, z: from.z + direction.z * reach } };
  }

  testAim(yaw: number, pitch: number) {
    if (this.driving || !this.health || this.holstered || this.reloadTime || this.cooldown > 0) return;
    if (!this.ammo[this.weapon]) { this.notice = "Magazine empty · R to reload"; return; }
    this.ammo[this.weapon]--;
    this.cooldown = this.weapon ? 0.14 : 0.25;
    this.flash = 0.14;
    const { from, direction, hit, point } = this.sight(yaw, pitch);
    this.impact = hit ? point : undefined;
    this.aimAttempts++;
    const enemy = this.enemies.find(actor => actor.hp && actor.collider?.handle === hit?.collider.handle);
    if (enemy) {
      this.engaged = true;
      enemy.hp--;
      enemy.flash = 0.35;
      if (!enemy.hp) enemy.collider!.setEnabled(false);
      this.notice = this.enemies.every(actor => !actor.hp) ? "Court cleared · reset for another run." : enemy.hp ? "Opponent staggered." : "Opponent yielded.";
      return;
    }
    if (hit?.collider.handle === this.aimCollider.handle && Math.hypot(
      from.x + direction.x * hit.timeOfImpact - gymAimTarget.x,
      from.y + direction.y * hit.timeOfImpact - gymAimTarget.y,
    ) <= gymAimTarget.radius) {
      this.aimHits++;
      this.notice = "Aim probe on target.";
    } else {
      this.notice = hit ? "Aim probe stopped short of the target." : "Aim probe missed the target.";
    }
  }

  setIntegrity(value: number) {
    this.integrity = Math.round(clamp(value, 0, 100));
  }

  applyImpact(damage: number) {
    this.setIntegrity(this.integrity - damage);
    this.notice = `Test impact · ${vehicleCondition(this.integrity).toLowerCase()}.`;
  }

  repairCar() {
    this.setIntegrity(100);
    this.notice = "Hatchback repaired.";
  }

  clearHeat() {
    this.heatStars = 0;
    this.heatPhase = "Clear";
    this.investigate = 0;
    this.noSight = 0;
    this.searchRemaining = 0;
    this.nextReport = 0;
  }

  report() {
    if (this.elapsed < this.nextReport) {
      this.notice = `Report debounced · wait ${Math.ceil(this.nextReport - this.elapsed)} s.`;
      return;
    }
    this.nextReport = this.elapsed + 3;
    this.heatStars = Math.min(5, this.heatStars + 1);
    this.heatPhase = "Investigating";
    this.investigate = 0.7;
    this.noSight = 0;
    this.lastSeen = this.playerPoint;
    this.searchRemaining = searchSeconds[this.heatStars] * this.settings.heatTime;
    this.notice = "Scripted dispatch report received.";
  }

  get searchRadius() {
    return this.heatStars ? 4 + this.heatStars * 1.6 : 0;
  }

  private inObserverSight() {
    const point = this.driving ? { ...this.carPose, y: 1.25 } : this.eye;
    const toward = { x: point.x - gymObserver.x, y: point.y - gymObserver.y, z: point.z - gymObserver.z };
    const distance = Math.hypot(toward.x, toward.y, toward.z);
    if (distance < 0.1 || distance > 29) return false;
    const ray = new RAPIER.Ray(gymObserver, {
      x: toward.x / distance, y: toward.y / distance, z: toward.z / distance,
    });
    return this.world.castRay(
      ray, Math.max(0, distance - 0.12), true, undefined, undefined,
      this.driving ? this.carCollider : this.playerCollider,
    ) === null;
  }

  private updateHeat() {
    if (this.heatPhase === "Clear") return;
    if (this.heatPhase === "Investigating") {
      this.investigate -= gymStepTime;
      if (this.investigate <= 0) this.heatPhase = "Pursuit";
      return;
    }
    if (this.inObserverSight()) {
      this.lastSeen = this.playerPoint;
      this.heatPhase = "Pursuit";
      this.noSight = 0;
      this.searchRemaining = searchSeconds[this.heatStars] * this.settings.heatTime;
      return;
    }
    this.noSight += gymStepTime;
    if (this.noSight < 3) return;

    const feet = this.playerPoint;
    const hidden = !this.driving && (this.inCover || this.isCrouched);
    const outside = Math.hypot(feet.x - this.lastSeen.x, feet.z - this.lastSeen.z) >= this.searchRadius;
    this.heatPhase = hidden || outside ? "Cooling" : "Searching";
    if (this.heatPhase === "Cooling") {
      this.searchRemaining -= gymStepTime;
      if (this.searchRemaining <= 0) {
        this.clearHeat();
        this.notice = "Search cleared.";
      }
    }
  }

  private updatePlayer(input: GymInput) {
    this.setCrouch(input.crouch || this.inCover);
    const position = this.playerBody.translation();
    const axis = Math.max(1, Math.hypot(input.move, input.strafe));
    const facing = forward(input.yaw);
    const sideways = right(input.yaw);
    const speed = this.isCrouched ? this.settings.crouchSpeed : input.sprint ? this.settings.sprintSpeed : this.settings.walkSpeed;
    const step = gymStepTime * speed / axis;
    let x = (input.move * facing.x + input.strafe * sideways.x) * step;
    let z = (input.move * facing.z + input.strafe * sideways.z) * step;
    if (this.inCover) {
      x = clamp(position.x + input.strafe * step, gymCover.x - gymCover.halfWidth, gymCover.x + gymCover.halfWidth) - position.x;
      z = clamp(gymCover.z - position.z, -0.15, 0.15);
    }

    const jump = input.jump && this.isGrounded && !this.isCrouched;
    this.fallSpeed = jump ? this.settings.jumpPower : Math.max(-14, this.fallSpeed - 14 * gymStepTime);
    const height = this.fallSpeed * gymStepTime;
    this.movement.computeColliderMovement(this.playerCollider, { x, y: height, z });
    const moved = this.movement.computedMovement();
    this.playerBody.setNextKinematicTranslation({
      x: position.x + moved.x, y: position.y + moved.y, z: position.z + moved.z,
    });
    this.isGrounded = this.movement.computedGrounded() && this.fallSpeed <= 0;
    if (this.isGrounded || (this.fallSpeed > 0 && moved.y < height * 0.5)) this.fallSpeed = 0;
    this.playerSpeed = Math.hypot(moved.x, moved.z) / gymStepTime;
  }

  private updateCar(input: GymInput) {
    const position = this.carBody.translation();
    const condition = vehicleCondition(this.integrity);
    const topSpeed = condition === "Limping" ? 11.2 : 16;
    const target = input.brake || condition === "Stalled" ? 0 : input.move > 0 ? topSpeed : input.move < 0 ? -5 : 0;
    const acceleration = input.brake ? 22 : target ? this.settings.acceleration : 5;
    this.carSpeed += clamp(target - this.carSpeed, -acceleration * gymStepTime, acceleration * gymStepTime);
    const steering = this.settings.steerRate * (condition === "Limping" ? 0.7 : 1);
    const steerBySpeed = clamp(Math.abs(this.carSpeed) / 2, 0, 1) * (1 - Math.abs(this.carSpeed) / 27);
    const steer = input.strafe * steering * Math.sign(this.carSpeed) * steerBySpeed * gymStepTime;
    const nextYaw = wrapAngle(this.carYaw - steer);
    const rotation = vehicleRotation(nextYaw);

    const facing = forward(nextYaw);
    const step = this.carSpeed * gymStepTime;
    this.carMovement.computeColliderMovement(this.carCollider, { x: facing.x * step, y: 0, z: facing.z * step });
    const moved = this.carMovement.computedMovement();
    const nextPosition = { x: position.x + moved.x, y: position.y, z: position.z + moved.z };
    const canRotate = this.world.intersectionWithShape(
      nextPosition, rotation, this.carShape, undefined, undefined, this.carCollider,
    ) === null;
    if (canRotate) {
      this.carBody.setNextKinematicRotation(rotation);
      this.carYaw = nextYaw;
    }
    this.carBody.setNextKinematicTranslation(nextPosition);

    if (Math.abs(step) > 0.03 && Math.hypot(moved.x, moved.z) < Math.abs(step) * 0.57) {
      if (this.kmh > 13 && this.crashDelay <= 0) {
        const damage = Math.round(clamp(4 + this.kmh * 0.73, 12, 42));
        this.applyImpact(damage);
        this.crashDelay = 0.85;
      }
      this.carSpeed *= 0.38;
    }
  }

  private updateEncounter() {
    this.flash = Math.max(0, this.flash - gymStepTime);
    this.incoming = Math.max(0, this.incoming - gymStepTime);
    this.cooldown = Math.max(0, this.cooldown - gymStepTime);
    if (this.reloadTime > 0) {
      this.reloadTime = Math.max(0, this.reloadTime - gymStepTime);
      if (!this.reloadTime) this.ammo[this.weapon] = this.weapon ? 18 : 12;
    }
    for (const [index, enemy] of this.enemies.entries()) {
      enemy.flash = Math.max(0, enemy.flash - gymStepTime);
      enemy.alert = false;
      if (!enemy.hp || this.driving) continue;
      const from = { x: enemy.x, y: 1.42, z: enemy.z };
      const eye = this.eye;
      const dx = eye.x - from.x, dy = eye.y - from.y, dz = eye.z - from.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance > (this.engaged ? 30 : 10) || distance < 0.01) continue;
      const hit = this.world.castRay(new RAPIER.Ray(from, { x: dx / distance, y: dy / distance, z: dz / distance }), distance + 0.2, true, undefined, undefined, enemy.collider);
      if (hit?.collider.handle !== this.playerCollider.handle) { enemy.delay = Math.max(1, enemy.delay); continue; }
      this.engaged = enemy.alert = true;
      enemy.x = enemy.home + Math.sin(this.elapsed * 1.4 + index) * 0.85;
      enemy.collider!.setTranslation({ x: enemy.x, y: 0.88, z: enemy.z });
      enemy.delay -= gymStepTime;
      if (enemy.delay <= 0 && !enemy.flash) {
        enemy.delay = 2.7;
        this.health = Math.max(0, this.health - 10);
        this.incoming = 0.35;
        this.notice = this.health ? "Taking fire · break sight behind the wall." : "Downed · reset court to retry.";
      }
    }
  }

  step(input: GymInput) {
    if (!this.health) return;
    this.updateEncounter();
    this.elapsed += gymStepTime;
    this.crashDelay -= gymStepTime;
    if (input.interact) this.interact();
    if (this.driving) this.updateCar(input);
    else {
      if (input.cover) this.toggleCover();
      this.updatePlayer(input);
    }
    this.world.step();
    this.updateHeat();
  }
}
