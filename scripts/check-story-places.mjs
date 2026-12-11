// Checks Act I's staging (src/story/stage/act-1.ts) against the city the dev server is serving.
// Usage: node scripts/check-story-places.mjs [url]   (needs the game dev server, `make dev`)
//
// For every scene: the player and the car stand on ground a person or a car can stand on, the street the scene
// names is within 25 m, and no camera is in a wall or under the ground. For every route: it builds with
// courseThrough, the road under it never steps more than 0.6 m in a metre, it starts where the scene opens, it
// reaches the scene's marks, and it stays 40 m clear of the broken stretch of Avenida Augusto Severo.
// The step is measured on the road every metre, not between the course's own points: those are 8 m apart, and
// Lapa's ordinary hills rise more than 0.6 m in 8 m.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5173/";
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  // Only the game's modules are needed, so the game itself is not started.
  await page.route(/\/src\/client\/main\.ts/, route => route.abort());
  await page.goto(base);
  const { lines, failures } = await page.evaluate(async () => {
    // The dev server stamps the address of each module that has changed since it started. Loading the world under
    // the addresses the stage file itself uses keeps one world in the page: a second copy would grade the terrain twice.
    const stageUrl = "/src/story/stage/act-1.ts", source = await (await fetch(stageUrl)).text();
    const address = path => source.match(new RegExp(`"(${path}[^"]*)"`))?.[1] ?? path;
    const { act1Stage } = await import(stageUrl);
    const { region } = await import(address("/src/world/regional.ts"));
    const { courseThrough, raceStarts } = await import(address("/src/world/circuits.ts"));
    const { acts } = await import("/src/story/script.ts");
    if (!raceStarts.every(start => region.pads.includes(start.pad))) throw new Error("The page holds more than one copy of the world");

    const lines = [], failures = [], fixed = n => n.toFixed(1);
    const segment = (x, z, a, b) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    };
    // Building outlines outside the authored districts come in map tiles, which the game loads as the player nears.
    const tiles = new Map();
    const outlines = async key => {
      if (!tiles.has(key)) {
        const [i, j] = key.split("_").map(Number), reply = region.buildingCells.has(key) ? await fetch(`/src/world/data/blocks/${key}.json`) : undefined;
        const rows = reply?.ok ? await reply.json() : [];
        tiles.set(key, rows.map(([, , ...packed]) => packed.map(row => {
          const ring = [];
          for (let k = 0; k + 1 < row.length; k += 2) ring.push([i * region.cellSize + row[k] / 2, j * region.cellSize + row[k + 1] / 2]);
          return ring;
        // Nothing stands on a race start's forecourt.
        })).filter(rings => rings[0]?.length >= 3 && !region.pads.some(p => rings[0].some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < p.r + 3))));
      }
      return tiles.get(key);
    };
    const inBuilding = async (x, z, radius) => {
      const cx = Math.floor(x / region.cellSize), cz = Math.floor(z / region.cellSize);
      for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const rings of await outlines(i + "_" + j)) {
        let inside = false;
        for (const ring of rings) for (let k = 0; k < ring.length; k++) {
          const a = ring[k], b = ring[(k + 1) % ring.length];
          if (segment(x, z, a, b) < radius) return true;
          if ((a[1] > z) !== (b[1] > z) && x < a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
        }
        if (inside) return true;
      }
      return false;
    };
    /** Why a person (or a car) cannot stand here, or nothing if they can. */
    const cannotStand = async (x, z, car = false) => {
      if (!region.inside(x, z)) return "off the map";
      if (region.isOcean(x, z)) return "in water";
      if (!region.canMove(x, z, car ? 0.87 : 0.34, car)) return car ? "off the road" : "inside a building";
      return await inBuilding(x, z, car ? 0.87 : 0.34) ? "inside a building" : "";
    };
    const named = new Map();
    for (const road of region.roads) if (road.name) named.set(road.name, [...(named.get(road.name) ?? []), road]);
    const toStreet = (name, x, z) => {
      let best = Infinity;
      for (const road of named.get(name)) for (let i = 1; i < road.points.length; i++) best = Math.min(best, segment(x, z, road.points[i - 1], road.points[i]));
      return best;
    };

    for (const scene of acts.find(act => act.act === 1).scenes) {
      const stage = act1Stage[scene.id], fail = text => failures.push(`${scene.id} ${text}`), notes = [];
      if (!stage) { fail("has no staging"); continue; }
      for (const [what, pose, car] of [["at", stage.at, stage.inCar], ["car", stage.car, true]]) {
        if (!pose) continue;
        const why = await cannotStand(pose.x, pose.z, car);
        if (why) fail(`${what} (${fixed(pose.x)}, ${fixed(pose.z)}) is ${why}`);
      }
      for (const [name, mark] of Object.entries(stage.marks ?? {})) {
        const why = await cannotStand(mark.x, mark.z);
        if (why) fail(`mark ${name} is ${why}`);
      }
      const cameras = stage.shot?.kind === "fixed" ? [stage.shot]
        : stage.shot?.kind === "orbit" ? Array.from({ length: 16 }, (_, i) => ({ x: stage.shot.centre.x + Math.sin(i * Math.PI / 8) * stage.shot.radius, y: stage.shot.centre.y + stage.shot.height, z: stage.shot.centre.z - Math.cos(i * Math.PI / 8) * stage.shot.radius })) : [];
      for (const camera of cameras) {
        const why = await cannotStand(camera.x, camera.z), up = camera.y - region.groundHeight(camera.x, camera.z);
        if (why || up < 0.3) fail(`camera (${fixed(camera.x)}, ${fixed(camera.z)}) is ${why || fixed(up) + " m above the ground"}`);
      }

      let course;
      if (stage.route) try { course = courseThrough(stage.route); } catch (error) { fail(`route does not build: ${error.message}`); }
      if (course) {
        let length = 0, step = 0, stepAt, between = 0, clear = Infinity, last;
        for (let i = 1; i < course.length; i++) {
          const a = course[i - 1], b = course[i], span = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(span));
          length += span; between = Math.max(between, Math.abs(b.y - a.y));
          clear = Math.min(clear, segment(225, 250, [a.x, a.z], [b.x, b.z]));
          for (let k = last === undefined ? 0 : 1; k <= n; k++) {
            // The level the course is on, where roads are stacked.
            const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = region.groundHeight(x, z, a.y + (b.y - a.y) * t + 0.5);
            if (last !== undefined && Math.abs(y - last) > step) { step = Math.abs(y - last); stepAt = `(${fixed(x)}, ${fixed(z)})`; }
            last = y;
          }
        }
        notes.push(`route ${Math.round(length)} m, steepest metre ${step.toFixed(2)} m, most between course points ${between.toFixed(2)} m, ${Math.round(clear)} m from the break`);
        if (step > 0.6) fail(`route steps ${step.toFixed(2)} m in a metre at ${stepAt}`);
        if (clear < 40) fail(`route passes ${Math.round(clear)} m from the broken road at (225, 250)`);
        // The director counts the player as on the route within 30 m of it.
        const opens = stage.at && Math.hypot(course[0].x - stage.at.x, course[0].z - stage.at.z);
        if (opens > 30) fail(`route starts ${Math.round(opens)} m from where the scene opens`);
        for (const [name, mark] of Object.entries(stage.marks ?? {})) {
          const reach = Math.min(...course.map(p => Math.hypot(p.x - mark.x, p.z - mark.z)));
          if (reach > (mark.r ?? 12)) fail(`route comes no nearer than ${Math.round(reach)} m to mark ${name}`);
        }
      }
      // A street the slug line names: the scene stands beside it, or its route runs along it.
      for (const name of named.keys()) {
        if (!scene.slug.toUpperCase().includes(name.toUpperCase())) continue;
        const spots = course ?? (stage.at ? [stage.at] : []), off = Math.min(...spots.map(p => toStreet(name, p.x, p.z)));
        notes.push(`${name} ${Math.round(off)} m`);
        if (!(off <= 25)) fail(`${name} is ${Math.round(off)} m away`);
      }
      lines.push(`${scene.id} ${scene.mode.padEnd(7)} ${notes.join(" · ") || "stands"}`);
    }
    return { lines, failures };
  });
  console.log(lines.join("\n"));
  assert.deepEqual(errors, [], "page errors");
  assert.deepEqual(failures, [], "Act I places");
  console.log(`ok: ${lines.length} scenes staged on the built city`);
} finally {
  await browser.close();
}
