// Browser check of the story car: it rides from Lapa to Copacabana by the Aterro on rails and stops at the end.
// Usage: node scripts/check-story-ride.mjs [url]   (the game dev server, `make dev`, has to be running)
// Nothing is rendered: the page only serves the modules, and the ride is stepped at a fixed 60 frames a second.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5174/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  const page = await (await browser.newContext()).newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(base);
  const r = await page.evaluate(async () => {
    // The dev server stamps edited modules, so a second import of one by its plain path can be a second copy.
    // This loads the copy `file` itself imports: the region the courses were cut from, race forecourts included.
    const used = async (file, name) => import((await (await fetch(file)).text()).match(new RegExp(`"([^"]*${name}[^"]*)"`))[1]);
    const { courseThrough, circuitCourse } = await import("/src/world/circuits.ts");
    const { createRide } = await import("/src/story/ride.ts");
    const { region } = await used("/src/world/circuits.ts", "/regional\\.ts");
    const { Group } = await used("/src/world/driving-art.ts", "/three\\.js");
    const ground = (x, z, from) => region.groundHeight(x, z, from);
    const dt = 1 / 60, cruise = 15, scene = new Group();

    // Rua Joaquim Silva, down to Avenida Beira-Mar, the Aterro's southbound carriageway, Túnel do Pasmado and
    // Túnel Novo to Avenida Princesa Isabel. The shorter way by Rua da Glória crosses a broken stretch of road.
    const points = courseThrough([[-2, -4], [551, 1898], [504, 5418]]);
    let length = 0, steepest = 0;
    for (let i = 1; i < points.length; i++) {
      const run = Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      length += run;
      steepest = Math.max(steepest, Math.abs(points[i].y - points[i - 1].y) / run);
    }

    const ride = createRide(scene, points, ground, cruise);
    const onScene = scene.children.length, start = { ...ride.pose, progress: ride.progress };
    let frames = 0, back = 0, top = 0, off = 0, last = 0;
    while (!ride.done && frames < 30 * 60 * 60) {
      ride.update(dt);
      frames++;
      const p = ride.pose;
      back = Math.max(back, last - ride.progress);
      last = ride.progress;
      top = Math.max(top, p.speed);
      off = Math.max(off, Math.abs(p.y - ground(p.x, p.z, p.y)));
    }
    const end = { ...ride.pose, done: ride.done, progress: ride.progress, from: Math.hypot(ride.pose.x - points.at(-1).x, ride.pose.z - points.at(-1).z) };

    // The jump cut, then a lower cruising speed set while it runs.
    ride.jumpTo(0.5);
    const jump = { ...ride.pose, progress: ride.progress, done: ride.done, model: Math.hypot(ride.group.position.x - ride.pose.x, ride.group.position.z - ride.pose.z) };
    ride.cruise = 6;
    ride.update(dt);
    const braking = ride.pose.speed;
    for (let i = 0; i < 6 * 60; i++) ride.update(dt);
    const slowed = ride.pose.speed;
    ride.dispose();

    const lap = circuitCourse("atlantica").points;
    return {
      length, steepest, count: points.length, onScene, start, frames, back, top, off, end, jump, braking, slowed, cruise, left: scene.children.length,
      atlantica: { count: lap.length, sum: Math.round(lap.reduce((sum, p, i) => sum + (i + 1) * (p.x + p.y + p.z + p.half), 0)) },
    };
  });

  assert.deepEqual(errors, [], "no page errors");
  // The Atlântica sprint as it was before courseThrough was lifted out of circuitCourse: its point count and the
  // sum of each point's x + y + z + half times its place in the line. Both move if that road's data is edited.
  assert.deepEqual(r.atlantica, { count: 479, sum: 699147726 }, "circuitCourse still returns the same Atlântica line");
  assert.ok(r.steepest < 0.3, `no broken road under the route: steepest step between points ${(r.steepest * 100).toFixed(0)}%`);
  assert.ok(r.onScene === 1 && r.start.progress === 0 && r.start.speed === 0, "starts at rest on the first point, in the scene");
  assert.ok(r.end.done, `reached the end: ${(r.end.progress * 100).toFixed(1)}% after ${r.frames} frames`);
  assert.ok(r.end.progress === 1 && r.end.speed === 0 && r.end.from < 0.01, `stopped on the last point: ${r.end.from.toFixed(2)} m from it at ${r.end.speed} m/s`);
  assert.equal(r.back, 0, "progress never decreases");
  assert.ok(r.top <= r.cruise, `top speed ${r.top} within the ${r.cruise} m/s cruise`);
  assert.ok(r.off <= 1, `pose height stays within a metre of the road: furthest ${r.off.toFixed(2)} m`);
  assert.ok(Math.abs(r.jump.progress - 0.5) < 0.01 && !r.jump.done, `jumpTo(0.5) lands at ${r.jump.progress}`);
  assert.ok(r.jump.speed > 1 && r.jump.speed <= r.cruise && r.jump.model < 1e-6, `after the jump it is moving at ${r.jump.speed.toFixed(1)} m/s with the model ${r.jump.model} m from the pose`);
  assert.ok(r.braking > 6 && r.braking < r.jump.speed && r.slowed <= 6 && r.slowed > 1, `a lower cruise brakes it down: ${r.braking.toFixed(2)} m/s a frame later, ${r.slowed.toFixed(1)} m/s after six seconds`);
  assert.equal(r.left, 0, "dispose takes the car out of the scene");

  const seconds = r.frames / 60;
  console.log([
    `ok  Atlântica sprint unchanged: ${r.atlantica.count} points`,
    `ok  Lapa to Copacabana by the Aterro: ${Math.round(r.length)} m in ${r.count} points, steepest step ${(r.steepest * 100).toFixed(0)}%`,
    `ok  rode it in ${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s at up to ${(r.top * 3.6).toFixed(0)} km/h, average ${(r.length / seconds * 3.6).toFixed(0)} km/h, and stopped on the last point`,
    `ok  progress never fell back; pose height at most ${r.off.toFixed(2)} m from the road`,
    `ok  jumpTo(0.5) lands at ${(r.jump.progress * 100).toFixed(1)}% moving at ${(r.jump.speed * 3.6).toFixed(0)} km/h; cruise lowered to 6 m/s slows it to ${r.slowed.toFixed(1)} m/s`,
    `ok  dispose takes the car out of the scene`,
  ].join("\n"));
} finally {
  await browser.close();
}
