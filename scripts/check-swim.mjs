// Swim and graphics panel check in the running game (dev server on BASE), advanced water. Finds deep water off
// Copacabana, spawns there, dives with C, comes back up on buoyancy, and opens the Graphics panel. Screenshots to OUT.
// Usage: node scripts/check-swim.mjs [base] [out dir, default artifacts/swim] [--headed]
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173", out = plain[1] ?? "artifacts/swim";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const fail = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on("pageerror", e => fail.push(String(e)));
  const ready = () => page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.goto(`${base}/?water=advanced&time=11&weather=clear&at=copa`); await ready(); await page.click("#play"); await page.waitForFunction(() => document.querySelector("canvas").dataset.x);
  // Walk seaward from the Copacabana stop until the sea floor is 4 m down.
  const spot = await page.evaluate(async () => {
    const { region } = await import("/src/world/regional.ts"), c = document.querySelector("canvas").dataset;
    const x0 = +c.x, z0 = +c.z;
    for (let r = 10; r < 900; r += 5) for (let a = 0; a < 6.28; a += .2) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
      if (region.terrainHeight(x, z) < -4 && region.terrainHeight(x, z) > -6) return [x, z, a];
    }
  });
  if (!spot) throw Error("No deep water near Copacabana");
  // The player spawns 2.6 m from pos along yaw; face back towards the beach.
  await page.goto(`${base}/?water=advanced&time=11&weather=clear&profile=1&pos=${spot[0]},${spot[1]},${spot[2] + Math.PI}`); await ready();
  await page.click("#play"); await page.waitForTimeout(6000);
  const water = async () => JSON.parse(await page.locator("#view").getAttribute("data-water"));
  const surface = await water();
  await page.screenshot({ path: `${out}/1-surface.png` });
  await page.keyboard.press("KeyC"); await page.waitForTimeout(4000);
  const dived = await water();
  await page.screenshot({ path: `${out}/2-dived.png` });
  await page.keyboard.press("KeyC"); await page.waitForTimeout(6000);
  const back = await water();
  console.log("underwater: surface", surface.underwater, "dived", dived.underwater, "back up", back.underwater);
  if (surface.underwater || !dived.underwater || back.underwater) fail.push("dive and surface did not happen");
  await page.keyboard.press("KeyG"); await page.waitForTimeout(1500);
  if (await page.locator("#graphics").isHidden()) fail.push("graphics panel did not open");
  await page.locator('#graphics [data-k="people"]').fill("64");
  await page.locator('#graphics [data-k="pixelRatio"]').fill("2");
  await page.waitForTimeout(2500);
  console.log("panel:", await page.locator("#graphics p:last-child").textContent());
  await page.screenshot({ path: `${out}/3-graphics.png` });
  await page.evaluate(() => localStorage.removeItem("rio-graphics"));
} finally { await browser.close(); }
if (fail.length) { console.error(fail.join("\n")); process.exit(1); }
console.log("ok");
