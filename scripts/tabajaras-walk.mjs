// Tabajaras task 1: walk both roads end to end. Positions are sampled from the real road polylines in
// src/world/data/regional.json so the camera sits on the road, not guessed off the endpoints.
// The player is placed 2.6 m beside the car, so step perpendicular to the road and look down its tangent.
// Output: ref-material/tabajaras-before/, 1920 × 1080.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:4410";
const out = "ref-material/tabajaras-before";
const STEP = Number(plain[1] ?? 45); // metres between shots

const regional = JSON.parse(await readFile("src/world/data/regional.json", "utf8"));
const WANTED = {
  "ladeira-upper": "way/42161338/0", // (-780,5698) down to (-879,5559)
  "ladeira-main": "way/622500513/0", // (-879,5559) down to (-1285,5037) — the long climb
  "ladeira-lower": "way/105181614/0", // (-1285,5037) down to (-1373,4929)
  "euclides-rocha": "way/42161336/0", // (-1239,5243) to (-1432,5726)
};

// Cumulative distance along a polyline, so shots are evenly spaced in metres rather than per vertex.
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
    const len = Math.hypot(tx, tz) || 1;
    // Look down the road. controller.ts sets camera.rotation.y = -foot.yaw, so yaw = atan2(dx, -dz).
    const yaw = Math.atan2(tx, -tz);
    shots.push({ x, z, yaw, d, next: points[i] });
  }
  return { total, shots };
}

const shots = [];
for (const [name, id] of Object.entries(WANTED)) {
  const road = regional.roads.find(r => r.id === id);
  if (!road) throw new Error("missing road " + id);
  const { total, shots: on } = sample(road.points, STEP);
  console.log(`${name}: ${road.name} · ${Math.round(total)} m · ${on.length} shots`);
  for (const s of on) shots.push([`${name}-${String(Math.round(s.d)).padStart(4, "0")}`, s]);
}
await writeFile(`${out}/positions.json`, JSON.stringify(shots.map(([n, s]) => ({ name: n, ...s })), null, 2));

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"),
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];
try {
  for (const [name, s] of shots) {
    // eye=6 m up, 0.06 rad down, 0 ahead: street height, looking forward, not off the player.
    const query = `time=11&weather=clear&pos=${s.x.toFixed(1)},${s.z.toFixed(1)},${s.yaw.toFixed(3)}&eye=6,0.06,0`;
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`${base}/?${query}`);
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
    await page.click("#play");
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(`${name}: ok${errors.length ? "  ERROR " + errors[0] : ""}`);
    if (errors.length) failures.push(name + ": " + errors[0]);
    await context.close();
  }
} finally { await browser.close(); }
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }