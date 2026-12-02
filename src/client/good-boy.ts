import {og} from "@opengamehq/sdk";

const status = new Map<string, "earned" | "sent">();
const sending = new Set<string>();
let enabled = false;
let retryTimer: number | undefined;
let retryDelay = 10_000;

// Keep a local unlock when a host or its network is unavailable. The game-scoped ID keeps
// a pending receipt from being redeemed by a different signed-in player in the same browser.
function playerKey() {
  if (og.env.preview) return "rio-good-boy:preview";
  if (!og.env.embedded) return "rio-good-boy:local";
  return "rio-good-boy:" + (og.player.id ? "player:" + og.player.id : "guest");
}
function read(key: string) {
  let state = status.get(key);
  for (const store of ["localStorage", "sessionStorage"] as const) {
    try {
      const value = window[store].getItem(key);
      if (value === "sent") return value;
      if (value === "earned") state ??= value;
    } catch { /* Storage may be blocked in the frame. */ }
  }
  return state;
}
function write(key: string, state: "earned" | "sent") {
  status.set(key, state);
  for (const store of ["localStorage", "sessionStorage"] as const) {
    try { window[store].setItem(key, state); break; } catch { /* Try tab storage, then memory. */ }
  }
}
async function deliver() {
  const key = playerKey();
  if (!enabled || !og.env.connected || og.env.preview || !navigator.onLine ||
      sending.has(key) || read(key) !== "earned") return;
  sending.add(key);
  try {
    const result = await og.achievements.unlock("good_boy");
    if (result.ok) {
      write(key, "sent");
      retryDelay = 10_000;
    } else if (["network", "achievement_unavailable", "timeout", "invalid_response", "session_changed"].includes(result.error)) {
      clearTimeout(retryTimer);
      retryTimer = window.setTimeout(deliver, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 300_000);
    }
  } finally { sending.delete(key); }
}

export function watchGoodBoy() {
  enabled = true;
  // onChange reports the initialized player immediately and again when their account changes.
  void og.init().then(() => og.player.onChange(deliver));
  window.addEventListener("online", deliver);
}

/** Called only when the player pets Farofa or throws his ball. */
export function earnGoodBoy() {
  if (!enabled) return false;
  const key = playerKey(), first = !read(key);
  if (first) write(key, "earned");
  void deliver();
  return first;
}
