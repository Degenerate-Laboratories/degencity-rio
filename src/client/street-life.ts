import {noCivilianWalks} from "../world/base-zones";
// Street life the race car can wreck, in the real city. As ground streams in round the car, each cell's
// streets are filled from the city's own data: its mapped street lamps and traffic lights, and along every
// sidewalk a deterministic scatter of bins, vendor carts, fruit stands, café tables, benches, cones and
// walkers. They live in the car's physics world through the same street module as the driving gym: fixed and
// cheap until the car is about to touch them, then loose bodies carrying its momentum.
import * as T from "three/webgpu";
import { convoyFalls } from "./raid-body";
import { createCityCrowd } from "./city-crowd";
import type { CityDrive } from "../drive/city";
import { propKinds, type PedSpawn, type PropKind, type PropSpawn } from "../drive/street";
import { Effects } from "../gyms/driving/fx";
import { propShapes, shapeGeometry } from "../gyms/driving/life";
import lampData from "../world/data/street-lights.json";
import poleData from "../world/data/signal-poles.json";
import stopData from "../world/data/stop-signs.json";
import { region } from "../world/regional";
import type { TrafficCar } from "../world/traffic";
import type { Witness } from "./heat";
import { live } from "../world/traffic/control";
import { isSurfaceStreet } from "../world/street-plan";
import { createTrafficBodies, type TrafficHooks } from "./traffic-bodies";
import { uploadFirst } from "../world/instance-upload";
import { busyness, crowdPace } from "../world/crowd-density";

const cellOf = (x: number, z: number) => Math.floor(x / region.cellSize) + "_" + Math.floor(z / region.cellSize);
/** A repeatable 0–1 number for a place, so the same street always has the same things on it. */
const chance = (x: number, z: number, salt: number) => { const v = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453; return v - Math.floor(v); };
/**
 * Height of somewhere to stand things: the street deck's paving where there is some, else open ground that is
 * neither carriageway nor sea, such as the beachfront promenade and plazas the districts draw themselves.
 */
const walkHeight = (x: number, z: number) => region.grade.mouth(x,z,1,true) || region.grade.bore(x,z,1)!==undefined ? undefined : region.streetHeight(x, z, "walk")
  ?? (region.streetHeight(x, z, "road") === undefined && !region.isOcean(x, z) && region.canMove(x, z, 0.45) ? region.groundHeight(x, z) : undefined);

interface Kerb { x: number; z: number; ux: number; uz: number; half: number; kind: string }
let lamps: Map<string, [number, number, number][]> | undefined, signals: Map<string, [number, number, number, number][]>, kerbs: Map<string, Kerb[]>;
let stops: Map<string, [number, number, number][]>;
/** The OSM node of the mapped traffic light each signal prop stands for. */
const signalNode = new WeakMap<PropSpawn, number>(), stopSign = new WeakSet<PropSpawn>();
function index() {
  if (lamps) return;
  lamps = new Map(); signals = new Map(); kerbs = new Map(); stops = new Map();
  const push = <V>(map: Map<string, V[]>, key: string, value: V) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };
  for (const [east, south, angle] of lampData as number[][]) push(lamps, cellOf(east / 10, south / 10), [east / 10, south / 10, angle / 1000]);
  for (const [osm, east, south, yaw] of poleData as number[][]) push(signals, cellOf(east / 10, south / 10), [east / 10, south / 10, yaw / 1000, osm]);
  for (const [, , , east, south, yaw] of stopData as number[][]) push(stops, cellOf(east / 10, south / 10), [east / 10, south / 10, yaw / 1000]);
  // Points every 14 m along the streets people actually stand on: no motorways, ramps, tunnels or bridges. Trunk
  // roads stay in: the beachfront avenues are tagged that way.
  for (const road of region.roads) {
    if (!isSurfaceStreet(road) || !/^(living_street|residential|unclassified|tertiary|secondary|primary|trunk)$/.test(road.kind)) continue;
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], length = Math.hypot(bx - ax, bz - az);
      if (length < 1) continue;
      for (let d = 7; d < length; d += 14) {
        const x = ax + (bx - ax) * d / length, z = az + (bz - az) * d / length;
        push(kerbs, cellOf(x, z), { x, z, ux: (bx - ax) / length, uz: (bz - az) / length, half: road.width / 2, kind: road.kind });
      }
    }
  }
}

