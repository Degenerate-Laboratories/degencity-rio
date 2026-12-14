// Job guidance in the running game (dev server on BASE), solo: the route the chevrons and radar follow.
// - driving, the route leads on in the direction the car faces: a car turned away from the way it should go is sent
//   on to the next junction, not told to U-turn where it stands (unless one-way streets leave no other way);
// - a missed turn (the car carried on past the junction) is re-routed within about a second, from where it now is;
// - driving against the route for a moment re-routes too;
// - 40 m off the route re-routes;
// - on foot, one-way streets do not count, and every job place in G1 has a street route from Nando's corner.
// Usage: node scripts/check-nav.mjs [base url] [--headed]
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on("pageerror", e => { console.log("page error " + String(e).slice(0, 300)); failures.push("page error"); });
await page.goto(`${base}/?solo&time=11&weather=clear`);
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__jobs && globalThis.__region && globalThis.__controller, null, { timeout: 60000 });
await page.waitForTimeout(2500);

// Every G1 place has a street route on foot from Nando's corner, and a timing for the whole set.
const foot = await page.evaluate(() => {
  const r = globalThis.__region, from = { x: 6, z: -2 };
  const to = { acai: { x: -60, z: -202 }, caio: { x: -298, z: -302 }, largo: { x: 114, z: -123 }, memDeSa: { x: -98, z: -214 }, garagem: { x: -404, z: -240 }, ferragem: { x: -302, z: -146 } };
  const t0 = performance.now(), out = {};
  for (const [k, p] of Object.entries(to)) { const w = r.guide(from, p, { foot: true }); out[k] = w.length && Math.hypot(w.at(-1)[0] - p.x, w.at(-1)[1] - p.z); }
  return { out, ms: (performance.now() - t0) / Object.keys(to).length };
});
fail(Object.values(foot.out).every(d => d !== 0 && d < 35), `on foot every place has a street route ending within 35 m (the açaí stand stands in the Arcos plaza) (${JSON.stringify(foot.out)})`);
fail(foot.ms < 20, `a guide route takes ${foot.ms.toFixed(1)} ms`);

// Start nando-1 so the açaí stand is the target, then drive.
await page.evaluate(() => { const c = globalThis.__raceCar.car; globalThis.__controller.reset({ x: 7.2, z: -2, yaw: Math.atan2(-1.2, 0) }, { x: c.pos.x, z: c.pos.z, yaw: c.yaw }); });
await page.waitForTimeout(700); await page.keyboard.press("KeyF"); await page.waitForTimeout(500);
const target = await page.evaluate(() => { const t = globalThis.__jobs.target(globalThis.__controller.state); return t && { x: t.at.x, z: t.at.z }; });
fail(!!target, `a target to drive to (${JSON.stringify(target)})`);

