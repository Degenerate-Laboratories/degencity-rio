// Starts the biggest files of the first playable frame at once, from the entry script, while the main module is
// still downloading. Each loader later asks for the same URL and gets the preloaded response, so a real connection
// waits about bytes ÷ bandwidth instead of one request after another (OpenGame times "time to playable").
import sky from "../world/assets/sky/coastal-sky.hdr?url";
import hatchback from "../content/realistic/assets/compact-hatchback.glb?url";
import deck from "../world/data/street-deck.bin?url";
import lanes from "../world/data/lanes.bin?url";
import crowd from "./assets/crowd/cast-lod.rio?url";
import arms from "./assets/leo-arms.glb?url";
import relief from "../world/data/regional-relief.bin?url";
import skyline from "../world/data/regional-skyline.bin?url";
import shore from "../world/data/shore.png?url";

// ponytail: a hand list of the largest boot files; regenerate it from a measured cold boot when the boot changes.
for (const [href, as] of [[sky,"fetch"],[hatchback,"fetch"],[deck,"fetch"],[lanes,"fetch"],[crowd,"fetch"],[arms,"fetch"],[relief,"fetch"],[skyline,"fetch"],[shore,"image"]]) {
  const link = document.createElement("link");
  link.rel = "preload"; link.href = href; link.as = as; link.crossOrigin = "anonymous";
  document.head.append(link);
}