/** Everything that stands on one cell's streets. `cityLamps` counts the leading props that are the city's own drawn lamps. */
function spawnsFor(cell: string) {
  index();
  const props: PropSpawn[] = [], peds: PedSpawn[] = [];
  const stand = (kind: PropKind, x: number, z: number, yaw: number) => {
    const y = walkHeight(x, z);
    // The pavement before an indoor venue (a levelled pad) is kept clear for its door.
    if (y === undefined || !region.canMove(x, z, 0.45) || region.pads.some(p => p.level && Math.hypot(x - p.x, z - p.z) < p.r + 4)) return false;
    props.push({ kind, x, y, z, yaw, cell });
    return true;
  };
  for (const [x, z, yaw] of lamps!.get(cell) ?? []) props.push({ kind: "lamp", x, y: walkHeight(x, z) ?? region.terrainHeight(x, z), z, yaw: -yaw, cell });
  const cityLamps = props.length;
  // Every mapped traffic light's pole, where the bake placed it at a corner of its junction (prepare-city-walks.mjs).
  for (const [x, z, yaw, osm] of signals.get(cell) ?? []) {
    props.push({ kind: "signal", x, y: walkHeight(x, z) ?? region.terrainHeight(x, z), z, yaw, cell });
    signalNode.set(props[props.length - 1], osm);
  }
  // A stop sign where the bake found streets meeting with no mapped control: a sign post under a red octagon.
  for (const [x, z, yaw] of stops.get(cell) ?? []) {
    props.push({ kind: "sign", x, y: walkHeight(x, z) ?? region.terrainHeight(x, z), z, yaw, cell });
    stopSign.add(props[props.length - 1]);
  }
  for (const k of kerbs.get(cell) ?? []) for (const side of [1, -1]) {
    // The sidewalk may start right at the kerb or beyond a cycle track or a verge. Step outward to the first paving.
    const reach = [1.1, 1.8, 2.6, 3.6, 4.8, 6.2].map(o => k.half + o).find(r => region.streetHeight(k.x - k.uz * side * r, k.z + k.ux * side * r, "walk") !== undefined)
      ?? [2.4, 3.8, 5.4].map(o => k.half + o).find(r => walkHeight(k.x - k.uz * side * r, k.z + k.ux * side * r) !== undefined);
    if (reach === undefined) continue;
    const x = k.x - k.uz * side * reach, z = k.z + k.ux * side * reach, along = Math.atan2(k.ux, -k.uz), roll = chance(x, z, 1);
    // Offsets along the road (a) and away from it (o), from this kerb point.
    const at = (a: number, o: number): [number, number] => [x + k.ux * a - k.uz * side * o, z + k.uz * a + k.ux * side * o];
    if (roll < 0.1) stand("bin", x, z, along);
    else if (roll < 0.22) stand("cart", x, z, along + (side > 0 ? 0 : Math.PI));
    else if (roll < 0.26) { if (stand("stall", x, z, along)) { stand("crate", ...at(1.5, 0.1), along + 0.4); stand("crate", ...at(-1.5, 0.2), along - 0.3); } }
    else if (roll < 0.32) { if (stand("table", x, z, along)) { stand("umbrella", ...at(0.1, 0.5), 0); stand("chair", ...at(0.8, 0), along); stand("chair", ...at(-0.8, 0.1), along); } }
    else if (roll < 0.38) stand("bench", ...at(0, 0.5), along);
    else if (roll < 0.42) stand("hydrant", ...at(0, -0.5), along);
    else if (roll < 0.47) stand("sign", ...at(0, -0.4), along + Math.PI / 2);
    else if (roll < 0.52) for (const a of [-1.2, 0, 1.2]) stand("cone", ...at(a, -0.6), 0);
    // Someone pacing this stretch of sidewalk: more of them, and slower, where the city is busy (crowd-density.ts).
    const busy = busyness(x, z, k.kind);
    if (chance(x, z, 2) < Math.min(0.45, 0.26 * busy)) {
      const [bx, bz] = at(16, 0.3), y = walkHeight(x, z);
      if (y !== undefined && walkHeight(bx, bz) !== undefined && region.canMove(bx, bz, 0.4)
        && !noCivilianWalks(x,z) && !noCivilianWalks(bx,bz) && !noCivilianWalks((x+bx)/2,(z+bz)/2))
        peds.push({ ax: x, az: z, bx, bz, y, speed: (1.1 + chance(x, z, 3) * 0.6) * crowdPace(busy), look: Math.floor(chance(x, z, 4) * 1000), cell });
    }
  }
  return { props, peds, cityLamps };
}

