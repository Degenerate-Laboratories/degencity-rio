import RAPIER, { type Collider, type KinematicCharacterController, type RigidBody } from "@dimforge/rapier3d-compat";

export const cashStepSeconds = 1 / 30;

export const cashSet = {
  spawn: { x: 0.05, z: 6.07 },
  drawer: { x: -2.72, z: -0.8 },
  gate: { x: 0.48, z: -7.73 },
  car: { x: 3.18, z: 0.46 },
  carDoor: { x: 1.95, z: 0.5 },
  walls: [
    { x: -4.48, z: -0.4, width: .35, depth: 19 },
    { x: 4.54, z: -0.4, width: .45, depth: 19 },
    { x: 0, z: 8.29, width: 9.2, depth: .35 },
    { x: -2.96, z: -2.15, width: 3.03, depth: 2.11 },
    { x: -3.87, z: 3.31, width: 1.0, depth: 2.64 },
    { x: -3.34, z: -7.91, width: 2.19, depth: .35 },
    { x: 3.4, z: -7.91, width: 2.33, depth: .35 },
    { x: 0, z: -10.7, width: 9.2, depth: .4 },
  ],
} as const;

export const cashCuts = {
  quiet: { name: "Quiet cut", cash: 18000, heat: 2, window: 36, releasesGate: false },
  pressure: { name: "Pressure cut", cash: 18000, heat: 4, window: 24, releasesGate: true },
} as const;

export type CashCut = keyof typeof cashCuts;
export type Escape = "street" | "car";
export type CashPhase = "approach" | "escape" | "cleared" | "failed";
export type CashAction = "drawer" | "gate" | "car";

export interface CashInput {
  yaw: number;
  move: number;
  strafe: number;
  sprint: boolean;
  interact: boolean;
}

const playerHalf = 0.86;
const exitDistance = 1.48;

export class CashGymSimulation {
  private readonly world: RAPIER.World;
  private readonly body: RigidBody;
  private readonly collider: Collider;
  private readonly movement: KinematicCharacterController;
  private readonly gate: Collider;
  private gatePassable = false;

  phase: CashPhase = "approach";
  cut: CashCut = "quiet";
  cash = 0;
  heat = 0;
  remaining = 0;
  escape: Escape | undefined;

  static async create() {
    await RAPIER.init();
    return new this();
  }

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = cashStepSeconds;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(7, 0.2, 13).setTranslation(0, -0.2, 0));
    for (const wall of cashSet.walls) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(wall.width / 2, 1.7, wall.depth / 2).setTranslation(wall.x, 1.7, wall.z),
      );
    }
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.84, 0.74, 1.97)
      .setTranslation(cashSet.car.x, 0.74, cashSet.car.z));
    this.gate = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(2.42, 1.5, .13).setTranslation(cashSet.gate.x, 1.5, cashSet.gate.z),
    );
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(playerHalf - .29, .29), this.body);
    this.movement = this.world.createCharacterController(.022);
    this.movement.enableSnapToGround(.15);
    this.reset();
  }

  get eye() {
    const { x, y, z } = this.body.translation();
    return { x, y: y + playerHalf - .13, z };
  }

  get remainingWholeSeconds() {
    return Math.ceil(this.remaining);
  }

  get standingAtOpenGate() {
    if (this.phase !== "escape" || !this.gatePassable) return false;
    const eye = this.eye;
    return eye.z < cashSet.gate.z - .65 && Math.abs(eye.x - cashSet.gate.x) < 2.15;
  }

  get action(): CashAction | undefined {
    const { x, z } = this.body.translation();
    const close = (point: { x: number; z: number }, range: number) =>
      Math.hypot(point.x - x, point.z - z) <= range;
    if (this.phase === "approach" && close(cashSet.drawer, 1.52)) return "drawer";
    if (this.phase !== "escape") return undefined;
    if (!this.gatePassable && close(cashSet.gate, exitDistance)) return "gate";
    if (close(cashSet.carDoor, 1.04)) return "car";
    return undefined;
  }

  get gateOpen() {
    return this.gatePassable;
  }

  chooseCut(cut: CashCut) {
    if (this.phase === "approach") this.cut = cut;
  }

  interact() {
    switch (this.action) {
      case "drawer": {
        const cut = cashCuts[this.cut];
        this.phase = "escape";
        this.cash = cut.cash;
        this.heat = cut.heat;
        this.remaining = cut.window;
        if (cut.releasesGate) this.setGate(true);
        break;
      }
      case "gate":
        this.setGate(true);
        break;
      case "car":
        this.finish("car");
        break;
    }
  }

  step(input: CashInput) {
    if (this.phase === "cleared" || this.phase === "failed") return;
    if (input.interact) this.interact();
    if (input.move || input.strafe) this.move(input);
    if (this.standingAtOpenGate) this.finish("street");
    if (this.phase === "escape") {
      this.remaining = Math.max(0, this.remaining - cashStepSeconds);
      if (this.remaining <= 1e-6) {
        this.phase = "failed";
        this.remaining = 0;
        this.cash = 0;
      }
    }
  }

  reset() {
    this.phase = "approach";
    this.cash = 0;
    this.heat = 0;
    this.remaining = 0;
    this.escape = undefined;
    this.setGate(false);
    const { x, z } = cashSet.spawn;
    this.body.setTranslation({ x, y: playerHalf + .022, z }, true);
    this.body.setNextKinematicTranslation({ x, y: playerHalf + .022, z });
    this.world.step();
  }

  destroy() {
    this.world.removeCharacterController(this.movement);
    this.world.free();
  }

  private setGate(open: boolean) {
    this.gatePassable = open;
    this.gate.setEnabled(!open);
  }

  private finish(escape: Escape) {
    this.escape = escape;
    this.phase = "cleared";
    this.heat = Math.max(0, this.heat + (escape === "street" ? -1 : 1));
  }

  private move(input: CashInput) {
    const speed = (input.sprint ? 5.8 : 3.44) * cashStepSeconds;
    const axis = Math.max(1, Math.hypot(input.move, input.strafe));
    const sine = Math.sin(input.yaw);
    const cosine = Math.cos(input.yaw);
    const x = (-sine * input.move + cosine * input.strafe) * speed / axis;
    const z = (-cosine * input.move - sine * input.strafe) * speed / axis;
    this.movement.computeColliderMovement(this.collider, { x, y: -.014, z });
    const delta = this.movement.computedMovement();
    const position = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: position.x + delta.x, y: position.y + delta.y, z: position.z + delta.z,
    });
    this.world.step();
  }
}
