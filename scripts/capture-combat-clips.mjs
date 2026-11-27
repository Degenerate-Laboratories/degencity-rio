// Records the Combat / Movement gym frame by frame on the real GPU and encodes 60 fps MP4 clips for posts.
// Usage: node scripts/capture-combat-clips.mjs [url] [clip ...]    Output: artifacts/clips/<clip>.mp4
import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { chromium } from "@playwright/test";

const url = process.argv[2] || "http://127.0.0.1:5173/gyms/combat/";
const only = process.argv.slice(3);
const out = "artifacts/clips";

// Each clip sets up the court, then `frame(i)` applies that frame's input. Returning false ends the clip.
const clips = {
  // The scripted route: sprint to cover, crouch, take the opponent, then the stair, ramp and doorway.
  route: {
    setup: `g.sim.mode = "active"; g.runRoute();`,
    frame: `return g.running() || i < 30 ? true : (window.__tail = (window.__tail ?? 0) + 1) < 40;`,
  },
  // Three rounds into the opponent at the low wall, the fall in slow motion from a camera behind cover.
  death: {
    setup: `g.sim.mode = "passive"; g.reset(); g.sim.opp.t = 99; g.toggles.hud(); g.place(4.6, 1.5, 0, 0); g.aim(true); g.watch([2.0, 1.9, -6.8, 4.6, 0.9, -4.5]);`,
    frame: `
      const aim = () => { const p = g.sim.player.pos, o = g.sim.opp.pos, dx = o.x - p.x, dz = o.z - p.z;
        g.rig.yaw = Math.atan2(-dx, -dz) - g.sim.player.recoil.yaw; g.rig.pitch = Math.atan2(o.y + 1.42 - (p.y + g.sim.eyeHeight), Math.hypot(dx, dz)) - g.sim.player.recoil.pitch; };
      if (!g.sim.opp.dead) { aim(); if (i === 30 || i === 62 || i === 94) g.press("fire"); }
      if (i === 93) g.speed(0.3);
      if (g.sim.opp.settled) window.__tail = (window.__tail ?? 0) + 1;
      return (window.__tail ?? 0) < 45;`,
  },
  // Over the shoulder: strafe out from cover, two rounds, back in, reload.
  shoulder: {
    setup: `g.sim.mode = "passive"; g.reset(); g.sim.opp.t = 99; g.toggles.view(); g.place(0.2, 2.2, -0.15, -0.04);`,
    frame: `
      g.hold("KeyD", i > 20 && i < 75); g.hold("ControlLeft", i < 20 || i > 230);
      g.aim(i > 80 && i < 215);
      if (i > 80 && i < 215) { const p = g.sim.player.pos, o = g.sim.opp.pos, dx = o.x - p.x, dz = o.z - p.z;
        const yaw = Math.atan2(-dx, -dz) - g.sim.player.recoil.yaw; g.rig.yaw += (yaw - g.rig.yaw) * 0.18;
        g.rig.pitch += (Math.atan2(o.y + 1.45 - (p.y + g.sim.eyeHeight), Math.hypot(dx, dz)) - g.sim.player.recoil.pitch - g.rig.pitch) * 0.18; }
      if (i === 130 || i === 175) g.press("fire");
      g.hold("KeyA", i > 215 && i < 268);
      if (i === 275) g.press("reload");
      return i < 400;`,
  },
};

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  for (const [name, clip] of Object.entries(clips)) {
    if (only.length && !only.includes(name)) continue;
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    page.on("pageerror", error => console.error("page error", error));
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector("#view")?.dataset.ready === "true", null, { timeout: 90000 });
    await page.evaluate(() => {
      document.querySelector("#entry").hidden = true;
      const g = window.__gym;
      g.equip("sidearm"); g.sim.mode = "active"; g.reset(1); g.toggles.panel();
    });
    await page.waitForTimeout(1500);
    await page.evaluate(`(() => { const g = window.__gym; g.manual(); ${clip.setup} })()`);
    const frames = `${out}/${name}-frames`;
    await rm(frames, { recursive: true, force: true });
    await mkdir(frames);
    const step = new Function("i", `const g = window.__gym; ${clip.frame}`).toString();
    let i = 0;
    for (; i < 3600; i++) {
      const more = await page.evaluate(`(async () => { const go = (${step})(${i}); await window.__gym.tick(); return go; })()`);
      await page.screenshot({ path: `${frames}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 94 });
      if (!more) break;
    }
    // The first two screenshots can still show the frame drawn before capture mode took over.
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-start_number", "2", "-i", `${frames}/%05d.jpg`, "-c:v", "libx264", "-preset", "slow", "-crf", "24",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}/${name}.mp4`]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "0.6", "-i", `${out}/${name}.mp4`, "-frames:v", "1", "-q:v", "3", `${out}/${name}.jpg`]);
    await rm(frames, { recursive: true, force: true });
    console.log(`${name}: ${i + 1} frames, ${((i + 1) / 60).toFixed(1)} s`);
    await page.context().close();
  }
} finally {
  await browser.close();
}
