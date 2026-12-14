import { PerspectiveCamera, Vector3, type Object3D } from "three";
import { parkedCar, stepCar, type DrivingSurface, type WorldPose } from "./driving";
import type {BoatInput,BoatPose} from "./boat-motion";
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
  /** Driving: the cruise / auto-pilot speed hold is engaged. */
  cruise: boolean;
}

/**
 * A physical car that takes over from the planar one: the driving sim's race car on the same streets. It runs
 * its own fixed step, so the controller hands it inputs and a frame's time and reads back where it is.
 */
export interface RaceCar {
  place(pose: WorldPose, y: number): void;
  drive(input: { throttle: number; brake: number; steer: number; handbrake: number; nos: number }): void;
  update(dt: number, blocked: (x: number, z: number, radius: number) => boolean, ground: (x: number, z: number, from?: number) => number): void;
  readonly footprint?:{width:number;length:number;height?:number};
  readonly pose: { x: number; y: number; z: number; yaw: number; vx: number; vz: number; forwardSpeed: number };
  /** Crash shock, 0 (calm) → 1 (hard impact); spikes on a collision and decays. */
  readonly trauma?: number;
}

const step = 1 / 90;
const personRadius = 0.29;
const helmKeys = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight",
]);
const keysUsed = new Set([...helmKeys, "Space", "KeyE", "KeyC", "KeyT"]);

function typingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}

const swimDepth = 1.25; // metres of water at which a person stops wading and floats

