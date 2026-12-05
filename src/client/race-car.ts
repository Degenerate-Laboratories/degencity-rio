// The driving gym's race car inside the game: the same simulation on the city's own streets, drawn with the
// gym's car view and handed to the world controller in place of the hatchback.
import type { Object3D } from "three/webgpu";
import { cars, heavy } from "../drive/cars";
import { CityDrive } from "../drive/city";
import { GymAudio } from "../gyms/driving/audio";
import { CarView, loadCarKit } from "../gyms/driving/carview";
import type { RaceCar, WorldPose } from "../world/controller";
import { mouthSide } from "../world/ground";
import { region } from "../world/regional";
import { structureStrips } from "../world/road-strips";
import { loadStreetDeck } from "../world/street-deck";
import { createStreetLife, type StreetHooks } from "./street-life";
import { roadLevel, walkLevel } from "../world/street-plan";
import { vehicleHeight } from "../world/traffic-fleet";

export async function createRaceCar(scene: Object3D, id: string, at: WorldPose, hooks: StreetHooks = {}): Promise<RaceCar & { city: CityDrive; life: ReturnType<typeof createStreetLife>; view: CarView; audio: GymAudio }> {
  // The player's car carries two and a half times its weight, so traffic and street furniture give way to it.
  const spec = heavy(cars.find(c => c.id === id) ?? cars[0], 2.5);
  // The same street deck the city drew from (fetched once). Each ground cell costs about 60 ms to build.
  const deck = await loadStreetDeck();
  performance.mark("boot:car-deck");
  const drive = await CityDrive.create(spec, {
    tiles: deck.tiles, scale: deck.scale, cell: deck.cell, roadLevel, walkLevel,
    height: (x, z) => region.terrainHeight(x, z),
    hidden: (x, z) => mouthSide(x, z) === 1,
    strips: structureStrips,
  }, { x: at.x, y: region.groundHeight(at.x, at.z), z: at.z, yaw: at.yaw });
  performance.mark("boot:car-drive");
  const view = new CarView(drive.car, await loadCarKit(spec), spec.colors[0], true, 0x39e6ff,"nando"), car = drive.car;
  scene.add(view.group);
  performance.mark("boot:car-kit");
  // A handle for browser checks and the console.
  // Lamps, traffic lights, carts, stands and walkers on the streets round the car, all breakable.
  const life = createStreetLife(scene, drive, hooks);
  // The driving gym's synthesised engine, wind, tyres and impacts; it starts on the Play click.
  const audio = new GymAudio();
  Object.assign(globalThis, { __raceCar: drive, __streetLife: life });
  return {
    city: drive, life, view, audio,
    place(pose, y) { drive.place({ x: pose.x, y, z: pose.z, yaw: pose.yaw }, true, (x, z, from) => region.groundHeight(x, z, from)); view.snap(); },
    drive(input) { Object.assign(drive.car.input, input); },
    update(dt, blocked, ground) {
      drive.update(dt, blocked, ground);
      if(drive.car===car){view.capture();view.update(1, drive.sim.gunners[0], undefined, dt); }
      life.update(dt);
      audio.update(drive.car);
      let peds = 0;
      // Only sound the player car's own impacts while they are actually in it; a car left wedged in a crash
      // state keeps emitting crash/wreck events every frame, which otherwise grinds on after you step out.
      if (audio.running > 0) for (const e of drive.events) {
        if (e.type === "crash" && e.car === 0) audio.crash(Math.min(1, e.force / (spec.mass * 400)));
        else if (e.type === "break") audio.clatter(0.7);
        else if (e.type === "wreck") audio.crash(0.6);
        else if (e.type === "pedHit") peds++;
      }
      // Striking many bodies in one frame would stack identical thuds into a clipping buzz: play one, firmer for a group.
      if (peds > 0) audio.thud(Math.min(1.3, 0.75 + peds * 0.12));
    },
    get footprint(){return {...drive.car.spec,height:vehicleHeight(drive.car.spec.id)};},
    get trauma(){return drive.car.trauma;},
    get pose() { const car=drive.car; return { x: car.pos.x, y: car.pos.y, z: car.pos.z, yaw: car.yaw, vx: car.vel.x, vz: car.vel.z, forwardSpeed: car.vLong }; },
  };
}
