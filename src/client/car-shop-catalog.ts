// What the garage offers and what each item costs. Prices are a display figure only — nothing is taken from the
// wallet (see car-shop.ts). Each procedural model lists the accessories it can wear; the Jaguar template wears them
// all, the simpler cars a subset. Flags map to car-geometry's PartFlags; wheel/lamp/finish/tint map to CarLook.
import { cars, type CarSpec } from "../drive/cars";
import { FACTORY_CALIPER } from "../gyms/driving/brakes";
import type { GlassTint, PaintFinish } from "../gyms/driving/car-finish";
import type { PartFlags } from "../gyms/driving/car-geometry";
import type { WheelStyle } from "../gyms/driving/procedural-car";

export const SHOP_MODELS = ["jaguar", "imperial", "garra", "copa", "rua", "ninho", "barca", "perua", "cavalaque", "sombra",
  "trovao", "vibora", "onca", "brasa", "mare", "bike"] as const;
export type ShopModel = typeof SHOP_MODELS[number];

/** The models with a prepared GLB body (gyms/driving/assets/cars) rather than a procedural one, and what their materials
 *  let the garage change: a `paint_*` material takes paint and finish, a `glass_*` one takes a tint. They have no
 *  station tables (so no bolt-on parts), their own wheels (with brakes modelled in) and no named tail-lamp lens. The
 *  Trovão is one baked texture, so only its performance can change. */
export const GLB_MODELS: Partial<Record<ShopModel, { paint: boolean; glass: boolean; finish?: false; traffic?: true }>> = {
  trovao: { paint: false, glass: false },
  vibora: { paint: true, glass: false },
  onca: { paint: true, glass: true },
  brasa: { paint: true, glass: true },
  mare: { paint: true, glass: true },
  // Léo's motorcycle: the commuter bike from the traffic models (world/traffic-assets/bike.glb). On the road it is drawn
  // by the traffic renderer, which takes a paint colour but no finish.
  bike: { paint: true, glass: false, finish: false, traffic: true },
};

/** The commuter bike has no roster spec in cars.ts; this mirrors what city-fleet's take() gives a spawned "bike" (a
 *  two-up commuter on a short final drive, ~126 km/h), so the stats and the factory paints read true in the showroom. */
export const STREET_BIKE: CarSpec = {
  ...cars[0], id: "bike", name: "Léo's bike", cls: "C · Commuter", model: "bike",
  length: 2.1, width: 0.77, wheelR: 0.33, wheelTrack: 0.62, wheelbase: 1.45, mass: 243,
  torque: 92, topSpeed: 35, steerLock: 0.31, brakeForce: 243 * 11, gripRear: 1.65, driftDamp: 3.8, finalDrive: 6.3,
  colors: [0xb44532, 0x354754, 0x373938, 0xddd2bc],
};

/** The classes and their models. The menu and the showroom floor list them cheapest first (CLASSES / FLOOR below). */
const CLASS_LIST: { id: string; label: string; blurb: string; models: ShopModel[] }[] = [
  { id: "super", label: "Supercar", blurb: "Wings, carbon, no apologies", models: ["trovao", "vibora"] },
  { id: "gt", label: "Grand Tourer", blurb: "Long nose, big shove", models: ["jaguar", "imperial", "onca"] },
  { id: "muscle", label: "Muscle", blurb: "Torque first, corners later", models: ["garra", "brasa"] },
  { id: "coupe", label: "Sports", blurb: "Low, light and quick", models: ["copa", "mare"] },
  { id: "sedan", label: "Sedan", blurb: "Three boxes, four doors", models: ["barca"] },
  { id: "hatch", label: "Hatch", blurb: "City sized, city priced", models: ["rua", "ninho"] },
  { id: "van", label: "Van", blurb: "Room for the whole bloco", models: ["perua"] },
  { id: "bike", label: "Bike", blurb: "Two wheels, no excuses", models: ["bike", "cavalaque", "sombra"] },
];

/** The bolt-on parts the garage sells, cheapest first. Every one is off at the factory; each model offers the ones that
 *  suit its class (MODEL_INFO) and may name them its own way (ACCESSORY_LABELS). Body details such as mirrors, wipers
 *  and handles are part of each body, not for sale. */
