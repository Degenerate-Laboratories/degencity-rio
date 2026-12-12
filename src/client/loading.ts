import {entryGallerySave,playGallery} from "./story-gallery";
import {og} from "@opengamehq/sdk";
import {chooseGraphics,setupGraphicsPresets} from "./graphics";
import {campaignPerformanceHosted,markCampaignPlayRequest,performanceNoticeKey,reportCampaignBoot} from "./campaign-performance";
import {bindLanguageControls,onLocaleChange} from "./locale";
import {localizeMarkup,setUiText,uiText} from "./ui-text";
import "../world/map-fetch";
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
  setupGraphicsPresets();
  const choice=chooseGraphics();
  const save=entryGallerySave();
  const stopGallery=playGallery(document.getElementById("entry-gallery")!,save);
  const entryObserver=new MutationObserver(()=>{
    if(entry.hidden){stopGallery();entryObserver.disconnect();}
  });
  entryObserver.observe(entry,{attributes:true,attributeFilter:["hidden"]});
  const button = document.getElementById("play") as HTMLButtonElement;
  // A clean campaign can accept Play as soon as the preset is chosen. Leave
  // existing saves and review links to main's migration and start selection.
  if ((!location.search || location.search==="?start=1") && !save.campaign && !save.prologue) void choice.then(()=>{
    if(entry.dataset.playManaged || entry.dataset.playRequested)return;
    setUiText(button,"New game");
    button.disabled=false;
  });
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
  // The visible bar is a fill drawn over the native track (the <progress> keeps the value for assistive tech). Each stage
  // starts a compositor transform transition toward the next stage's share, paced by the time per share so far, so the bar
  // keeps moving while a stage blocks the main thread. It eases out over three times the expected stage time, and restarts
  // from the reported share when a stage completes or the bar is revealed (a hidden element runs no transition).
  const fill = document.createElement("i"), steps = Object.values(shares);
  fill.style.cssText = "grid-area:1/1;height:.6rem;background:var(--gold);transform-origin:0 50%;pointer-events:none";
  progress.style.gridArea = "1/1"; progress.style.setProperty("--gold", "transparent");
  progress.after(fill);
  function glide(value: number) {
    const next = steps.find(share => share > value) ?? 100, ms = 3 * (next - value) * (value ? performance.now() / value : 200);
    fill.style.transition = "none"; fill.style.transform = `scaleX(${value / 100})`; getComputedStyle(fill).transform;
    fill.style.transition = `transform ${Math.round(ms)}ms cubic-bezier(.2,.7,.4,1)`;
    fill.style.transform = `scaleX(${next / 100})`; getComputedStyle(fill).transform;
  }
  glide(0);
  // Only the reveal restarts the glide: main.ts sets data-launching again while it is set, which would pull the fill back.
  const reveal = new MutationObserver(records => {
    if (entry.hasAttribute("data-launching") && records.some(r => r.oldValue === null)) glide(progress.value);
  });
  reveal.observe(entry, { attributes: true, attributeFilter: ["data-launching"], attributeOldValue: true });
  const stages = new PerformanceObserver(list => {
    const value = Math.max(progress.value, ...list.getEntries()
      .filter(mark => mark.name.startsWith("boot:"))
      .map(mark => shares[mark.name.slice(5)] ?? 0));
    if (value > progress.value) glide(value);
    progress.value = value;
    percent.value = `${value}%`;
    if (value === 100) { stages.disconnect(); reveal.disconnect(); }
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
    document.getElementById("graphics-choice")?.remove();
    entry.dataset.playManaged = "true";
    delete entry.dataset.playRequested;
    delete entry.dataset.launching;
    stages.disconnect(); reveal.disconnect();
    button.disabled = false;
    button.textContent = uiText("Retry");
    load.textContent = uiText("The game could not load.");
    button.onclick = () => location.reload();
  });
}
