import cashCourt from "../../docs/concept-art/good-business/cash-only-target.png";
import wardrobe from "../../docs/concept-art/good-business/copa-cast-direction.png";
import workingCast from "../../docs/concept-art/good-business/copa-working-cast.png";
import donors from "../../docs/concept-art/good-business/donors-and-night-shift.png";
import auction from "../../docs/concept-art/good-business/family-table-target.png";
import coast from "../../docs/concept-art/modern/rio-world-reel.png";
import marina from "../../docs/concept-art/gym-labs/marina-party.png";
import effects from "../../docs/concept-art/gym-labs/effects-court.png";

type Artwork = { id: string; title: string; detail: string; url: string; alt: string; gym?: string };

export const streetArt: Artwork = {
  id: "cash-only-target",
  title: "Maré Alta cash room",
  detail: "Cash Only · in-engine visual target",
  url: cashCourt,
  alt: "An amber-lit cash room and cream hatchback in a narrow rain-soaked Copa court",
  gym: "cash-only",
};

export const castArt: Artwork[] = [
  {
    id: "copa-cast-direction",
    title: "Mechanic, kingpin, lender, candidate",
    detail: "Wardrobe and casting direction",
    url: wardrobe,
    alt: "Lia, Davi, Cida and Artur in garage clothes, white linen, a kiosk apron and a campaign blazer",
  },
  {
    id: "copa-working-cast",
    title: "Radio, wages and the Night Detail",
    detail: "Wardrobe and casting direction",
    url: workingCast,
    alt: "Bia, Renata, Nando and Captain Ferraz in a radio headset, navy rain shell, black polo and slate turnout jacket",
  },
];

const galaArt: Artwork = {
  id: "family-table-target",
  title: "Family Table",
  detail: "Auction reserve and gala staff lane",
  url: auction,
  alt: "A box of cash by a catering path that leads directly to the fundraiser terrace",
};

const marinaArt: Artwork = {
  id: "marina-party",
  title: "Marina da Glória yacht party",
  detail: "Floating Assets · deck, guests and berth",
  url: marina,
  alt: "Adult guests and staff on a charter yacht, with a speedboat at the berth and Rio across the bay",
  gym: "marina",
};

const effectsArt: Artwork = {
  id: "effects-court",
  title: "Night effects court",
  detail: "Hatchback wreck and helicopter pad",
  url: effects,
  alt: "A hatchback surrounded by smoke and sparks on wet paving beside a raised helicopter pad",
  gym: "effects",
};

export const artwork: Artwork[] = [
  streetArt,
  marinaArt,
  effectsArt,
  galaArt,
  ...castArt,
  {
    id: "donors-and-night-shift",
    title: "Donors and night shift",
    detail: "Gala staff, garage cash and campaign credit",
    url: donors,
    alt: "Three photographic scenes of garage money, a Rio campaign fundraiser and the objects linking them",
  },
  {
    id: "rio-world-reel",
    title: "From Copa to Guanabara Bay",
    detail: "Photographic location study",
    url: coast,
    alt: "Promenade, hillside property and airport-adjacent bay at dawn",
  },
];

export function artworkForMission(code: string): Artwork | undefined {
  if (code === "M1") return streetArt;
  if (code === "M3") return marinaArt;
  if (code === "M4") return galaArt;
  return undefined;
}
