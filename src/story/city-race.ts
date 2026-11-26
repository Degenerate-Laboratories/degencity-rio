// The real street race a story scene stages: the player's physics car on the grid, one rival driver from the
// driving gym on the same simulation, checkpoint gates along the circuit and the passenger's gun on demand.
// The city's CityDrive keeps its own DriveSim; the race rides inside it, so the story adds no second world.
import type { Object3D } from "three/webgpu";
import type { CityDrive } from "../drive/city";
import { Course } from "../drive/course";
import { cars, type CarSpec } from "../drive/cars";
import { circuitCourse } from "../world/circuits";
import type { Pose } from "../drive/math";
import { Race, type Gate } from "../drive/race";
import { Rival } from "../drive/rival";
import { CarView, loadCarKit } from "../gyms/driving/carview";

export interface CityRace {
  /** The rules the sim advances: the story reads the countdown, gates and finish off its events. */
  readonly race: Race;
  /** How far along the lap the player is, 0 to 1, and whether the grid is still held. */
  playerProgress(): number;
  running(): boolean;
  /** Where the player stands in the race right now. */
  place(): number;
  /** True once the race finished and the player's place is settled. */
  result(): "win" | "lose" | undefined;
  /** Put the rival's passenger in the mood: it answers fire from then on. */
  provoke(): void;
  /** The passenger leans out for the next shot: call every frame while you want the shot taken. */
  callGunner(): boolean;
  /** Scene-time path of the race so far, for the story camera. */
  rivalPose(): { x: number; y: number; z: number; yaw: number };
  /** Per-frame picture work: the rival's body and its passenger. */
  update(dt: number): void;
  dispose(): void;
}

/** Gates about every 140 m, the first one on the start line. */
function gates(course: Course): Gate[] {
  const count = Math.max(6, Math.round(course.length / 140)), out: Gate[] = [];
  for (let g = 0; g < count; g++) {
    const t = course.at(Math.round((g * course.length / count) / course.spacing));
    out.push({ x: t.x, y: t.y, z: t.z, fx: t.fx, fz: t.fz, half: t.half });
  }
  return out;
}

/** The two grid slots just behind the start line: the player ahead on the left, the rival behind on the right. */
export function raceGrid(circuitId: string): { player: Pose; rival: Pose } {
  const { points, closed } = circuitCourse(circuitId);
  const course = new Course(points, closed);
  return { player: course.pose(-6, 0.9), rival: course.pose(-11, -0.9) };
}

export async function createCityRace(scene: Object3D, drive: CityDrive, rivalSpec: string, circuitId: string, laps: number, grid: Pose): Promise<CityRace> {
  const { points, closed } = circuitCourse(circuitId);
  const course = new Course(points, closed);
  const spec: CarSpec = cars.find(c => c.id === rivalSpec) ?? cars[1] ?? cars[0];
  // The rival drives the same rules as the gym: it knows the course and nothing else.
  const rivalCar = drive.sim.addCar(spec, { x: grid.x, y: grid.y, z: grid.z, yaw: grid.yaw });
  const view = new CarView(rivalCar, await loadCarKit(spec), spec.colors[1] ?? spec.colors[0], false, 0xd94f3d,"rafa");
  scene.add(view.group);
  const race = new Race(gates(course), "circuit", laps);
  drive.sim.race = race;
  const playerIndex = race.add(drive.car, "LÉO", true);
  const rivalIndex = race.add(rivalCar, "FAÍSCA");
  const rivalCarIndex = drive.sim.cars.indexOf(rivalCar);
  const rival = new Rival(rivalCar, course, 0.74, 5);
  drive.sim.rivals.push(rival);
  // The rival's passenger holds fire until the player cheats.
  drive.sim.dirty = false;
  let provoked = false, wantShot = false;
  drive.raceVehicles.set(rivalCar,{paint:spec.colors[1]??spec.colors[0],take(){
    drive.raceVehicles.delete(rivalCar);
    const ai=drive.sim.rivals.indexOf(rival);if(ai>=0)drive.sim.rivals.splice(ai,1);
    // Race standings retain the rival's last position when the driver loses the car.
    rivalCar.frozen=true;rivalCar.body.setEnabled(false);view.group.visible=false;
  }});

  return {
    race,
    playerProgress() {
      const me = race.entrants[playerIndex];
      return me ? me.progress / Math.max(1, race.laps * race.gates.length - 1) : 0;
    },
    running() { return race.state === "running"; },
    place() { return race.entrants[playerIndex]?.place ?? 1; },
    result() {
      const me = race.entrants[playerIndex];
      if (race.state !== "finished" || me?.finish === undefined) return undefined;
      return me.place === 1 ? "win" : "lose";
    },
    provoke() { provoked = wantShot = true; drive.sim.dirty = true; },
    callGunner() {
      if (!wantShot) return false;
      const gunner = drive.sim.gunners[0];
      if (!gunner || gunner.state !== "idle") return false;
      gunner.trigger();
      return true;
    },
    rivalPose() { const p = rivalCar.pos; return { x: p.x, y: p.y, z: p.z, yaw: rivalCar.yaw }; },
    update(dt) {
      view.capture();
      view.update(1, drive.sim.gunners[rivalCarIndex] ?? undefined, undefined, dt);
      if (wantShot && provoked) {
        const gunner = drive.sim.gunners[0];
        if (gunner?.state === "idle") gunner.trigger();
      }
    },
    dispose() {
      drive.raceVehicles.delete(rivalCar);
      rivalCar.body.setEnabled(false);
      drive.sim.race = undefined;
      drive.sim.rivals.length = 0;
      drive.sim.dirty = provoked;
      scene.remove(view.group);
      void rivalIndex;
    },
  };
}
