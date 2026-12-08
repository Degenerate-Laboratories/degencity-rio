// Run on the same physical machine with a served Rio build.
// node scripts/compare-renderers.mjs http://127.0.0.1:4214/ [sample seconds]
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:4214/", duration = "20", variant] = process.argv.slice(2);
const seconds = Number(duration);
const variants = ["full","canopy","off","district-off"];
if (variant && !variants.includes(variant)) throw new Error("Unknown woodland variant.");
if (!Number.isFinite(seconds) || seconds < 5) throw new Error("Use a sample of at least five seconds.");
const args = ["--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"];
if (process.platform === "darwin") args.push("--use-angle=metal");
const browser = await chromium.launch({channel:"chrome",args});
try {
  const runs = variant || process.env.RIO_WOODLAND_COMPARE === "1"
    ? (variant ? [variant] : variants).map(woodland => ({renderer:"webgl2",woodland}))
    : ["webgpu","webgl2"].map(renderer => ({renderer}));
  for (const {renderer,woodland} of runs) {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = new URL(base);
    url.searchParams.set("renderer", renderer);
    url.searchParams.set("water", "simple");
    if(woodland){
      if(woodland==="district-off")url.searchParams.set("district-forest","off");
      else url.searchParams.set("woodland",woodland);
      url.searchParams.set("profile","1");
    }
    url.searchParams.set("campaign", "");
    await page.addInitScript(() => localStorage.setItem("rio-graphics", JSON.stringify({
      pixelRatio:.75, shadows:false, adaptive:false, people:4, range:20, forestReach:650,
    })));
    await page.goto(url.href);
    await page.locator("#play").click();
    await page.waitForFunction(() => document.querySelector(".story-hint")?.textContent.includes("Incoming call"), null, {timeout:180_000});
    // Count animation frames with actual scene draws on the balcony. Multiple passes still count once.
    const result = await page.evaluate(seconds => new Promise(resolve => {
      const scene = window.__scene;
      const canvas = document.getElementById("view");
      const original = scene.onAfterRender;
      let districtCrowns = 0;
      scene.traverseVisible(object => {
        if (object.name === "District forest canopy") districtCrowns += object.count;
      });
      const frames = [];
      let drew = false, start, last;
      scene.onAfterRender = function (...args) {
        original.apply(this,args);
        drew = true;
      };
      function sample(time) {
        start ??= time;
        if (drew) {
          if (last !== undefined) frames.push(time-last);
          last = time;
          drew = false;
        }
        if (time-start < seconds*1000) {
          requestAnimationFrame(sample);
          return;
        }
        scene.onAfterRender = original;
        frames.sort((a,b)=>a-b);
        const percentile = p => frames[Math.ceil(p*frames.length)-1] ?? null;
        const elapsed = frames.reduce((sum,ms)=>sum+ms,0);
        resolve({
          renderer:canvas.dataset.renderer, districtCrowns, woodland:JSON.parse(canvas.dataset.woodland??"null"), render:JSON.parse(canvas.dataset.profile??"null"), resolution:[canvas.width, canvas.height], frames:frames.length,
          fps:elapsed>0?frames.length*1000/elapsed:null, p50:percentile(.5), p95:percentile(.95), p99:percentile(.99),
        });
      }
      requestAnimationFrame(sample);
    }), seconds);
    console.log(JSON.stringify({requestedRenderer:renderer, requestedWoodland:woodland, ...result, errors}));
    if (!result.frames || errors.length) process.exitCode = 1;
    await page.close();
  }
} finally {
  await browser.close();
}
