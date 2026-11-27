// E2 crowd spike probe (review server, default http://127.0.0.1:5173). Opens /review/#gym/crowd-spike for each method
// (posed meshes, vertex animation texture, instanced skinning), at 500, 2,000 and 5,000 people, on WebGPU and WebGL 2,
// at 1920 × 1080 on a 2× display. Records 300 frames each: CPU (crowd update + render submit), GPU (timestamp queries),
// frame interval, draws and triangles, with the bake's texture memory and gzip download size.
// Usage: node scripts/check-crowd-spike.mjs [base url] [--write] [--gate <posed|vat|skin>] [--headed]
// --write replaces the table between the crowd-spike markers in docs/TECH.md.
// --gate fails when that method's WebGPU GPU median for 2,000 people is 3 ms or more.
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);
const base = args.find(a => /^https?:/.test(a)) ?? "http://127.0.0.1:5173";
const gate = args.includes("--gate") ? args[args.indexOf("--gate") + 1] : undefined;
const methods = { posed: "Posed meshes (current)", vat: "Vertex animation texture", skin: "Instanced skinning" };
const counts = [500, 2000, 5000];
const q = (v, p) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : NaN;
const ms = v => Number.isFinite(v) ? v.toFixed(2) : "n/a";
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const rows = [], failures = [];

try {
  for (const backend of ["webgpu", "webgl2"]) for (const method of Object.keys(methods)) for (const n of counts) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 }), page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`${base}/review/?crowd=${method}&n=${n}${backend === "webgl2" ? "&renderer=webgl2" : ""}#gym/crowd-spike`);
    await page.waitForFunction(() => globalThis.__crowdSpike?.ready, null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { const p = globalThis.__crowdSpike; p.cpu.length = p.gpu.length = p.gap.length = 0; });
    await page.waitForFunction(() => globalThis.__crowdSpike.cpu.length >= 300, null, { timeout: 120000 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const p = globalThis.__crowdSpike, s = v => v.slice().sort((a, b) => a - b); return { ...p, cpu: s(p.cpu), gpu: s(p.gpu), gap: s(p.gap) }; });
    const row = { backend: r.renderer, method, n, cpu: q(r.cpu, .5), cpu95: q(r.cpu, .95), gpu: q(r.gpu, .5), gpu95: q(r.gpu, .95), gap: q(r.gap, .5), draws: r.draws, triangles: r.triangles, textureKB: r.textureBytes / 1024, downloadKB: r.downloadBytes / 1024 };
    rows.push(row);
    console.log(`${row.backend.padEnd(7)} ${method.padEnd(5)} ${String(n).padStart(4)} | cpu ${ms(row.cpu)} p95 ${ms(row.cpu95)} | gpu ${ms(row.gpu)} p95 ${ms(row.gpu95)} | interval ${ms(row.gap)} | draws ${row.draws} tris ${row.triangles} | tex ${row.textureKB.toFixed(0)} KB dl ${row.downloadKB.toFixed(0)} KB`);
    if (errors.length) failures.push(`${backend} ${method} ${n}: ${errors[0]}`);
    await context.close();
  }
} finally { await browser.close(); }

if (gate) {
  const row = rows.find(r => r.backend === "WebGPU" && r.method === gate && r.n === 2000);
  if (!row || !(row.gpu < 3)) failures.push(`gate: ${methods[gate] ?? gate} at 2,000 people is ${ms(row?.gpu)} ms GPU on WebGPU, budget 3 ms`);
  else console.log(`gate: ${methods[gate]} draws 2,000 people in ${ms(row.gpu)} ms GPU (median) on WebGPU, under 3 ms`);
}

if (args.includes("--write")) {
  const date = new Date().toLocaleDateString("sv"); // local YYYY-MM-DD; toISOString gives tomorrow's UTC date in the evening
  const table = [
    `Measured ${date} by \`make check-crowd-spike\` at 1920 × 1080 on a 2× display (canvas at 1.5×), 300 frames each. CPU is the crowd update plus render submission; GPU is the render pass from timestamp queries (n/a where the backend gives none); interval is the median frame interval (held at 16.7 ms by the display). Animation textures and download come from the bake: the gzip size of the data each method needs, not what the page fetched.`,
    "",
    "| Renderer | Method | People | Draws | Triangles | CPU median / p95 ms | GPU median / p95 ms | Interval ms | Animation textures | Download (gzip) |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(r => `| ${r.backend} | ${methods[r.method]} | ${r.n.toLocaleString("en")} | ${r.draws} | ${(r.triangles / 1e6).toFixed(2)} M | ${ms(r.cpu)} / ${ms(r.cpu95)} | ${ms(r.gpu)} / ${ms(r.gpu95)} | ${ms(r.gap)} | ${r.textureKB.toFixed(0)} KB | ${r.downloadKB.toFixed(0)} KB |`),
  ].join("\n");
  const path = new URL("../docs/TECH.md", import.meta.url), doc = await readFile(path, "utf8");
  const start = "<!-- crowd-spike:start -->", end = "<!-- crowd-spike:end -->";
  if (!doc.includes(start) || !doc.includes(end)) failures.push("docs/TECH.md has no crowd-spike markers");
  else await writeFile(path, doc.slice(0, doc.indexOf(start) + start.length) + "\n" + table + "\n" + doc.slice(doc.indexOf(end)));
}
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
