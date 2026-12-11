import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const captures = resolve(process.env.RIO_CAPTURES ?? "artifacts/club-scene");
const act = JSON.parse(await readFile(new URL("../src/story/acts/act-5.json", import.meta.url), "utf8"));
const rows = act.scenes.find(scene => scene.id === "5.02").rows;
await mkdir(captures, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: [
  "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio",
] });
const errors = [], frames = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => {
    if (message.type() === "error" && /Story scene .* stopped/.test(message.text())) errors.push(message.text());
  });
  const url = new URL(base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("story", "5.01");
  await page.goto(url.href);
  await page.waitForSelector("canvas[data-ready=true]", { timeout: 240000, state: "attached" });
  await page.click("#play");
  const capture = async name => {
    const path = join(captures, `${String(frames.length + 1).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path });
    frames.push(path);
    assert.deepEqual(errors, []);
  };
  for (let shot = 1; shot <= 8; shot++) {
    await page.waitForFunction(shot => {
      const { storyScene, plumaShot, plumaTime, plumaMidpoint } = document.body.dataset;
      return storyScene === "5.01" && Number(plumaShot) === shot && Number(plumaTime) >= Number(plumaMidpoint);
    }, shot, { timeout: shot === 1 ? 180000 : 20000 });
    await capture(`walkin-${shot}`);
  }
  for (const [index, line] of rows.entries()) {
    if (line.kind !== "line") continue;
    await page.waitForFunction(({ index, text }) => {
      const { storyScene, storyRow } = document.body.dataset;
      return storyScene === "5.02" && Number(storyRow) === index &&
        document.querySelector(".story-caption")?.textContent.includes(text);
    }, { index, text: line.text }, { timeout: 45000 });
    await page.waitForTimeout(350);
    await capture(line.id);
  }
  await page.waitForFunction(() => !document.body.dataset.storyScene && !document.getElementById("hud").hidden);
  assert.equal(await page.evaluate(() => [...globalThis.__castPeople].filter(person => person.kind === "story").length), 0);
  assert.deepEqual(errors, []);
  assert.equal(frames.length, 27);
} finally {
  await browser.close();
}

const manifest = frames.map(path => `file 'file:${path.replaceAll("'", "'\\''")}'`).join("\n") + "\n";
execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-protocol_whitelist", "file,pipe",
  "-i", "pipe:0", "-vf", "scale=320:180,tile=5x6:padding=4:margin=4", "-frames:v", "1", join(captures, "contact-sheet.png")],
{ input: manifest, stdio: ["pipe", "inherit", "inherit"] });
console.log(`${frames.length} frames and contact sheet in ${captures}`);
