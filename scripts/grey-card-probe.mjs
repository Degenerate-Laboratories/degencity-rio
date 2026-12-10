// Grey-card meter (NYC-PORT-AUDIT item 28): an 18% grey card under the game's own sun, sky fill and HDR environment
// (src/client/light.ts), through the game's tone mapping (ACES at the clock's metered exposure, as main.ts sets it),
// read back in sRGB. A correctly exposed sunlit grey card reads about sRGB 118–130. --exposure=<n> holds one exposure.
// Usage: node scripts/grey-card-probe.mjs [base url, default http://127.0.0.1:4410] [--webgl] [--exposure=<n>]
import { execFileSync } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), base = args.find(a => !a.startsWith("--")) ?? "http://127.0.0.1:4410";
const webgl = args.includes("--webgl"), held = args.find(a => a.startsWith("--exposure="))?.slice(11), exposure = held ? Number(held) : null;
const hours = [11, 12, 15, 17.5, 18.6, 22], tries = [.42, .6, .7, .8, .9, 1.03];
const dir = await mkdtemp(join(tmpdir(), "grey-card-"));
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const mean = png => execFileSync("magick", [png, "-colorspace", "sRGB", "-format", "%[fx:mean.r*255] %[fx:mean.g*255] %[fx:mean.b*255]", "info:"])
  .toString().trim().split(" ").map(Number);
try {
  const page = await (await browser.newContext({ viewport: { width: 256, height: 256 } })).newPage();
  page.on("pageerror", e => console.error("page:", String(e)));
  await page.goto(`${base}/scripts/offline-worker.js`); // any same-origin page without the game
  // The game's own three.js instance: the URL Vite rewrote light.ts's import to.
  const src = await (await fetch(`${base}/src/client/light.ts`)).text();
  const threeUrl = src.match(/from "([^"]*three_webgpu[^"]*)"/)[1];
  await page.evaluate(async ({ threeUrl, webgl, exposure }) => {
    const T = await import(threeUrl), { lightWorld } = await import("/src/client/light.ts");
    document.body.innerHTML = ""; document.body.style.margin = "0";
    const canvas = document.createElement("canvas"); canvas.style.cssText = "width:256px;height:256px;display:block"; document.body.append(canvas);
    const renderer = new T.WebGPURenderer({ canvas, forceWebGL: webgl }); await renderer.init();
    renderer.setSize(256, 256, false); renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .05, 100), lighting = await lightWorld(scene);
    const grey = new T.MeshStandardMaterial({ color: new T.Color().setRGB(.18, .18, .18), roughness: 1, metalness: 0 });
    const card = new T.Mesh(new T.PlaneGeometry(4, 4), grey); scene.add(card);
    const s = lighting.sunDirection, flat = new T.Vector3(s.x, 0, s.z).normalize();
    // A card faces the sun, faces up like a street, or stands as a sunlit wall; the camera looks straight at it from 1.5 m.
    const faces = { sun: s.clone(), street: new T.Vector3(0, 1, 0), wall: flat };
    window.probe = async (hour, face, exp) => {
      lighting.setHour(hour); renderer.toneMappingExposure = exp ?? lighting.clock.exposure ?? 1.03;
      const n = faces[face]; if (face === "street") card.rotation.set(-Math.PI / 2, 0, 0); else card.lookAt(n); camera.position.copy(n).multiplyScalar(1.5);
      camera.up.set(face === "street" ? 1 : 0, face === "street" ? 0 : 1, 0); camera.lookAt(0, 0, 0);
      for (let i = 0; i < 8; i++) { await renderer.renderAsync(scene, camera); await new Promise(r => requestAnimationFrame(r)); }
      return renderer.toneMappingExposure;
    };
    canvas.dataset.renderer = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
    await window.probe(11, "sun", exposure); // first renders build the environment map
    await new Promise(r => setTimeout(r, 1500));
  }, { threeUrl, webgl, exposure });
  let used;
  const shot = async (h, f, e) => { used = await page.evaluate(([h, f, e]) => window.probe(h, f, e), [h, f, e]);
    const png = join(dir, `${h}-${f}-${e}.png`); await page.screenshot({ path: png, clip: { x: 96, y: 96, width: 64, height: 64 } }); return mean(png); };
  const fmt = rgb => rgb.map(v => v.toFixed(0).padStart(3)).join(" ");
  console.log(`renderer ${await page.evaluate(() => document.querySelector("canvas").dataset.renderer)}; 18% grey card, sRGB r g b (target ~118–130 for a sunlit card)`);
  console.log("hour  exposure  sun-facing   street(up)   sunlit wall");
  for (const h of hours) { const c = [await shot(h, "sun", exposure), await shot(h, "street", exposure), await shot(h, "wall", exposure)];
    console.log(String(h).padEnd(5), used.toFixed(2).padEnd(9), ...c.map(c => fmt(c).padEnd(12))); }
  console.log("\nnoon (11:00) sun-facing card by exposure:");
  for (const e of tries) console.log(`  exposure ${e.toFixed(2)}: ${fmt(await shot(11, "sun", e))}   street ${fmt(await shot(11, "street", e))}`);
} finally { await browser.close(); }
