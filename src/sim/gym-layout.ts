export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface GymSolid {
  id: string;
  center: Point3;
  size: Point3;
  surface: "wall" | "cover" | "step" | "gate" | "impact" | "building";
}

function solid(id: string, x: number, z: number, width: number, height: number, depth: number, surface: GymSolid["surface"], base = 0): GymSolid {
  return { id, center: { x, y: base + height / 2, z }, size: { x: width, y: height, z: depth }, surface };
}

export const gymBounds = { halfWidth: 35, halfDepth: 28 };
export const gymSpawn: Readonly<Point3> = { x: 0, y: 0.04, z: 17 };
export const gymCarSpawn: Readonly<Point3> = { x: -8, y: 0.66, z: 14 };
export const gymAimTarget = { x: 4.4, y: 1.5, z: 0.5, radius: 0.5 } as const;
export const gymObserver: Readonly<Point3> = { x: 0, y: 1.48, z: -10 };
export const gymCover = { x: 0, z: 5.92, halfWidth: 2.16, range: 1.2 };

export const gymBuildings = [
  { id: "oficina-sol", x: -18, z: -22 },
  { id: "radio-horizonte", x: 0, z: -22 },
  { id: "mare-alta", x: 17, z: -22 },
  { id: "posto-azul", x: 22, z: 5 },
] as const;

export const gymSolids: readonly GymSolid[] = [
  solid("North boundary", 0, -28, 70, 0.62, 0.75, "wall"),
  solid("South boundary", 0, 28, 70, 0.62, 0.75, "wall"),
  solid("West boundary", -35, 0, 0.75, 0.62, 56, "wall"),
  solid("East boundary", 35, 0, 0.75, 0.62, 56, "wall"),
  solid("Cover wall", 0, 5.18, 4, 1.21, 0.66, "cover"),
  solid("Low hurdle", 14, 10, 2.5, 0.49, 0.45, "step"),
  solid("Three-step test 1", 9, 4.95, 2.9, 0.16, 0.65, "step"),
  solid("Three-step test 2", 9, 4.30, 2.9, 0.32, 0.65, "step"),
  solid("Three-step test 3", 9, 3.65, 2.9, 0.48, 0.65, "step"),
  solid("Step landing", 9, 2.05, 2.9, 0.48, 2.55, "step"),
  solid("Crouch gate beam", 9, 15.95, 3.5, 0.32, 1.65, "gate", 1.26),
  solid("Crouch gate pier 1", 7.25, 15.95, 0.45, 1.58, 1.9, "gate"),
  solid("Crouch gate pier 2", 10.75, 15.95, 0.45, 1.58, 1.9, "gate"),
  solid("Impact bumper", -8, -12, 5.2, 0.88, 0.72, "impact"),
  solid("Oficina Sol", -18, -22, 8, 4.2, 5.6, "building"),
  solid("Rádio Horizonte", 0, -22, 8.5, 9.4, 6.5, "building"),
  solid("Maré Alta", 17, -22, 9.8, 4.8, 6.2, "building"),
  solid("Posto Azul", 22, 5, 4.7, 3, 3.8, "building"),
];
