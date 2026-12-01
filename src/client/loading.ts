import "./preload";
import {og} from "@opengamehq/sdk";
// The OpenGame handshake starts first, before the world loads; off OpenGame it resolves at once and does nothing.
void og.init();
import {unlockAudio} from "./audio-context";
// Keep the illustrated entry responsive while the larger world module starts.
const entry = document.getElementById("entry")!;
const button = document.getElementById("play") as HTMLButtonElement;
const pending = () => {
  entry.dataset.playRequested = "true";
  button.disabled = true;
  document.getElementById("load")!.textContent = "Loading Lapa…";
};
button.addEventListener("click",()=>{try {unlockAudio();} catch { /* Silent launch remains available. */ }},{once:true});
button.addEventListener("click",pending);
if(new URLSearchParams(location.search).get("start")==="1")pending();
void import("./main").then(()=>{
  button.removeEventListener("click",pending);
  if (entry.dataset.playRequested && !entry.hidden) { button.disabled=false; button.click(); }
}).catch(()=>{
  button.removeEventListener("click",pending);
  button.disabled=false; button.textContent="Retry";
  document.getElementById("load")!.textContent="The game could not load.";
  button.onclick=()=>location.reload();
});
