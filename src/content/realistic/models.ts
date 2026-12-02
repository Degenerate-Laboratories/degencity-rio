import {
  Box3,
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three/webgpu";
import type { Object3D } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import lia from "./assets/lia.glb?url";
import bia from "./assets/bia.glb?url";
import davi from "./assets/davi.glb?url";
import renata from "./assets/renata.glb?url";
import hatchback from "./assets/compact-hatchback.glb?url";
import sedan from "./assets/graphite-sedan.glb?url";
import van from "./assets/delivery-van.glb?url";
import apartments from "./assets/apartment-facade.glb?url";

export interface RealisticReviewAsset {
  url: string;
  name: string;
  description: string;
  credit: string;
  source: string;
}

const humanCredit = "Innerscene · MakeHuman · CC0";
const realisticAssets: Readonly<Record<string, RealisticReviewAsset>> = {
  lia: {
    url: lia,
    name: "Lia · wardrobe reference",
    description: "Contemporary silhouette and fabric reference. The final courier model needs a fitted rain shell, sling bag and a validated animation rig.",
    credit: humanCredit,
    source: "https://www.innerscene.com/tools/library/3d-parts/riley-3d-person-woman-standing-8d40398f",
  },
  bia: {
    url: bia,
    name: "Bia · wardrobe reference",
    description: "Casual layers with natural folds. Bia’s final hair, headphones and face remain casting work.",
    credit: humanCredit,
    source: "https://www.innerscene.com/tools/library/3d-parts/turning-to-look-back-3d-person-standing-bcd17ae0",
  },
  davi: {
    url: davi,
    name: "Davi · wardrobe reference",
    description: "A knit and chinos study for a nightclub owner’s off-duty silhouette. This posed figure establishes the material direction.",
    credit: humanCredit,
    source: "https://www.innerscene.com/tools/library/3d-parts/thoughtful-stance-3d-person-standing-4ac99d5a",
  },
  renata: {
    url: renata,
    name: "Renata · wardrobe reference",
    description: "Fitted, lightweight fabrics for movement in Rio’s heat. Renata’s jacket, ID and final hair still need authoring.",
    credit: humanCredit,
    source: "https://www.innerscene.com/tools/library/3d-parts/looking-upward-3d-person-standing-fbf49423",
  },
  hatchback: {
    url: hatchback,
    name: "Lia’s compact hatchback",
    description: "Unmarked five-door road car with separated lamps, cabin, wheel parts and physically based paint.",
    credit: "Innerscene · CC0",
    source: "https://www.innerscene.com/tools/library/3d-parts/blue-five-door-compact-hatchback-5b95b2a0",
  },
  "response-sedan": {
    url: sedan,
    name: "Graphite response sedan",
    description: "Unmarked four-door road car with a complete cabin, wheel parts and physically based paint.",
    credit: "Innerscene · CC0",
    source: "https://www.innerscene.com/tools/library/3d-parts/graphite-four-door-sedan-eed96d12",
  },
  van: {
    url: van,
    name: "Delivery van",
    description: "Unbranded panel van for the service lanes and courier jobs.",
    credit: "Innerscene · CC0",
    source: "https://www.innerscene.com/tools/library/3d-parts/delivery-van-131990b3",
  },
  "radio-horizonte": {
    url: apartments,
    name: "Copa apartment façade",
    description: "An original three-storey assembly using a detailed modular CC0 kit. Rio-specific ceramic finishes and Rádio Horizonte’s street frontage still need authoring.",
    credit: "James Ray Cock · Poly Haven · CC0",
    source: "https://polyhaven.com/a/modular_urban_apartments_facade",
  },
};

export function getRealisticReviewAsset(id: string): RealisticReviewAsset | undefined {
  return Object.hasOwn(realisticAssets, id) ? realisticAssets[id] : undefined;
}

const vehicleDetails = new WeakMap<Group, {
  splitter?: Object3D;
  lamp?: Object3D;
  restSplitterY: number;
  restLamp: Vector3;
  wheelPivots: Group[];
  axle: "x" | "z";
  paint?: MeshStandardMaterial;
  paintRest?: Color;
}>();

function prepareVehicle(group: Group, model: Group, id: string) {
  const nodes: Object3D[] = [];
  model.traverse((node) => { if ((node as Mesh).isMesh) nodes.push(node); });
  const matches = (pattern: RegExp) => nodes.find((node) => pattern.test(node.name));
  const splitter = matches(id === "van" ? /^Bumper$/i : /Front_Splitter/i);
  const lamp = matches(id === "van" ? /^Headlamp$/i : /Flush_swept_transparent_headlamp_lens/i);
  const paintName = id === "van" ? "white" : "paint";
  const paint = nodes.flatMap((node) => (node as Mesh).material)
    .find((material): material is MeshStandardMaterial => (material as MeshStandardMaterial).isMeshStandardMaterial && material.name === paintName);
  if (id === "hatchback") paint?.color.setHex(0xe3d9af);

  // The source wheel meshes use baked positions. Center a pivot on each tyre, then attach nearby hardware.
  const wheelBox = new Box3();
  const parts = nodes.filter((node) => /(?:Sculpted_tyre|(?:Front|Rear)_tire|Alloy_.*rim|Center_cap|Lug_\d|Valve_stem|(?:Front|Rear)_rim|(?:Front|Rear)_hubcap)/i.test(node.name));
  const tires = parts.filter((node) => /(?:Sculpted_tyre|(?:Front|Rear)_tire)/i.test(node.name));
  const wheels = tires.map((tire) => {
    const center = wheelBox.setFromObject(tire, true).getCenter(new Vector3());
    const pivot = new Group();
    model.add(pivot);
    pivot.position.copy(model.worldToLocal(center.clone()));
    return { center, pivot };
  });
  for (const part of parts) {
    const center = wheelBox.setFromObject(part, true).getCenter(new Vector3());
    const wheel = wheels.find((candidate) => center.distanceToSquared(candidate.center) < 0.14);
    if (wheel) wheel.pivot.attach(part);
  }

  vehicleDetails.set(group, {
    splitter, lamp,
    restSplitterY: splitter?.position.y ?? 0,
    restLamp: lamp?.position.clone() ?? new Vector3(),
    wheelPivots: wheels.map(({ pivot }) => pivot),
    axle: id === "van" ? "x" : "z",
    paint,
    paintRest: paint?.color.clone(),
  });
}

const dirtyPaint = new Color(0x726359);

export function setRealisticVehicleDamage(model: Group, damage: number): void {
  const details = vehicleDetails.get(model);
  if (!details) return;
  const amount = Math.max(0, Math.min(1, damage));
  const bent = Math.max(0, (amount - 0.24) / 0.76);
  if (details.splitter) details.splitter.position.y = details.restSplitterY - 0.16 * bent;
  if (details.lamp) {
    details.lamp.position.copy(details.restLamp);
    if (details.axle === "x") details.lamp.position.z -= 0.15 * bent;
    else details.lamp.position.x += 0.15 * bent;
    details.lamp.visible = amount < 0.85;
  }
  if (details.paint && details.paintRest) details.paint.color.copy(details.paintRest).lerp(dirtyPaint, bent * 0.45);
}

/** Returns whether this is a detailed car instance instead of a geometry proxy. */
export function spinRealisticVehicleWheels(model: Group, roll: number): boolean {
  const details = vehicleDetails.get(model);
  if (!details) return false;
  for (const wheel of details.wheelPivots) {
    wheel.rotation[details.axle] = details.axle === "x" ? roll : -roll;
  }
  return true;
}

/** Returns an independent, ground-aligned model in metres with +Z as vehicle forward. */
export async function loadRealisticReviewModel(id: string): Promise<Group | null> {
  const asset = getRealisticReviewAsset(id);
  if (!asset) return null;
  const { scene: model } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset.url);
  const vehicle = id === "hatchback" || id === "response-sedan" || id === "van";
  if (vehicle && id !== "van") model.rotation.y = Math.PI / 2;
  if (id === "radio-horizonte") {
    const roof = new Mesh(new BoxGeometry(8.96, 0.18, 5.96), new MeshStandardMaterial({ color: 0x363331, roughness: 0.93 }));
    roof.position.y = 9.02;
    model.add(roof);
  }
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model, true);
  if (box.isEmpty()) throw new Error(`Empty review asset: ${id}`);
  const center = box.getCenter(new Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);

  const group = new Group();
  group.name = asset.name;
  group.add(model);
  if (vehicle) {
    group.updateMatrixWorld(true);
    prepareVehicle(group, model, id);
  }
  return group;
}