/** What the game lends this layer: a way to take its own lamps and traffic cars out of its hands. */
export interface StreetHooks {
  knockLamp?(x: number, z: number): void;
  traffic?: TrafficHooks;
  /** Told what the car just did, in heat points and who can report it: street furniture 1 and a lamp or signal 2 (police
   * only), a wrecked vehicle 3 (police only), a responder 20, a person 8. */
  mayhem?(points: number, who?: Witness): void;
}
// Heights of a signal's red, amber and green lamps above the middle of its pole (propShapes.signal), how far in front
// of the pole a lens sits over each, and the lens colours: lit, and dark for a lamp that is off.
const LAMP_Y = [2.38, 2.05, 1.72], LENS_Z = -0.39, LENS_LIT = [0xff3b30, 0xffb020, 0x2fd15a], LENS_OFF = 0x15181a;
// Sized for the densest part of the centre, where nine ground cells hold about 3,900 props.
const capacity: Partial<Record<PropKind, number>> = { lamp: 700, signal: 240, bin: 520, cart: 520, stall: 520, crate: 1280, fruit: 420, table: 440, chair: 880, umbrella: 440, bench: 400, hydrant: 240, sign: 400, cone: 840 };

export function createStreetLife(scene: T.Object3D, drive: CityDrive, hooks: StreetHooks = {}) {
  const street = drive.sim.street, group = new T.Group(), fx = new Effects();
  const crowd = createCityCrowd(group,street);
  // Never hand a moving city extra to the parked street simulation.
  street.onThreat = (x, z, radius) => { if (!convoyFalls.has(scene)) crowd.adopt(x, z, radius); };
  let focus: {x:number;z:number;jog:boolean} | undefined;
  group.name = "Breakable street life";
  scene.add(group, fx.group);
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const hidden = new T.Matrix4().makeScale(0, 0, 0), matrix = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1), color = new T.Color();
  const pool = (mesh: T.InstancedMesh) => {
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, hidden);
    group.add(mesh);
    // Slots are handed out lowest first. `top` is one past the highest slot in use: update() draws only that many.
    // `dirty` marks a pool whose matrices changed this frame: update() then uploads its first `top` slots once.
    return { mesh, top: 0, dirty: false, free: Array.from({ length: mesh.count }, (_, i) => mesh.count - 1 - i) };
  };
  const kinds = new Map<PropKind, ReturnType<typeof pool>>();
  for (const [kind, n] of Object.entries(capacity) as [PropKind, number][]) kinds.set(kind, pool(new T.InstancedMesh(shapeGeometry(propShapes[kind]), material, n)));
  // A lens over each lamp of each standing signal, showing what the traffic it faces sees: three per signal slot.
  const lenses = pool(new T.InstancedMesh(new T.BoxGeometry(0.22, 0.22, 0.04), new T.MeshBasicMaterial(), capacity.signal! * 3));
  lenses.mesh.castShadow = false;
  lenses.mesh.setColorAt(0, color.set(LENS_OFF));
  // The red octagon over each standing stop sign's panel (propShapes.sign), one per sign slot.
  const plates = pool(new T.InstancedMesh(new T.CylinderGeometry(0.43, 0.43, 0.07, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8).translate(0, 0.85, 0),
    new T.MeshStandardMaterial({ color: 0xc4161c, roughness: 0.6 }), capacity.sign!));
  /** The light each signal slot shows, -1 for none. */
  const showing = new Map<number, number>(), local = new T.Matrix4();
  const signalOf = new Map<number, number>();
  const showLight = (slot: number, prop?: { x: number; y: number; z: number; yaw: number }, osm?: number) => {
    const now = prop && osm !== undefined ? live.control?.lamp(osm, Math.sin(prop.yaw), -Math.cos(prop.yaw), live.clock) ?? -1 : -1;
    const was = showing.get(slot) ?? -1;
    if (now === was) return;
    showing.set(slot, now);
    for (let k = 0; k < 3; k++) {
      if (now < 0 || !prop) { lenses.mesh.setMatrixAt(slot * 3 + k, hidden); continue; }
      if (was < 0) lenses.mesh.setMatrixAt(slot * 3 + k, matrix.compose(p.set(prop.x, prop.y + propKinds.signal.half[1], prop.z), q.setFromAxisAngle(T.Object3D.DEFAULT_UP, -prop.yaw), one).multiply(local.makeTranslation(0, LAMP_Y[k], LENS_Z)));
      // Lamps run red, amber, green from the top; the light's state counts green 0, amber 1, red 2.
      lenses.mesh.setColorAt(slot * 3 + k, color.set(k === 2 - now ? LENS_LIT[k] : LENS_OFF));
    }
    lenses.dirty = true;
  };
  // Which instance each live prop and walker draws through, and which lamps the city is still drawing itself.
  const propSlot = new Map<number, number>(), cityLamp = new Set<number>(), knocked = new Set<number>(), stopProp = new Set<number>();
  let seenProps = 0;
  // Arrivals that found every instance of their kind taken. They are offered one again each frame.
  let waitingProps: number[] = [];
  // Traffic cars near the race car are solid bodies: bumped, knocked loose or wrecked by how hard they are hit.
  const bodies = hooks.traffic ? createTrafficBodies(drive, hooks.traffic, hooks.mayhem) : undefined;

  const fill = (cell: string) => {
    const { props, peds, cityLamps } = spawnsFor(cell);
    props.forEach((spawn, n) => {
      const i = street.addProp(spawn), osm = signalNode.get(spawn);
      if (n < cityLamps) cityLamp.add(i);
      if (osm !== undefined) signalOf.set(i, osm);
      if (stopSign.has(spawn)) stopProp.add(i);
    });
    for (const ped of peds) street.addPed(ped);
  };
  // A cell fills once its street deck is drawn. Until then its street heights are unset, walkHeight falls back to bare
  // ground, and walkers and props stand on the carriageway, where the first car through knocks them down. A cell
  // with no kerbs has no deck to wait for.
  const waiting = new Set<string>();
  const decked = (cell: string) => { index(); return !kerbs.get(cell)?.length || kerbs.get(cell)!.some(k => region.streetHeight(k.x, k.z) !== undefined); };
  drive.onCell = (cell, live) => { if (!live) { waiting.delete(cell); street.dropCell(cell); } else if (decked(cell)) fill(cell); else waiting.add(cell); };
  for (const cell of drive.liveCells) drive.onCell(cell, true);

  return {
    crowd,
    focus(x:number,z:number,jog:boolean) {focus={x,z,jog}; drive.walkerFocus=street.focus=focus;},
    counts: () => ({ props: propSlot.size, walkers: crowd.size, wrecks: bodies?.counts().wrecks ?? 0 }),
    bodies,
    /** An explosion: standing furniture and walkers within reach go down, and everything loose is thrown outward. */
    boom(at: { x: number; y: number; z: number }, radius = 9) {
      street.threat("blast", at.x, at.z, 75, 11);
      const away = (x: number, z: number, speed: number, lift: number) => { const d = Math.hypot(x - at.x, z - at.z) || 1; return { x: (x - at.x) / d * speed, y: lift, z: (z - at.z) / d * speed }; };
      street.props.forEach((prop, i) => { if (!prop.gone && !prop.broken && Math.hypot(prop.x - at.x, prop.z - at.z) < radius * 0.8) street.knockProp(i, away(prop.x, prop.z, 8, 6)); });
      if (!convoyFalls.has(scene)) street.peds.forEach((ped, i) => { if (ped.state === "walk" && Math.hypot(ped.x - at.x, ped.z - at.z) < radius * 0.8) street.knockPed(i, away(ped.x, ped.z, 7, 5)); });
      drive.sim.world.bodies.forEach(body => {
        const t = body.translation(), d = Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z);
        if (!body.isDynamic() || d > radius) return;
        const push = away(t.x, t.z, 14 * (1 - d / radius) * body.mass(), 8 * (1 - d / radius) * body.mass());
        body.applyImpulse(push, true);
      });
      for (let n = 0; n < 4; n++) fx.puff({ x: at.x + (Math.random() - 0.5) * 3, y: at.y + 0.5 + n * 0.7, z: at.z + (Math.random() - 0.5) * 3 }, n ? 0x3a3632 : 0xffb347, 6, 1.8, { x: 0, y: 2.5, z: 0 }, 0.7);
      fx.burst(at, 40, 14);
    },
    /** A traffic car is wrecked outright, as by a shot. Returns its loose body. */
    wreck: (t: TrafficCar) => bodies!.wreck(t),
    update(dt: number) {
      for (const cell of waiting) if (decked(cell)) { waiting.delete(cell); fill(cell); }
      crowd.update(dt,focus?.x ?? drive.car.pos.x, focus?.z ?? drive.car.pos.z,focus?.jog ?? true);
      // New arrivals take an instance. Anything already retired is passed over, and anything that finds its kind
      // full waits for one to come free. A lamp the city draws stays invisible here until it is knocked down.
      const arrivals = waitingProps;
      waitingProps = [];
      for (; seenProps < street.props.length; seenProps++) arrivals.push(seenProps);
      for (const i of arrivals) {
        const prop = street.props[i], kind = kinds.get(prop.kind);
        if (prop.gone || !kind) continue;
        const slot = kind.free.pop();
        if (slot === undefined) { waitingProps.push(i); continue; }
        propSlot.set(i, slot);
        if (!cityLamp.has(i)) kind.mesh.setMatrixAt(slot, matrix.compose(p.set(prop.x, prop.y + propKinds[prop.kind].half[1], prop.z), q.setFromAxisAngle(T.Object3D.DEFAULT_UP, -prop.yaw), one));
        kind.dirty = true;
        if (prop.kind === "sign") { plates.mesh.setMatrixAt(slot, stopProp.has(i) ? matrix : hidden); plates.dirty = true; }
      }
      for (const kind of kinds.values()) kind.top = 0;
      for (const [i, slot] of propSlot) {
        const prop = street.props[i], kind = kinds.get(prop.kind)!;
        const signal = prop.kind === "signal";
        if (!prop.gone && slot >= kind.top) kind.top = slot + 1;
        if (prop.gone) {
          kind.mesh.setMatrixAt(slot, hidden); kind.free.push(slot); propSlot.delete(i); cityLamp.delete(i); kind.dirty = true;
          if (signal) showLight(slot);
          if (stopProp.delete(i)) { plates.mesh.setMatrixAt(slot, hidden); plates.dirty = true; }
          continue;
        }
        if (signal) showLight(slot, prop.broken ? undefined : prop, signalOf.get(i));
        if (!prop.broken) continue;
        if (stopProp.delete(i)) { plates.mesh.setMatrixAt(slot, hidden); plates.dirty = true; }
        if (cityLamp.has(i) && !knocked.has(i)) { knocked.add(i); hooks.knockLamp?.(prop.x, prop.z); }
        const t = prop.body.translation(), r = prop.body.rotation();
        kind.mesh.setMatrixAt(slot, matrix.compose(p.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), one));
        kind.dirty = true;
      }
      // Draw the slots in use, not the whole pool: an unused instance still costs its triangles in both passes.
      for (const kind of kinds.values()) { kind.mesh.count = kind.top; kind.mesh.visible = kind.top > 0; if (kind.dirty) uploadFirst(kind.mesh.instanceMatrix, kind.top); }
      lenses.mesh.count = kinds.get("signal")!.top * 3; lenses.mesh.visible = lenses.mesh.count > 0;
      plates.mesh.count = kinds.get("sign")!.top; plates.mesh.visible = plates.mesh.count > 0;
      if (plates.dirty || kinds.get("sign")!.dirty) uploadFirst(plates.mesh.instanceMatrix, plates.mesh.count);
      // A signal slot can come back into range without its lenses changing, so they upload with the signals too.
      if (lenses.dirty || kinds.get("signal")!.dirty) { uploadFirst(lenses.mesh.instanceMatrix, lenses.mesh.count); uploadFirst(lenses.mesh.instanceColor!, lenses.mesh.count); }
      for (const kind of kinds.values()) kind.dirty = false;
      lenses.dirty = false; plates.dirty = false;
      // What the car just did to the street: dust, sparks, and a burst where a stand let go of its fruit.
      for (const e of drive.events) {
        if (e.type === "break") {
          hooks.mayhem?.(e.kind === "lamp" || e.kind === "signal" ? 2 : e.kind === "fruit" || e.kind === "crate" ? 0 : 1, "police");
          fx.puff(e.at, e.kind === "stall" || e.kind === "cart" ? 0xffc46b : 0xcfc6b4, 2.4, 0.8);
          if (e.kind === "lamp" || e.kind === "signal" || e.kind === "sign" || e.kind === "hydrant") fx.burst(e.at, 16, 8);
          if (e.kind === "stall" || e.kind === "cart" || e.kind === "kiosk") fx.burst(e.at, 22, 9);
        } else if (e.type === "pedHit") { hooks.mayhem?.(8); fx.puff(e.at, 0xd8cdb8, 1.4, 0.5); street.threat("body", e.at.x, e.at.z, 26, 6, 0.8); }
        else if (e.type === "crash" && e.force > drive.car.spec.mass * 120) fx.burst(e.at, 8, 6);
      }
      bodies?.update(dt);
      fx.car(drive.car);
      fx.update(dt);
    },
    dispose() { crowd.dispose(); drive.walkerFocus=undefined; drive.onCell = undefined; bodies?.dispose(); group.removeFromParent(); fx.group.removeFromParent(); },
  };
}