export function createWorldController(scene: Object3D, camera: PerspectiveCamera, canvas: HTMLCanvasElement,
  surface: DrivingSurface & {waterLevel?(): number; carBlocked?(x: number, z: number, radius: number): boolean}, spawn: WorldPose, carSpawn: WorldPose, raceCar?: RaceCar, fleet?: { find(x:number,y:number,z:number): {distance:number; enter():void}|undefined }) {
  const art = createCarArt();
  scene.add(art.group);
  // With a race car the hatchback's model stays hidden: the race car draws itself.
  art.group.visible = !raceCar;
  raceCar?.place(carSpawn, surface.groundHeight(carSpawn.x, carSpawn.z));
  const events = new AbortController();
  const options = { signal: events.signal };
  const keys = new Set<string>();
  const baseFov = camera.fov;
  let magnification = 1;
  let footFov = baseFov;
  const cameraTarget = new Vector3();
  const cameraGoal = new Vector3();
  let car = parkedCar(carSpawn);
  let foot = { ...spawn };
  let footVX = 0, footVZ = 0, footVY = 0;
  // On-foot jump (matches the combat gym's foot sim: gravity 20, jump 6.2). footLift is metres of hop above the ground
  // the walker is otherwise pinned to; liftVel is its vertical speed; jumpBuffer eases the press-timing by a few frames.
  let footLift = 0, liftVel = 0, jumpBuffer = 0;
  let previousX = foot.x, previousZ = foot.z, previousLift = 0;
  function rememberFoot() {
    previousX = foot.x; previousZ = foot.z; previousLift = footLift;
  }
  const JUMP_V = 6.2, JUMP_G = 20;
  let pitch = 0.035;
  // Select stacked surfaces from the last physical contact. The camera lags
  // behind stairs and changes height when crouching, jumping or swimming.
  let footY = surface.groundHeight(foot.x, foot.z);
  let eyeY = footY + 1.65;
  let carLevel = surface.groundHeight(car.x, car.z);
  const road: DrivingSurface = { groundHeight: (x, z) => surface.groundHeight(x, z, carLevel), canMove: (x, z, r, d) => surface.canMove(x, z, r, d) };
  let breath=12, swimming=false, underwater=false;
  let boatAzimuth=0,boatElevation=.29;
  let boat:{pose:BoatPose;drive(input:BoatInput,dt:number):void}|undefined;
  const waterHeight=()=>surface.waterLevel?.()??0;
  let swimEye = footY < -swimDepth ? waterHeight() + .16 : eyeY;
  function land(y: number) {
    footY = y;
    eyeY = y + 1.65;
    swimEye = y < -swimDepth ? waterHeight() + .16 : eyeY;
    footVY = footLift = liftVel = jumpBuffer = 0;
    rememberFoot();
  }
  let cameraYaw = foot.yaw;
  let orbit = 0, orbitPitch = 0, orbitHold = 0;
  function captureMouse() {
    if (document.pointerLockElement || document.hidden) return;
    canvas.focus?.({ preventScroll: true });
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); }
    catch { /* Drag look remains available in embedded browsers. */ }
  }
  let active = true, driving = false, crouched = false, frontView = false, cruise = false, cruiseTarget = 0;
  // Sat in a chair (a mission's table): the feet stay put and the eyes at seated height; looking and the gun still work.
  let seated: { y: number } | undefined;
  const bigRig = () => (raceCar?.footprint?.length ?? 4.5) >= 6 || (raceCar?.footprint?.height ?? 1.45) >= 2.4;
  let accumulator = 0;
  let drag: number | null = null;
  let dragX = 0, dragY = 0;
  const state: ControllerState = {
    mode: "foot", x: foot.x, z: foot.z, heading: foot.yaw, carX: car.x, carZ: car.z, carHeading: car.yaw, speedKmh: 0, canEnter: false, canExit: false, cruise: false,
  };

  function canStand(x: number, z: number, level = footY) {
    // Round the ends of the parked car's foot collision with a capsule.
    const fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
    const dx = x - car.x, dz = z - car.z;
    const half=(raceCar?.footprint?.width ?? 1.7)/2, stem=Math.max(.35,(raceCar?.footprint?.length ?? 3.86)/2-half);
    const along = Math.max(-stem, Math.min(stem, dx * fx + dz * fz));
    if ((dx - fx * along) ** 2 + (dz - fz * along) ** 2 <= (half + personRadius) ** 2) {
      // A vehicle parked overhead or below a footbridge occupies another level.
      const dy = surface.groundHeight(x, z, level) - carLevel;
      if (dy >= -2 && dy <= (raceCar?.footprint?.height ?? 1.55) + .35) return false;
    }
    return surface.canMove(x, z, personRadius, false);
  }

  function doorPosition(side: number, offset: number) {
    const rx = Math.cos(car.yaw), rz = Math.sin(car.yaw);
    const reach=(raceCar?.footprint?.width ?? 1.7)*.5+.7;
    return { x: car.x + rx * side * reach + rz * offset, z: car.z + rz * side * reach - rx * offset };
  }

  function canEnterCar() {
    if (Math.hypot(foot.x - car.x, foot.z - car.z) > Math.max(3.9,(raceCar?.footprint?.length ?? 0)*.5+2)) return false;
    if (Math.abs(footY - road.groundHeight(car.x, car.z)) > 0.85) return false;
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
    const y = road.groundHeight(car.x, car.z);
    for (const offset of [0.2, -0.55]) {
      for (const side of [-1, 1]) {
        const p = doorPosition(side, offset);
        if (canStand(p.x, p.z, y) && Math.abs(surface.groundHeight(p.x, p.z, y) - y) < 0.75) return p;
      }
    }
    return undefined;
  }

  function interact() {
    if(boat)return;
    if (driving) {
      const spot = exitPosition();
      if (!spot) return;
      foot = { ...spot, yaw: car.yaw };
      car = { ...parkedCar(car), distance: car.distance };
      land(surface.groundHeight(foot.x, foot.z, carLevel));
      pitch = 0;
    } else {
      const candidate=fleet?.find(foot.x,footY,foot.z), own=canEnterCar();
      const d=doorPosition(foot.x*Math.cos(car.yaw)+foot.z*Math.sin(car.yaw)>=car.x*Math.cos(car.yaw)+car.z*Math.sin(car.yaw)?1:-1,.2);
      if(candidate && (!own || candidate.distance<Math.hypot(foot.x-d.x,foot.z-d.z)))candidate.enter();
      else if(!own)return;
      cameraYaw = raceCar?.pose.yaw ?? car.yaw;
      frontView = bigRig();
    }
    driving = !driving;
    orbit = orbitPitch = orbitHold = 0;
    crouched = false;
    footVX = footVZ = accumulator = 0;
    keys.clear();
    sync(0);
  }

  function keydown(event: KeyboardEvent) {
    const briefHold=!active&&performance.now()<helmHoldUntil&&helmKeys.has(event.code);
    if ((!active&&!briefHold) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        typingTarget(event.target) || !keysUsed.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat && event.code === "KeyE" && !seated) {
      const wasDriving = driving;
      interact();
      // The key gesture can also reacquire a lock lost to a preceding menu.
      if (wasDriving !== driving) captureMouse();
    }
    if (!event.repeat && event.code === "KeyC" && !driving && !boat) crouched = !crouched;
    if(!event.repeat&&event.code==="Space"&&!driving&&!boat){
      if(swimming)crouched=false;
      else jumpBuffer=.12;
    }
    if (!event.repeat && event.code === "KeyT" && driving) frontView = !frontView;   // camera view (was V; V now marks playtest steps)
    // Cruise / auto-pilot: C holds the current speed while driving (crouch toggle on foot stays on line above).
    if (!event.repeat && event.code === "KeyC" && driving) {
      cruise = !cruise;
      if (cruise && (raceCar?.pose.forwardSpeed ?? 1) < -0.3) cruise = false;   // don't hold a speed while reversing — it would drive forward into the target
      cruiseTarget = cruise ? Math.hypot(car.vx, car.vz) : 0;
    }
  }
  window.addEventListener("keydown", keydown, options);
  window.addEventListener("keyup", event => keys.delete(event.code), options);
  let helmHoldUntil = 0;
  function neutralize(keepHelm = false) {
    if (keepHelm) {
      // Keep the live set, never a snapshot. Keyup still removes a released key.
      for (const key of keys) if (!helmKeys.has(key)) keys.delete(key);
    } else keys.clear();
    helmHoldUntil = 0;
    drag = null;
    orbit = orbitPitch = orbitHold = 0;
    accumulator = 0;
    footVX = footVZ = 0;
    footLift = liftVel = jumpBuffer = 0;
    rememberFoot();
  }
  window.addEventListener("blur", () => neutralize(), options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) neutralize(); }, options);

  function look(dx: number, dy: number) {
    if (!active) return;
    if (driving) {
      if (frontView || !(dx || dy)) return;
      orbit = Math.max(-Math.PI, Math.min(Math.PI, orbit + dx * .003));
      orbitPitch = Math.max(-.22, Math.min(.65, orbitPitch + dy * .0025));
      orbitHold = .85;
      return;
    }
    if(boat){
      boatAzimuth+=dx*.004;
      boatElevation=Math.max(-.95,Math.min(.95,boatElevation+dy*.004));
      return;
    }
    foot.yaw += dx * 0.00225 / magnification;
    pitch = Math.max(-1.32, Math.min(1.32, pitch - dy * 0.00225 / magnification));
  }
  canvas.addEventListener("pointerdown", event => {
    if (!active || event.button !== 0 || document.pointerLockElement === canvas) return;
    canvas.focus({ preventScroll: true });
    drag = event.pointerId;
    dragX = event.clientX;
    dragY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
    captureMouse();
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
    const sea = -footY;
    const speed = (crouched ? 1.55 : magnification === 1 && (keys.has("ShiftLeft") || keys.has("ShiftRight")) ? 6.35 : 3.85) * (sea > swimDepth ? .5 : sea > .3 ? .7 : 1);
    const response = 1 - Math.exp(-step * (forward || strafe ? 13 : 24));
    if (sea > swimDepth) {
      // Swim in three dimensions: forward follows the view down (past a glance at the surface), Space rises, C dives.
      // Buoyancy lifts Léo when he releases the dive.
      const top = waterHeight() + .16, under = swimEye < top - .4;
      const climb = keys.has("Space") ? 1 : -Number(crouched) + (under || pitch < -.35 ? forward * Math.sin(pitch) * 1.4 : 0);
      footVY += ((climb ? Math.max(-1, Math.min(1, climb)) * 1.8 : .6) - footVY) * (1 - Math.exp(-step * 4));
      swimEye = Math.min(top, Math.max(.5 - sea, swimEye + footVY * step));
    } else { swimEye = eyeY; footVY = 0; }
    footVX += ((s * forward + c * strafe) * speed / length - footVX) * response;
    footVZ += ((-c * forward + s * strafe) * speed / length - footVZ) * response;
    if (Math.abs(footVX) + Math.abs(footVZ) < 0.002) return;
    const dx = footVX * step, dz = footVZ * step;
    function legal(tx: number, tz: number) {
      return canStand(tx, tz) && Math.abs(surface.groundHeight(tx, tz, footY) - footY) < 0.56;
    }
    if (legal(foot.x + dx, foot.z + dz)) { foot.x += dx; foot.z += dz; return; }

    // Resolve contacts in the direction of travel. Sliding only along world X
    // or Z traps a walker with both axes pointed into a diagonal facade.
    const right = legal(foot.x - dz, foot.z + dx), left = legal(foot.x + dz, foot.z - dx);
    if (left === right) {
      // A corner blocks both directions. Head-on, approach the edge without
      // picking an arbitrary side.
      if (left && legal(foot.x + dx / 2, foot.z + dz / 2)) { foot.x += dx / 2; foot.z += dz / 2; }
      else footVX = footVZ = 0;
      return;
    }
    // Find the closest clear tangent and retain only the velocity along it.
    // Every candidate has the same body radius and step limit as a free walk.
    let blocked = 0, clear = Math.PI / 2, slideX = 0, slideZ = 0;
    for (let i = 0; i < 5; i++) {
      const angle = (blocked + clear) / 2, u = Math.cos(angle), v = (right ? 1 : -1) * Math.sin(angle);
      const sx = (dx * u - dz * v) * u, sz = (dz * u + dx * v) * u;
      if (legal(foot.x + sx, foot.z + sz)) { slideX = sx; slideZ = sz; clear = angle; }
      else blocked = angle;
    }
    foot.x += slideX; foot.z += slideZ;
    footVX = slideX / step; footVZ = slideZ / step;
  }

  function advance(driver?: Parameters<RaceCar["drive"]>[0]) {
    const forward = keys.has("KeyW") || keys.has("ArrowUp");
    const reverse = keys.has("KeyS") || keys.has("ArrowDown");
    const leftArrow = Number(keys.has("ArrowLeft")), rightArrow = Number(keys.has("ArrowRight"));
    const horizontal = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
    if(boat){
      boat.drive({throttle:Number(forward)-Number(reverse),steer:Math.max(-1,Math.min(1,horizontal+rightArrow-leftArrow)),
        boost:keys.has("ShiftLeft")||keys.has("ShiftRight")},step);
    }else if (driving) {
      const steer = Math.max(-1, Math.min(1, horizontal + rightArrow - leftArrow));
      let throttle = +forward, brake = +reverse;
      // Cruise / auto-pilot: hold the target speed. Braking or the handbrake disengages it; holding W bumps the target
      // up to the new speed. A scripted driver override bypasses it entirely.
      if (cruise && !driver) {
        // A hard crash drops it too, so the car doesn't power itself back into the wreck it just hit.
        if (reverse || keys.has("Space") || (raceCar?.trauma ?? 0) > 0.35 || (raceCar?.pose.forwardSpeed ?? 1) < -0.3) cruise = false;
        else {
          const speed = Math.hypot(car.vx, car.vz);
          if (forward) { throttle = 1; cruiseTarget = Math.max(cruiseTarget, speed); }
          else throttle = Math.max(0, Math.min(1, (cruiseTarget - speed) * 0.3));
          brake = 0;
        }
      }
      if (raceCar) raceCar.drive(driver ?? { throttle, brake, steer, handbrake: +keys.has("Space"), nos: +(keys.has("ShiftLeft") || keys.has("ShiftRight")) });
      else stepCar(car, {forward: throttle > 0.01, reverse: brake > 0.01, steer, handbrake: keys.has("Space")}, road, step);
    } else {
      rememberFoot();
      cruise = false;
      foot.yaw += (rightArrow - leftArrow) * step * 1.85 / magnification;
      // Jump: only off solid ground (over deep water Space is the swim-rise in walk). Buffer the press, launch when
      // grounded and standing, then integrate the hop against gravity and settle back onto the ground.
      jumpBuffer = Math.max(0, jumpBuffer - step);
      if (seated) { footVX = footVZ = 0; jumpBuffer = 0; return; }
      footY = surface.groundHeight(foot.x, foot.z, footY);
      if (-footY <= swimDepth) {
        const grounded = footLift <= 0 && liftVel <= 0;
        if (grounded && jumpBuffer > 0 && !crouched) { liftVel = JUMP_V; jumpBuffer = 0; footLift = 1e-4; }
        if (footLift > 0 || liftVel > 0) { liftVel -= JUMP_G * step; footLift = Math.max(0, footLift + liftVel * step); if (footLift === 0) liftVel = 0; }
      } else { footLift = 0; liftVel = 0; }
      walk(Number(forward) - Number(reverse), horizontal);
    }
  }

  function sync(dt: number) {
    if (raceCar) {
      // The race car is the source of truth. Mirror it into the planar record everything else here reads.
      const p = raceCar.pose;
      car.distance += Math.hypot(p.x - car.x, p.z - car.z);
      Object.assign(car, { x: p.x, z: p.z, yaw: p.yaw, vx: p.vx, vz: p.vz, forwardSpeed: p.forwardSpeed });
      carLevel = p.y - 0.5;
    } else {
      carLevel = road.groundHeight(car.x, car.z);
      art.update(car, road, dt);
    }
    const pose = boat?.pose ?? (driving ? car : foot);
    state.mode = boat || driving ? "drive" : "foot";
    state.heading = pose.yaw;
    state.x = pose.x;
    state.z = pose.z;
    state.carX = car.x;
    state.carZ = car.z;
    state.carHeading = car.yaw;
    state.speedKmh = boat ? Math.abs(boat.pose.speed)*3.6 : driving ? Math.hypot(car.vx, car.vz) * 3.6 : 0;
    state.cruise = cruise;
    if (!boat && !driving && !seated) footY = surface.groundHeight(foot.x, foot.z, footY);
    state.canEnter = !boat && !driving && !seated && (canEnterCar() || !!fleet?.find(foot.x,footY,foot.z));
    state.canExit = driving && !!exitPosition();
    const blend = dt === 0 ? 1 : 1 - Math.exp(-dt * 10);
    if(boat){
      const {x,y,z,yaw}=boat.pose,azimuth=yaw+boatAzimuth;
      const orbit=Math.max(.16,boatElevation),radius=8*Math.cos(orbit);
      camera.position.set(x-Math.sin(azimuth)*radius,y+1.15+8*Math.sin(orbit),z+Math.cos(azimuth)*radius);
      camera.lookAt(x+Math.sin(azimuth)*3,y+1.15+12*Math.max(0,.16-boatElevation),z-Math.cos(azimuth)*3);
    }else if (driving) {
      const fp = raceCar?.footprint;
      const halfLen = (fp?.length ?? 4.5) * 0.5, roof = fp?.height ?? 1.45;
      const baseY = raceCar ? raceCar.pose.y - 0.5 : art.group.position.y;
      if (frontView) {
        cameraYaw = car.yaw;
        const fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
        const nose = halfLen + 0.16, eyeH = Math.min(2.55, Math.max(1.15, roof * 0.68));
        cameraGoal.set(car.x + fx * nose, baseY + eyeH, car.z + fz * nose);
        camera.position.copy(cameraGoal);
        cameraTarget.set(car.x + fx * (nose + 24), baseY + eyeH - 1.1, car.z + fz * (nose + 24));
        camera.lookAt(cameraTarget);
      } else {
        const yawDelta = Math.atan2(Math.sin(car.yaw - cameraYaw), Math.cos(car.yaw - cameraYaw));
        cameraYaw += yawDelta * blend;
        orbitHold = Math.max(0, orbitHold - dt);
        if (!orbitHold) {
          const decay = Math.exp(-dt * 5);
          orbit *= decay; orbitPitch *= decay;
        }
        const fx = Math.sin(cameraYaw + orbit), fz = -Math.cos(cameraYaw + orbit);
        const clearance = 3.0 + Math.min(2.0, Math.abs(car.forwardSpeed) * 0.075) + Math.max(0, roof - 1.5) * 0.8;
        const distance = halfLen + clearance;
        // Sweep towards the desired boom so a tight street shortens the chase view.
        let boom = 0.45;
        for (let d = 0.9; d <= distance + 0.4; d += 0.45) {
          const reach = Math.min(d, distance);
          if (!surface.canMove(car.x - fx * reach, car.z - fz * reach, 0.18, false)) break;
          boom = reach;
        }
        const camY = Math.max(1.85 + boom * 0.225, roof + 1.1 + (boom / Math.max(1, distance)) * 0.55);
        cameraGoal.set(car.x - fx * boom, baseY + camY + orbitPitch * boom, car.z - fz * boom);
        cameraGoal.y = Math.max(cameraGoal.y, surface.groundHeight(cameraGoal.x, cameraGoal.z, cameraGoal.y) + 0.38);
        camera.position.copy(cameraGoal);
        const ahead = Math.max(2.5, halfLen * 0.75);
        cameraTarget.set(car.x + fx * ahead, baseY + Math.max(0.90, roof * 0.58), car.z + fz * ahead);
        camera.lookAt(cameraTarget);
      }
    } else {
      // Past chest depth the body floats and swims (see walk); the surface it floats up to is the live swell.
      const targetEye = seated ? seated.y + 1.18 : footY < -swimDepth ? swimEye : footY + (crouched ? 1.12 : 1.65);
      eyeY += (targetEye - eyeY) * blend;
      // The collision steps run at 90 Hz. Render between the last two accepted
      // positions so other refresh rates don't alternate short and long strides.
      const t = accumulator / step;
      camera.position.set(previousX + (foot.x - previousX) * t,
        eyeY + previousLift + (footLift - previousLift) * t, previousZ + (foot.z - previousZ) * t);
      camera.rotation.set(pitch, -foot.yaw, 0, "YXZ");
    }
    swimming=!boat&&!driving&&!seated&&footY<-swimDepth;
    underwater=swimming&&camera.position.y<waterHeight()-.22;
    breath=underwater?Math.max(0,breath-dt):Math.min(12,breath+dt*8);
    const targetFov = driving ? baseFov + Math.min(8, Math.abs(car.forwardSpeed) * 0.26) : footFov;
    if (Math.abs(targetFov - camera.fov) > 0.015) {
      camera.fov += (targetFov - camera.fov) * blend;
      camera.updateProjectionMatrix();
    }
  }
  sync(0);

  const swim={
    get swimming(){return swimming;},
    get underwater(){return underwater;},
    get breath(){return breath;},
    get eye(){return swimEye;},
    get speed(){return Math.hypot(footVX,footVZ);},
    get heading(){return Math.atan2(footVX,footVZ);},
    get vertical(){return footVY;},
  };
  return {
    state,
    get boat(){return boat?.pose;},
    swim,
    helm(next:typeof boat){
      boat=next;boatAzimuth=0;boatElevation=.29;driving=crouched=false;keys.clear();accumulator=0;sync(0);
    },
    get footHeight(){return footY;},
    get crouched(){return crouched;},
    magnify(value: number) {
      if (value === magnification) return;
      magnification = value;
      footFov = 360 / Math.PI * Math.atan(Math.tan(baseFov * Math.PI / 360) / value);
      camera.fov = driving ? baseFov + Math.min(8, Math.abs(car.forwardSpeed) * .26) : footFov;
      camera.updateProjectionMatrix();
    },
    update(dt: number, driver?: Parameters<RaceCar["drive"]>[0]) {
      if (!active || !Number.isFinite(dt) || dt <= 0) return;
      const elapsed = Math.min(0.12, dt);
      accumulator += elapsed;
      while (accumulator >= step) { advance(driver); accumulator -= step; }
      if (raceCar) {
        // Parked, it holds itself on the handbrake. The race car goes wherever a person can: off the asphalt, over
        // kerbs, across forecourts and the sand. Buildings and walls stop it, and so does water over its sills.
        if (!driving) raceCar.drive({ throttle: 0, brake: 0, steer: 0, handbrake: 1, nos: 0 });
        const solid = surface.carBlocked ?? ((x: number, z: number, radius: number) => !surface.canMove(x, z, radius, false));
        raceCar.update(elapsed, (x, z, radius) => solid(x, z, radius) || surface.groundHeight(x, z, carLevel) < -0.8, surface.groundHeight);
      }
      sync(elapsed);
    },
    carryPassenger(at:{x:number;y:number;z:number},yaw:number){
      foot.x=at.x;foot.z=at.z;foot.yaw=cameraYaw=yaw;land(at.y);
      footVX=footVZ=0;sync(0);
    },
    /** Sits Léo down at `at` (`y` is the floor under the chair), or stands him up with no argument. */
    seat(at?: WorldPose & { y: number }) {
      seated = at && { y: at.y };
      if (at) {
        driving = crouched = false;
        foot = { x: at.x, z: at.z, yaw: at.yaw };
        cameraYaw = at.yaw; pitch = 0;
        footVX = footVZ = 0;
        land(at.y);
        eyeY = at.y + 1.18;
      }
      sync(0);
    },
    get seated() { return !!seated; },
    reset(nextSpawn: WorldPose, nextCar: WorldPose) {
      neutralize();
      driving = crouched = false;
      seated = undefined;boat=undefined;breath=12;
      foot = { ...nextSpawn };
      land(surface.groundHeight(foot.x, foot.z));
      carLevel = surface.groundHeight(nextCar.x, nextCar.z);
      pitch = 0.035;
      cameraYaw = foot.yaw;
      car = parkedCar(nextCar);
      raceCar?.place(nextCar, surface.groundHeight(nextCar.x, nextCar.z));
      sync(0);
    },
    /** Seat the player in the car wherever they stand, for a preview lap that drives itself. */
    ride() {
      driving = true; crouched = false; cameraYaw = car.yaw; frontView = bigRig();
      footVX = footVZ = accumulator = 0; keys.clear();
      sync(0);
    },
    dismount() {
      if (driving) interact();
      return !driving;
    },
    setActive(next: boolean, holdHelm = false) {
      // Only a brief cast swap at the wheel may carry movement through.
      // Any regular pause (menu, cutscene), blur or hidden tab clears it.
      const keep = holdHelm && (!!boat || driving) && (next ? performance.now() < helmHoldUntil : active);
      neutralize(keep);
      if (keep && !next) helmHoldUntil = performance.now() + 650;
      active = next;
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
