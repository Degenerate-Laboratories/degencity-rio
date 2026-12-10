// Crawl capture. Generalised from tabajaras-walk.mjs: routes are data, the output folder is an argument, and a
// non-empty folder is refused so a pass can never overwrite its predecessor.
// Usage: node scripts/crawl-shoot.mjs <route> <outDir> [base]
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const [route, out, base = "http://127.0.0.1:4410"] = process.argv.slice(2);
if (!route || !out) throw new Error("usage: crawl-shoot.mjs <route> <outDir> [base]");

// Route data only. A new route is an entry here, not a new script.
const ROUTES = {
  tabajaras: {
    step: 45,
    roads: {
      "ladeira-upper": "way/42161338/0",
      "ladeira-main": "way/622500513/0",
      "ladeira-lower": "way/105181614/0",
      "euclides-rocha": "way/42161336/0",
    },
  },
};
const spec = ROUTES[route];
if (!spec) throw new Error(`unknown route "${route}"; known: ${Object.keys(ROUTES).join(", ")}`);

// A pass is never overwritten. This is the guard the first loop was missing.
const existing = await readdir(out).catch(() => null);
if (existing && existing.length) throw new Error(`${out} is not empty (${existing.length} entries); refusing to overwrite a pass`);

const regional = JSON.parse(await readFile("src/world/data/regional.json", "utf8"));
function sample(points, step) {
  const at = [0];
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = at[at.length - 1], shots = [];
  for (let d = 0; d <= total; d += step) {
    let i = 1;
    while (i < at.length - 1 && at[i] < d) i++;
    const f = (d - at[i - 1]) / (at[i] - at[i - 1] || 1);
    const x = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * f;
    const z = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * f;
    const tx = points[i][0] - points[i - 1][0], tz = points[i][1] - points[i - 1][1];
    shots.push({ x, z, yaw: Math.atan2(tx, -tz), d });
  }
  return { total, shots };
}

const shots = [];
for (const [name, id] of Object.entries(spec.roads)) {
  const road = regional.roads.find(r => r.id === id);
  if (!road) throw new Error("missing road " + id);
  const { total, shots: on } = sample(road.points, spec.step);
  for (const s of on) shots.push([`${name}-${String(Math.round(s.d)).padStart(4, "0")}`, s]);
}

// mkdir before the first write. The old script wrote positions.json first and crashed on a fresh folder.
await mkdir(out, { recursive: true });
await writeFile(`${out}/positions.json`, JSON.stringify(shots.map(([n, s]) => ({ name: n, ...s })), null, 2));

const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];
try {
  for (const [name, s] of shots) {
    const query = `time=11&weather=clear&pos=${s.x.toFixed(1)},${s.z.toFixed(1)},${s.yaw.toFixed(3)}&eye=6,0.06,0`;
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`${base}/?${query}`);
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
    await page.click("#play");
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${out}/${name}.png` });
    if (errors.length) failures.push(name + ": " + errors[0]);
    await context.close();
  }
} finally { await browser.close(); }
console.log(`${shots.length} shots -> ${out}`);
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }