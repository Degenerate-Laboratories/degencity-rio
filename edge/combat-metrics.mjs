import { weapons } from "../src/gyms/combat/weapons.ts";
import { numberIn, parseTiming, receiveMetrics } from "./metrics-request.mjs";

const buildPattern = /^(development|index-[\w-]{6,24}\.js)$/;
const platforms = ["Windows", "macOS", "Linux", "Other"];
const browsers = ["Chrome", "Edge", "Firefox", "Safari", "Opera", "Other"];
const ranges = {
  width: [1, 32768], height: [1, 32768], pixelRatio: [0.1, 2],
  samples: [1, 3000], seconds: [2, 120], fps: [0, 2000],
  gpuSamples: [0, 24], over25: [0, 3000], over50: [0, 3000],
  ticksPerSecond: [0, 1000], lostSimulationMs: [0, 120000],
  drawCalls: [0, 100000], triangles: [0, 100000000],
};
const integers = ["width", "height", "samples", "gpuSamples", "over25", "over50", "drawCalls", "triangles"];
const timingFields = ["frame", "cpu", "simulation", "renderCpu", "gpu"];

function parseReport(input) {
  if (!input || ![1, 2, 3].includes(input.version) || typeof input.build !== "string" || !buildPattern.test(input.build)
    || !["WebGPU", "WebGL 2"].includes(input.renderer)
    || !platforms.includes(input.platform) || !browsers.includes(input.browser)
    || !["first", "shoulder"].includes(input.view) || !["active", "passive", "runners"].includes(input.opponent)
    || ![0.25, 1].includes(input.speed) || typeof input.reducedMotion !== "boolean") return null;
  const { version, build, renderer, platform, browser, view, opponent, speed, reducedMotion } = input;
  const quality = version === 1 ? "standard" : input.quality;
  const source = version === 1 ? "manual" : input.source;
  if (!["standard", "balanced", "low"].includes(quality) || !["automatic", "manual"].includes(source)) return null;
  const report = { version, build, renderer, platform, browser, view, opponent, speed, reducedMotion, quality, source };
  for (const [key, range] of Object.entries(ranges)) {
    const value = input[key];
    if (!numberIn(value, ...range) || (integers.includes(key) && !Number.isInteger(value))) return null;
    report[key] = value;
  }
  if (report.over50 > report.over25 || report.over25 > report.samples || report.gpuSamples > report.samples) return null;
  for (const key of timingFields) {
    if (key === "gpu" && input.gpu === null && !report.gpuSamples) {
      report.gpu = null;
      continue;
    }
    const timing = parseTiming(input[key]);
    if (!timing || (key === "gpu" && !report.gpuSamples)) return null;
    report[key] = timing;
  }
  if (version === 3) {
    const { weapon, enemies, blood, bloodPressure, blasts, particles, stains } = input;
    const stage = input.stage ?? "court";
    const workshop = stage === "workshop";
    const effectsCpu = parseTiming(input.effectsCpu);
    if (!["court", "workshop"].includes(stage) || (!Object.hasOwn(weapons, weapon) && !(workshop && weapon === null))
      || !Number.isInteger(enemies) || !numberIn(enemies, 1, workshop ? 3 : 10)
      || typeof blood !== "boolean" || !numberIn(bloodPressure, workshop ? 0.125 : 0.25, workshop ? 8 : 3)
      || !Number.isInteger(blasts) || !numberIn(blasts, 0, 100000)
      || !Number.isInteger(particles) || !numberIn(particles, 0, workshop ? 20000 : 680)
      || !Number.isInteger(stains) || !numberIn(stains, 0, workshop ? 20000 : 128) || !effectsCpu) return null;
    Object.assign(report, { stage, weapon, enemies, blood, bloodPressure, blasts, particles, stains, effectsCpu });
  }
  return report;
}

export function receiveCombatMetrics(request, env, origin) {
  return receiveMetrics(request, origin, env.COMBAT_METRICS_LIMIT, "combat-metrics", parseReport, report => {
    env.COMBAT_METRICS.writeDataPoint({
      indexes: ["combat-v1"],
      blobs: [report.build, report.renderer, report.platform, report.browser, report.view, JSON.stringify(report), report.quality, report.source,
        report.weapon ?? "", report.enemies === undefined ? "" : String(report.enemies), report.stage ?? "court"],
      doubles: [
        report.fps, report.frame.p50, report.frame.p95, report.frame.p99, report.frame.max,
        report.cpu.p95, report.simulation.p95, report.renderCpu.p95, report.gpu?.p95 ?? -1,
        report.width, report.height, report.pixelRatio, report.samples, report.over25, report.over50,
        report.ticksPerSecond, report.lostSimulationMs, report.drawCalls, report.triangles, report.gpuSamples,
      ],
    });
  });
}
