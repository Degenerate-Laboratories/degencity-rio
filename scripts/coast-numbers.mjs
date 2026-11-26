// Numeric before/after evidence for the coastline fix, read from the running region.
export default async ({ region, load }) => {
  const mod = await load("/src/world/regional.ts");
  const { shoreDistance, shoreSand } = mod;
  console.log("coast lines:", region.coast.length);
  let band = 0;
  for (const line of region.coast) band += line.filter(p => p[0] < -400 && 7500 < p[1] < 8600).length;
  console.log("coast points in the fort/Ipanema band:", band);
  for (const [label, x, z] of [["fort grounds", -1000, 7550], ["arpoador rock", -1295, 8117], ["ipanema beach", -1700, 8060], ["ocean beyond fort", -900, 8100]]) {
    console.log(`${label}: shore=${shoreDistance(x, z).toFixed(0)} sand=${shoreSand(x, z).toFixed(2)}`);
  }
};
