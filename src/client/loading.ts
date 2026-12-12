import {entryGallerySave,playGallery} from "./story-gallery";
import {og} from "@opengamehq/sdk";
import {campaignPerformanceHosted,markCampaignPlayRequest,performanceNoticeKey,reportCampaignBoot} from "./campaign-performance";
import {bindLanguageControls,onLocaleChange} from "./locale";
import {localizeMarkup,uiText} from "./ui-text";
loadCampaign();

function loadCampaign() {
  if (campaignPerformanceHosted) performance.mark("boot:entry");
  // The OpenGame handshake starts first, before the world loads; off OpenGame it resolves at once and does nothing.
  void og.init();
  // The document handles trusted Play presses until the world installs its own handler.
  const entry = document.getElementById("entry")!;
  bindLanguageControls(document);
  const game = document.getElementById("game")!;
  localizeMarkup(game);
  onLocaleChange(() => localizeMarkup(game));
  const stopGallery=playGallery(document.getElementById("entry-gallery")!,entryGallerySave());
  const entryObserver=new MutationObserver(()=>{
    if(entry.hidden){stopGallery();entryObserver.disconnect();}
  });
  entryObserver.observe(entry,{attributes:true,attributeFilter:["hidden"]});
  const button = document.getElementById("play") as HTMLButtonElement;
  const load = document.getElementById("load")!;
  function loadingCopy() { load.dataset.loadingText = uiText("Loading Rio…"); }
  loadingCopy();
  onLocaleChange(loadingCopy);
  let seenPerformanceNotice = false;
  if (campaignPerformanceHosted) {
    try { seenPerformanceNotice = localStorage.getItem(performanceNoticeKey) === "1"; } catch {}
  }
  // Released builds always stop at the title, to choose Continue, New game or Load. The dev server's check scripts skip it.
  if (import.meta.env.DEV && (!campaignPerformanceHosted || seenPerformanceNotice) && new URLSearchParams(location.search).get("start") === "1") {
    entry.dataset.playRequested = "true";
    markCampaignPlayRequest();
  }
  if (entry.dataset.playRequested === "true") {
    entry.dataset.launching = "";
    button.disabled = true;
    load.textContent = uiText("Loading Rio…");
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
    reportCampaignBoot("entry-error");
    entry.dataset.playManaged = "true";
    delete entry.dataset.playRequested;
    delete entry.dataset.launching;
    stages.disconnect();
    button.disabled = false;
    button.textContent = uiText("Retry");
    load.textContent = uiText("The game could not load.");
    button.onclick = () => location.reload();
  });
}