export const ACCESSORIES: { flag: keyof PartFlags; label: string; price: number }[] = [
  { flag: "sharkFin", label: "Shark-fin antenna", price: 400 },
  { flag: "lowerGrille", label: "Front splitter", price: 700 },
  { flag: "exhaust", label: "Sport exhaust", price: 900 },
  { flag: "roofRack", label: "Roof basket & cargo box", price: 1100 },
  { flag: "sideSkirts", label: "Side skirts", price: 1200 },
  { flag: "rearDiffuser", label: "Rear diffuser", price: 1500 },
  { flag: "rearSpoiler", label: "Rear spoiler", price: 1800 },
];
/** Each model's own name for a part, where its shape differs (a coupé's spoiler is a wing, a van's skirts are steps). */
const ACCESSORY_LABELS: Partial<Record<ShopModel, Partial<Record<keyof PartFlags, string>>>> = {
  ninho: { rearSpoiler: "Roof spoiler", exhaust: "Twin exhaust" },
  rua: { rearSpoiler: "Roof spoiler", exhaust: "Twin exhaust" },
  barca: { rearSpoiler: "Boot-lid spoiler", exhaust: "Twin exhaust" },
  perua: { rearSpoiler: "Roof spoiler", sideSkirts: "Side steps" },
  copa: { rearSpoiler: "GT wing", exhaust: "Quad exhaust" },
  garra: { rearSpoiler: "Ducktail spoiler", exhaust: "Side pipes" },
  imperial: { rearSpoiler: "Roof spoiler" },
  jaguar: { exhaust: "Twin exhaust" },
};
export const accessoryLabel = (m: ShopModel, a: { flag: keyof PartFlags; label: string }) => ACCESSORY_LABELS[m]?.[a.flag] ?? a.label;

/** Rim styles, cheapest first (procedural-car builds every one for every car). The steel hubcap is every model's
 *  factory rim, so it is free in the quote. */
export const WHEELS: { id: WheelStyle; label: string; price: number }[] = [
  { id: "stock", label: "Steel hubcap", price: 0 },
  { id: "star", label: "Deep-dish star", price: 2400 },
  { id: "mesh", label: "Multi-spoke alloy", price: 3200 },
  { id: "split", label: "Bronze twin-spoke", price: 3500 },
  { id: "turbine", label: "Turbine blades", price: 3800 },
];
export const FACTORY_WHEEL: WheelStyle = "stock";

/** Tail-lamp lens colours. */
export const LAMPS: { id: number; label: string; price: number }[] = [
  { id: 0xff2410, label: "Red", price: 0 },
  { id: 0xff6a00, label: "Amber", price: 250 },
  { id: 0xf4f6ff, label: "Ice white", price: 350 },
  { id: 0xff1060, label: "Pink", price: 350 },
];

/** The garage's own colour book, offered on every model after that model's factory colours. */
export const PAINTS: { id: number; label: string }[] = [
  { id: 0xf2f4f8, label: "Arpoador white" }, { id: 0x101318, label: "Midnight ink" }, { id: 0x8c1622, label: "Flamengo red" },
  { id: 0xffb020, label: "Ipanema sun" }, { id: 0x1b3fbf, label: "Atlântico blue" }, { id: 0x0f5c3a, label: "Tijuca green" },
  { id: 0xff2d78, label: "Lapa pink" }, { id: 0x39e6ff, label: "Neon lagoa" }, { id: 0x5b2a86, label: "Carnaval violet" },
  { id: 0xc9b26b, label: "Champagne" }, { id: 0x6f757d, label: "Gunmetal" }, { id: 0xd8641c, label: "Copper sunset" },
];
/** Display price of a non-factory colour. */
export const PAINT_PRICE = 1500;

export const FINISHES: { id: PaintFinish; label: string; note: string; price: number }[] = [
  { id: "metallic", label: "Metallic", note: "Factory flake", price: 0 },
  { id: "gloss", label: "Solid gloss", note: "Deep wet clear", price: 800 },
  { id: "satin", label: "Satin", note: "Soft broad sheen", price: 2200 },
  { id: "pearl", label: "Pearl", note: "Shifts at the edges", price: 3400 },
  { id: "liquid", label: "Liquid metal", note: "Near mirror", price: 5200 },
];

