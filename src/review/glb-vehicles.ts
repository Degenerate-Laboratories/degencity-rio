// Every vehicle the game renders from a GLB, assembled for the Zoo's "GLB models" list: the detailed hero cars
// (body + wheels), the traffic and wild fleet (assembled exactly as the city traffic renders them), and the marina
// boats and the helicopter. The procedural-only cars (Jaguar, Copa, Rua, Garra, Barca, Perua, Cavalaque) are built from
// code and live under the "Procedural" source instead, so they are not repeated here.
import { Color, Group, Mesh, MeshStandardMaterial } from "three/webgpu";
import { loadGlb, carUrl } from "../gyms/driving/assets";
import { trafficModel } from "../world/traffic-model";
import type { BodyType } from "../world/traffic-fleet";
import { cars, type CarSpec } from "../drive/cars";
import speedboatUrl from "./marina-gym/assets/speedboat.glb?url";
import cruiserUrl from "./marina-gym/assets/cabin-cruiser.glb?url";
import helicopterUrl from "./effects-gym/assets/lofted-helicopter.glb?url";

export interface GlbVehicle {
  id: string;
  name: string;
  /** The engine voice this vehicle plays in game (feeds the bench). Boats and the helicopter have none. */
  voiceId?: string;
  build(): Promise<Group>;
}

// A neutral showroom tint for coachwork. Traffic bodies carry white paintwork (so each car can take its own colour
// in game); without a tint they would read as flat white here.
const SHOWROOM = 0xb9c0c9;

/** Tint a loaded hero-car body: its `paint_*` materials are the coachwork — give them the showroom colour. */
function paintBody(root: Group) {
  root.traverse((node) => {
    const mesh = node as Mesh;
    const material = mesh.material as MeshStandardMaterial | undefined;
    if (mesh.isMesh && material && typeof material.name === "string" && material.name.startsWith("paint")) {
      material.color = new Color(SHOWROOM);
    }
  });
}

/** A detailed hero car (gyms/driving/assets/cars): the painted body plus four copies of its wheel, placed on the
 *  spec's axles and resting on the ground — the sim's static layout, without the live physics. */
async function buildHeroCar(spec: CarSpec): Promise<Group> {
  const group = new Group();
  const bodyUrl = carUrl(spec.model);
  if (!bodyUrl) throw new Error(`No GLB body for ${spec.model}`);
  const body = await loadGlb(bodyUrl);
  paintBody(body);
  group.add(body);
  const wheelUrl = carUrl(spec.model + "_wheel");
  if (wheelUrl) {
    const wheel = await loadGlb(wheelUrl);              // one right-hand wheel, centred on its axle
    const front = spec.wheelbase * (1 - spec.weightFrontBias), rear = spec.wheelbase - front;
    const halfTrack = spec.wheelTrack / 2;
    for (const z of [-front, rear]) for (const side of [-1, 1] as const) {
      const copy = wheel.clone(true);
      if (side < 0) copy.scale.x *= -1;                 // mirror for the left-hand side
      copy.position.set(side * halfTrack, spec.wheelR, z);
      group.add(copy);
    }
  }
  return group;
}

/** A traffic / wild vehicle, assembled from the same merged body-and-wheel parts the city traffic renders, with a
 *  showroom coachwork tint. Geometry and materials are cloned: trafficModel caches and shares its parts, and the zoo
 *  disposes a model's geometry when you switch away — cloning keeps the shared cache intact. */
async function buildTrafficVehicle(kind: BodyType): Promise<Group> {
  const parts = await trafficModel(kind);
  const group = new Group();
  for (const part of parts) {
    const material = part.material.clone() as MeshStandardMaterial;
    if (part.role === "coachwork") material.color = new Color(SHOWROOM);
    const mesh = new Mesh(part.geometry.clone(), material);
    mesh.applyMatrix4(part.local);
    group.add(mesh);
  }
  return group;
}

const heroModels = ["trovao", "vibora", "onca", "brasa", "mare"];
const heroCars = heroModels
  .map((model) => cars.find((spec) => spec.model === model))
  .filter((spec): spec is CarSpec => Boolean(spec));

// GLB-backed traffic and wild bodies (the procedural ones — jaguar/copa/rua/garra/barca/perua/cavalaque — are under
// the Procedural source; brasa/mare/onca/vibora show their detailed hero-car GLBs above, not the traffic copies).
const trafficKinds: [BodyType, string][] = [
  ["hatch", "Hatch"], ["sedan", "Sedan"], ["van", "Van"], ["bus", "Bus"], ["bike", "Moto"],
  ["rubi", "Rubi"], ["relampago", "Relâmpago"], ["cunha", "Cunha"], ["formula", "Fórmula"],
  ["cavalo", "Cavalo"], ["carreta", "Carreta"], ["bau", "Baú"], ["bombeiro", "Bombeiro"], ["tanque", "Tanque"],
];

export const glbVehicles: GlbVehicle[] = [
  ...heroCars.map((spec): GlbVehicle => ({
    id: "glb-" + spec.id, name: spec.name, voiceId: spec.id, build: () => buildHeroCar(spec),
  })),
  ...trafficKinds.map(([kind, name]): GlbVehicle => ({
    id: "glb-" + kind, name, voiceId: kind, build: () => buildTrafficVehicle(kind),
  })),
  { id: "glb-speedboat", name: "Speedboat", build: () => loadGlb(speedboatUrl) },
  { id: "glb-cabin-cruiser", name: "Cabin cruiser", build: () => loadGlb(cruiserUrl) },
  { id: "glb-helicopter", name: "Helicopter", build: () => loadGlb(helicopterUrl) },
];
