export type SaveStorage = "device" | "tab" | "memory";

/** Embedded browsers can deny persistent storage while still allowing a tab to survive reloads. */
export function readSaveSlot(key: string, tabOnly: boolean): string | null {
  try {
    const fallback = sessionStorage.getItem(key);
    if (fallback !== null || tabOnly) return fallback;
  } catch { /* The browser can restrict each storage area independently. */ }
  if (!tabOnly) {
    try { return localStorage.getItem(key); } catch { /* Both stores unavailable. */ }
  }
  return null;
}

export function writeSaveSlot(key: string, data: string, tabOnly: boolean): SaveStorage {
  if (!tabOnly) {
    try {
      localStorage.setItem(key, data);
      try { sessionStorage.removeItem(key); } catch { /* No fallback copy to clear. */ }
      return "device";
    } catch { /* Try tab storage if durable saves are blocked or full. */ }
  }
  try {
    sessionStorage.setItem(key, data);
    return "tab";
  } catch { return "memory"; }
}
