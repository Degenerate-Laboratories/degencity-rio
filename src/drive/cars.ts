// Race car roster. Fictional cars. Handling numbers and the tuning rules below are ported from the Claude-for-speed
// reference (Madni-Aghadi/Claude-for-speed, src/vehicle/CarData.js at ec093f2). They are arcade values, not spec sheets.
// Lengths, wheel sizes, track and wheelbase are measured from each model by tools/cars/convert.py.
//
// Rules that hold across the roster:
// 1. The tyre peaks near 1.8 * mu / corneringStiffness radians of slip. driftAngle must sit above that,
//    or the drift stabiliser fires during ordinary limit cornering.
// 2. Peak restoring force of the stabiliser is 0.30 * stability * rear load. Above about 1.0 the car is on rails.
// 3. driftDamp sets how fast a slide opens. High is forgiving, low is a knife edge.
export interface CarSpec {
  id: string; name: string; cls: string;
  /** Model name under the gym's assets/cars folder. A car without its model draws as a painted box. */
  model: string;
  length: number; width: number; wheelR: number; wheelTrack: number; wheelbase: number;
  mass: number; topSpeed: number; torque: number; brakeForce: number; redline: number;
  gripFront: number; gripRear: number; steerLock: number; driftAngle: number; stability: number; driftDamp: number;
  downforce: number; weightFrontBias: number;
  cd: number; frontArea: number; inertiaK: number; nosDuration: number; corneringStiffness: number; steerBalance: number;
  finalDrive?: number;
  /** Brake upgrade (garage brake stage), service brakes only: `brakeBoost` scales the pedal's force, `brakeBite` the grip
   *  the tyres can use under braking. Unset = 1. Reverse and the handbrake ignore both. */
  brakeBoost?: number; brakeBite?: number;
  /** Per-vehicle gearbox ratios (high → low). Unset = the shared default set in car.ts (6-speed). */
  gears?: readonly number[];
  colors: number[];
}

const base = {
  cd: 0.32, frontArea: 2.05, inertiaK: 1.62, nosDuration: 4.4, redline: 8200, weightFrontBias: 0.42,
  corneringStiffness: 17, downforce: 1.35, driftDamp: 2.8, steerBalance: 0.83,
};

/** At its top speed in top gear a car turns this share of its redline: a cruise, not a scream. The gear below then
 *  lands near 97 %, so the redline upshift takes it into top just before the cap. */
export const CRUISE_REVS = 0.8;
/** The shared box in car.ts without its 6th: hatches, vans, the Garra and the Sombra top out in 5th. */
export const FIVE_SPEED = [3.9, 2.28, 1.68, 1.29, 1.02] as const;
/**
 * Gear a car from its top speed and redline (rather than one final drive for all): the final drive that puts top gear at
 * CRUISE_REVS of the redline at top speed. Torque scales against the shared 3.55 (or the car's own final drive) so
 * the push at the wheels in every gear, and so the launch, stays what it was.
 */
export function geared<S extends CarSpec>(spec: S, wheelR = spec.wheelR): S {
  const from = spec.finalDrive ?? 3.55;
  const top = spec.gears ? spec.gears[spec.gears.length - 1] : 0.84;   // car.ts's shared 6th
  const finalDrive = CRUISE_REVS * spec.redline * 2 * Math.PI * wheelR / (60 * top * spec.topSpeed);
  return { ...spec, finalDrive, torque: spec.torque * from / finalDrive };
}

