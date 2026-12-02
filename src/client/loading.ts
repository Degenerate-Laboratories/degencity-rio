import "./preload";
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
  load.textContent = "Loading Lapa…";
}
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
