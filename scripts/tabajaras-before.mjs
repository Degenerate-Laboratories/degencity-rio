// Tabajaras favela current-state capture. Opens the running game at each key position around the
// favela (approach roads, inside the community, from above) and saves a 1920 × 1080 screenshot.
// These are the "before" shots showing what's missing: isolated access, bare ground, no lived-in detail.
// Usage: node scripts/tabajaras-before.mjs [base url]
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:4410";
const out = "ref-material/tabajaras-before";

// Positions from docs/HANDOFF-TABAJARAS.md: Ladeira dos Tabajaras and Rua Euclides da Rocha
const shots = [
  ["ladeira-approach-south",  "time=11&weather=clear&pos=-1285,5037,0&eye=6,0.08,0"],
  ["ladeira-mid-climb",       "time=11&weather=clear&pos=-1080,5340,0.785&eye=6,0.06,0"],
  ["ladeira-upper",           "time=11&weather=clear&pos=-880,5560,0.785&eye=6,0.06,0"],
  ["euclides-west-end",       "time=11&weather=clear&pos=-1239,5243,1.57&eye=6,0.06,0"],
  ["euclides-east-end",       "time=11&weather=clear&pos=-1170,5180,-1.57&eye=6,0.06,0"],
  ["air-over-favela",         "time=11&weather=clear&pos=-1080,5340,0&eye=280,0.45,0"],
  ["isolation-from-distance", "time=11&weather=clear&pos=-600,4800,2.35&eye=180,0.28,0"],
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