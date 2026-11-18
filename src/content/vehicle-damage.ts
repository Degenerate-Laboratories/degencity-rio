/** Normalized damage (zero is new) for the shared visual and simulation stages. */
export const vehicleDamageThresholds = [0.25, 0.55, 0.85] as const;

const conditions = ["Intact", "Dented", "Limping", "Stalled"] as const;
const integrityCutoffs = vehicleDamageThresholds.map((threshold) => Math.round(100 * (1 - threshold)));

export function vehicleCondition(integrity: number) {
  const stage = integrityCutoffs.filter((cutoff) => integrity <= cutoff).length;
  return conditions[stage];
}
