import {entryGallerySave,playGallery} from "./story-gallery";
import {og} from "@opengamehq/sdk";
const params = new URLSearchParams(location.search);
const preview = params.get("ending");
const scenePreview = import.meta.env.DEV ? params.get("shot") ?? undefined : undefined;
if (preview && !["deadline","police","rival-kill","rival-spare"].includes(preview)) {
  void import("../campaign/ending-film").then(({ isEndingCut, playEndingFilm }) => {
    if (!isEndingCut(preview)) { loadCampaign(); return; }
    const cut = preview;
    const entry = document.getElementById("entry")!;
    entry.hidden = true;
    function replay() {
      playEndingFilm(cut, { previewScene: scenePreview, onDone() {
        const result = document.createElement("dialog");
        result.className = "ending-preview-complete";
        result.setAttribute("aria-label", "End of preview");
        const again = document.createElement("button"), back = document.createElement("button");
        again.textContent = "Replay ending"; back.textContent = "Back to game";
        function close() { result.close(); result.remove(); }
        again.onclick = () => { close(); replay(); };
        back.onclick = () => {
          const url = new URL(location.href);
          url.searchParams.delete("ending");
          url.searchParams.delete("shot");
          location.replace(url.href);
        };
        result.addEventListener("cancel", event => event.preventDefault());
        result.append(again, back); document.body.append(result);
        result.showModal(); again.focus();
      } });
    }
    replay();
  }).catch(loadCampaign);
} else {
  loadCampaign();
}

function loadCampaign() {
  // The OpenGame handshake starts first, before the world loads; off OpenGame it resolves at once and does nothing.
  void og.init();
  // The document handles trusted Play presses until the world installs its own handler.
  const entry = document.getElementById("entry")!;
  const stopGallery=playGallery(document.getElementById("entry-gallery")!,entryGallerySave());
  const entryObserver=new MutationObserver(()=>{
    if(entry.hidden){stopGallery();entryObserver.disconnect();}
  });
  entryObserver.observe(entry,{attributes:true,attributeFilter:["hidden"]});
  const button = document.getElementById("play") as HTMLButtonElement;
  const load = document.getElementById("load")!;
  if (new URLSearchParams(location.search).get("start") === "1") {
    entry.dataset.playRequested = "true";
  }
  if (entry.dataset.playRequested === "true") {
    entry.dataset.launching = "";
    button.disabled = true;
    load.textContent = "Loading Rio…";
  }
  // Weights come from the December 1 cold boot at 20 Mbps. Report completed stages only.
  const shares: Record<string, number> = { "main-module": 18, "cast-renderer": 34, lighting: 37, "regional-city": 55, "car-drive": 57,
    "car-kit": 70, "before-gun": 76, beach: 84, tiles: 93, "ocean-compile": 99, loop: 100 };
  const progress = document.querySelector<HTMLProgressElement>("#load-progress")!;
  const percent = document.querySelector<HTMLOutputElement>("#load-percent")!;
  const stages = new PerformanceObserver(list => {
    const value = Math.max(progress.value, ...list.getEntries()
      .filter(mark => mark.name.startsWith("boot:"))
      .map(mark => shares[mark.name.slice(5)] ?? 0));
    progress.value = value;
    percent.value = `${value}%`;
    if (value === 100) stages.disconnect();
  });
  stages.observe({ type: "mark", buffered: true });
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
    delete entry.dataset.launching;
    stages.disconnect();
    button.disabled = false;
    button.textContent = "Retry";
    load.textContent = "The game could not load.";
    button.onclick = () => location.reload();
  });
}
