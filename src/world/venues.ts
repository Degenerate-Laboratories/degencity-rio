import { VenueKit, type VenuePlacement } from "./venue-kit";
import { buildStairs } from "./venue-stairs";
import { buildMarina } from "./venue-marina";
import { buildEstate } from "./venue-estate";
import { buildAirport } from "./venue-airport";

const builders = {
  lapa: buildStairs,
  marina: buildMarina,
  estate: buildEstate,
  airport: buildAirport,
  copa: (_kit: VenueKit) => {},
};

export function createVenue(id: keyof typeof builders, placement?: VenuePlacement) {
  const kit = new VenueKit();
  kit.group.name = id + "-venue";
  builders[id](kit);
  return kit.finish(placement ?? { x: 0, y: 0, z: 0, yaw: id === "lapa" ? 2.054 : 0 });
}

export type WorldVenue = ReturnType<typeof createVenue>;
