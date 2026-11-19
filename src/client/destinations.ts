import type { DistrictId } from "../world/geography";

export const destinations: { id: DistrictId; name: string; description: string }[] = [
  { id: "lapa", name: "Lapa", description: "Climb the tiled stairway from the Lapa street front toward Santa Teresa." },
  { id: "hillside", name: "Santa Marta", description: "Follow the pedestrian lanes and changes of level on the Botafogo hillside." },
  { id: "copa", name: "Copacabana", description: "Drive the avenue beside the beach, then turn inland between the apartment façades." },
  { id: "marina", name: "Marina da Glória", description: "Walk out along the dock and step aboard the charter yacht." },
  { id: "estate", name: "Hillside estate", description: "Explore the reception and terraces of a fictional party house." },
  { id: "airport", name: "Santos Dumont", description: "Arrive at the public terminal forecourt by the bay." },
];

export const landmarks = [
  ...destinations,
  {id:"beach" as const,name:"Copacabana Beach",description:"Step onto Copacabana sand beside the Atlantic surf. Avenida Atlântica and its striped promenade run behind the beach."},
  {id:"arches" as const,name:"Arcos da Lapa",description:"Enter Praça Cardeal Câmara beside the two arcades of the Carioca Aqueduct. Walk through the openings beneath the Santa Teresa tram line."},
];
export type MapStop = (typeof landmarks)[number]["id"];

export const stopDistrict=(id:MapStop):DistrictId=>id==="arches"?"lapa":id==="beach"?"copa":id;