const roster: CarSpec[] = [
  { ...base, id: "trovao", name: "Trovão", cls: "S · Hyper", model: "trovao",
    length: 4.8, width: 2.03, wheelR: 0.368, wheelTrack: 1.685, wheelbase: 2.698, mass: 1520, topSpeed: 97, torque: 1150, brakeForce: 21500,
    gripFront: 1.44, gripRear: 1.56, steerLock: 0.52, driftAngle: 0.12, stability: 1.85, driftDamp: 3.4, redline: 7000, downforce: 1.9,
    colors: [0xf2f4f8, 0x111318, 0xffb020, 0xff2d78, 0x39e6ff, 0x8c1622] },
  { ...base, id: "vibora", name: "Víbora", cls: "A · Exotic", model: "vibora",
    length: 4.46, width: 1.9, wheelR: 0.355, wheelTrack: 1.553, wheelbase: 2.607, mass: 1430, topSpeed: 90, torque: 980, brakeForce: 20500,
    gripFront: 1.4, gripRear: 1.52, steerLock: 0.54, driftAngle: 0.125, stability: 1.78, driftDamp: 3.2, redline: 7000, downforce: 1.65,
    colors: [0x3ddc4a, 0x111318, 0xf2f4f8, 0xffb020, 0xff2d78, 0x1b3fbf] },
  { ...base, id: "onca", name: "Onça", cls: "A · Grand tourer", model: "onca",
    length: 4.69, width: 2.0, wheelR: 0.353, wheelTrack: 1.706, wheelbase: 2.711, mass: 1720, topSpeed: 77.8, torque: 1100, brakeForce: 21000, weightFrontBias: 0.53,
    gripFront: 1.36, gripRear: 1.48, steerLock: 0.55, driftAngle: 0.128, stability: 1.74, driftDamp: 3.0, redline: 6200, downforce: 1.55,
    colors: [0x181a1f, 0xd8121a, 0xf2f4f8, 0xffb020, 0x1b3fbf, 0x3dff9e] },
  { ...base, id: "brasa", name: "Brasa", cls: "A · Muscle", model: "brasa",
    length: 4.76, width: 1.82, wheelR: 0.343, wheelTrack: 1.49, wheelbase: 2.669, mass: 1530, topSpeed: 72.2, torque: 1010, brakeForce: 19000, weightFrontBias: 0.52,
    gripFront: 1.28, gripRear: 1.42, steerLock: 0.53, driftAngle: 0.135, stability: 1.62, driftDamp: 2.8, redline: 6000, downforce: 1.2,
    colors: [0xffb020, 0x111318, 0xf2f4f8, 0x8c1622, 0x39e6ff, 0x3dff9e] },
  { ...base, id: "mare", name: "Maré", cls: "B · Sports", model: "mare",
    length: 5.0, width: 2.1, wheelR: 0.379, wheelTrack: 1.844, wheelbase: 2.983, mass: 1900, topSpeed: 80, torque: 1000, brakeForce: 20500, weightFrontBias: 0.54,
    gripFront: 1.24, gripRear: 1.4, steerLock: 0.56, driftAngle: 0.14, stability: 1.58, driftDamp: 2.7, redline: 6800, downforce: 1.05,
    colors: [0x39e6ff, 0x111318, 0xf2f4f8, 0xff2d78, 0xffb020, 0x8c1622] },
  // Modelled in code, not from a GLB (model "jaguar" → src/gyms/driving/procedural-car.ts). A lower, longer-nosed
  // fastback in the Onça's grand-tourer class; handling tuned a touch sharper for the lighter, lower body.
  { ...base, id: "jaguar", name: "Jaguar", cls: "A · Grand tourer", model: "jaguar",
    length: 4.64, width: 1.95, wheelR: 0.345, wheelTrack: 1.64, wheelbase: 2.76, mass: 1660, topSpeed: 80.6, torque: 1120, brakeForce: 21500, weightFrontBias: 0.51,
    gripFront: 1.38, gripRear: 1.5, steerLock: 0.56, driftAngle: 0.126, stability: 1.78, driftDamp: 3.0, redline: 6800, downforce: 1.6,
    colors: [0x0f5c3a, 0x101318, 0xf2f4f8, 0xd8c04a, 0xb02a1a, 0x39e6ff] },
  // Code-modelled simplifications of the Jaguar template (model → car-geometry.ts, offered in the car shop).
  { ...base, id: "copa", name: "Copa", cls: "B · Coupé", model: "copa",
    length: 4.40, width: 1.90, wheelR: 0.335, wheelTrack: 1.60, wheelbase: 2.616, mass: 1480, topSpeed: 72.2, torque: 1000, brakeForce: 20000, weightFrontBias: 0.5,
    gripFront: 1.34, gripRear: 1.46, steerLock: 0.57, driftAngle: 0.13, stability: 1.72, driftDamp: 3.0, redline: 6800, downforce: 1.4,
    colors: [0x2a66c4, 0x101318, 0xf2f4f8, 0xffb020, 0xd8121a, 0x3dff9e] },
  { ...base, id: "rua", name: "Rua", cls: "C · Compact", model: "rua",
    length: 4.15, width: 1.78, wheelR: 0.32, wheelTrack: 1.50, wheelbase: 2.468, mass: 1320, topSpeed: 37.5, torque: 820, brakeForce: 17500, weightFrontBias: 0.58,
    gripFront: 1.22, gripRear: 1.3, steerLock: 0.58, driftAngle: 0.14, stability: 1.55, driftDamp: 2.7, redline: 6500, gears: FIVE_SPEED, downforce: 1.0,
    colors: [0xd0d4d8, 0x1b2026, 0xb44532, 0x3a7d44, 0xf2c230, 0x355a7a] },
  { ...base, id: "ninho", name: "Ninho", cls: "C · Compact", model: "ninho",
    length: 3.69, width: 1.55, wheelR: 0.28, wheelTrack: 1.30, wheelbase: 2.36, mass: 860, topSpeed: 37.5, torque: 520, brakeForce: 14000, weightFrontBias: 0.6,
    gripFront: 1.15, gripRear: 1.22, steerLock: 0.6, driftAngle: 0.15, stability: 1.45, driftDamp: 2.6, redline: 6500, gears: FIVE_SPEED, downforce: 0.8,
    colors: [0xc0211e, 0xf0f0ec, 0x1b2026, 0x355a7a, 0xf2c230, 0x3a7d44] },
  { ...base, id: "garra", name: "Garra", cls: "A · Muscle", model: "garra",
    length: 4.78, width: 2.00, wheelR: 0.35, wheelTrack: 1.68, wheelbase: 2.843, mass: 1720, topSpeed: 75, torque: 1150, brakeForce: 21000, weightFrontBias: 0.53,
    gripFront: 1.3, gripRear: 1.46, steerLock: 0.54, driftAngle: 0.136, stability: 1.64, driftDamp: 2.8, redline: 6000, gears: FIVE_SPEED, downforce: 1.3,
    colors: [0x8c1622, 0x101318, 0xffb020, 0xf2f4f8, 0x39e6ff, 0x2b2f36] },
  // Code-modelled three-box sedan and tall van (model → car-geometry.ts BARCA/PERUA), offered in the car shop.
  { ...base, id: "barca", name: "Barca", cls: "D · Sedan", model: "barca",
    length: 4.72, width: 1.86, wheelR: 0.33, wheelTrack: 1.60, wheelbase: 2.82, mass: 1560, topSpeed: 44.4, torque: 920, brakeForce: 19000, weightFrontBias: 0.54,
    gripFront: 1.26, gripRear: 1.36, steerLock: 0.55, driftAngle: 0.138, stability: 1.6, driftDamp: 2.7, redline: 6000, downforce: 1.1,
    colors: [0x1b2a3a, 0x101318, 0xf2f4f8, 0x7a1f1f, 0x355a7a, 0xc9b26b] },
  { ...base, id: "perua", name: "Perua", cls: "V · Van", model: "perua",
    length: 4.92, width: 1.93, wheelR: 0.34, wheelTrack: 1.64, wheelbase: 2.96, mass: 1850, topSpeed: 41.7, torque: 980, brakeForce: 18500, weightFrontBias: 0.56,
    gripFront: 1.18, gripRear: 1.26, steerLock: 0.56, driftAngle: 0.145, stability: 1.5, driftDamp: 2.6, redline: 5200, gears: FIVE_SPEED, downforce: 0.9,
    colors: [0xd0d4d8, 0x1b2026, 0x2f6f4e, 0x7a1f1f, 0x355a7a, 0xe0a33a] },
  // Code-modelled retro-JDM grand tourer (model → src/gyms/driving/cars/imperial.ts): a long-roofed fastback with a roof
  // basket and a full-width LED tail bar. Light, balanced and eager, tuned between the Copa and the Jaguar.
  { ...base, id: "imperial", name: "Imperial", cls: "B · Grand tourer", model: "imperial",
    length: 4.45, width: 1.82, wheelR: 0.34, wheelTrack: 1.56, wheelbase: 2.62, mass: 1420, topSpeed: 86, torque: 960, brakeForce: 20000, weightFrontBias: 0.5,
    gripFront: 1.32, gripRear: 1.44, steerLock: 0.56, driftAngle: 0.13, stability: 1.7, driftDamp: 2.9, redline: 6800, downforce: 1.3,
    colors: [0xaab0b8, 0x101318, 0xf2f4f8, 0x8c1622, 0x2a66c4, 0xd8c04a] },
  // Code-modelled motorbike (model → buildProceduralBike), an Akira-style power cruiser (model → cars/cavalaque.ts).
  { ...base, id: "cavalaque", name: "Cavalaque", cls: "M · Street bike", model: "cavalaque",
    length: 2.9, width: 0.7, wheelR: 0.52, wheelTrack: 0.0, wheelbase: 1.58, mass: 240, topSpeed: 92, torque: 500, brakeForce: 9000, cd: 0.26, frontArea: 0.6, weightFrontBias: 0.49,
    gripFront: 1.2, gripRear: 1.3, steerLock: 0.62, driftAngle: 0.15, stability: 1.4, driftDamp: 2.5, redline: 7000, downforce: 0.6,
    colors: [0xc62828, 0x101318, 0xf2f4f8, 0xedc75a, 0x1b6ca8, 0x2b2f36] },
  // Code-modelled naked muscle cruiser (model → cars/sombra.ts): torquier and shorter than the Cavalaque, a muscle bike
  // rather than a hyperbike — more torque, lower top speed, a stout wheelbase.
  { ...base, id: "sombra", name: "Sombra", cls: "M · Muscle bike", model: "sombra",
    length: 2.45, width: 0.6, wheelR: 0.4, wheelTrack: 0.0, wheelbase: 1.9, mass: 290, topSpeed: 80, torque: 560, brakeForce: 9500, frontArea: 0.75, weightFrontBias: 0.47,
    gripFront: 1.25, gripRear: 1.35, steerLock: 0.6, driftAngle: 0.17, stability: 1.35, driftDamp: 2.4, redline: 6500, gears: FIVE_SPEED, downforce: 0.5,
    colors: [0x4a3d33, 0x101318, 0x2b2f36, 0x6e5a3a, 0x5a1f1f, 0x8a8e96] },
];
export const cars: CarSpec[] = roster.map(c => geared(c));

/**
 * The same car, `times` as heavy. Every force that moves it scales with it, so it accelerates, brakes and corners
 * as before, but it carries that much more momentum into whatever it hits.
 */
export const heavy = (spec: CarSpec, times: number): CarSpec => ({
  ...spec, mass: spec.mass * times, torque: spec.torque * times, brakeForce: spec.brakeForce * times, downforce: spec.downforce * times, cd: spec.cd * times,
});

/** The showroom and ride use the same city gearing and speed caps.
 * The race roster above retains its separate circuit handling. */
export function cityBikeTune(id:string,mass:number) {
  const handling = {redline:6500,steerLock:.31,gripRear:1.65,driftDamp:3.8};
  if(id==="cavalaque")return {...handling,torque:450,topSpeed:125,frontArea:0.6,finalDrive:4.3,brakeForce:mass*26};
  if(id==="sombra")return {...handling,torque:620,topSpeed:61.1,frontArea:0.75,finalDrive:5.2,brakeForce:mass*20};
  return {...handling,torque:92,topSpeed:35,brakeForce:mass*11,finalDrive:6.3};
}

export const rivalNames = ["Vega", "Kaz", "Mercer", "Nova", "Ryu", "Sable", "Onyx", "Hawk"];
