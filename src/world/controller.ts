import { PerspectiveCamera, Vector3, type Object3D } from "three";
import { parkedCar, stepCar, type DrivingSurface, type WorldPose } from "./driving";
import { createCarArt } from "./driving-art";

export type { DrivingSurface, WorldPose } from "./driving";

export interface ControllerState {
  mode: "foot" | "drive";
  x: number;
  z: number;
  heading: number;
  carX: number;
  carZ: number;
  speedKmh: number;
  carHeading: number;
  canEnter: boolean;
  canExit: boolean;
}

const step = 1 / 90;
const personRadius = 0.29;
const keysUsed = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "ShiftLeft", "ShiftRight", "Space", "KeyE", "KeyC",
]);

function typingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}

export function createWorldController(scene: Object3D, camera: PerspectiveCamera, canvas: HTMLCanvasElement,
  surface: DrivingSurface, spawn: WorldPose, carSpawn: WorldPose) {
  const art = createCarArt();
  scene.add(art.group);
  const events = new AbortController();
  const options = { signal: events.signal };
  const keys = new Set<string>();
  const baseFov = camera.fov;
  const cameraTarget = new Vector3();
  const cameraGoal = new Vector3();
  let car = parkedCar(carSpawn);
  let foot = { ...spawn };
  let footVX = 0, footVZ = 0;
  let pitch = 0.035;
  let eyeY = surface.groundHeight(foot.x, foot.z) + 1.65;
  let cameraYaw = foot.yaw;
  let active = true, driving = false, crouched = false;
  let accumulator = 0;
  let drag: number | null = null;
  let dragX = 0, dragY = 0;
  const state: ControllerState = {
    mode: "foot", x: foot.x, z: foot.z, heading: foot.yaw, carX: car.x, carZ: car.z, carHeading: car.yaw, speedKmh: 0, canEnter: false, canExit: false,
  };

  function canStand(x: number, z: number) {
    // Round the ends of the parked car's foot collision with a capsule.
    const fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
    const dx = x - car.x, dz = z - car.z;
    const along = Math.max(-1.08, Math.min(1.08, dx * fx + dz * fz));
    return (dx - fx * along) ** 2 + (dz - fz * along) ** 2 > (0.85 + personRadius) ** 2 &&
      surface.canMove(x, z, personRadius, false);
  }

  function doorPosition(side: number, offset: number) {
    const rx = Math.cos(car.yaw), rz = Math.sin(car.yaw);
    return { x: car.x + rx * side * 1.55 + rz * offset, z: car.z + rz * side * 1.55 - rx * offset };
  }

  function canEnterCar() {
    if (Math.hypot(foot.x - car.x, foot.z - car.z) > 3.9) return false;
    if (Math.abs(surface.groundHeight(foot.x, foot.z) - surface.groundHeight(car.x, car.z)) > 0.85) return false;
    for (const side of [-1, 1]) {
      const door = doorPosition(side, 0.2);
      if (Math.hypot(foot.x - door.x, foot.z - door.z) > 2.9) continue;
      let reachable = true;
      for (let fraction = 0.25; fraction <= 1; fraction += 0.25) {
        if (!canStand(foot.x + (door.x - foot.x) * fraction, foot.z + (door.z - foot.z) * fraction)) {
          reachable = false;
          break;
        }
      }
      if (reachable) return true;
    }
    return false;
  }

  function exitPosition() {
    if (Math.hypot(car.vx, car.vz) > 1.1) return undefined;
    const y = surface.groundHeight(car.x, car.z);
    for (const offset of [0.2, -0.55]) {
      for (const side of [-1, 1]) {
        const p = doorPosition(side, offset);
        if (canStand(p.x, p.z) && Math.abs(surface.groundHeight(p.x, p.z) - y) < 0.75) return p;
      }
    }
    return undefined;
  }

  function interact() {
    if (driving) {
      const spot = exitPosition();
      if (!spot) return;
      foot = { ...spot, yaw: car.yaw };
      car = { ...parkedCar(car), distance: car.distance };
      eyeY = surface.groundHeight(foot.x, foot.z) + 1.65;
      pitch = 0;
    } else {
      if (!canEnterCar()) return;
      cameraYaw = car.yaw;
    }
    driving = !driving;
    crouched = false;
    footVX = footVZ = accumulator = 0;
    keys.clear();
    sync(0);
  }

  function keydown(event: KeyboardEvent) {
    if (!active || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        typingTarget(event.target) || !keysUsed.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat && event.code === "KeyE") interact();
    if (!event.repeat && event.code === "KeyC" && !driving) crouched = !crouched;
  }
  window.addEventListener("keydown", keydown, options);
  window.addEventListener("keyup", event => keys.delete(event.code), options);
  function neutralize() {
    keys.clear();
    drag = null;
    accumulator = 0;
    footVX = footVZ = 0;
  }
  window.addEventListener("blur", neutralize, options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) neutralize(); }, options);

  function look(dx: number, dy: number) {
    if (!active || driving) return;
    foot.yaw += dx * 0.00225;
    pitch = Math.max(-1.32, Math.min(1.32, pitch - dy * 0.00225));
  }
  canvas.addEventListener("pointerdown", event => {
    if (!active || event.button !== 0 || driving) return;
    canvas.focus({ preventScroll: true });
    drag = event.pointerId;
    dragX = event.clientX;
    dragY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); }
    catch { /* Drag look remains available in embedded browsers. */ }
  }, options);
  document.addEventListener("mousemove", event => {
    if (document.pointerLockElement === canvas) look(event.movementX, event.movementY);
  }, options);
  canvas.addEventListener("pointermove", event => {
    if (drag !== event.pointerId || document.pointerLockElement === canvas) return;
    look(event.clientX - dragX, event.clientY - dragY);
    dragX = event.clientX;
    dragY = event.clientY;
  }, options);
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(name, () => { drag = null; }, options);
  }

  function walk(forward: number, strafe: number) {
    const s = Math.sin(foot.yaw), c = Math.cos(foot.yaw);
    const length = Math.max(1, Math.hypot(forward, strafe));
    const speed = crouched ? 1.55 : keys.has("ShiftLeft") || keys.has("ShiftRight") ? 6.35 : 3.85;
    const response = 1 - Math.exp(-step * (forward || strafe ? 13 : 24));
    footVX += ((s * forward + c * strafe) * speed / length - footVX) * response;
    footVZ += ((-c * forward + s * strafe) * speed / length - footVZ) * response;
    if (Math.abs(footVX) + Math.abs(footVZ) < 0.002) return;
    const x = foot.x + footVX * step, z = foot.z + footVZ * step;
    const ground = surface.groundHeight(foot.x, foot.z);
    function legal(tx: number, tz: number) {
      return canStand(tx, tz) && Math.abs(surface.groundHeight(tx, tz) - ground) < 0.56;
    }
    if (legal(x, z)) { foot.x = x; foot.z = z; }
    else if (legal(x, foot.z)) { foot.x = x; footVZ = 0; }
    else if (legal(foot.x, z)) { foot.z = z; footVX = 0; }
    else { footVZ = footVX = 0; }
  }

  function advance() {
    const forward = keys.has("KeyW") || keys.has("ArrowUp");
    const reverse = keys.has("KeyS") || keys.has("ArrowDown");
    const leftArrow = Number(keys.has("ArrowLeft")), rightArrow = Number(keys.has("ArrowRight"));
    const horizontal = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
    if (driving) {
      const steer = Math.max(-1, Math.min(1, horizontal + rightArrow - leftArrow));
      stepCar(car, {forward, reverse, steer, handbrake: keys.has("Space")}, surface, step);
    } else {
      foot.yaw += (rightArrow - leftArrow) * step * 1.85;
      walk(Number(forward) - Number(reverse), horizontal);
    }
  }

  function sync(dt: number) {
    art.update(car, surface, dt);
    const pose = driving ? car : foot;
    state.mode = driving ? "drive" : "foot";
    state.heading = pose.yaw;
    state.x = pose.x;
    state.z = pose.z;
    state.carX = car.x;
    state.carZ = car.z;
    state.carHeading = car.yaw;
    state.speedKmh = driving ? Math.hypot(car.vx, car.vz) * 3.6 : 0;
    state.canEnter = !driving && canEnterCar();
    state.canExit = driving && !!exitPosition();
    const blend = dt === 0 ? 1 : 1 - Math.exp(-dt * 10);
    if (driving) {
      const yawDelta = Math.atan2(Math.sin(car.yaw - cameraYaw), Math.cos(car.yaw - cameraYaw));
      cameraYaw += yawDelta * blend;
      const fx = Math.sin(cameraYaw), fz = -Math.cos(cameraYaw);
      const baseY = art.group.position.y;
      const distance = 5.25 + Math.min(2.0, Math.abs(car.forwardSpeed) * 0.075);
      // Sweep towards the desired boom so a tight street shortens the chase view.
      let boom = 0.45;
      for (let d = 0.9; d <= distance + 0.4; d += 0.45) {
        const reach = Math.min(d, distance);
        if (!surface.canMove(car.x - fx * reach, car.z - fz * reach, 0.18, false)) break;
        boom = reach;
      }
      cameraGoal.set(car.x - fx * boom, baseY + 1.85 + boom * 0.225, car.z - fz * boom);
      cameraGoal.y = Math.max(cameraGoal.y, surface.groundHeight(cameraGoal.x, cameraGoal.z) + 0.38);
      camera.position.copy(cameraGoal);
      cameraTarget.set(car.x + fx * 2.5, baseY + 0.90, car.z + fz * 2.5);
      camera.lookAt(cameraTarget);
    } else {
      const targetEye = surface.groundHeight(foot.x, foot.z) + (crouched ? 1.12 : 1.65);
      eyeY += (targetEye - eyeY) * blend;
      camera.position.set(foot.x, eyeY, foot.z);
      camera.rotation.set(pitch, -foot.yaw, 0, "YXZ");
    }
    const targetFov = baseFov + (driving ? Math.min(8, Math.abs(car.forwardSpeed) * 0.26) : 0);
    if (Math.abs(targetFov - camera.fov) > 0.015) {
      camera.fov += (targetFov - camera.fov) * blend;
      camera.updateProjectionMatrix();
    }
  }
  sync(0);

  return {
    state,
    update(dt: number) {
      if (!active || !Number.isFinite(dt) || dt <= 0) return;
      const elapsed = Math.min(0.12, dt);
      accumulator += elapsed;
      while (accumulator >= step) { advance(); accumulator -= step; }
      sync(elapsed);
    },
    reset(nextSpawn: WorldPose, nextCar: WorldPose) {
      neutralize();
      driving = crouched = false;
      foot = { ...nextSpawn };
      eyeY = surface.groundHeight(foot.x, foot.z) + 1.65;
      pitch = 0.035;
      cameraYaw = foot.yaw;
      car = parkedCar(nextCar);
      sync(0);
    },
    setActive(next: boolean) {
      active = next;
      neutralize();
      if (!active && document.pointerLockElement === canvas) document.exitPointerLock();
    },
    dispose() {
      active = false;
      events.abort();
      neutralize();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      art.dispose();
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    },
  };
}
