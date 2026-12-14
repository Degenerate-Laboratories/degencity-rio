import {setUiText} from "./ui-text";
import {og} from "@opengamehq/sdk";

type State = "earned" | "sent";
const prefix = "rio-good-boy:";
const memory = new Map<string, State>();
const verified = new Set<string>();
const sending = new Set<string>();
let testing = false;
let freshGuestPet = false;
let activeBanner: string | undefined;
let hideTimer: number | undefined;
let retryTimer: number | undefined;
let retryDelay = 1500;

function scope() {
  if (testing) return "test";
  if (window.parent === window) return "local";
  if (!og.env.connected) return "waiting";
  if (og.env.preview) return "preview";
  return og.player.id ? "player:" + og.player.id : "guest";
}
function stores(key: string): ("localStorage" | "sessionStorage")[] {
  return key === "waiting" || key === "test" ? ["sessionStorage"] : ["localStorage", "sessionStorage"];
}
function read(key: string): State | undefined {
  let state = memory.get(key);
  for (const store of stores(key)) {
    try {
      const value = window[store].getItem(prefix + key);
      if (value === "sent") return value;
      if (value === "earned") state ??= value;
    } catch { /* The iframe may be denied browser storage. */ }
  }
  return state;
}
function write(key: string, state: State) {
  memory.set(key, state);
  for (const store of stores(key)) {
    try { window[store].setItem(prefix + key, state); break; } catch { /* Fall back to tab storage, then memory. */ }
  }
}
function forget(key: string) {
  memory.delete(key);
  for (const store of stores(key)) {
    try { window[store].removeItem(prefix + key); } catch { /* memory only */ }
  }
}
function stateFor(key: string) {
  return read(key) ?? (key === "guest" ? read("waiting") : undefined);
}
function deliveryLabel(key: string) {
  if (key === "test") return "Test session";
  if (key === "preview") return "Private preview";
  if (key === "local") {
    try { if (localStorage.getItem(prefix + key)) return "Saved on this device"; } catch { /* session only */ }
    return "Earned in this session";
  }
  if (verified.has(key)) return og.player.signedIn ? "Saved to your OpenGame account" : "Saved to OpenGame as a guest";
  return "Waiting for OpenGame confirmation";
}
function refresh() {
  const key = scope(), entry = document.getElementById("good-boy-entry");
  if (entry) {
    entry.hidden = !stateFor(key);
    setUiText(entry, entry.hidden ? "" : "Good Boy · " + deliveryLabel(key));
  }
  const banner = document.getElementById("achievement-banner");
  if (!banner) return;
  if (activeBanner !== key) banner.hidden = true;
  else setUiText(banner.querySelector("span")!, deliveryLabel(key));
}
function announce(key: string, first: boolean) {
  const banner = document.getElementById("achievement-banner");
  if (!banner) return;
  activeBanner = key;
  setUiText(banner.querySelector("small")!, first ? "Achievement unlocked" : "Already earned");
  banner.hidden = false;
  refresh();
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => { banner.hidden = true; activeBanner = undefined; }, 6500);
}
function retry() {
  if (retryTimer !== undefined) return;
  retryTimer = window.setTimeout(() => { retryTimer = undefined; void sync(); }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, 120_000);
}
async function sync() {
  const key = scope();
  // An actual pet before the frame handshake belongs to the first resolved player in this tab.
  // A guest or account with a resolved identity always keeps its own record.
  if (og.env.connected && !testing && read("waiting")) {
    if (key !== "guest") {
      if (!read(key)) write(key, "earned");
      forget("waiting");
    }
    if (activeBanner === "waiting" || activeBanner === "guest" && freshGuestPet) activeBanner = key;
  }
  if (key !== "guest") freshGuestPet = false;
  refresh();
  const state = stateFor(key);
  if (!state || testing || key === "preview" || key === "local" || !navigator.onLine) return;
  if (key === "waiting") { retry(); return; }
  if (verified.has(key) || sending.has(key)) return;
  sending.add(key);
  try {
    if (state === "sent") {
      // The browser may remember a receipt from a previous session. Ask the platform for
      // this player's actual achievement before describing it as saved or repairing it.
      const list = await og.achievements.list();
      if (key !== scope()) return;
      if (!list.ok) { retry(); return; }
      if (list.value.some(achievement => achievement.achievementId === "good_boy" && achievement.unlocked)) {
        verified.add(key);
        if (key === "guest") forget("waiting");
        return;
      }
    }
    const result = await og.achievements.unlock("good_boy");
    if (key !== scope()) return;
    if (result.ok) {
      write(key, "sent");
      if (key === "guest") { freshGuestPet = false; forget("waiting"); }
      verified.add(key);
      retryDelay = 1500;
      if (!result.value.firstUnlock && activeBanner === key)
        setUiText(document.querySelector("#achievement-banner small")!, "Already earned");
    } else {
      // The parent can advertise a guest before it has any platform credential. The SDK says
      // unavailable without sending in that case. Keep this actual pet available to the
      // identity that arrives, without transferring a previously acknowledged guest unlock.
      if (key === "guest" && freshGuestPet && result.error === "unavailable") {
        write("waiting","earned");
        forget("guest");
      }
      if (key === "guest" && result.error !== "unavailable") {
        // The SDK had a guest credential for this request, including when its network failed.
        if (read("waiting")) { write("guest","earned"); forget("waiting"); }
        freshGuestPet = false;
      }
      if (!["disposed", "unavailable_in_preview", "invalid_achievement"].includes(result.error)) retry();
    }
  } catch { retry(); }
  finally { sending.delete(key); refresh(); }
}
let watching=false;
export function watchGoodBoy(qa = false) {
  testing = qa;
  refresh();
  if (qa || watching) return;
  watching=true;
  void og.init().then(() => og.player.onChange(() => { void sync(); }));
  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void sync(); });
}

/** Only called for a player's pet or ball throw. The game responds immediately, including offline. */
export function earnGoodBoy() {
  const key = scope(), first = !stateFor(key);
  if (first && key === "guest") freshGuestPet = true;
  if (first) write(key, "earned");
  announce(key, first);
  void sync();
  return first;
}
