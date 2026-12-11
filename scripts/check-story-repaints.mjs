// Capture the playable references for the five revised gallery paintings.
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
  // Saving a WebP in public/ triggers Vite's full-page reload during an art review.
  await page.routeWebSocket(url => url.host === new URL(base).host && url.searchParams.has("token"), () => {});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const play = async () => {
    await page.locator("#view[data-ready=true]").waitFor();
    await page.locator("#play").click();
  };
  const still = async id => {
    await page.screenshot({ path: join(out, id + ".jpg"), quality: 92 });
    console.log(id);
  };
  async function checkpoint(code, reload = false) {
    await page.keyboard.press("Slash");
    await page.keyboard.press("x");
    const field = page.getByRole("dialog", { name: "QA console" }).getByLabel("Test code");
    await field.fill(code);
    if (reload) {
      await Promise.all([page.waitForEvent("domcontentloaded"), field.press("Enter")]);
      await play();
    } else {
      await field.press("Enter");
    }
  }
  async function interact(fragment, dz = 1) {
    await page.waitForFunction(text => window.__campaign?.objective()?.label.includes(text), fragment);
    const label = await page.evaluate(offset => {
      const c = window.__campaign, objective = c.objective();
      c.ctx.travel({ ...objective.at, z: objective.at.z + offset }, 0);
      return objective.label;
    }, dz);
    await page.waitForFunction(() => window.__campaign.prompt());
    await page.keyboard.press("f");
    const menu = page.locator(".campaign-phone[open]");
    if (await menu.isVisible()) await menu.getByRole("button", { name: label, exact: true }).click();
    console.log(label);
  }
  async function filmStill(scene, id, caption = "") {
    // Pause on the rendered frame. A separate Playwright click can arrive after the cut.
    await page.waitForFunction(({ scene, caption }) => {
      const film = document.querySelector(".ending-film[open]");
      if (film?.dataset.scene !== scene || film.dataset.state !== "playing") return false;
      if (Number(getComputedStyle(film.querySelector(".ef-fade")).opacity) > 0.2) return false;
      if (!film.querySelector(".ef-caption").textContent.includes(caption)) return false;
      film.querySelector('button[data-control="play"]').click();
      return film.dataset.state === "paused";
    }, { scene, caption });
    await still(id);
    assert.equal(await page.locator(".ending-film[open]").getAttribute("data-scene"), scene);
  }

  await page.goto(new URL("?ending=deadline", base).href);
  await play();
  await filmStill("deadline-arrival", "ending-deadline-kiosk-arrival");
  await page.getByRole("button", { name: "Resume" }).click();
  await filmStill("deadline-arrival", "ending-deadline-kiosk-crew", "Time’s up, Léo.");

  await page.goto(base);
  await play();
  await checkpoint("ride1", true);
  await page.waitForFunction(() => window.__controller?.state.canEnter);
  await still("dawn-motorcycle-player");
  await page.keyboard.press("e");
  await page.getByRole("button", { name: /^Nando, you drive/ }).click();
  await page.waitForFunction(() => window.__controller.state.mode === "drive");
  await still("dawn-motorcycle-ride");
  await page.waitForFunction(() => window.__controller.state.mode === "foot");
  await page.evaluate(() => {
    const c = window.__campaign, at = c.objective().at;
    c.ctx.travel({ ...at, z: at.z + 2.2 }, 0);
  });
  await page.locator("#view").click({ position: { x: 530, y: 320 } });
  await page.waitForFunction(() => document.pointerLockElement === document.querySelector("#view"));
  await page.evaluate(() => document.dispatchEvent(new MouseEvent("mousemove", { movementY: 300 })));
  await page.waitForTimeout(350);
  await still("dawn-visor-player");
  await page.evaluate(() => document.exitPointerLock());

  await checkpoint("pay3");
  await page.getByRole("button",{name:"Pay Tomé the R$ 100,000",exact:true}).click();
  await interact("Ring the bell");
  await interact("Inspect the framed photo", 0.5);
  await page.locator("#subtitles").filter({ hasText: "LÉO · August." }).waitFor();
  await page.waitForTimeout(550);
  await still("compound-photo-pickup");
  await page.waitForFunction(() => !document.querySelector("#hud[data-cinematic]"));
  await interact("Pay Tomé");
  await filmStill("ransom-pay", "ending-ransom-run-handover");

  await page.goto(new URL("?story=0.07", base).href);
  await play();
  await page.locator(".story-caption").filter({ hasText: /./ }).waitFor();
  const cast = await page.evaluate(() =>
    [...window.__castPeople].filter(p => p.kind === "story").map(p => p.id));
  assert.ok(cast.includes("dani") && cast.includes("luana"), "Both women are staged in 0.07");
  await still("prologue-door-cast");
  await page.locator(".story-caption").filter({ hasText: "I swear on my mother" }).waitFor();
  await still("prologue-luana");
  assert.deepEqual(errors, []);
  console.log("PASS dawn ride and bend, AGOSTO pickup, ransom and deadline cameras, prologue cast.");
} finally {
  await browser.close();
}
