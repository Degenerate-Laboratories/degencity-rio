import type { WebGPURenderer } from "three/webgpu";
import { quality } from "./settings";

export const campaignPerformanceHosted = import.meta.env.PROD && location.origin === "https://degencity.ai";
export const performanceNoticeKey = "rio-performance-notice-seen";

export type CampaignPerformanceScene = "prologue" | "city" | "cinematic" | "raid" | "flight" | "copa-lab";
type BootOutcome = "first-frame" | "entry-error" | "boot-error";
type ReportResult = "accepted" | "backoff" | "unavailable";

const sampleMs = 8_000;
const reportEveryMs = 15_000;
const maxSamples = 6_000;
const gpuIntervalMs = 1_500;
const endpoint = "/api/campaign/metrics";
const labParams=new URLSearchParams(location.search);
const labWoodland=labParams.get("woodland");
const labVariant=(labParams.get("lap")==="atlantica"?"atlantica":"walk")+"-"+(
  labParams.get("msaa")==="off"&&labParams.get("skyline")==="off"?"msaa-skyline-off":
  labParams.get("msaa")==="off"?"msaa-off":labParams.get("skyline")==="off"?"skyline-off":
  labParams.get("district-forest")==="off"?"district-off":
    labWoodland==="canopy"||labWoodland==="off"?labWoodland:"full");
const playMark = "boot:play-request";
const stageNames = ["entry", "main-module", "renderer", "regional-city", "race-car", "ocean", "tiles", "forest", "ocean-compile", "gpu-drain", "loop"] as const;
const round = (value: number) => Math.round(value * 100) / 100;
let bootReported = false;

function buildContext() {
  const build = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src.split("/").pop() ?? "";
  if (!/^index-[\w-]{6,24}\.js$/.test(build)) return;
  const agent = navigator.userAgent;
  const platform = /Mac/i.test(navigator.platform) ? "macOS" : /Win/i.test(navigator.platform) ? "Windows"
    : /Linux/i.test(navigator.platform) ? "Linux" : "Other";
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox"
    : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Other";
  // The graphics preset picked at start (none: not chosen yet, as automated runs and the Copa lab).
  return { build, platform, browser, graphics: quality ?? "none" };
}

function send(body: object): Promise<ReportResult> {
  return fetch(endpoint, {
    method: "POST", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5_000),
  }).then(response => response.ok ? "accepted" : response.status === 429 || response.status >= 500 ? "backoff" : "unavailable",
    () => "unavailable");
}

export function markCampaignPlayRequest() {
  if (campaignPerformanceHosted && !performance.getEntriesByName(playMark, "mark").length) performance.mark(playMark);
}

export function reportCampaignBoot(outcome: BootOutcome, renderer = "Unknown") {
  if (!campaignPerformanceHosted || bootReported || document.hidden || !navigator.onLine) return;
  const context = buildContext();
  if (!context) return;
  bootReported = true;
  const now = performance.now();
  const started = performance.getEntriesByName(playMark, "mark").at(-1)?.startTime;
  const stages: Record<string, number> = {};
  for (const name of stageNames) {
    const mark = performance.getEntriesByName("boot:" + name, "mark").at(-1);
    if (mark) stages[name] = round(mark.startTime);
  }
  const resources = performance.getEntriesByType("resource")
    .filter((entry): entry is PerformanceResourceTiming => entry.name.startsWith(location.origin + "/"));
  const resourcesTransferred = resources.filter(entry => entry.transferSize > 0).length;
  void send({
    version: 2, kind: "boot", ...context, outcome, renderer,
    navigationMs: round(now), playMs: started === undefined ? null : round(Math.max(0, now - started)),
    resources: resources.length, resourcesTransferred,
    transferBytes: resources.reduce((sum, entry) => sum + entry.transferSize, 0),
    stages,
  });
}

