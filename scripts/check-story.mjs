// Plays the compiled screenplay in the running game, one scene after another, and fails on any page error.
// Usage: node scripts/check-story.mjs [first scene] [last scene]   (game dev server, default http://127.0.0.1:5173, or a base URL argument; RIO_CAPTURES=<dir> saves a
// frame of every scene). Each scene plays for a few seconds, then N skips to the next; a ride is watched long enough
// to see the car move and the camera cut. &outcome=lose is checked on the race scenes by a second short run.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.argv.slice(2).find(a => /^https?:/.test(a)) ?? "http://127.0.0.1:5173";
const [from = "1.01", to = "1.14"] = process.argv.slice(2).filter(a => !/^https?:/.test(a));
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });

async function play(start, outcome) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.routeWebSocket(/^ws:\/\/(?:localhost|127\.0\.0\.1):/, () => {});
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => { if (message.type() === "error" && !/favicon|404/.test(message.text())) errors.push(message.text()); });
  await page.goto(`${base}/?story=${start}${outcome ? `&outcome=${outcome}` : ""}`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  return { page, errors };
}

const state = page => page.evaluate(() => {
  const story = globalThis.__story, camera = globalThis.__camera, caption = document.querySelector(".story-ui");
  return {
    scene: document.body.dataset.storyScene, row: Number(document.body.dataset.storyRow ?? -1), flags: story ? { ...story.flags } : {},
    camera: camera ? [camera.position.x, camera.position.y, camera.position.z].map(v => +v.toFixed(1)) : [],
    hud: !document.getElementById("hud").hidden, text: caption?.innerText.replace(/\s+/g, " ").trim().slice(0, 90) ?? "",
  };
});

const { page, errors } = await play(from);
const seen = [];
try {
  for (;;) {
    // The next scene has opened once its first row is under way.
    await page.waitForFunction(() => Number(document.body.dataset.storyRow ?? -1) >= 0 || !document.body.dataset.storyScene, null, { timeout: 120000 });
    const opened = await state(page);
    if (!opened.scene) break;
    assert.ok(!seen.includes(opened.scene), `scene ${opened.scene} played twice`);
    seen.push(opened.scene);
    await page.waitForTimeout(4000);
    const a = await state(page);
    if (capture) await page.screenshot({ path: `${capture}/story-${a.scene}.png` });
    if (a.scene === "0.04") {
      await page.waitForFunction(() => document.querySelector(".story-caption")?.textContent.includes("year of my salary"));
      if (capture) await page.screenshot({ path: `${capture}/story-salary.png` });
      const wardrobe = await page.evaluate(() => {
        const luana = [...globalThis.__castPeople].find(p => p.kind === "story" && p.id === "luana");
        const neck = luana?.actor?.bone("neck");
        const point = neck?.getWorldPosition(neck.position.clone()).project(globalThis.__camera);
        return [luana?.actor?.id, !!luana?.actor?.vrm?.expressionManager?.getExpression("aa"),
          !!point && Math.abs(point.x) < .65 && Math.abs(point.y) < .8 && point.z > 0 && point.z < 1];
      });
      assert.deepEqual(wardrobe, ["luana-towel", true, true], "the salary line frames Luana’s towel rig and necklace");
    }
    if (a.scene === "0.07") {
      // Scene-skip alone passed when the drag-off had lost its entire soundtrack.
      // Advance each line once, then let the actual film run through to the warning.
      const act = JSON.parse(await readFile(new URL("../src/story/acts/act-0.json", import.meta.url), "utf8"));
      const filmRow = act.scenes.find(scene => scene.id === a.scene).rows.findIndex(row => row.family === "film" && row.arg === "p04");
      assert.ok(filmRow >= 0, "the abduction film is in the scene");
      for (let i = a.row; i < filmRow; i++) {
        await page.waitForFunction(r => Number(document.body.dataset.storyRow) >= r, i);
        await page.keyboard.press("Space");
        // A press between lines may have missed the skip handler. Natural playback
        // still moves the scene on in that case.
      }
      await page.waitForFunction(() => document.querySelector(".story-film video")?.currentTime > .5);
      const audible = await page.locator(".story-film video").evaluate(v => !v.muted && v.webkitAudioDecodedByteCount > 0);
      assert.ok(audible, "p04 has a decoded, enabled audio track");
      await page.waitForFunction(() => document.querySelector(".story-caption")?.textContent.includes("Not a minute later"));
      assert.equal(await page.locator(".story-film video").count(), 0, "the warning follows the struggle");
      assert.equal(await page.locator(".story-caption .who small").count(), 0, "Tomé speaks on camera");
      await page.waitForFunction(() => {
        const cast = [...__castPeople].filter(p => p.kind === "story" && p.root.visible);
        const tome = cast.find(p => p.id === "tome");
        const head = tome?.actor?.bone("head");
        const point = head?.getWorldPosition(head.position.clone()).project(__camera);
        return tome?.actor?.root.visible && point && Math.abs(point.x)<.6 && Math.abs(point.y)<.8 && point.z>0 && point.z<1 &&
          !cast.some(p => p.id === "luana" || p.id.startsWith("coruja-"));
      }, null, { timeout: 5000 });
      if (capture) await page.screenshot({ path: `${capture}/story-0.07-deadline.png` });
    }
    // A ride: the camera has to move with the car and cut between mounts.
    if (["1.01", "1.07", "1.09", "1.13"].includes(a.scene)) {
      await page.waitForTimeout(6000);
      const b = await state(page);
      const moved = Math.hypot(b.camera[0] - a.camera[0], b.camera[2] - a.camera[2]);
      console.log(`  ride ${a.scene}: camera moved ${moved.toFixed(1)} m in 6 s`);
      assert.ok(moved > 5, `ride ${a.scene} camera moved only ${moved.toFixed(1)} m`);
      if (capture) await page.screenshot({ path: `${capture}/story-${a.scene}-b.png` });
    }
    console.log(`${a.scene}  row ${a.row}  hud ${a.hud ? "on " : "off"}  camera ${a.camera.join(",")}  ${a.text}`);
    assert.deepEqual(errors, [], `page errors in ${a.scene}`);
    if (a.scene === to) break;
    await page.keyboard.press("KeyN");
    await page.waitForFunction(scene => document.body.dataset.storyScene !== scene, a.scene, { timeout: 60000 });
  }
  const expected = [];
  for (let n = Number(from.split(".")[1]); n <= Number(to.split(".")[1]); n++) expected.push(`${from.split(".")[0]}.${String(n).padStart(2, "0")}`);
  assert.deepEqual(seen, expected, "every scene played once, in order");

  // The losing race takes the lose lines at Leme.
  if (from <= "1.11" && to >= "1.12") {
    const lost = await play("1.11", "lose");
    await lost.page.waitForFunction(() => document.body.dataset.storyScene === "1.12" && Number(document.body.dataset.storyRow) >= 0, null, { timeout: 180000 });
    await lost.page.waitForTimeout(3000);
    const l = await state(lost.page);
    console.log(`lose run: 1.12 flags ${JSON.stringify(l.flags)}  ${l.text}`);
    assert.equal(l.flags.outcome, "lose");
    assert.deepEqual(lost.errors, [], "page errors in the lose run");
  }
  console.log(`ok · ${seen.length} scenes`);
} finally {
  await browser.close();
}