// A car on a two-way street about 400 m from the target, facing `way` (+1 along the first leg of a no-heading route, -1 against it).
async function place(way) {
  return page.evaluate(({ target, way }) => {
    const r = globalThis.__region, s = globalThis.__controller.state;
    // A spot on a two-way street 300–500 m off.
    for (const road of r.roads) {
      if (road.oneway || road.points.length < 2 || /foot|path|steps|pedestrian|service/.test(road.kind)) continue;
      for (let i = 1; i < road.points.length; i++) {
        const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], len = Math.hypot(bx - ax, bz - az);
        if (len < 40) continue;
        const x = (ax + bx) / 2, z = (az + bz) / 2, d = Math.hypot(x - target.x, z - target.z);
        if (d < 300 || d > 500) continue;
        const w = r.guide({ x, z }, target); if (w.length < 3) continue;
        // Face along the street, the way the no-heading route leaves, or against it.
        let fx = (bx - ax) / len, fz = (bz - az) / len;
        const lx = w[1][0] - w[0][0], lz = w[1][1] - w[0][1];
        if ((fx * lx + fz * lz) * way < 0) { fx = -fx; fz = -fz; }
        const yaw = Math.atan2(fx, -fz), fw = r.guide({ x, z }, target, { heading: yaw }), nx = fw.find(p => Math.hypot(p[0] - x, p[1] - z) > 15);
        // Somewhere the router can lead on forward (not a dead end): this checks the game follows it.
        if (!nx || (nx[0] - x) * fx + (nx[1] - z) * fz <= 0) continue;
        globalThis.__controller.reset({ x: x + Math.cos(yaw) * 1.65, z: z + Math.sin(yaw) * 1.65, yaw }, { x, z, yaw });
        return { x, z, fx, fz };
      }
    }
  }, { target, way });
}
// How the route leaves the car: its first street leg (from the car's spot on the street to the next node) against the
// way the car faces (+1 straight on, -1 straight back), how far the route starts from the car, and how far off it is.
const lead = () => page.evaluate(() => {
  const s = globalThis.__controller.state, route = globalThis.__jobs.route, fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
  const leg = route.slice(1).findIndex((p, i) => i > 0 && Math.hypot(p[0] - route[1][0], p[1] - route[1][1]) > 2);
  const [ax, az] = route[1] ?? [s.x, s.z], [bx, bz] = route[leg + 1] ?? [ax, az], len = Math.hypot(bx - ax, bz - az) || 1;
  const off = route.slice(0, -1).reduce((m, [x0, z0], i) => { const [x1, z1] = route[i + 1], dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1,
    f = Math.max(0, Math.min(1, ((s.x - x0) * dx + (s.z - z0) * dz) / l2)); return Math.min(m, Math.hypot(x0 + dx * f - s.x, z0 + dz * f - s.z)); }, Infinity);
  return { first: +(((bx - ax) * fx + (bz - az) * fz) / len).toFixed(2), start: Math.round(Math.hypot(ax - s.x, az - s.z)), off: +off.toFixed(1), mode: s.mode, kmh: Math.round(s.speedKmh) };
});
async function roll([ix, iz], ms, junction) {
  // Straight on along the car's own heading, turning held still, so the car never slews sideways (a slewed body
  // would read as another heading). The car is placed facing [ix, iz].
  const push = setInterval(() => page.evaluate(() => { const b = globalThis.__fleet.current.car.body, v = b.linvel(), h = globalThis.__controller.state.heading;
    b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setLinvel({ x: Math.sin(h) * 12, y: v.y, z: -Math.cos(h) * 12 }, true); }).catch(() => {}), 150);
  try {
    if (!junction) await page.waitForTimeout(ms);
    else await page.waitForFunction(([x,z,dx,dz])=>{
      const s=globalThis.__controller.state;
      return (s.x-x)*dx+(s.z-z)*dz>=20;
    }, [...junction,ix,iz], {timeout:ms});
  } finally { clearInterval(push); }
}
async function enter() {
  await page.keyboard.press("KeyE");
  await page.waitForFunction(() => globalThis.__controller.state.mode === "drive", null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
}

// Facing away from the way a no-heading route would leave: once rolling, the guide leads on ahead, not behind.
const away = await place(-1);
fail(!!away, `a two-way street 300–500 m from the target (${JSON.stringify(away)})`);
await enter();
// Rolling on at 12 m/s the way it faces (a steady push, so traffic or a kerb cannot stop the check).
await roll([away.fx, away.fz], 2500);
let l = await lead();
fail(l.mode === "drive" && l.first > 0 && l.off < 18, `turned away and rolling: the route leaves straight on from the car, no U-turn on the spot (${JSON.stringify(l)})`);

// The router itself, on up to 60 two-way street spots 200–800 m from the target, each way: the route leaves forward.
const unit = await page.evaluate(({ target }) => {
  const r = globalThis.__region, bad = [];let n = 0, skipped = 0;
  for (const road of r.roads) {
    if (n >= 60) break;
    if (road.oneway || /foot|path|steps|pedestrian|service/.test(road.kind)) continue;
    for (let i = 1; i < road.points.length && n < 60; i += 3) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], len = Math.hypot(bx - ax, bz - az);
      const x = (ax + bx) / 2, z = (az + bz) / 2, d = Math.hypot(x - target.x, z - target.z);
      if (len < 30 || d < 200 || d > 800) continue;
      n++;
      for (const way of [1, -1]) {
        const fx = way * (bx - ax) / len, fz = way * (bz - az) / len, heading = Math.atan2(fx, -fz);
        const w = r.guide({ x, z }, target, { heading });
        // A street piece the drive graph leaves out (walls, the arches) starts the route elsewhere: not this check.
        if (w.length && Math.hypot(w[0][0] - x, w[0][1] - z) > 3) { skipped++; continue; }
        const next = w.find(p => Math.hypot(p[0] - x, p[1] - z) > 2);
        if (!next || ((next[0] - x) * fx + (next[1] - z) * fz) <= 0) bad.push([Math.round(x), Math.round(z), way]);
      }
    }
  }
  return { n, bad, skipped };
}, { target });
fail(unit.n >= 15 && unit.bad.length <= Math.ceil(unit.n * 2 * .1), `the router leaves forward from ${unit.n} two-way spots both ways, dead ends aside (${unit.bad.length} lead backwards: ${JSON.stringify(unit.bad.slice(0, 5))}; ${unit.skipped} off the drive graph skipped)`);

