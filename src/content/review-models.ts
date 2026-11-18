import type { Group } from "three";
import { createBuilding, type BuildingId } from "./models/buildings";
import { createCharacter, type CharacterId } from "./models/characters";
import {
  createVehicle, setVehicleDamage, type VehicleId,
} from "./models/vehicles";

export { vehicleDamageThresholds } from "./models/vehicles";

type ReviewModel =
  | { id: CharacterId; kind: "Character"; name: string; description: string }
  | { id: VehicleId; kind: "Vehicle"; name: string; description: string }
  | { id: BuildingId; kind: "Building"; name: string; description: string };

export const modelCatalog: readonly ReviewModel[] = [
  { id: "lia", kind: "Character", name: "Lia Nascimento", description: "Night courier. Brick-red windbreaker, short curls and a green sling bag." },
  { id: "bia", kind: "Character", name: "Beatriz “Bia” Rocha", description: "Rádio Horizonte’s producer. Amber shirt, braids and a headset at her collar." },
  { id: "davi", kind: "Character", name: "Davi Vale", description: "Maré Alta’s owner. Cream shirt, pressed trousers and a small gold chain." },
  { id: "renata", kind: "Character", name: "Insp. Renata Salles", description: "Investigator with a navy layer and a slate notebook." },
  { id: "hatchback", kind: "Vehicle", name: "Cream hatchback", description: "Lia’s compact runabout. Boxy nose, cream paint and a clay lower stripe." },
  { id: "van", kind: "Vehicle", name: "Work van", description: "A tall gray-green delivery van with clear rear corners and a heavy body." },
  { id: "response-sedan", kind: "Vehicle", name: "Response sedan", description: "Night Detail’s unmarked sedan with dark bodywork and a fictional roof light bar." },
  { id: "oficina-sol", kind: "Building", name: "Oficina Sol", description: "Low workshop with an amber roll-up shutter and a blue tool cabinet." },
  { id: "radio-horizonte", kind: "Building", name: "Rádio Horizonte", description: "Radio station above a tiled shopfront, with a teal studio window and roof antenna." },
  { id: "posto-azul", kind: "Building", name: "Posto Azul", description: "Cida’s promenade kiosk, with a striped green awning and blue sign." },
  { id: "mare-alta", kind: "Building", name: "Maré Alta", description: "Davi’s club frontage. Cream concrete, a deeply shaded entry and a warm red sign." },
];

/** Each original asset instance owns its resources and uses meters, Y-up and +Z forward. */
export function createReviewModel(id: string, damage = 0): Group {
  const entry = modelCatalog.find((asset) => asset.id === id);
  if (!entry) throw new Error(`Unknown review model: ${id}`);

  let model: Group;
  switch (entry.kind) {
    case "Character":
      model = createCharacter(entry.id);
      break;
    case "Vehicle":
      model = createVehicle(entry.id, damage);
      break;
    case "Building":
      model = createBuilding(entry.id);
      break;
  }
  model.name = entry.name;
  return model;
}

export function setReviewModelDamage(model: Group, damage: number): void {
  setVehicleDamage(model, damage);
}
