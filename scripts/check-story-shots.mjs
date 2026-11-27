// Browser check of the story camera rig, on the real hatchback parked on Avenida Atlântica in the running game.
// Usage: node scripts/check-story-shots.mjs [base url]   (RIO_CAPTURES=<dir> saves one screenshot per car mount)
// Needs `make dev` serving the game on 5174. WebGPU only, the renderer the game uses.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5174/";
const capture = process.env.RIO_CAPTURES;
if (capture) await mkdir(capture, { recursive: true });
const mounts = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8"], interior = ["C2", "C3", "C4", "C5"];

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  // The hatchback, not the race car, heading up the avenue from its centre line.
  await page.goto(`${base}?start=1&car=hatch&pos=-217.15,5993.21,0.96`);
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 180000 });
  await page.waitForFunction(() => window.__traffic.group.parent.getObjectByName("Hatchback"), null, { timeout: 60000 });

  const r = await page.evaluate(async ({ mounts }) => {
    const { createCameraRig, carMounts } = await import("/src/story/shots.ts");
    const hatch = window.__traffic.group.parent.getObjectByName("Hatchback"), art = hatch.parent.parent;
    const list = v => [v.x, v.y, v.z];

    // The cabin in the model's own frame: everything trimmed or glazed.
    let cabin;
    hatch.traverse(node => {
      if (!node.isMesh || !/^(glass|interior)/.test(node.material.name)) return;
      node.geometry.computeBoundingBox();
      cabin = cabin ? cabin.union(node.geometry.boundingBox) : node.geometry.boundingBox.clone();
    });

    // A made-up ride on flat ground, and the car model's frame for it, posed the way the car art poses itself.
    const pose = { x: 120, y: 7.5, z: -340, yaw: 2.2, speed: 0 }, road = pose.y - 0.5, ride = { pose };
    const frame = new art.constructor();
    frame.position.set(pose.x, road, pose.z);
    frame.rotation.y = Math.PI - pose.yaw;
    frame.updateMatrixWorld(true);
    const camera = window.__camera.clone(), was = camera.fov;
    const rig = createCameraRig(camera, () => road);
    const out = { cabin: [list(cabin.min), list(cabin.max)], was, mounts: {} };
    for (const mount of mounts) {
      rig.cut({ kind: "car", mount }, ride);
      const local = frame.worldToLocal(camera.position.clone());
      out.mounts[mount] = { world: list(camera.position), local: list(local), inside: cabin.containsPoint(local), fov: camera.fov };
    }

    // A car mount travels with the car. The kerb camera stays put and turns to it.
    const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    rig.cut({ kind: "car", mount: "C6" }, ride);
    const beside = camera.position.clone();
    rig.cut({ kind: "car", mount: "C8" }, ride);
    const kerb = camera.position.clone();
    pose.x += 9; pose.z += 4;
    rig.update(1 / 60);
    const aim = camera.getWorldDirection(camera.position.clone()), toCar = { x: pose.x - kerb.x, y: road + 0.9 - kerb.y, z: pose.z - kerb.z };
    out.kerbMoved = far(camera.position, kerb);
    out.kerbAim = (aim.x * toCar.x + aim.y * toCar.y + aim.z * toCar.z) / Math.hypot(toCar.x, toCar.y, toCar.z);
    rig.cut({ kind: "car", mount: "C6" }, ride);
    out.followed = far(camera.position, beside);

    // A fixed shot holds, and with a push closes on its target and stops two metres short.
    const look = { x: 40, y: 12, z: 0 };
    rig.cut({ kind: "fixed", x: 10, y: 12, z: 0, look, fov: 35 });
    for (let i = 0; i < 60; i++) rig.update(1 / 60);
    out.held = far(camera.position, look);
    out.fixedFov = camera.fov;
    rig.cut({ kind: "fixed", x: 10, y: 12, z: 0, look, push: 4 });
    for (let i = 0; i < 60; i++) rig.update(1 / 60);
    out.pushedOneSecond = far(camera.position, look);
    for (let i = 0; i < 3600; i++) rig.update(1 / 60);
    out.pushedToRest = far(camera.position, look);
    out.pushFov = camera.fov;

    // A camera asked to stand under the ground is lifted clear of it.
    rig.cut({ kind: "fixed", x: 0, y: road - 5, z: 0, look });
    out.clearance = camera.position.y - road;

    // An orbit keeps its radius and height and turns at its rate, starting on the side the camera was on.
    const centre = { x: 5, y: road, z: 5 };
    camera.position.set(5, 30, -40);
    rig.cut({ kind: "orbit", centre, radius: 12, height: 3, rate: 0.5 });
    const north = list(camera.position);
    for (let i = 0; i < 60; i++) rig.update(1 / 60);
    out.orbit = { north, radius: Math.hypot(camera.position.x - centre.x, camera.position.z - centre.z), height: camera.position.y - centre.y,
      turned: Math.atan2(camera.position.x - centre.x, centre.z - camera.position.z) };

    // Release gives the field of view back and stops writing.
    rig.cut({ kind: "car", mount: "C2" }, ride);
    out.activeFov = camera.fov;
    out.active = rig.active;
    rig.release();
    camera.position.set(1, 2, 3);
    rig.update(1 / 60);
    out.released = { active: rig.active, fov: camera.fov, position: list(camera.position) };

    // The real car, as a ride: where the controller parked it, with the game's ground and camera.
    const s = window.__controller.state, parked = { x: s.carX, y: window.__groundHeight(s.carX, s.carZ) + 0.5, z: s.carZ, yaw: s.carHeading, speed: 0 };
    window.__controller.setActive(false);
    document.querySelector("#hud").hidden = true;
    art.updateMatrixWorld(true);
    window.__shots = { rig: createCameraRig(window.__camera, window.__groundHeight), ride: { pose: parked, group: art }, cabin, art };
    return out;
  }, { mounts });

  for (const mount of mounts) {
    const m = r.mounts[mount];
    assert.ok(m.world.every(Number.isFinite), `${mount} has a finite position: ${m.world}`);
    assert.equal(m.inside, interior.includes(mount), `${mount} at ${m.local.map(v => v.toFixed(2))} is ${interior.includes(mount) ? "inside" : "outside"} the cabin ${JSON.stringify(r.cabin)}`);
    if (interior.includes(mount)) assert.ok(m.fov >= 60 && m.fov <= 70, `${mount} is an interior lens: ${m.fov}`);
    else assert.equal(m.fov, r.was, `${mount} uses the game's field of view`);
  }
  assert.ok(r.mounts.C7.world[1] > r.mounts.C6.world[1] + 2, `C7 at ${r.mounts.C7.world[1]} is higher than C6 at ${r.mounts.C6.world[1]}`);
  assert.ok(Math.abs(r.followed - Math.hypot(9, 4)) < 1e-6, `a car mount moves with the car: ${r.followed}`);
  assert.ok(r.kerbMoved === 0 && r.kerbAim > 0.9999, `the kerb camera stays put and turns to the car: moved ${r.kerbMoved}, aim ${r.kerbAim}`);
  assert.ok(Math.abs(r.held - 30) < 1e-9 && r.fixedFov === 35, `a fixed shot holds its place and lens: ${r.held} m, ${r.fixedFov}`);
  assert.ok(Math.abs(r.pushedOneSecond - 26) < 1e-6, `a push of 4 m/s closes 4 m in a second: ${r.pushedOneSecond}`);
  assert.ok(Math.abs(r.pushedToRest - 2) < 1e-9 && r.pushFov === r.was, `a push ends two metres from its target: ${r.pushedToRest}`);
  assert.ok(Math.abs(r.clearance - 0.3) < 1e-9, `a camera is kept 0.3 m over the ground: ${r.clearance}`);
  assert.ok(Math.abs(r.orbit.north[0] - 5) < 1e-9 && r.orbit.north[2] < 5, `an orbit starts on the camera's side of the centre: ${r.orbit.north}`);
  assert.ok(Math.abs(r.orbit.radius - 12) < 1e-9 && Math.abs(r.orbit.height - 3) < 1e-9 && Math.abs(r.orbit.turned - 0.5) < 1e-6, `orbit ${JSON.stringify(r.orbit)}`);
  assert.ok(r.active && r.activeFov === 60, "the rig owns the camera while it holds a shot");
  assert.deepEqual(r.released, { active: false, fov: r.was, position: [1, 2, 3] }, "release restores the field of view and stops writing");

  // Each mount on the real hatchback, drawn by the game: measured against the model where it stands.
  const real = {};
  for (const mount of mounts) {
    real[mount] = await page.evaluate(mount => {
      const { rig, ride, cabin, art } = window.__shots, camera = window.__camera;
      rig.cut({ kind: "car", mount }, ride);
      const local = art.worldToLocal(camera.position.clone());
      return { inside: cabin.containsPoint(local), local: [local.x, local.y, local.z], clear: camera.position.y - window.__groundHeight(camera.position.x, camera.position.z, camera.position.y) };
    }, mount);
    assert.equal(real[mount].inside, interior.includes(mount), `on the real car ${mount} is at ${real[mount].local.map(v => v.toFixed(2))}`);
    assert.ok(real[mount].clear >= 0.3, `${mount} is ${real[mount].clear.toFixed(2)} m over the ground`);
    if (capture) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${capture}/shot-${mount}.png` });
    }
  }
  const restored = await page.evaluate(() => { window.__shots.rig.release(); return window.__camera.fov; });
  assert.equal(restored, r.was, "the game's camera gets its field of view back");
  assert.deepEqual(errors, [], "page errors");

  console.log([
    `ok  cabin of the hatchback in its own frame: ${r.cabin.map(c => c.map(v => v.toFixed(2)).join(", ")).join("  to  ")}`,
    ...mounts.map(m => `ok  ${m} ${interior.includes(m) ? "inside " : "outside"} the cabin at ${r.mounts[m].local.map(v => v.toFixed(2)).join(", ")}, fov ${r.mounts[m].fov}; on the parked car ${real[m].clear.toFixed(2)} m over the ground`),
    `ok  C7 stands ${(r.mounts.C7.world[1] - r.mounts.C6.world[1]).toFixed(2)} m higher than C6`,
    `ok  car mounts move with the car; the kerb camera stays put and turns to it`,
    `ok  a fixed shot holds; pushed at 4 m/s it is ${r.pushedOneSecond.toFixed(2)} m out after a second and stops ${r.pushedToRest.toFixed(2)} m from its target`,
    `ok  a camera placed under the ground is lifted to ${r.clearance.toFixed(2)} m over it`,
    `ok  an orbit keeps ${r.orbit.radius.toFixed(2)} m out and ${r.orbit.height.toFixed(2)} m up and turns ${r.orbit.turned.toFixed(2)} rad in a second at 0.5 rad/s`,
    `ok  release restores fov ${r.was} from ${r.activeFov} and stops writing the camera`,
    ...(capture ? [`ok  eight mounts drawn on the real hatchback: ${capture}/shot-C1.png to shot-C8.png`] : []),
  ].join("\n"));
} finally {
  await browser.close();
}
