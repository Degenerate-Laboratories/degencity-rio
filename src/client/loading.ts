import {og} from "@opengamehq/sdk";
// The OpenGame handshake starts first, before the world loads; off OpenGame it resolves at once and does nothing.
void og.init();
// The document handles trusted Play presses until the world installs its own handler.
const entry = document.getElementById("entry")!;
const button = document.getElementById("play") as HTMLButtonElement;
const load = document.getElementById("load")!;
if (new URLSearchParams(location.search).get("start") === "1") {
  entry.dataset.playRequested = "true";
}
if (entry.dataset.playRequested === "true") {
  button.disabled = true;
  load.textContent = "Loading Rio…";
}
// An honest count while the world opens. Each boot stage has the share of the wait it took in a measured cold boot
// (20 Mbps, 2026-12-01). The number climbs to a stage's share when the stage is marked, creeps a point a second
// between marks so it never stands for long, stops short of the next stage and reads 100 only when the game can start.
// ponytail: shares from one measured boot; measure again when the boot order changes.
const shares: Record<string, number> = { "main-module": 18, "cast-renderer": 34, lighting: 37, "regional-city": 55, "car-drive": 57,
  "car-kit": 70, "before-gun": 76, beach: 84, tiles: 93, "ocean-compile": 99, loop: 100 };
let reached = 0, shown = 0;
new PerformanceObserver(list => {
  for (const mark of list.getEntries()) reached = Math.max(reached, shares[mark.name.slice(5)] ?? 0);
}).observe({ type: "mark" });
const count = setInterval(() => {
  if (entry.hidden) { clearInterval(count); return; }
  const next = Math.min(100, ...Object.values(shares).filter(share => share > reached));
  shown = Math.min(shown + (shown < reached ? 3 : .1), reached === 100 ? 100 : Math.max(reached, next - 1));
  if (load.textContent!.startsWith("Loading")) load.textContent = `Loading Rio… ${Math.floor(shown)}%`;
}, 100);
void import("./main").then(() => {
  entry.dataset.playManaged = "true";
  const requested = entry.dataset.playRequested === "true";
  delete entry.dataset.playRequested;
  if (requested && !entry.hidden) {
    button.disabled = false;
    button.click();
  }
}, () => {
  entry.dataset.playManaged = "true";
  delete entry.dataset.playRequested;
  button.disabled = false;
  button.textContent = "Retry";
  load.textContent = "The game could not load.";
  button.onclick = () => location.reload();
});
