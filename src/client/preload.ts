// Starts the biggest files of the first playable frame at once, as the main module starts to run: started any
// earlier they share the connection with the game's code and hold it back by their own size. Each loader later
// asks for the same URL and gets the preloaded response, so a real connection waits about bytes ÷ bandwidth
// instead of one request after another (OpenGame times "time to playable").
import {copaLab,quality} from "./settings";
import sky from "../world/assets/sky/coastal-sky-1k.hdr?url";
import deck from "../world/data/street-deck.bin?url";
import crowd from "./assets/crowd/cast-lod.rio?url";
import arms from "./assets/leo-arms.glb?url";
import relief from "../world/data/regional-relief.bin?url";
import skyline from "../world/data/regional-skyline.bin?url";
import shore from "../world/data/shore.png?url";

// ponytail: a hand list of the largest boot files; regenerate it from a measured cold boot when the boot changes.
const params=new URLSearchParams(location.search);
for (const [href, as] of [[sky,"fetch"],[deck,"fetch"],[crowd,"fetch"],[arms,"fetch"],[relief,"fetch"],[skyline,"fetch"],[shore,"image"]]) {
  // Low has no distant buildings. If the player has not picked yet, let
  // the regional loader request the skyline once it knows it will draw it.
  if(href===skyline && (copaLab ? params.get("skyline")==="off" : !quality||quality==="low"))continue;
  const link = document.createElement("link");
  link.rel = "preload"; link.href = href; link.as = as; link.crossOrigin = "anonymous";
  document.head.append(link);
}
