// Quadra da Lapa: one walled Rio yard with a step, stair, ramp, doorway and solid low cover.
// The layout is plain data so the physics scene and the render scene are built from the same boxes.

export type Surface = "concrete" | "plaster" | "tile" | "brick" | "wood" | "metal" | "body";
export type Paint = "paving" | "tile" | "concrete" | "ochre" | "teal" | "coral" | "white" | "wood" | "metal" | "dado";

export interface Solid {
  /** Centre in metres. Y is up and the player starts looking toward -Z. */
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  paint: Paint;
  surface: Surface;
  /** Rotation about X in radians, used by the ramp. */
  tilt?: number;
  /** Trim is drawn and never collides. */
  trim?: boolean;
}

export interface Prop {
  model: "concrete_road_barrier" | "wooden_crate_02" | "Barrel_01" | "metal_trash_can" | "old_tyre" | "exterior_aircon_unit" | "street_lamp_01";
  at: readonly [number, number, number];
  yaw?: number;
  /** Half extents of a box collider, or radius and half height of an upright cylinder. Omitted props are dressing. */
  box?: readonly [number, number, number];
  cylinder?: readonly [number, number];
  surface: Surface;
  /** Lays the model on its side (tyres). */
  flat?: boolean;
}

export const court = { halfWidth: 12, halfDepth: 9, wallHeight: 4.2 };
export const playerSpawn = { x: 0, y: 0, z: 7.4, yaw: 0 };
export const platformTop = 0.9;

const rampAngle = Math.atan2(platformTop, 3);
const rampLength = Math.hypot(platformTop, 3);
const wall = court.wallHeight;

const steps: Solid[] = [1, 2, 3].map((k): Solid => ({
  at: [-3 + (3.5 - k) * 0.32, k * 0.1125, -7.25], size: [0.32, k * 0.225, 3.5], paint: "concrete", surface: "concrete",
}));

export const solids: Solid[] = [
  { at: [0, -0.25, 0], size: [26, 0.5, 20], paint: "paving", surface: "concrete" },
  // Perimeter
  { at: [0, wall / 2, -9.15], size: [24.6, wall, 0.3], paint: "ochre", surface: "plaster" },
  { at: [0, wall / 2, 9.15], size: [24.6, wall, 0.3], paint: "coral", surface: "plaster" },
  { at: [12.15, wall / 2, 0], size: [0.3, wall, 18.6], paint: "teal", surface: "plaster" },
  { at: [-12.15, wall / 2, 0], size: [0.3, wall, 18.6], paint: "white", surface: "plaster" },
  { at: [0, 0.55, -8.99], size: [24, 1.1, 0.02], paint: "dado", surface: "plaster", trim: true },
  { at: [0, 0.55, 8.99], size: [24, 1.1, 0.02], paint: "dado", surface: "plaster", trim: true },
  { at: [11.99, 0.55, 0], size: [0.02, 1.1, 18], paint: "dado", surface: "plaster", trim: true },
  { at: [-11.99, 0.55, 0], size: [0.02, 1.1, 18], paint: "dado", surface: "plaster", trim: true },
  // Raised platform, stair and plank ramp
  { at: [-7.5, platformTop / 2 - 0.02, -7.25], size: [9, platformTop - 0.04, 3.5], paint: "concrete", surface: "concrete" },
  { at: [-7.5, platformTop - 0.02, -7.25], size: [9.06, 0.04, 3.56], paint: "tile", surface: "tile" },
  ...steps,
  {
    at: [-9.75, platformTop / 2 - 0.06 * Math.cos(rampAngle), -4 - 0.06 * Math.sin(rampAngle)],
    size: [2.4, 0.12, rampLength], paint: "wood", surface: "wood", tilt: rampAngle,
  },
  { at: [-9.75, 0.3, -4.7], size: [2.2, 0.6, 0.25], paint: "concrete", surface: "concrete" },
  // Kerb and tiled walk along the east wall
  { at: [10.5, 0.09, 0], size: [3, 0.18, 18], paint: "tile", surface: "tile" },
  // Storeroom with a doorway in its east wall
  { at: [-9.75, 1.5, 4.5], size: [4.75, 3, 0.25], paint: "teal", surface: "plaster" },
  { at: [-7.5, 1.5, 5.275], size: [0.25, 3, 1.55], paint: "teal", surface: "plaster" },
  { at: [-7.5, 1.5, 8.075], size: [0.25, 3, 1.85], paint: "teal", surface: "plaster" },
  { at: [-7.5, 2.55, 6.6], size: [0.25, 0.9, 1.1], paint: "teal", surface: "plaster" },
  { at: [-9.8, 3.1, 6.75], size: [4.9, 0.2, 4.75], paint: "concrete", surface: "concrete" },
  { at: [-7.5, 0.015, 6.6], size: [0.34, 0.03, 1.1], paint: "metal", surface: "metal", trim: true },
  // Solid low cover: one wall for the player and two taller walls that hide a crouched opponent
  { at: [1.5, 0.5, 1], size: [3.2, 1, 0.32], paint: "concrete", surface: "concrete" },
  { at: [1.5, 1.02, 1], size: [3.3, 0.04, 0.42], paint: "tile", surface: "tile", trim: true },
  { at: [4.6, 0.6, -3.6], size: [3, 1.2, 0.32], paint: "concrete", surface: "concrete" },
  { at: [4.6, 1.22, -3.6], size: [3.1, 0.04, 0.42], paint: "tile", surface: "tile", trim: true },
  { at: [7.4, 0.6, -0.4], size: [2.4, 1.2, 0.32], paint: "concrete", surface: "concrete" },
  { at: [7.4, 1.22, -0.4], size: [2.5, 0.04, 0.42], paint: "tile", surface: "tile", trim: true },
];

