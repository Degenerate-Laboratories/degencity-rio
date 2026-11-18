type Artwork = { id: string; title: string; detail: string; url: string; alt: string };

const files = import.meta.glob<string>("../../docs/concept-art/modern/*.png", {
  eager: true,
  import: "default",
  query: "?url",
});

const subjects = [
  ["rio-night-keyframe", "Avenida Atlântica after rain", "Street, vehicle and lighting target", "A realistic modern car at a seaside Copacabana kiosk in rain at blue hour"],
  ["rio-wardrobe", "Lia, Bia, Davi and Renata", "Present-day Rio wardrobe and casting", "Photographic fitting sheet for four fictional adults in practical Rio street attire"],
  ["rio-world-reel", "From Copa to Guanabara Bay", "Promenade, hillside house and marina", "Three environments at dawn showing the promenade, a hillside forecourt and a marina on Guanabara Bay"],
  ["m01-last-delivery", "Last Delivery", "Kiosk, promenade route, club loading bay and garage", "Four mission frames showing the handoff, drive, loading bay and garage"],
  ["m02-dead-air", "Dead Air", "Radio booth, service court, electrical alcove and recording", "Four mission frames showing the broadcaster, the battery and the recording"],
  ["m03-guest-list", "Guest List", "Marina quay, yacht party, staff passage and pickup", "Four mission frames showing a meeting at the marina, a yacht party and the exit"],
  ["m04-glass-house", "Glass House", "Mansion forecourt, terrace, foyer and departure court", "Four mission frames showing an elite party, an escort and the courtyard aftermath"],
  ["m05-missing-hours", "Missing Hours", "Hillside market, clinic, loading yard and covered pickup", "Four mission frames showing an evening hillside market, a clinic, a van and Nando’s extraction"],
  ["m06-high-ground", "High Ground", "Fire escape, rooftop relay, battery and radio booth", "Four mission frames showing roof access, the relay objective and Bia in the booth"],
  ["m07-morning-tide", "Morning Tide", "Broadcast, protected handoff, airport frontage and dawn steps", "Four mission frames showing the three ending destinations and a quiet dawn overlook"],
] as const;

export const artwork = subjects.flatMap(([id, title, detail, alt]): Artwork[] => {
  const url = files[`../../docs/concept-art/modern/${id}.png`];
  return url ? [{ id, title, detail, url, alt }] : [];
});

export const streetArt = artwork.find(({ id }) => id === "rio-night-keyframe")!;
export const wardrobeArt = artwork.find(({ id }) => id === "rio-wardrobe")!;

export function artworkForMission(index: number): Artwork | undefined {
  return artwork.find(({ id }) => id.startsWith(`m${String(index + 1).padStart(2, "0")}-`));
}
