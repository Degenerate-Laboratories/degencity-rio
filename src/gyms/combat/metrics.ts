import type { WebGPURenderer } from "three/webgpu";
import type { GraphicsQuality } from "./stage";
import type { WeaponId } from "./weapons";

const windowMs = 10_000;
const maxFrames = 3_000;
const endpoint = "/api/gyms/combat/metrics";
const reportInterval = 20_000;
const graphColors = { frame: "#b4bac1", cpu: "#62ddca", gpu: "#ffc273" };
const round = (value: number) => Number(value.toFixed(2));
const ms = (value: number) => `${value.toFixed(1)} ms`;

export const metricsMarkup = `
  <aside class="metrics" id="performance" aria-labelledby="metrics-title" hidden>
    <header class="metrics-header">
      <div><h2 id="metrics-title">Performance</h2><span id="perf-backend"></span></div>
      <div class="metrics-rate"><strong id="perf-fps">—</strong><span>FPS</span></div>
    </header>
    <div class="metrics-actions">
      <button id="perf-send" type="button" disabled>Send report now</button>
      <label>Graphics
        <select id="perf-quality">
          <option value="auto">Auto</option><option value="balanced">Balanced</option>
          <option value="standard">High</option><option value="low">Low</option>
        </select>
      </label>
    </div>
    <p class="metrics-status" id="perf-status" role="status">Play to start measuring.</p>
    <div class="metrics-legend"><span class="time-frame">Frame</span><span class="time-cpu">CPU</span><span class="time-gpu">GPU</span><span>Last 10 s</span></div>
    <canvas id="perf-chart" width="288" height="92" aria-hidden="true"></canvas>
    <dl class="metrics-values">
      <dt>Frame p50 / p95 / p99</dt><dd id="perf-frame">—</dd>
      <dt>Worst frame</dt><dd id="perf-max">—</dd>
      <dt>Frames over 25 / 50 ms</dt><dd id="perf-hitches">—</dd>
      <dt>CPU game frame p50 / p95</dt><dd id="perf-cpu">—</dd>
      <dt>CPU simulation / render p95</dt><dd id="perf-phases">—</dd>
      <dt>GPU passes p50 / p95</dt><dd id="perf-gpu">—</dd>
      <dt>GPU timing samples</dt><dd id="perf-gpu-samples">—</dd>
      <dt>Simulation ticks/s · lost time</dt><dd id="perf-sim">—</dd>
      <dt>Draw calls / triangles</dt><dd id="perf-draw">—</dd>
      <dt>Render size · pixel ratio</dt><dd id="perf-size">—</dd>
      <dt>Active graphics preset</dt><dd id="perf-active-quality">—</dd>
      <dt>Effects CPU p95</dt><dd id="perf-effects">—</dd>
      <dt>Peak effects particles / stains</dt><dd id="perf-particles">—</dd>
      <dt>Opponents / blasts</dt><dd id="perf-workload">—</dd>
    </dl>
    <p class="metrics-note">Main-thread CPU time and sampled GPU passes. Esc releases the mouse. H toggles the HUD.</p>
  </aside>`;

interface FrameSample {
  at: number;
  frame: number;
  cpu: number;
  sim: number;
  render: number;
  steps: number;
  lost: number;
  effects: number;
  particles: number;
  stains: number;
}

