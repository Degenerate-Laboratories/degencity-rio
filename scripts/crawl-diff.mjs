// Crawl judge, stage 1: pixel-diff two passes. Unchanged samples are settled here, without a model.
// The HUD band is cropped out — the clock, cash and job text change on every run.
// Usage: node scripts/crawl-diff.mjs <prevDir> <curDir> <outDir> [fuzzPercent]
import { mkdir, writeFile, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const [prev, cur, out, fuzz = "1"] = process.argv.slice(2);
if (!prev || !cur || !out) throw new Error("usage: crawl-diff.mjs <prevDir> <curDir> <outDir> [fuzzPercent]");

const HUD = "1920x150+0+0"; // top band: district name, settings, map, cash, job, unarmed
await mkdir(out, { recursive: true });

const names = (await readdir(prev)).filter(f => f.endsWith(".png")).sort();
const rows = [], changed = [];
for (const name of names) {
  if (!(await readdir(cur)).includes(name)) { rows.push({ name, error: "missing in current pass" }); continue; }
  const diffPath = `${out}/${name.replace(".png", "-diff.png")}`;
  let pixels = -1;
  try {
    // compare exits 1 when images differ, which is expected here, so capture the metric from stderr.
    const { stderr } = await run("magick",
      ["compare", "-metric", "AE", "-fuzz", `${fuzz}%`, "-highlight-color", "red",
       "-crop", HUD, "+repage", `${prev}/${name}`, "-crop", HUD, "+repage", `${cur}/${name}`, diffPath]);
    pixels = parseInt(stderr.trim(), 10);
  } catch (err) {
    const m = String(err.stderr ?? err.message).match(/(\d+)\s*\(/);
    pixels = m ? parseInt(m[1], 10) : -1;
  }
  const total = 1920 * (1080 - 150);
  rows.push({ name, changedPixels: pixels, pct: pixels >= 0 ? +(pixels / total * 100).toFixed(3) : null });
  if (pixels > total * 0.005) changed.push(name); // over 0.5% of the frame: worth a model's attention
}

await writeFile(`${out}/diff.json`, JSON.stringify({ prev, cur, fuzz: `${fuzz}%`, hudCrop: HUD, rows, changed }, null, 2));
console.log(`${rows.length} samples · ${changed.length} changed · ${rows.length - changed.length} unchanged`);
for (const r of rows.filter(r => r.error || r.changedPixels > 0).sort((a, b) => (b.changedPixels ?? 0) - (a.changedPixels ?? 0)).slice(0, 12))
  console.log(`  ${r.name}: ${r.error ?? `${r.changedPixels} px (${r.pct}%)`}`);
console.log(`verdict: ${changed.length ? `${changed.length} samples need a model` : "NO CHANGE — this fix is a no-op on this route"}`);