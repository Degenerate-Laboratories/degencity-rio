import { numberIn, parseTiming, receiveMetrics } from "./metrics-request.mjs";

const buildPattern = /^index-[\w-]{6,24}\.js$/;
const ranges = {
  width: [1, 32768], height: [1, 32768], pixelRatio: [.1, 8],
  samples: [1, 6000], seconds: [2, 130], fps: [0, 3000],
  over25: [0, 6000], over50: [0, 6000], drawCalls: [0, 100000], triangles: [0, 100000000],
};
const integers = new Set(["width", "height", "samples", "over25", "over50", "drawCalls", "triangles"]);
const rendererNames = ["WebGPU", "WebGL 2"];
const frameScenes = ["prologue", "city", "cinematic", "raid", "flight", "copa-lab"];
const districts = ["lapa", "hillside", "copa", "marina", "estate", "airport"];
const bootStages = ["entry", "main-module", "renderer", "regional-city", "race-car", "ocean", "tiles", "forest", "ocean-compile", "gpu-drain", "loop"];

function parseBoot(input, context) {
  const { outcome, renderer, navigationMs, playMs, resources, resourcesTransferred, transferBytes } = input;
  if (!["first-frame", "entry-error", "boot-error"].includes(outcome)
    || !(rendererNames.includes(renderer) || (outcome !== "first-frame" && renderer === "Unknown"))
    || !numberIn(navigationMs, 0, 3_600_000)
    || !(numberIn(playMs, 0, navigationMs) || (playMs === null && outcome !== "first-frame"))
    || !Number.isInteger(resources) || !numberIn(resources, 0, 10_000)
    || !Number.isInteger(resourcesTransferred) || !numberIn(resourcesTransferred, 0, resources)
    || !Number.isInteger(transferBytes) || !numberIn(transferBytes, 0, 4_000_000_000)
    || !input.stages || typeof input.stages !== "object" || Array.isArray(input.stages)) return null;
  const stages = {};
  for (const name of bootStages) {
    if (!Object.hasOwn(input.stages, name)) continue;
    const value = input.stages[name];
    if (!numberIn(value, 0, navigationMs)) return null;
    stages[name] = value;
  }
  return { ...context, kind: "boot", outcome, navigationMs, playMs, resources, resourcesTransferred, transferBytes, stages };
}

function parseReport(input) {
  if (![1, 2].includes(input?.version) || typeof input.build !== "string" || !buildPattern.test(input.build)
    || !["Windows", "macOS", "Linux", "Other"].includes(input.platform)
    || !["Chrome", "Edge", "Firefox", "Safari", "Opera", "Other"].includes(input.browser)) return null;
  const { version, build, renderer, platform, browser, scene } = input;
  // Builds before the preset was reported send none.
  const graphics = input.graphics ?? "";
  if (!["", "none", "low", "medium", "high"].includes(graphics)) return null;
  const context = { version, build, renderer, platform, browser, graphics };
  if (version === 2 && input.kind === "boot") return parseBoot(input, context);
  if (!rendererNames.includes(renderer) || !(version === 1 ? frameScenes.slice(0, 3) : frameScenes).includes(scene)
    || (version === 2 && input.kind !== "frame")) return null;
  const frame = parseTiming(input.frame), cpu = parseTiming(input.cpu);
  if (!frame || !cpu || input.over50 > input.over25 || input.over25 > input.samples) return null;
  const report = { ...context, scene, frame, cpu };
  for (const [key, range] of Object.entries(ranges)) {
    const value = input[key];
    if (!numberIn(value, ...range) || (integers.has(key) && !Number.isInteger(value))) return null;
    report[key] = value;
  }
  if (version === 2) {
    const { district, water, gpuSamples, geometries, textures } = input;
    const renderCpu = parseTiming(input.renderCpu), gpu = input.gpu === null ? null : parseTiming(input.gpu);
    if (!districts.includes(district) || !["simple", "advanced"].includes(water) || !renderCpu
      || !Number.isInteger(gpuSamples) || !numberIn(gpuSamples, 0, Math.min(24, report.samples))
      || (gpuSamples > 0 ? !gpu || renderer !== "WebGPU" : input.gpu !== null)
      || ![geometries, textures].every(value => Number.isInteger(value) && numberIn(value, 0, 100_000))) return null;
    if(scene==="copa-lab"){
      if(typeof input.labVariant!=="string"||!/^(walk|atlantica)-(full|canopy|off|district-off|msaa-off|skyline-off|msaa-skyline-off)$/.test(input.labVariant))return null;
      report.labVariant=input.labVariant;
    }
    Object.assign(report, { kind: "frame", district, water, renderCpu, gpu, gpuSamples, geometries, textures });
  }
  return report;
}

export function receiveCampaignMetrics(request, env, origin) {
  return receiveMetrics(request, origin, env.CAMPAIGN_METRICS_LIMIT, "campaign-metrics", parseReport, report => {
    const common = [report.build, report.renderer, report.platform, report.browser];
    if (report.kind === "boot") {
      env.CAMPAIGN_METRICS.writeDataPoint({
        indexes: ["campaign-v2-boot"],
        blobs: [...common, report.outcome, JSON.stringify(report), report.graphics],
        doubles: [report.navigationMs, report.playMs ?? -1, report.resources, report.resourcesTransferred, report.transferBytes],
      });
      return;
    }
    env.CAMPAIGN_METRICS.writeDataPoint({
      indexes: [report.version === 1 ? "campaign-v1" : "campaign-v2-frame"],
      blobs: [...common, report.scene, JSON.stringify(report), report.district ?? "", report.water ?? "", report.labVariant ?? "", report.graphics],
      doubles: [
        report.fps, report.frame.p50, report.frame.p95, report.frame.p99, report.frame.max, report.cpu.p95,
        report.width, report.height, report.pixelRatio, report.samples, report.over25, report.over50,
        report.drawCalls, report.triangles, report.renderCpu?.p95 ?? -1, report.gpu?.p95 ?? -1,
        report.gpuSamples ?? 0, report.geometries ?? -1, report.textures ?? -1, report.cpu.p99,
      ],
    });
  });
}