export const TINTS: { id: GlassTint; label: string; note: string; price: number }[] = [
  { id: "factory", label: "Factory", note: "50%", price: 0 },
  { id: "light", label: "Light", note: "70%", price: 300 },
  { id: "smoke", label: "Smoke", note: "28%", price: 600 },
  { id: "blue", label: "Blue film", note: "38%", price: 750 },
  { id: "limo", label: "Limo", note: "5%", price: 900 },
  { id: "gold", label: "Gold mirror", note: "14%", price: 1400 },
];

/** Engine stages. They scale the spawned car's simulation (city-fleet take()): torque for the pull, top speed with
 *  a matching taller final drive so the new cap is reachable in top gear, and a slightly higher redline. */
export const ENGINES: { id: string; label: string; note: string; price: number; torque: number; top: number; redline: number }[] = [
  { id: "stock", label: "Factory", note: "As delivered", price: 0, torque: 1, top: 1, redline: 1 },
  { id: "stage1", label: "Stage 1", note: "Remap + intake", price: 4500, torque: 1.12, top: 1.04, redline: 1.03 },
  { id: "stage2", label: "Stage 2", note: "Turbo + exhaust", price: 11000, torque: 1.27, top: 1.08, redline: 1.06 },
  { id: "stage3", label: "Stage 3", note: "Built motor", price: 24000, torque: 1.45, top: 1.13, redline: 1.1 },
];
export const engineOf = (id?: string) => ENGINES.find(e => e.id === id) ?? ENGINES[0];

/** Apply an engine stage to a car spec in place (no-op for the factory stage). */
export function tuneSpec(spec: CarSpec, engine?: string) {
  const e = engineOf(engine);
  if (e.id === "stock") return spec;
  spec.torque *= e.torque;
  spec.topSpeed *= e.top;
  spec.redline *= e.redline;
  // Top gear's speed at redline scales with redline / finalDrive: keep it in step with the new cap.
  spec.finalDrive = (spec.finalDrive ?? 3.55) * e.redline / e.top;
  return spec;
}

/** Brake stages. Each fits a bigger disc and caliper (brakes.ts draws them) and scales the spawned car's service
 *  braking (city-fleet take()): `boost` multiplies the pedal's force, `bite` the grip a tyre can use before it locks.
 *  Bikes take the stage too (their own wheels show no kit). */
export const BRAKES: { id: string; label: string; note: string; price: number; boost: number; bite: number }[] = [
  { id: "stock", label: "Factory", note: "Iron discs, sliding caliper", price: 0, boost: 1, bite: 1 },
  { id: "street", label: "Street", note: "Slotted discs, fast pads", price: 2600, boost: 1.12, bite: 1.05 },
  { id: "sport", label: "Big brake kit", note: "Drilled discs, 6-piston", price: 7800, boost: 1.25, bite: 1.1 },
  { id: "race", label: "Carbon-ceramic", note: "Race discs, monoblock", price: 16500, boost: 1.4, bite: 1.16 },
];
export const brakesOf = (id?: string) => BRAKES.find(b => b.id === id) ?? BRAKES[0];

/** Apply a brake stage to a car spec in place (no-op for the factory stage). */
export function tuneBrakes(spec: CarSpec, brakes?: string) {
  const b = brakesOf(brakes);
  if (b.id === "stock") return spec;
  spec.brakeBoost = (spec.brakeBoost ?? 1) * b.boost;
  spec.brakeBite = (spec.brakeBite ?? 1) * b.bite;
  return spec;
}

/** Caliper paint. The factory red is free. */
export const CALIPERS: { id: number; label: string; price: number }[] = [
  { id: FACTORY_CALIPER, label: "Factory red", price: 0 },
  { id: 0x16181c, label: "Gloss black", price: 450 },
  { id: 0xf2c230, label: "Racing yellow", price: 450 },
  { id: 0x1f5fd6, label: "Electric blue", price: 450 },
  { id: 0x2fa84f, label: "Verde", price: 450 },
  { id: 0xc0c4ca, label: "Anodised silver", price: 450 },
  { id: 0xd9a03a, label: "Gold", price: 650 },
];