function timing(values: number[]) {
  values.sort((a, b) => a - b);
  const at = (percentile: number) => round(values[Math.ceil(values.length * percentile) - 1]);
  return { p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

export function createCampaignPerformance(renderer: WebGPURenderer, profiling: boolean) {
  const context = buildContext();
  if (!context) return;
  const canvas = renderer.domElement;
  // Three r187 enables the feature at initialization and checks this flag per pass.
  const backend = renderer.backend as typeof renderer.backend & { trackTimestamp: boolean };
  const gpuSupported = !profiling && backend.trackTimestamp && canvas.dataset.renderer === "WebGPU";
  if (!profiling) backend.trackTimestamp = false;
  const frames: number[] = [], cpu: number[] = [], drawCpu: number[] = [], gpu: number[] = [];
  let last: number | undefined, scene: CampaignPerformanceScene | undefined;
  let first = 0, nextSample = 0, nextGpu = 0, generation = 0;
  let samplingGpu = false, gpuPending = false, sending = false;

  function interrupt() {
    if (last === undefined) return;
    last = undefined;
    generation++;
    frames.length = cpu.length = drawCpu.length = gpu.length = 0;
  }

  function beforeRender(time: number, phase: CampaignPerformanceScene) {
    if (document.hidden || !navigator.onLine || time < nextSample) { interrupt(); return 0; }
    if (last === undefined || time - last > 120_000 || phase !== scene) {
      interrupt();
      first = last = time;
      scene = phase;
    }
    samplingGpu = gpuSupported && !gpuPending && time >= nextGpu;
    if (samplingGpu) backend.trackTimestamp = true;
    return performance.now();
  }

  function record(time: number, frameStart: number, renderStart: number, district: string, post: boolean) {
    if (!bootReported) reportCampaignBoot("first-frame", canvas.dataset.renderer);
    if (!renderStart || last === undefined || !scene) return;
    const frameEnd = performance.now();
    if (samplingGpu) {
      const sample = generation;
      const passes = [renderer.resolveTimestampsAsync("render")];
      if (post) passes.push(renderer.resolveTimestampsAsync("compute"));
      backend.trackTimestamp = samplingGpu = false;
      gpuPending = true;
      nextGpu = time + gpuIntervalMs;
      void Promise.all(passes).then(times => {
        const render = times[0];
        if (sample === generation && render !== undefined && Number.isFinite(render) && render > 0) {
          const compute = times[1];
          gpu.push(render + (compute !== undefined && Number.isFinite(compute) && compute > 0 ? compute : 0));
        }
      }).catch(() => {}).finally(() => { gpuPending = false; });
    }
    const elapsed = time - last;
    last = time;
    if (elapsed <= 0) return;
    frames.push(elapsed);
    cpu.push(frameEnd - frameStart);
    drawCpu.push(frameEnd - renderStart);
    const duration = time - first;
    if (duration < sampleMs && frames.length < maxSamples) return;
    if (sending) { interrupt(); return; }

    const { width, height } = canvas;
    const { drawCalls, triangles } = renderer.info.render;
    const { textures, geometries } = renderer.info.memory;
    const report = {
      version: 2, kind: "frame", ...context, scene, district, renderer: canvas.dataset.renderer,
      width, height, pixelRatio: round(renderer.getPixelRatio()), drawCalls, triangles, textures, geometries,
      ...(scene==="copa-lab"?{labVariant}:{}),
      water: post ? "advanced" : "simple",
      seconds: round(duration / 1_000), samples: frames.length,
      fps: round(frames.length * 1_000 / duration),
      over25: frames.filter(ms => ms > 25).length, over50: frames.filter(ms => ms > 50).length,
      frame: timing(frames), cpu: timing(cpu), renderCpu: timing(drawCpu),
      gpuSamples: gpu.length, gpu: gpu.length ? timing(gpu) : null,
    };
    interrupt();
    nextSample = time + reportEveryMs - sampleMs;
    sending = true;
    void send(report).then(result => {
      if (result === "backoff") nextSample = Math.max(nextSample, time + 60_000 + Math.random() * 15_000);
    }).finally(() => { sending = false; });
  }

  document.addEventListener("visibilitychange", interrupt);
  return { beforeRender, record, interrupt };
}
