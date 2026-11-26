// Multipliers relative to the workshop's original fluid simulation.
export const BLOOD_CONTROLS = [
  { key: 'volume', label: 'Volume', min: 0.125, max: 8,
    description: 'How much blood the body holds and how much leaves each wound.' },
  { key: 'pressure', label: 'Pressure', min: 0.125, max: 8,
    description: 'How forcefully blood surges from open wounds and how far it travels.' },
  { key: 'dispersion', label: 'Dispersion', min: 0.0625, max: 4,
    description: 'How far the gush fans out before it breaks into drops.' },
  { key: 'viscosity', label: 'Viscosity', min: 0.0625, max: 16,
    description: 'How long the flow holds together and how quickly pools spread.' },
];

export function normalizeBloodSettings(values) {
  const result = {};
  for (const { key, min, max } of BLOOD_CONTROLS) {
    const value = values?.[key];
    result[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 1;
  }
  return result;
}

export const DEFAULT_BLOOD = Object.freeze(normalizeBloodSettings());
