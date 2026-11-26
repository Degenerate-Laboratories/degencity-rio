export default async ({ load }) => {
  const mod = await load("/src/world/regional.ts");
  const r = mod.region ?? mod;
  const samples = [["copa street", -700, 7200], ["ipanema block", -1600, 8000], ["ocean south", -900, 8100], ["lapa", 0, 0], ["arpoador rock", -1295, 8117], ["fort grounds", -900, 7900]];
  for (const [label, x, z] of samples) console.log(label, `inside=${r.inside?.(x, z)} ocean=${r.isOcean?.(x, z)}`);
  const { shoreDistance, shoreSand } = mod;
  for (const [label, x, z] of [["fort west beach?", -1010, 7550], ["fort south cliff", -900, 7980], ["ipanema sand", -1600, 8060]]) {
    console.log(label, `shore=${shoreDistance(x, z).toFixed(0)} sand=${shoreSand(x, z).toFixed(2)}`);
  }
};
