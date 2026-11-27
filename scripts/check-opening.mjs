// Headless playtest of the Act I opening: the takeover forecourt in 1.01 and the staged race in 1.04.
// Rerun after each fix: node scripts/check-opening.mjs [target]     (default http://127.0.0.1:5173)
import { chromium } from "@playwright/test";

const target = process.env.TARGET ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const report = {};

async function run(name, query, settleMs, body) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${target}/?story=${query}`);
  await page.locator("#play").click();
  await page.waitForSelector("#hud:not([hidden])", { timeout: 90000 });
  await page.waitForTimeout(settleMs);
  report[name] = await page.evaluate(body);
  report[name].errors = [...new Set(errors)].slice(0, 6);
  await page.close();
}

// 1.01: the forecourt crowd — how many, where their feet are against the floor, where they face.
await run("1.01", "1.01", 6500, `(() => {
  const out = {}, venues = globalThis.__raceVenues, ground = globalThis.__groundHeight;
  out.scene = globalThis.__story?.scene;
  out.player = globalThis.__controller ? (() => { const s = globalThis.__controller.state; return { x: +s.x.toFixed(1), z: +s.z.toFixed(1), mode: s.mode }; })() : undefined;
  out.crowd = venues?.stats?.() ?? undefined;
  if (out.crowd?.people) {
    const ys = out.crowd.people.map(p => p.y);
    out.crowd.feetMin = +Math.min(...ys).toFixed(2); out.crowd.feetMax = +Math.max(...ys).toFixed(2);
    out.crowd.yaws = [...new Set(out.crowd.people.map(p => p.yaw.toFixed(1)))].length;
    out.crowd.offFloor = out.crowd.people.filter(p => {
      const floor = venues.heightAt(p.x, p.z) ?? ground(p.x, p.z);
      return Math.abs(p.y - floor) > 0.12;
    }).length;
    out.crowd.parked = venues.parkedCount?.() ?? 0;
  }
  return out;
})()`);

// 1.04: the staged race — is the sim carrying it, is the rival visible, is the player progressing.
await run("1.04a", "1.04", 12000, `(() => {
  const out = {}, car = globalThis.__raceCar, story = globalThis.__story;
  out.scene = story?.scene;
  if (car?.sim) {
    const sim = car.sim;
    out.raceState = sim.race?.state ?? undefined;
    out.cars = sim.cars.length;
    out.rivals = sim.rivals.length;
    out.rivalPos = sim.cars[1] ? { x: +sim.cars[1].pos.x.toFixed(0), y: +sim.cars[1].pos.y.toFixed(1), z: +sim.cars[1].pos.z.toFixed(0) } : undefined;
    out.playerPos = sim.cars[0] ? { x: +sim.cars[0].pos.x.toFixed(0), z: +sim.cars[0].pos.z.toFixed(0), speed: +sim.cars[0].speed.toFixed(1) } : undefined;
    out.dirty = sim.dirty;
  } else out.cityCar = false;
  out.raceHandle = !!globalThis.__raceCar && !!globalThis.__story;
  return out;
})()`);

// Smoke-walk the scenes the rewrite moved: each opens, plays a few seconds, reports where it stopped.
for (const id of ["1.05", "1.06", "1.10", "1.13", "1.15"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(`${target}/?story=${id}`);
  await page.locator("#play").click();
  await page.waitForSelector("#hud:not([hidden])", { timeout: 90000 }).catch(() => errors.push("hud never opened"));
  await page.waitForTimeout(7000);
  report[id] = await page.evaluate(`({ scene: globalThis.__story?.scene, row: document.body.dataset.storyRow })`);
  report[id].errors = [...new Set(errors)].slice(0, 4);
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 2));
