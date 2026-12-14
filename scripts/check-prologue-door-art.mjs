// make check-prologue-door-art PORT=4522 with the dev server running.
import {applyInPlace} from "./qa-in-place.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [base, out] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: [
  "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio",
] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const play = async () => {
    await page.locator("#view[data-ready=true]").waitFor();
    await page.locator("#play").click();
  };
  const still = name => page.screenshot({ path: join(out, name + ".png") });
  await page.goto(base);
  await play();
  await page.keyboard.press("Slash");
  await page.keyboard.press("x");
  const field = page.getByRole("dialog", { name: "QA console" }).getByLabel("Test code");
  await field.fill("intro6");
  await applyInPlace(page,()=>field.press("Enter"));
  await page.evaluate(() => {
    window.playedInserts = {};
    document.addEventListener("ended", event => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement) || !video.closest(".story-film")) return;
      window.playedInserts[new URL(video.currentSrc).pathname.split("/").pop()] = {
        seconds: video.duration,
        from: video.played.start(0),
        through: video.played.end(video.played.length - 1),
        audible: !video.muted && video.webkitAudioDecodedByteCount > 0,
      };
    }, true);
  });
  const frameAt = (clip, seconds) => page.waitForFunction(([clip, seconds]) => {
    const video = document.querySelector(".story-film video");
    return video?.currentSrc.endsWith("/" + clip) &&
      video.currentTime >= (seconds < 0 ? video.duration + seconds : seconds);
  }, [clip, seconds]);
  await page.locator(".story-objective").filter({ hasText: "Answer the door" }).waitFor();
  // Approach the threshold using Dani's actual mark outside it and Léo's foot camera.
  await page.evaluate(() => {
    const dani = [...window.__castPeople].find(p => p.kind === "story" && p.id === "dani");
    const inside = dani.root.position.clone();
    inside.z -= 2.4;
    dani.root.parent.localToWorld(inside);
    const door = dani.root.getWorldPosition(dani.root.position.clone());
    const controller = window.__controller, car = controller.state;
    controller.reset({ x: inside.x, z: inside.z, yaw: Math.atan2(door.x - inside.x, inside.z - door.z) },
      { x: car.carX, z: car.carZ, yaw: car.carHeading });
  });
  await page.locator(".story-hint").filter({ hasText: "Open the door" }).waitFor();
  await still("player-door");
  await page.keyboard.press("f");
  await frameAt("p02.mp4", 5);
  await still("door-burst");
  await page.locator(".story-caption").filter({ hasText: "I swear on my mother" }).waitFor();
  assert.equal(await page.locator("body").getAttribute("data-story-scene"), "0.07");
  await still("luana-camera");
  await frameAt("p04.mp4", 1);
  await still("door-film");
  await frameAt("p04.mp4", -0.75);
  await still("door-emptied");
  await page.locator(".story-caption").filter({ hasText: "Not a minute later" }).waitFor();
  const inserts = await page.evaluate(() => window.playedInserts);
  for (const id of ["p02.mp4", "p04.mp4"]) {
    const take = inserts[id];
    assert.ok(take && take.seconds >= 8 && take.from < 0.1 && take.through >= take.seconds - 0.1,
      id + " reached its natural end: " + JSON.stringify(take));
  }
  assert.ok(inserts["p04.mp4"].audible, "the drag-off soundtrack decoded with audio enabled");
  const response = await page.request.get(new URL("art/story/manifest.json", base).href);
  assert.ok(response.ok());
  const card = (await response.json()).pieces.find(p => p.id === "prologue-door");
  assert.equal(card.stage, "prologue");
  await page.goto(new URL(card.src, base).href);
  const image = page.locator("img");
  await image.evaluate(img => img.decode());
  assert.deepEqual(await image.evaluate(img => [img.naturalWidth, img.naturalHeight]), [1920, 1080]);
  await image.screenshot({ path: join(out, "door-card.png") });
  assert.deepEqual(errors, []);
  console.log("PASS · Play → intro6 → door → p02 → Luana dialogue → p04 → deadline. Both inserts ended naturally.", inserts);
} finally {
  await browser.close();
}