export const props: Prop[] = [
  { model: "concrete_road_barrier", at: [-2.6, 0, -1.6], yaw: 0.06, box: [0.77, 0.41, 0.3], surface: "concrete" },
  { model: "concrete_road_barrier", at: [-3.7, 0, 3.4], yaw: 1.2, box: [0.77, 0.41, 0.3], surface: "concrete" },
  { model: "wooden_crate_02", at: [4.6, 0, 4.2], yaw: Math.PI / 2, box: [0.265, 0.227, 0.58], surface: "wood" },
  { model: "wooden_crate_02", at: [4.6, 0.454, 4.2], yaw: Math.PI / 2 + 0.12, box: [0.265, 0.227, 0.58], surface: "wood" },
  { model: "wooden_crate_02", at: [4.65, 0, 4.8], yaw: Math.PI / 2 - 0.05, box: [0.265, 0.227, 0.58], surface: "wood" },
  { model: "Barrel_01", at: [-6.3, 0, 2.2], cylinder: [0.28, 0.436], surface: "metal" },
  { model: "Barrel_01", at: [6.6, 0, -7.6], yaw: 1.3, cylinder: [0.28, 0.436], surface: "metal" },
  { model: "Barrel_01", at: [7.25, 0, -7.9], yaw: 2.6, cylinder: [0.28, 0.436], surface: "metal" },
  { model: "metal_trash_can", at: [-6.9, 0, 8.3], yaw: 0.4, cylinder: [0.27, 0.45], surface: "metal" },
  { model: "old_tyre", at: [-11.2, 0.083, -1.2], flat: true, surface: "concrete" },
  { model: "old_tyre", at: [-11.25, 0.249, -1.15], yaw: 0.5, flat: true, surface: "concrete" },
  { model: "exterior_aircon_unit", at: [5.5, 2.6, -8.84], surface: "metal" },
  { model: "exterior_aircon_unit", at: [-11.84, 2.9, 1.5], yaw: Math.PI / 2, surface: "metal" },
  { model: "street_lamp_01", at: [11.3, 0.18, -6.5], yaw: Math.PI, cylinder: [0.09, 1.9], surface: "metal" },
  { model: "street_lamp_01", at: [-5.2, 0, 8.6], yaw: Math.PI / 2, cylinder: [0.09, 1.9], surface: "metal" },
];

/** Opponent posts. A crouched actor at a `cover` post is hidden from the south half of the court. Links are clear straight walks. */
export const posts = [
  { id: "wall", x: 4.6, z: -4.5, cover: true, links: [2, 3, 4] },
  { id: "bench", x: 7.4, z: -1.3, cover: true, links: [4] },
  { id: "open", x: 1.2, z: -6.2, cover: false, links: [0, 3] },
  { id: "stairs", x: -1.2, z: -7.3, cover: false, links: [0, 2] },
  { id: "gap", x: 6.9, z: -3.7, cover: false, links: [0, 1] },
] as const;

export const opponentSpawn = { x: 4.6, y: 0, z: -4.5, yaw: Math.PI };

// Two running circuits in the clear lanes on either side of the court's cover.
export const runningCircuits = [
  [[-4.9, -4.8], [-1, -3.9], [-1, 4], [-2.75, 5.8], [-5.35, 4.9]],
  [[1.35, -5.9], [4.4, -7], [7.4, -5.4], [7.1, -3.2], [5.05, -1.65], [5.1, 1.6],
    [6.6, 4.9], [4.7, 6.2], [2.7, 4.55], [3.85, 1.45], [3.75, 0.15], [1.5, -1.85]],
] as const;
