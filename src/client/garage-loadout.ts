// One saved build per car, behind one versioned storage key each (port of the build-custom-car-garages skill's
// garage-loadout.mjs). The garage stages a draft on entry and previews every change on it: cancel() restores the
// saved build, factory() previews the model defaults without saving, save() validates and persists. An option the
// catalogue no longer offers (a retired rim id in an old save) falls back to the factory choice on its own slot only.
import { readSaveSlot, writeSaveSlot } from "./save-storage";

export type Loadout = Record<string, string>;
export interface GarageStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }

/** Device storage, falling back to the tab. Throws when neither will keep it, so the garage can offer a retry. */
export const garageStorage: GarageStorage = {
  getItem: key => readSaveSlot(key, false),
  setItem(key, value) { if (writeSaveSlot(key, value, false) === "memory") throw new Error("Storage is unavailable"); },
};

/** Each slot lists compatible ids, the factory option first. */
export function openGarage(storage: GarageStorage, carId: string, catalog: Record<string, string[]>) {
  if (!carId.trim()) throw new TypeError("A car ID is required");
  const slots = Object.entries(catalog);
  if (!slots.length) throw new TypeError("At least one slot is required");
  for (const [slot, ids] of slots) if (!ids.length || ids.some(id => !id)) throw new TypeError("Invalid option list for " + slot);
  const key = "garage.v1." + encodeURIComponent(carId);
  const defaults: Loadout = Object.fromEntries(slots.map(([slot, ids]) => [slot, ids[0]]));
  function read(): Loadout {
    let saved: Record<string, unknown> | null = null;
    try { saved = JSON.parse(storage.getItem(key) ?? "null"); } catch { saved = null; }
    return Object.fromEntries(slots.map(([slot, ids]) => {
      const id = saved?.[slot];
      return [slot, typeof id === "string" && ids.includes(id) ? id : ids[0]];
    }));
  }
  let base = read();
  let draft = { ...base };
  return {
    value: (): Loadout => ({ ...draft }),
    saved: (): Loadout => ({ ...base }),
    /** True when the draft differs from what is saved. */
    get dirty() { return slots.some(([slot]) => draft[slot] !== base[slot]); },
    isFactory: (slot: string) => draft[slot] === defaults[slot],
    select(slot: string, id: string): Loadout {
      if (!Object.hasOwn(catalog, slot) || !catalog[slot].includes(id)) throw new RangeError("This option does not fit this car");
      draft[slot] = id;
      return { ...draft };
    },
    factory(): Loadout { draft = { ...defaults }; return { ...draft }; },
    cancel(): Loadout { base = read(); draft = { ...base }; return { ...draft }; },
    save(): Loadout {
      // Keep independently saved slots when this editor has not changed them.
      const next = read();
      for (const [slot] of slots) if (draft[slot] !== base[slot]) next[slot] = draft[slot];
      storage.setItem(key, JSON.stringify(next));
      base = next;
      draft = { ...next };
      return { ...draft };
    },
  };
}
export type Garage = ReturnType<typeof openGarage>;