// A missed turn: the car rolls straight through a junction where the route turns. It is re-routed from where it is.
const turn = await page.evaluate(({ target }) => {
  const r = globalThis.__region;
  // Routes to the target from street spots 300–700 m off; the first with a usable turn.
  for (const road of r.roads) {
   if (road.oneway || /foot|path|steps|pedestrian|service/.test(road.kind)) continue;
   for (let q = 1; q < road.points.length; q += 2) {
    const x0 = (road.points[q - 1][0] + road.points[q][0]) / 2, z0 = (road.points[q - 1][1] + road.points[q][1]) / 2, d0 = Math.hypot(x0 - target.x, z0 - target.z);
    if (d0 < 300 || d0 > 700) continue;
    const route = r.guide({ x: x0, z: z0 }, target);
  for (let i = 2; i < route.length - 2; i++) {
    const [ax, az] = route[i - 1], [jx, jz] = route[i], [bx, bz] = route[i + 1];
    const inLen = Math.hypot(jx - ax, jz - az), outLen = Math.hypot(bx - jx, bz - jz);
    if (inLen < 15 || outLen < 6) continue;
    const ix = (jx - ax) / inLen, iz = (jz - az) / inLen, ox = (bx - jx) / outLen, oz = (bz - jz) / outLen;
    if (ix * ox + iz * oz > .65) continue;
    // A street goes on straight past the junction.
    const px = jx + ix * 35, pz = jz + iz * 35, near = r.nearbyRoad(px, pz, true);
    if (!near.s) continue;
    const nx = near.s.a[0] + (near.s.b[0] - near.s.a[0]) * near.t, nz = near.s.a[1] + (near.s.b[1] - near.s.a[1]) * near.t;
    if (Math.hypot(nx - px, nz - pz) > 4) continue;
    const yaw = Math.atan2(ix, -iz), sx = jx - ix * 20, sz = jz - iz * 20;
    const fw = r.guide({ x: px, z: pz }, target, { heading: yaw }), ahead = fw.find(p => Math.hypot(p[0] - px, p[1] - pz) > 15);
    if (!ahead || (ahead[0] - px) * ix + (ahead[1] - pz) * iz <= 0) continue;
    globalThis.__controller.reset({ x: sx + Math.cos(yaw) * 1.65, z: sz + Math.sin(yaw) * 1.65, yaw }, { x: sx, z: sz, yaw });
    return { at: [Math.round(jx), Math.round(jz)], past: [Math.round(px), Math.round(pz)], dir: [ix, iz] };
  }
   }
  }
}, { target });
if (!turn && process.env.NAV_DEBUG) console.log(JSON.stringify(await page.evaluate(() => ({ mode: globalThis.__controller.state.mode, route: globalThis.__jobs.route.map(p => p.map(Math.round)) }))));
fail(!!turn, `a junction on the route where it turns and a drivable street goes on straight (${JSON.stringify(turn)})`);
if (turn) {
  await enter();
  // Read the new route at the same distance on slow and fast renderers.
  await roll(turn.dir, 12000, turn.at);
  l = await lead();
  const past = await page.evaluate(([jx, jz]) => { const s = globalThis.__controller.state; return Math.round(Math.hypot(s.x - jx, s.z - jz)); }, turn.at);
  if (process.env.NAV_DEBUG) console.log(JSON.stringify(await page.evaluate(() => { const s = globalThis.__controller.state, r = globalThis.__region, n = r.nearbyRoad(s.x, s.z, true);
    return { car: [s.x, s.z].map(Math.round), fwd: [Math.sin(s.heading), -Math.cos(s.heading)].map(v => +v.toFixed(2)), road: n.s && { name: n.s.road.name, kind: n.s.road.kind, oneway: n.s.road.oneway, a: n.s.a.map(Math.round), b: n.s.b.map(Math.round) },
      route: globalThis.__jobs.route.slice(0, 7).map(p => p.map(Math.round)) }; })));
  fail(past > 10 && l.off < 18 && l.first > 0, `missed the turn (${past} m past the junction): re-routed from the car, leaving straight on (${JSON.stringify(l)})`);
}

// Off the route by 40 m: re-routed within a second.
const moved = await page.evaluate(() => {
  const car = globalThis.__fleet.current.car, p = car.body.translation(), s = globalThis.__controller.state;
  const rx = Math.cos(s.heading), rz = Math.sin(s.heading);
  for (const k of [40, -40, 60, -60]) {
    const x = p.x + rx * k, z = p.z + rz * k, near = globalThis.__region.nearbyRoad(x, z, true);
    if (!near.s || /foot|path|steps|pedestrian|cycle/.test(near.s.road.kind)) continue;
    const t = near.t, a = near.s.a, b = near.s.b, nx = a[0] + (b[0] - a[0]) * t, nz = a[1] + (b[1] - a[1]) * t;
    car.body.setTranslation({ x: nx, y: globalThis.__groundHeight(nx, nz) + 1, z: nz }, true); car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    return { x: nx, z: nz };
  }
});
await page.waitForTimeout(1500);
l = await lead();
fail(!!moved && l.off < 18 && l.start < 60, `moved ${moved ? "40–60 m sideways" : "nowhere"}: the route starts from the car again (${JSON.stringify(l)})`);

await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : "\nall nav checks passed");
process.exit(failures.length ? 1 : 0);