/** Base price + the accessory flags each model is allowed to wear. */
export const MODEL_INFO: Record<ShopModel, { basePrice: number; parts: (keyof PartFlags)[] }> = {
  jaguar: { basePrice: 42000, parts: ["sharkFin", "lowerGrille", "exhaust", "sideSkirts", "rearDiffuser", "rearSpoiler"] },
  imperial: { basePrice: 36000, parts: ["sharkFin", "lowerGrille", "roofRack", "sideSkirts", "rearDiffuser", "rearSpoiler"] },
  garra: { basePrice: 38000, parts: ["lowerGrille", "exhaust", "sideSkirts", "rearSpoiler"] },
  copa: { basePrice: 28000, parts: ["sharkFin", "lowerGrille", "exhaust", "sideSkirts", "rearDiffuser", "rearSpoiler"] },
  rua: { basePrice: 16000, parts: ["sharkFin", "lowerGrille", "exhaust", "sideSkirts", "rearSpoiler"] },
  ninho: { basePrice: 14000, parts: ["sharkFin", "lowerGrille", "exhaust", "sideSkirts", "rearSpoiler"] },
  barca: { basePrice: 22000, parts: ["sharkFin", "lowerGrille", "exhaust", "sideSkirts", "rearSpoiler"] },
  perua: { basePrice: 26000, parts: ["sharkFin", "sideSkirts", "rearSpoiler"] },
  // The GLB bodies (GLB_MODELS): no bolt-on parts.
  trovao: { basePrice: 98000, parts: [] },
  vibora: { basePrice: 74000, parts: [] },
  onca: { basePrice: 52000, parts: [] },
  brasa: { basePrice: 46000, parts: [] },
  mare: { basePrice: 34000, parts: [] },
  bike: { basePrice: 6000, parts: [] },
  // The bikes: no car accessories, rims or glass (their own kit comes later). Paint, finish, lamps and engine apply.
  cavalaque: { basePrice: 24000, parts: [] },
  sombra: { basePrice: 27000, parts: [] },
};

const fromPrice = (c: { models: ShopModel[] }) => Math.min(...c.models.map(m => MODEL_INFO[m].basePrice));
/** Classes cheapest first (by their cheapest model), each class's models cheapest first: the menu's order and the
 *  showroom floor's, left to right. */
export const CLASSES = CLASS_LIST
  .map(c => ({ ...c, models: [...c.models].sort((a, b) => MODEL_INFO[a].basePrice - MODEL_INFO[b].basePrice) }))
  .sort((a, b) => fromPrice(a) - fromPrice(b));
/** Every model in showroom order (class by class). */
export const FLOOR: ShopModel[] = CLASSES.flatMap(c => c.models);
export const classOfModel = (m: ShopModel) => CLASSES.find(c => c.models.includes(m))!;

/** The garage's option catalogue for one model: each slot lists its option ids, the factory choice first (the order
 *  garage-loadout relies on). Accessory slots are "acc.<flag>" with "on"/"off". */
export function slotsFor(model: ShopModel, spec: CarSpec, bike: boolean): Record<string, string[]> {
  const factoryFirst = <T>(all: T[], first: T) => [first, ...all.filter(x => x !== first)];
  const paints = [...new Set([...spec.colors, ...PAINTS.map(p => p.id)])];
  const glb = GLB_MODELS[model];
  const slots: Record<string, string[]> = { engine: ENGINES.map(e => e.id), brakes: BRAKES.map(b => b.id) };
  if (!glb || glb.paint) slots.paint = paints.map(c => c.toString(16));
  if (!glb || glb.paint && glb.finish !== false) slots.finish = FINISHES.map(f => f.id);
  if (glb) { if (glb.glass) slots.tint = TINTS.map(t => t.id); }
  else {
    slots.lamp = LAMPS.map(l => l.id.toString(16));
    if (!bike) {
      slots.wheel = factoryFirst(WHEELS.map(w => w.id as string), FACTORY_WHEEL);
      slots.tint = TINTS.map(t => t.id);
      slots.caliper = CALIPERS.map(c => c.id.toString(16));
    }
  }
  // Every accessory is a bolt-on: off at the factory.
  for (const flag of MODEL_INFO[model].parts) slots["acc." + flag] = ["off", "on"];
  return slots;
}
