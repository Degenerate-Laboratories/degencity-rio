// Throwaway: a clean still of a story scene. node scripts/.probe-still.mjs <scene> <out.png> [wait ms] ["x,y,z,tx,ty,tz,fov" room frame] ['[{"id","x","z","to":[x,z],"pose"}...]' cast moves; x null hides]
import { chromium } from "@playwright/test";
const [scene, out, wait = "3000", cam, moves] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"] });
const page = await (await browser.newContext({ viewport: { width: 1344, height: 768 } })).newPage();
page.on("pageerror", e => console.log("PAGEERR", String(e).slice(0, 300)));
await page.goto(`http://127.0.0.1:5173/?story=${scene}`);
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => Number(document.body.dataset.storyRow ?? -1) >= 0, null, { timeout: 60000 });
await page.addStyleTag({ content: ".story-film,.story-caption,.story-hint,.story-objective,.story-title,#hud,#subtitles,#minimap,.hud{display:none!important;opacity:0!important}" });
await page.waitForTimeout(Number(wait));
if (moves) console.log(await page.evaluate(async list => {
  const people = globalThis.__castPeople, first = [...people].find(p => p.kind === "story"), CastPerson = first.constructor, casaProps = { root: first.root.parent };
  const story = [...people].filter(p => p.kind === "story"), done = [];
  for (const m of list) {
    let p = story.find(p => p.id === m.id);
    if (m.x === null) { if (p) p.root.position.set(0, -50, 0); done.push(`${m.id} hidden`); continue; }
    if (!p) { p = new CastPerson(m.id, "story", casaProps.root); done.push(`${m.id} new`); }
    p.root.position.set(m.x, m.y ?? 0, m.z);
    if (m.to) p.root.rotation.y = Math.atan2(m.to[0] - m.x, m.to[1] - m.z);
    if (m.pose) p.pose = m.pose;
  }
  return done.join(", ") + ` | story cast ${story.map(p => p.id).join(",")}`;
}, JSON.parse(moves)));
if (cam) await page.evaluate(c => {
  const [x, y, z, tx, ty, tz, fov] = c.split(",").map(Number), X = -1580.06, Y = 188, Z = 3400.59, a = 1.141, s = Math.sin(a), k = Math.cos(a);
  const w = (x, z) => [X + k * x + s * z, Z - s * x + k * z], [px, pz] = w(x, z), [lx, lz] = w(tx, tz), cam = globalThis.__camera;
  const prev = globalThis.__scene.onBeforeRender;
  globalThis.__scene.onBeforeRender = (...a) => { prev?.(...a); cam.position.set(px, Y + y, pz); cam.lookAt(lx, Y + ty, lz); if (fov) cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
}, cam);
await page.waitForTimeout(2500);
await page.screenshot({ path: out });
console.log("saved", out);
await browser.close();
