// Fixed review cameras for the city's look (E7). Opens the running game (dev server, default http://127.0.0.1:5173)
// at each pose with a held clock and weather, presses Play and saves one 1920 × 1080 screenshot per camera.
// Usage: node scripts/look.mjs [base url] [output dir, default artifacts/look] [--headed]
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173", out = plain[1] ?? "artifacts/look";
// Each pose is a review link: ?pos=<x>,<z>,<yaw> places the player, ?eye=<up>,<down>,<ahead> lifts the camera.
const cameras = [
  ["lapa-street", "time=11&weather=clear"],
  ["copa-street", "time=11&weather=clear&at=copa&eye=6,0.12,0"],
  ["copa-air", "time=11&weather=clear&at=copa&eye=150,1"],
  ["city-far", "time=16&weather=clear&eye=420,0.22,0"],
  ["copa-dusk", "time=18.6&weather=clear&at=copa&eye=6,0.12,0"],
];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];
try {
  for (const [name, query] of cameras) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`${base}/?${query}`);
    await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
    await page.click("#play");
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(`${name}: ${out}/${name}.png${errors.length ? "  ERROR " + errors[0] : ""}`);
    if (errors.length) failures.push(name + ": " + errors[0]);
    await context.close();
  }
} finally { await browser.close(); }
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
