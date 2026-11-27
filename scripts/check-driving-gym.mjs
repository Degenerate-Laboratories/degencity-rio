// Browser check and evidence capture for the Driving / Racing gym.
// Usage: node scripts/check-driving-gym.mjs [url]   (RIO_CAPTURES=<dir> saves screenshots and results.json)
// Runs on WebGPU only, the renderer the main game uses.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5173/gyms/driving/";
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture, { recursive: true });
// The gym is judged on the machine's real GPU, so frame times mean something.
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const results = { url: base };
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [], outside = new Set();
  page.on("pageerror", error => errors.push(String(error)));
  page.on("response", response => { if (response.status() >= 400 && !response.url().endsWith("favicon.ico")) errors.push(`${response.status()} ${response.url()}`); });
  page.on("request", request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(base).origin) outside.add(request.url()); });
  const shot = async name => { if (capture) await page.screenshot({ path: `${capture}/driving-${name}.png` }); };
  const open = async query => {
    await page.goto(base + query);
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled, null, { timeout: 90000 });
  };
  const gym = body => page.evaluate(new Function(`const g = window.__gym; return (${body});`));
  const frameTimes = () => gym("(() => { const f = [...g.frames].sort((a, b) => a - b); return { median: f[Math.floor(f.length / 2)], p95: f[Math.floor(f.length * 0.95)] }; })()");

  // Normal entry: one notice, one Play, then the street in free roam.
  await open("");
  assert.equal(await page.locator("#entry").isVisible(), true);
  await shot("entry");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  assert.equal(await page.locator("#entry").count(), 0);
  results.renderer = await page.locator("#renderer").textContent();
  assert.equal(results.renderer, "WebGPU");

  // Keys drive the car, and R puts it back on the road, stopped.
  await page.keyboard.down("w"); await page.waitForTimeout(2600); await page.keyboard.up("w");
  results.launch = await gym("Math.round(g.player.kmh)");
  assert.ok(results.launch > 50, `launch reached ${results.launch} km/h`);
  await shot("launch");
  await page.keyboard.press("r"); await page.waitForTimeout(500);
  assert.ok(await gym("g.player.speed < 1 && g.player.grounded === 4"), "reset stops the car on its wheels");

  // One key and the passenger does the rest: picks a parked rival, leans out and fires.
  await page.keyboard.press("x"); await page.waitForTimeout(2600);
  results.passenger = await gym("({ ammo: g.sim.gunners[3].ammo, flats: g.sim.cars.map(c => c.flats) })");
  assert.ok(results.passenger.ammo < 12, "the passenger fired");
  await shot("passenger");

  // A race from the countdown to the results, with the rival driver holding the player's wheel.
  await open("?auto=1&race=sprint");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() => window.__gym.race()?.state === "running", null, { timeout: 15000 });
  await page.waitForTimeout(9000);
  await shot("race");
  await page.waitForFunction(() => document.querySelector("#results").open, null, { timeout: 120000 });
  await page.waitForTimeout(400);
  await shot("results");
  results.race = await gym("({ title: document.querySelector('#results-title').textContent, clock: g.race().clock, gates: g.race().entrants[3].passed, tally: g.tally, bodies: g.sim.world.bodies.len() })");
  assert.ok(results.race.gates === 8 && /place/.test(results.race.title), `sprint result ${JSON.stringify(results.race)}`);
  results.frame = await frameTimes();
  assert.ok(results.frame.median < 20 && results.frame.p95 < 34, `frame times ${JSON.stringify(results.frame)}`);

  // Restart from the results.
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__gym.race()?.state === "countdown", null, { timeout: 5000 });
  assert.ok(await gym("g.sim.street.props.every(p => !p.broken) && g.player.flats === 0"), "restart restores the street and the car");

  assert.deepEqual(errors, [], "page errors");
  assert.deepEqual([...outside], [], "requests outside the gym's origin");
  if (capture) await writeFile(`${capture}/driving-results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