export function distribution(values: number[]) {
  values.sort((a, b) => a - b);
  const at = (p: number) => round(values[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0);
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

export function drawHistory(context: CanvasRenderingContext2D, frames: Pick<FrameSample, "at" | "frame" | "cpu">[], gpu: { at: number; ms: number }[], now: number) {
  const { width, height } = context.canvas;
  const left = 35, top = 8, bottom = height - 7;
  const peak = Math.max(33.4, ...frames.map(f => Math.max(f.frame, f.cpu)), ...gpu.map(g => g.ms));
  const ceiling = Math.ceil(peak / 16.7) * 16.7;
  const y = (time: number) => bottom - (bottom - top) * time / ceiling;
  const x = (at: number) => left + (width - left - 2) * (1 - (now - at) / windowMs);
  context.clearRect(0, 0, width, height);
  context.font = "9px system-ui";
  for (const tick of [0, 16.7, ceiling]) {
    const line = y(tick);
    context.strokeStyle = tick === 16.7 ? "#5e605b" : "#333d40";
    context.fillStyle = "#b4bac1";
    context.fillText(tick === 0 ? "0" : `${Math.round(tick)} ms`, 0, line + 3);
    context.beginPath();
    context.moveTo(left, line);
    context.lineTo(width, line);
    context.stroke();
  }
  const columnCount = 60;
  for (const series of ["frame", "cpu", "gpu"] as const) {
    const buckets = new Float32Array(columnCount);
    const source = series === "gpu" ? gpu : frames;
    for (const sample of source) {
      const column = Math.max(0, Math.min(columnCount - 1, Math.floor((1 - (now - sample.at) / windowMs) * columnCount)));
      const value = "ms" in sample ? sample.ms : series === "cpu" ? sample.cpu : sample.frame;
      buckets[column] = Math.max(buckets[column], value);
    }
    context.strokeStyle = context.fillStyle = graphColors[series];
    context.lineWidth = 1.25;
    context.beginPath();
    let started = false;
    for (const [column, value] of buckets.entries()) {
      if (!value) continue;
      const px = x(now - windowMs + windowMs * (column + 0.5) / columnCount), py = y(value);
      if (series === "gpu") context.fillRect(px - 1, py - 1, 2.5, 2.5);
      if (started) context.lineTo(px, py);
      else context.moveTo(px, py);
      started = true;
    }
    context.stroke();
  }
  context.lineWidth = 1;
}

function platformFamily() {
  const platform = navigator.platform.toLowerCase();
  if (platform.startsWith("win")) return "Windows";
  if (platform.startsWith("mac")) return "macOS";
  if (platform.startsWith("linux")) return "Linux";
  return "Other";
}

function browserFamily() {
  const agent = navigator.userAgent;
  if (/Edg\//.test(agent)) return "Edge";
  if (/OPR\//.test(agent)) return "Opera";
  if (/Firefox\//.test(agent)) return "Firefox";
  if (/Chrome\//.test(agent)) return "Chrome";
  if (/Safari\//.test(agent)) return "Safari";
  return "Other";
}

export class CombatMetrics {
  private readonly frames: FrameSample[] = [];
  private readonly gpu: { at: number; ms: number }[] = [];
  private readonly backend: WebGPURenderer["backend"] & { trackTimestamp: boolean };
  private readonly gpuSupported: boolean;
  private readonly values = new Map<string, HTMLElement>();
  private readonly button: HTMLButtonElement;
  private readonly chart: CanvasRenderingContext2D | null;
  private lastGpu = -Infinity;
  private gpuPending = false;
  private captureGpu = false;
  private sending = false;
  private sentAt = -Infinity;
  private lastCheck = -Infinity;
  private auto = false;
  private nextReport = Infinity;
  private generation = 0;

  constructor(
    private readonly renderer: WebGPURenderer,
    private readonly canvas: HTMLCanvasElement,
    private readonly panel: HTMLElement,
    private readonly rendererName: string,
    private readonly build: string,
    private readonly settings: () => {
      view: string; opponent: string; speed: number; reducedMotion: boolean; quality: GraphicsQuality;
      weapon: WeaponId | null; enemies: number; blood: boolean; bloodPressure: number; blasts: number;
      stage?: "court" | "workshop";
    },
  ) {
    // Three r187 configures the timer at renderer creation and checks this flag per render pass.
    this.backend = renderer.backend as typeof this.backend;
    this.gpuSupported = this.backend.trackTimestamp && renderer.hasFeature("timestamp-query");
    this.backend.trackTimestamp = false;
    for (const node of panel.querySelectorAll<HTMLElement>("[id^=perf-]")) this.values.set(node.id, node);
    this.button = panel.querySelector<HTMLButtonElement>("#perf-send")!;
    this.chart = panel.querySelector<HTMLCanvasElement>("#perf-chart")!.getContext("2d");
    this.show("backend", rendererName);
    if (this.chart) drawHistory(this.chart, this.frames, this.gpu, 0);
    this.button.addEventListener("click", () => void this.send(performance.now(), false));
    document.addEventListener("visibilitychange", () => this.clear());
  }

  start(auto: boolean) {
    this.auto = auto;
    this.nextReport = performance.now() + windowMs;
    this.panel.hidden = false;
    this.show("status", auto ? "Automatic reports on" : "Automatic reports off");
  }

  clear() {
    this.generation++;
    this.frames.length = this.gpu.length = 0;
    this.lastCheck = -Infinity;
    this.button.disabled = true;
  }

  beforeRender(now: number) {
    this.captureGpu = this.gpuSupported && !this.gpuPending && now - this.lastGpu >= 500;
    this.backend.trackTimestamp = this.captureGpu;
  }

  record(sample: FrameSample) {
    this.frames.push(sample);
    if (this.frames.length > maxFrames) this.frames.shift();
    if (this.captureGpu) {
      this.lastGpu = sample.at;
      this.gpuPending = true;
      const generation = this.generation;
      void this.renderer.resolveTimestampsAsync().then(value => {
        if (generation === this.generation && value !== undefined && Number.isFinite(value) && value > 0) {
          this.gpu.push({ at: sample.at, ms: value });
          if (this.gpu.length > 24) this.gpu.shift();
        }
      }).catch(() => {}).finally(() => { this.gpuPending = false; });
      this.backend.trackTimestamp = false;
    }
    if (sample.at - this.lastCheck >= 500) {
      this.lastCheck = sample.at;
      if (!this.panel.hidden) this.paint(sample.at);
      if (this.auto && sample.at >= this.nextReport && navigator.onLine) void this.send(sample.at, true);
    }
  }

  private snapshot(now: number) {
    while (this.frames.length && this.frames[0].at < now - windowMs) this.frames.shift();
    while (this.gpu.length && this.gpu[0].at < now - windowMs) this.gpu.shift();
    const frames = this.frames;
    const total = frames.reduce((sum, f) => sum + f.frame, 0);
    const render = this.renderer.info.render;
    return {
      version: 3,
      build: this.build,
      renderer: this.rendererName,
      platform: platformFamily(),
      browser: browserFamily(),
      ...this.settings(),
      width: this.canvas.width,
      height: this.canvas.height,
      pixelRatio: round(this.renderer.getPixelRatio()),
      samples: frames.length,
      seconds: round(total / 1_000),
      fps: total ? round(frames.length * 1_000 / total) : 0,
      frame: distribution(frames.map(f => f.frame)),
      cpu: distribution(frames.map(f => f.cpu)),
      simulation: distribution(frames.map(f => f.sim)),
      renderCpu: distribution(frames.map(f => f.render)),
      effectsCpu: distribution(frames.map(f => f.effects)),
      particles: frames.reduce((peak, f) => Math.max(peak, f.particles), 0),
      stains: frames.reduce((peak, f) => Math.max(peak, f.stains), 0),
      gpu: this.gpu.length ? distribution(this.gpu.map(f => f.ms)) : null,
      gpuSamples: this.gpu.length,
      over25: frames.filter(f => f.frame > 25).length,
      over50: frames.filter(f => f.frame > 50).length,
      ticksPerSecond: total ? round(frames.reduce((sum, f) => sum + f.steps, 0) * 1_000 / total) : 0,
      lostSimulationMs: round(frames.reduce((sum, f) => sum + f.lost, 0)),
      drawCalls: render.drawCalls,
      triangles: render.triangles,
    };
  }

  private show(id: string, text: string) {
    const element = this.values.get(`perf-${id}`)!;
    if (element.textContent !== text) element.textContent = text;
  }

  private paint(now: number) {
    const data = this.snapshot(now);
    this.show("fps", data.samples ? data.fps.toFixed(1) : "—");
    this.show("frame", ms(data.frame.p50) + " / " + ms(data.frame.p95) + " / " + ms(data.frame.p99));
    this.show("max", ms(data.frame.max));
    this.show("hitches", `${data.over25} / ${data.over50}`);
    this.show("cpu", `${ms(data.cpu.p50)} / ${ms(data.cpu.p95)}`);
    this.show("phases", `${ms(data.simulation.p95)} / ${ms(data.renderCpu.p95)}`);
    this.show("gpu", data.gpu
      ? `${ms(data.gpu.p50)} / ${ms(data.gpu.p95)}`
      : this.gpuSupported && data.seconds < 5 ? "Sampling…" : "Unavailable");
    this.show("gpu-samples", String(data.gpuSamples));
    this.show("sim", `${data.ticksPerSecond.toFixed(1)} · ${ms(data.lostSimulationMs)}`);
    this.show("draw", `${data.drawCalls} / ${data.triangles.toLocaleString()}`);
    this.show("size", `${data.width}×${data.height} · ${data.pixelRatio}×`);
    this.show("active-quality", data.quality === "standard" ? "High" : data.quality === "balanced" ? "Balanced" : "Low");
    this.show("effects", ms(data.effectsCpu.p95));
    this.show("particles", `${data.particles} / ${data.stains}`);
    this.show("workload", `${data.enemies} / ${data.blasts}`);
    this.button.disabled = this.sending || data.seconds < 2 || now - this.sentAt < windowMs;
    if (this.chart) drawHistory(this.chart, this.frames, this.gpu, now);
  }

  private async send(now: number, automatic: boolean) {
    if (this.sending) return;
    const report = this.snapshot(now);
    if (report.seconds < 2 || now - this.sentAt < windowMs) return;
    this.nextReport = now + reportInterval;
    this.sending = true;
    this.button.disabled = true;
    this.show("status", "Sending report…");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...report, source: automatic ? "automatic" : "manual" }),
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 429) this.nextReport = performance.now() + 60_000;
      if (response.status !== 204) throw new Error();
      this.sentAt = performance.now();
      this.show("status", automatic ? "Automatic report sent" : "Report sent");
    } catch {
      this.show("status", automatic ? "Report unavailable. Retrying during play." : "Couldn’t send the report");
    } finally {
      this.sending = false;
    }
  }
}
