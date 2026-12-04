// Fictional court tuning. Distances, damage and timing serve the drill.
const base = {
  magazine: 15, chamber: 1, interval: 60 / 420, reload: 1.35, reloadEmpty: 1.75,
  damage: 34, reach: 160, spread: 1, recoil: 1, pellets: 1,
  automatic: false, blade: false, blast: 0, tone: 1,
  length: 0.25, width: 0.043, tint: 0x465056,
};

const presets = {
  sidearm: { ...base, label: "CR-9 Sidearm" },
  machine: { ...base, label: "Metralhadora", damage: 18, chamber: 0, magazine: 30, interval: 60 / 950, automatic: true, spread: 1.55, tone: 1.13, length: 0.28, width: 0.05, tint: 0x405657 },
  heavy: { ...base, label: "AR-6 Heavy Pistol", magazine: 7, interval: 0.31, damage: 54, recoil: 1.7, tone: 0.79, length: 0.31, width: 0.056, tint: 0x55535a },
  compact: { ...base, label: "Vento Compact", magazine: 25, interval: 0.095, damage: 19, reach: 72, spread: 1.55, recoil: 0.68, automatic: true, tone: 1.22, length: 0.4, width: 0.065, tint: 0x404a48 },
  carbine: { ...base, label: "Lapa Carbine", magazine: 24, interval: 0.125, damage: 30, reach: 120, spread: 0.8, recoil: 0.85, automatic: true, tone: 0.94, length: 0.63, width: 0.069, tint: 0x465044 },
  pump: { ...base, label: "Maré Pump", magazine: 6, interval: 0.69, reload: 2.1, reloadEmpty: 2.45, damage: 14, reach: 32, spread: 4.2, recoil: 2.2, pellets: 7, tone: 0.66, length: 0.68, width: 0.072, tint: 0x63574d },
  marksman: { ...base, label: "Serra Marksman", magazine: 8, interval: 0.63, damage: 76, spread: 0.43, recoil: 1.7, tone: 0.73, length: 0.76, width: 0.067, tint: 0x5f614f },
  support: { ...base, label: "Bonde Support", magazine: 45, interval: 0.14, reload: 2.6, reloadEmpty: 2.8, damage: 29, spread: 1.47, recoil: 1.18, automatic: true, tone: 0.83, length: 0.72, width: 0.098, tint: 0x4c555c },
  minigun: { ...base, label: "Batuque Minigun", chamber: 0, magazine: 96, interval: 0.0375, reload: 2.6, reloadEmpty: 2.9, damage: 150, reach: 145, spread: 1.1, recoil: 0.5, automatic: true, tone: 0.77, length: 0.74, width: 0.14, tint: 0x507575 },
  launcher: { ...base, label: "Farol Impact Launcher", chamber: 0, magazine: 1, interval: 0.9, reload: 1.9, reloadEmpty: 2.15, damage: 0, reach: 44, spread: 0.7, recoil: 1.8, blast: 1, tone: 0.56, length: 0.61, width: 0.13, tint: 0x6b654d },
  knife: { ...base, label: "Court Knife", magazine: 0, interval: 0.29, damage: 36, reach: 1.45, spread: 0, recoil: 0, blade: true, length: 0.29, width: 0.026, tint: 0xacc9cf },
  cleaver: { ...base, label: "Workshop Cleaver", magazine: 0, interval: 0.59, damage: 61, reach: 1.28, spread: 0, recoil: 0, blade: true, length: 0.37, width: 0.072, tint: 0xc4c9bf },
} as const;

// The OBJ supplies silhouettes. These are playtest values for the court's 100-point health scale.
export const weapons = {
  ...presets,
  marksman: { ...presets.marksman, damage: 220, reach: 500, interval: 1.15, recoil: 2.6, tone: 0.66 },
  vss: { ...presets.marksman, label: "VSS", damage: 58, interval: 0.38, magazine: 10, length: 0.76 },
  barrett: { ...presets.marksman, label: "Barrett", damage: 88, interval: 0.95, magazine: 5, length: 0.96 },
  m60: { ...presets.support, label: "M60", damage: 32, interval: 0.16, magazine: 48, length: 0.86 },
  sten: { ...presets.compact, label: "Sten", damage: 23, interval: 0.14, length: 0.55 },
  ppsh: { ...presets.compact, label: "PPSh", damage: 18, interval: 0.08, magazine: 36, length: 0.65 },
  m1911: { ...presets.sidearm, label: "M1911", damage: 40, interval: 0.24, magazine: 8, length: 0.24 },
  garand: { ...presets.marksman, label: "M1 Garand", damage: 61, interval: 0.34, length: 0.84 },
  luger: { ...presets.sidearm, label: "Luger P08", damage: 32, interval: 0.19, magazine: 8 },
  xm8: { ...presets.carbine, label: "XM8", damage: 31, interval: 0.12, length: 0.69 },
  scar: { ...presets.carbine, label: "SCAR-H", damage: 39, interval: 0.16, magazine: 20, length: 0.71 },
  g36: { ...presets.carbine, label: "G36", damage: 33, interval: 0.13, length: 0.68 },
  ak: { ...presets.carbine, label: "AK-47", damage: 36, interval: 0.145, length: 0.71 },
  aa12: { ...presets.pump, label: "AA-12", damage: 10, pellets: 6, automatic: true, interval: 0.29, magazine: 10, length: 0.67 },
  p90: { ...presets.compact, label: "P90", damage: 20, interval: 0.092, magazine: 36, length: 0.44 },
  vector: { ...presets.compact, label: "Kriss Vector", damage: 17, interval: 0.072, magazine: 24, length: 0.49 },
  fn2000: { ...presets.carbine, label: "FN2000", damage: 32, interval: 0.12, length: 0.59 },
  famas: { ...presets.carbine, label: "FAMAS", damage: 28, interval: 0.105, length: 0.64 },
  sawedoff: { ...presets.pump, label: "Sawed-off", damage: 12, pellets: 8, spread: 5.6, magazine: 2, chamber: 0, length: 0.48 },
  revolver: { ...presets.heavy, label: "Revolver", damage: 48, interval: 0.42, magazine: 6, chamber: 0 },
  usp: { ...presets.sidearm, label: "USP-45 Silenced", damage: 37, interval: 0.23, magazine: 10, tone: 0.72, length: 0.33 },
} as const;

export type WeaponId = keyof typeof weapons;
export type Weapon = typeof weapons[WeaponId];
export const weaponChoices = Object.entries(weapons) as [WeaponId, Weapon][];
// Number keys 1 through 9, then 0. Blades stay available from the selector.
export const firearmSlots: WeaponId[] = ["sidearm", "machine", "pump", "carbine", "minigun", "heavy", "compact", "marksman", "support", "launcher"];
export const courtWeaponNames: Partial<Record<WeaponId, string>> = {
  sidearm: "Pistola · Glock 17", machine: "Metralhadora · Uzi", pump: "Escopeta · SPAS-12",
  carbine: "Fuzil · M16A4", heavy: "Desert Eagle", compact: "MP5K", marksman: "L115 AWP",
  support: "M249", minigun: "Batuque Minigun",
};
