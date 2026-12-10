// How busy a place is with people on foot (after Slop New York's pedestrian-system.js). 1 is an ordinary street. Near a
// hotspot the city lifts toward the spot's weight, (weight − 1)·u² with u falling from 1 on its line to 0 at its reach;
// where spots overlap the busiest wins. The road's class then scales it. Places only: a line of x,z pairs (one pair for a
// point), its reach in metres and its weight.
type Spot = [line: number[], reach: number, weight: number];
const spots: Spot[] = [
  // Avenida Atlântica's beachfront, Leme to Posto 6, with the first blocks of the side streets off it.
  [[1407,5203, 1266,5246, 816,5398, 562,5541, 482,5581, 111,5781, -159,5953, -426,6154, -564,6281, -679,6411, -827,6622, -976,6921, -1036,7100, -1090,7381, -1075,7574, -1001,7869], 140, 3],
  // Avenida Nossa Senhora de Copacabana, the shopping spine a block inland.
  [[634,5337, 433,5429, 228,5527, -247,5752, -509,5925, -806,6192, -1012,6509, -1126,6716, -1185,6945, -1215,7501, -1159,7705, -1103,7911], 70, 2],
  // The squares over Copacabana's metro stations.
  [[-160,5500], 60, 1.8], [[-470,6000], 60, 1.8],
  // The Lapa arches, Largo da Lapa, Avenida Mem de Sá and Rua Joaquim Silva up to the tiled steps.
  [[-56,-383, -130,-113], 120, 3], [[100,-125], 90, 2.4], [[-118,-201, 34,-167], 80, 2.6], [[-113,-155, 150,90], 50, 2],
  // The feet of the hill communities, where their lanes meet the city: Babilônia and Chapéu Mangueira (Ladeira Ary
  // Barroso), Tabajaras, Pavão-Pavãozinho (Rua Saint Roman) and Santa Marta.
  [[1036,5171], 70, 2], [[-780,5698], 70, 2], [[-1286,7277], 70, 2], [[-1442,3713], 70, 1.8],
];
/** People on foot here against an ordinary street, from 1 up to the busiest hotspot's weight. */
export function crowdDensity(x: number, z: number) {
  let lift = 0;
  for (const [line, reach, weight] of spots) for (let i = 0; i === 0 || i + 2 < line.length; i += 2) {
    const ax = line[i], az = line[i + 1], bx = line[i + 2] ?? ax, bz = line[i + 3] ?? az;
    const dx = bx - ax, dz = bz - az, t = dx || dz ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))) : 0;
    const u = 1 - Math.hypot(x - ax - dx * t, z - az - dz * t) / reach;
    if (u > 0) lift = Math.max(lift, (weight - 1) * u * u);
  }
  return 1 + lift;
}
const roadBusy: Record<string, number> = { trunk: 1.3, primary: 1.3, secondary: 1.15, tertiary: 1.15, unclassified: 0.8, residential: 0.8, living_street: 0.8 };
/** crowdDensity scaled by the road's class: avenues busier, side streets quieter. */
export const busyness = (x: number, z: number, kind?: string) => crowdDensity(x, z) * (kind ? roadBusy[kind] ?? 1 : 1);
/** Walking pace against the usual: people slow where it is crowded. */
export const crowdPace = (busy: number) => Math.max(0.72, Math.min(1, 1.12 - 0.1 * busy));
