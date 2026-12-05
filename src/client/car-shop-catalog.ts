// What the car shop offers and what each item costs. Prices are a display figure only — nothing is taken from the
// wallet (see car-shop.ts). Each procedural model lists the accessories it can wear; the Jaguar template wears them
// all, the simpler cars a subset. Flags map to car-geometry's PartFlags; wheel/lamp map to procedural-car's CarLook.
import type { PartFlags } from "../gyms/driving/car-geometry";
import type { WheelStyle } from "../gyms/driving/procedural-car";

export const SHOP_MODELS = ["jaguar", "imperial", "garra", "copa", "rua", "ninho", "barca", "perua", "cavalaque", "sombra"] as const;
export type ShopModel = typeof SHOP_MODELS[number];

/** Wizard step 1: pick a class, then a model inside it. One template per class today; more models slot in here. */
export const CLASSES: { id: string; label: string; models: ShopModel[] }[] = [
  { id: "van", label: "Van", models: ["perua"] },
  { id: "bike", label: "Bike", models: ["cavalaque", "sombra"] },
  { id: "sedan", label: "Sedan", models: ["barca"] },
  { id: "hatch", label: "Hatch", models: ["rua", "ninho"] },
  { id: "coupe", label: "Coupé", models: ["copa"] },
  { id: "muscle", label: "Muscle", models: ["garra"] },
  { id: "brake", label: "Shooting brake", models: ["imperial"] },
  { id: "gt", label: "GT", models: ["jaguar"] },
];

/** The optional parts the shop toggles, each with a display price, richest-looking first. */
export const ACCESSORIES: { flag: keyof PartFlags; label: string; price: number }[] = [
  { flag: "rearSpoiler", label: "Rear spoiler", price: 1800 },
  { flag: "rearDiffuser", label: "Rear diffuser", price: 1500 },
  { flag: "sideSkirts", label: "Side skirts", price: 1200 },
  { flag: "exhaust", label: "Twin exhaust tips", price: 900 },
  { flag: "lowerGrille", label: "Front splitter", price: 700 },
  { flag: "roofPanel", label: "Hard roof panel", price: 600 },
  { flag: "sharkFin", label: "Shark-fin antenna", price: 400 },
  { flag: "mirrors", label: "Sport mirrors", price: 350 },
  { flag: "frontGrille", label: "Front grille", price: 300 },
  { flag: "shutLines", label: "Panel trim", price: 200 },
  { flag: "doorHandles", label: "Chrome handles", price: 150 },
  { flag: "wipers", label: "Wipers", price: 120 },
];

/** Rim styles (procedural-car builds them). */
export const WHEELS: { id: WheelStyle; label: string; price: number }[] = [
  { id: "mesh", label: "Multi-spoke alloy", price: 3200 },
  { id: "turbine", label: "Turbine blades", price: 3800 },
  { id: "split", label: "Bronze twin-spoke", price: 3500 },
  { id: "star", label: "Deep-dish star", price: 2400 },
  { id: "stock", label: "Steel hubcap", price: 0 },
];

/** Tail-lamp lens colours. */
export const LAMPS: { id: number; label: string; price: number }[] = [
  { id: 0xff2410, label: "Red", price: 0 },
  { id: 0xff6a00, label: "Amber", price: 250 },
  { id: 0xf4f6ff, label: "White", price: 350 },
  { id: 0xff1060, label: "Pink", price: 350 },
];

const ALL = ACCESSORIES.map(a => a.flag);
/** Base price + the accessory flags each model is allowed to wear. */
export const MODEL_INFO: Record<ShopModel, { basePrice: number; parts: (keyof PartFlags)[] }> = {
  jaguar: { basePrice: 42000, parts: ALL },
  imperial: { basePrice: 36000, parts: ["shutLines", "doorHandles", "wipers", "frontGrille", "lowerGrille", "mirrors", "roofPanel", "sharkFin", "exhaust", "rearSpoiler"] },
  garra: { basePrice: 38000, parts: ALL },
  copa: { basePrice: 28000, parts: ALL },
  rua: { basePrice: 16000, parts: ["shutLines", "doorHandles", "wipers", "frontGrille", "mirrors", "roofPanel", "sharkFin", "exhaust"] },
  ninho: { basePrice: 14000, parts: ["shutLines", "doorHandles", "wipers", "frontGrille", "mirrors", "roofPanel", "sharkFin"] },
  barca: { basePrice: 22000, parts: ["shutLines", "doorHandles", "wipers", "frontGrille", "lowerGrille", "mirrors", "roofPanel", "exhaust", "sharkFin"] },
  perua: { basePrice: 26000, parts: ["shutLines", "doorHandles", "wipers", "frontGrille", "mirrors", "roofPanel", "sharkFin"] },
  // The Cavalaque is a bike: no car accessories (its own kit comes later). Paint + tail-lamp colour still apply.
  cavalaque: { basePrice: 24000, parts: [] },
  // The Sombra: a naked muscle cruiser, same story (paint + tail-lamp only).
  sombra: { basePrice: 27000, parts: [] },
};
