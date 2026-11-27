// Records the Driving / Racing gym frame by frame on the real GPU and encodes 60 fps MP4 clips for posts.
// Usage: node scripts/capture-driving-clips.mjs [url] [clip ...]    Output: artifacts/clips/driving-<clip>.mp4
import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { chromium } from "@playwright/test";

const url = process.argv[2] || "http://127.0.0.1:5173/gyms/driving/";
const only = process.argv.slice(3);
const out = "artifacts/clips";

// Each clip opens the gym with a query, then `frame(i)` runs before that frame is drawn. Returning false ends the clip.
const clips = {
  // The grid, the countdown and the run to the first corner, with the passenger taking a shot on the way.
  race: {
    query: "?auto=1",
    setup: `g.start("circuit");`,
    frame: `if (i === 330 || i === 520) g.sim.gunners[3].trigger(); return i < 840;`,
  },
  // Off the road and along the promenade at 100 km/h: through the kiosk's tables, umbrellas and chairs, then back
  // onto the road and stop. Steering holds a line 10.4 m left of the centre line, between the palms and the lamps.
  chaos: {
    query: "",
    poster: "8.4",
    setup: `g.roam();`,
    frame: `
      const p = g.player, s = -p.pos.z, target = s < 40 ? 4.5 : s < 238 ? -10.4 : -2;
      const steer = Math.max(-0.5, Math.min(0.5, 0.07 * (target - p.pos.x) - 1.5 * p.yaw));
      g.script({ throttle: s < 238 && p.speed < 28 ? 1 : 0, steer, brake: s >= 238 ? 1 : 0 });
      // End shortly after the car stops, wherever that is.
      window.__still = p.speed < 1.5 && i > 120 ? (window.__still ?? 0) + 1 : 0;
      return i < 900 && window.__still < 40;`,
  },
};

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  for (const [name, clip] of Object.entries(clips)) {
    if (only.length && !only.includes(name)) continue;
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    page.on("pageerror", error => console.error("page error", error));
    await page.goto(url + clip.query);
    await page.waitForFunction(() => document.querySelector("#play") && !document.querySelector("#play").disabled, null, { timeout: 90000 });
    await page.locator("#play").click();
    await page.keyboard.press("p");
    await page.waitForTimeout(1500);
    await page.evaluate(`(() => { const g = window.__gym; g.manual(); ${clip.setup} })()`);
    const frames = `${out}/driving-${name}-frames`;
    await rm(frames, { recursive: true, force: true });
    await mkdir(frames);
    const step = new Function("i", `const g = window.__gym; ${clip.frame}`).toString();
    let i = 0;
    for (; i < 3600; i++) {
      const more = await page.evaluate(`(() => { const go = (${step})(${i}); window.__gym.advance(1 / 60); return go; })()`);
      await page.screenshot({ path: `${frames}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 94 });
      if (!more) break;
    }
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-start_number", "2", "-i", `${frames}/%05d.jpg`, "-c:v", "libx264", "-preset", "slow", "-crf", "24",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}/driving-${name}.mp4`]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", clip.poster ?? "6", "-i", `${out}/driving-${name}.mp4`, "-frames:v", "1", "-q:v", "3", `${out}/driving-${name}.jpg`]);
    await rm(frames, { recursive: true, force: true });
    console.log(`${name}: ${i + 1} frames, ${((i + 1) / 60).toFixed(1)} s`);
    await page.context().close();
  }
} finally {
  await browser.close();
}
