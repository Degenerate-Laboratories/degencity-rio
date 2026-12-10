// Peak-scale reference capture for the map audit. Opens the running game at each Rio landmark,
// once from street level and once from the air, and saves a 1920 × 1080 screenshot per pose into
// ref-material/aerial (git-ignored). The street-vs-air pair is the evidence that near-field terrain
// is flattened while the survey peaks are correct. Usage: node scripts/peak-capture.mjs [base url]
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:4410";
const out = "ref-material/aerial";

// Peak world coords from src/world/data/regional-landforms.json. Street pose stands ~800-1200 m out
// on the seaward side looking inland/up at the peak; air pose lifts high over the same ground.
const shots = [
  // name,            query (?pos=<x>,<z>,<yaw> & ?eye=<up>,<down>,<ahead>)
  ["sugarloaf-air",    "time=11&weather=clear&pos=3400,4600,3.7&eye=520,0.32,0"],
  ["sugarloaf-street", "time=11&weather=clear&pos=3100,4400,3.6&eye=6,0.06,0"],
  ["corcovado-air",    "time=11&weather=clear&pos=-3233,5400,3.14&eye=560,0.30,0"],
  ["corcovado-street", "time=11&weather=clear&pos=-3233,5000,3.14&eye=6,0.05,0"],
  ["irmao-air",        "time=11&weather=clear&pos=-6215,9400,3.14&eye=620,0.28,0"],
  ["copacabana-bay-air","time=11&weather=clear&at=copa&eye=380,0.30,0"],
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"),
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [];
try {
  for (const [name, query] of shots) {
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