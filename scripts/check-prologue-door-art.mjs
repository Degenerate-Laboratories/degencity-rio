// make check-prologue-door-art PORT=4522 with the dev server running.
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
  await Promise.all([page.waitForEvent("domcontentloaded"), field.press("Enter")]);
  await play();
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
  await page.locator(".story-caption").filter({ hasText: "I swear on my mother" }).waitFor();
  assert.equal(await page.locator("body").getAttribute("data-story-scene"), "0.07");
  await still("luana-camera");
  // Catch the actual handoff to p04 while the two escorts still flank Luana.
  await page.waitForFunction(() => {
    const film = document.querySelector(".story-film video");
    if (!film?.currentSrc.endsWith("/p04.mp4") || film.currentTime < 1) return false;
    film.pause();
    return true;
  });
  await still("door-film");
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
  console.log("PASS · Play → intro6 → front door → Luana dialogue → p04. Captured three game views and the manifest's 1920×1080 door card.");
} finally {
  await browser.close();
}
