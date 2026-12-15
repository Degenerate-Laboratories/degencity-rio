// The driving gym's race car inside the game: the same simulation on the city's own streets, drawn with the
// gym's car view and handed to the world controller in place of the hatchback.
import { SpotLight, Quaternion, type Material, type Mesh, type Object3D } from "three/webgpu";
import { cars, heavy } from "../drive/cars";
import { CityDrive } from "../drive/city";
import { GymAudio } from "../gyms/driving/audio";
import { CarView, loadCarKit, type CarKit } from "../gyms/driving/carview";
import { buildProceduralCar, proceduralModels, type CarLook } from "../gyms/driving/procedural-car";
import type { Car } from "../drive/car";
import type { RaceCar, WorldPose } from "../world/controller";
import { mouthSide } from "../world/ground";
import { region } from "../world/regional";
import { structureStrips } from "../world/road-strips";
import { loadStreetDeck } from "../world/street-deck";
import { createStreetLife, type StreetHooks } from "./street-life";
import { roadLevel, walkLevel } from "../world/street-plan";
import { vehicleHeight } from "../world/traffic-fleet";

export async function createRaceCar(scene: Object3D, id: string, at: WorldPose, hooks: StreetHooks & { pedestrianZone?:(x:number,z:number,r:number)=>boolean } = {}): Promise<RaceCar & { city: CityDrive; life: ReturnType<typeof createStreetLife>; view: CarView; audio: GymAudio; headlights(on:boolean,night:number):void; setDetailedCars(entries: { car: Car; look?: CarLook }[]): void }> {
  // The player's car carries two and a half times its weight, so traffic and street furniture give way to it.
  const spec = heavy(cars.find(c => c.id === id) ?? cars[0], 2.5);
  // The same street deck the city drew from (fetched once). Each ground cell costs about 60 ms to build.
  const deck = await loadStreetDeck();
  performance.mark("boot:car-deck");
  const drive = await CityDrive.create(spec, {
    tiles: deck.tiles, scale: deck.scale, cell: deck.cell, roadLevel, walkLevel,
    height: (x, z) => region.terrainHeight(x, z),
    mouthSide,
    strips: structureStrips,
  }, { x: at.x, y: region.groundHeight(at.x, at.z), z: at.z, yaw: at.yaw });
  performance.mark("boot:car-drive");
  const starterView = new CarView(drive.car, await loadCarKit(spec), spec.colors[0], true, 0x39e6ff,"nando"), car = drive.car;
  scene.add(starterView.group);
  // The lamp lenses live on each body. One soft, unshadowed pool follows
  // the active chassis, even when it is drawn by the instanced traffic fleet.
  // Keep the light registered at zero by day to avoid WebGPU shader rebuilds.
  const beam = new SpotLight(0xfff0d5, 0, 45, .43, .72, .65), attitude = new Quaternion();
  beam.name = "Player headlights";
  scene.add(beam, beam.target);
  function headlights(on:boolean,night:number) {
    const c = drive.car, bike = c.spec.width < 1;
    beam.intensity = on ? night * (bike ? 60 : 80) : 0;
    if (!beam.intensity) return;
    const front = c.spec.length * .5, lamp = bike ? .93 : Math.min(1.12,vehicleHeight(c.spec.id)*.47);
    attitude.copy(c.body.rotation());
    beam.angle = bike ? .36 : .43;
    beam.position.set(0,lamp-.5,-front).applyQuaternion(attitude).add(c.pos);
    beam.target.position.set(0,-.48,-front-14).applyQuaternion(attitude).add(c.pos);
  }
  // Detailed views of every owned bespoke (procedural) car, kept while parked and after the player switches cars.
  // The fleet lists them each frame through setDetailedCars; the starter car keeps its own always-present view.
  // Only bespoke bodies named in the car list qualify; street bodies (hatch/sedan/van) and bikes keep the traffic
  // renderer. Street bodies copy model from cars[0], so the roster id test excludes them.
  // A GLB kit is the shared loadCarKit cache (`shared`): its geometry is never disposed here. `pending` holds GLB cars
  // whose kit is still loading, so a car dropped before it arrives is not given a view.
  const views = new Map<Car, { view: CarView; kit: CarKit; shared?: boolean }>(), pending = new Set<Car>();
  const live = () => views.get(drive.car)?.view ?? starterView;
  let lastLive: CarView = starterView, lastTick = performance.now();
  function setDetailedCars(entries: { car: Car; look?: CarLook }[]) {
    const want = new Map<Car, CarLook | undefined>();
    for (const e of entries) if (e.car !== car) want.set(e.car, e.look ?? e.car.look);
    for (const [c, v] of views) if (!want.has(c)) {
      scene.remove(v.view.group);
      if (!v.shared) {
        v.kit.chassis?.traverse(o => (o as any).geometry?.dispose?.());
        v.kit.wheel?.traverse(o => (o as any).geometry?.dispose?.());
        // The four wheels clone the same disc and caliper. Release each resource
        // once per kit, keeping the shared brake-face textures for the next car.
        if (v.kit.brake) {
          const materials = new Set<Material>();
          for (const root of [v.kit.brake.disc, v.kit.brake.caliper]) root.traverse(o => {
            const mesh = o as Mesh;
            if (!mesh.isMesh) return;
            mesh.geometry.dispose();
            if (Array.isArray(mesh.material)) mesh.material.forEach(m => materials.add(m));
            else materials.add(mesh.material);
          });
          for (const m of materials) m.dispose();
        }
      }
      views.delete(c);
    }
    for (const c of pending) if (!want.has(c)) pending.delete(c);
    const show = (c: Car, look: CarLook | undefined, kit: CarKit, shared?: boolean) => {
      const view = new CarView(c, kit, look?.paint ?? c.spec.colors[0], true, 0x39e6ff, "nando");
      view.night = lastLive.night; view.snap();
      views.set(c, { view, kit, shared }); scene.add(view.group);
    };
    for (const [c, look] of want) if (!views.has(c) && !pending.has(c)) {
      if (proceduralModels.has(c.spec.model)) { show(c, look, buildProceduralCar(c.spec, look)); continue; }
      pending.add(c);
      void loadCarKit(c.spec).then(kit => { if (pending.delete(c) && !views.has(c)) show(c, look, kit, true); });
    }
    // Pose every view, parked ones included. Runs from the fleet's per-frame update, so it also runs on foot.
    const now = performance.now(), dt = Math.min(0.1, (now - lastTick) / 1000); lastTick = now;
    const l = live();
    if (l !== lastLive) { l.group.visible = lastLive.group.visible; l.night = lastLive.night; lastLive.group.visible = true; lastLive = l; }
    const gunner = drive.sim.gunners[0];
    for (const v of [starterView, ...[...views.values()].map(x => x.view)]) {
      v.night = l.night; v.capture(); v.update(1, gunner, undefined, dt);
    }
  }
  performance.mark("boot:car-kit");
  // A handle for browser checks and the console.
  // Lamps, traffic lights, carts, stands and walkers on the streets round the car, all breakable.
  const life = createStreetLife(scene, drive, hooks);
  // The driving gym's synthesised engine, wind, tyres and impacts; it starts on the Play click.
  const audio = new GymAudio();
  Object.assign(globalThis, { __raceCar: drive, __streetLife: life });
  return {
    city: drive, life, get view() { return live(); }, audio, headlights, setDetailedCars,
    place(pose, y) { drive.place({ x: pose.x, y, z: pose.z, yaw: pose.yaw }, true, (x, z, from) => region.groundHeight(x, z, from)); live().snap(); },
    drive(input) { Object.assign(drive.car.input, input); },
    update(dt, blocked, ground) {
      // The normal wall response turns the vehicle along the wall. At a
      // pedestrian closure, brake before the posts instead. Test the leading
      // end through the next physics frame and leave reverse available.
      const zone=hooks.pedestrianZone,c=drive.car,{x,z}=c.pos;
      if(zone?.(x,z,18)){
        const sign=Math.abs(c.vLong)>.75?Math.sign(c.vLong):c.input.brake>0?-1:1;
        const reach=sign*(c.spec.length*.5+.35);
        const nx=x+c.forward.x*reach,nz=z+c.forward.z*reach;
        const margin=c.spec.width*.5+.4;
        if(zone(nx+c.vel.x*.12,nz+c.vel.z*.12,margin)&&!zone(x,z,0)){
          drive.held();
          c.body.setLinvel({x:0,y:c.vel.y,z:0},true);
          Object.assign(c.input,{throttle:0,brake:0,handbrake:1,nos:0});
        }
      }
      drive.update(dt, blocked, ground);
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
