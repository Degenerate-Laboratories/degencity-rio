// E11 Street Work in the running game (dev server on BASE), solo, from a clean profile. Plays Nando's first three
// jobs the way a player does (F at the giver, F at the counter, the gun shop's panel, being there, a stolen car) and
// checks that:
// - with no job in hand the marker points at Nando, and F there starts nando-1, his lines subtitled in English, and
//   the pointer arrow shows;
// - far from the target a route is drawn (chevrons and radar) and the HUD names the next step;
// - each need costs its price at its shop, each task moves the job on, and the turn-in pays once;
// - the pistol bought at the Armaria's own panel meets nando-2's need;
// - nando-3's car only counts when it is a stolen one, stopped at the garage;
// - a reload keeps the jobs done and the step in hand, and the picked look;
// - wanted at a turn-in, the giver refuses and the marker goes to cover, where lying low (free, out of sight) runs the
//   star off three times as fast, never at once;
// - the nightclubs are off: not on the map, and Pluma Dourada's door is shut;
// - New game clears the jobs.
// Usage: node scripts/check-jobs.mjs [base url] [--headed]
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on("pageerror", e => { console.log("page error " + String(e).slice(0, 300)); failures.push("page error"); });
const open = async () => {
  await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
  await page.click("#play");
  await page.waitForFunction(() => globalThis.__jobs && globalThis.__controller && globalThis.__gun, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
};
await page.goto(`${base}/?solo&time=11&weather=clear`);
await open();

const state = () => page.evaluate(() => {
  const s = globalThis.__controller.state, j = globalThis.__jobs, t = j.target(s);
  return { cash: globalThis.__money.wallet.cash, job: j.current, done: JSON.parse(localStorage.getItem("rio-save") ?? "{}").work?.done ?? [],
    target: t && { x: t.at.x, z: t.at.z, text: t.text }, hint: document.getElementById("hint").textContent, line: document.getElementById("job").textContent, route: j.route.length };
});
// On foot 1.2 m short of a point, facing it, and let a few frames run.
const go = async (at, wait = 700) => {
  await page.evaluate(({ x, z }) => {
    const c = globalThis.__raceCar.car, s = globalThis.__controller.state.mode;
    if (s === "drive") return;
    globalThis.__controller.reset({ x: x + 1.2, z, yaw: Math.atan2(-1.2, 0) }, { x: c.pos.x, z: c.pos.z, yaw: c.yaw });
  }, at);
  await page.waitForTimeout(wait);
};
const press = async (key = "KeyF") => { await page.keyboard.press(key); await page.waitForTimeout(400); };

// The nightclubs are off by default: neither is on the map.
const clubs = await page.evaluate(() => [...document.querySelectorAll("#places button")].map(b => b.dataset.id).filter(id => id === "venus" || id === "orion"));
fail(!clubs.length, `the nightclubs are off: not on the map (${clubs})`);
let s = await state();
fail(!s.job && /Nando/.test(s.target?.text ?? ""), `no job: the marker points at Nando (${s.target?.text})`);
await go(s.target);
s = await state();
fail(/Talk to Nando/.test(s.hint), `at Nando the hint offers the job (${s.hint})`);
await press();
s = await state();
fail(s.job?.id === "nando-1" && s.job.step === "need", `F starts nando-1 (${JSON.stringify(s.job)})`);
const pointer = await page.evaluate(() => { const p = globalThis.__jobs.group.getObjectByName("Job pointer"); return p && { visible: p.visible, renderOrder: p.renderOrder }; });
fail(pointer?.visible && pointer.renderOrder > 100, `the pointer arrow shows over the view (${JSON.stringify(pointer)})`);
const sub = await page.evaluate(() => { const e = document.getElementById("subtitles"); return { all: e.textContent, en: e.querySelector("small")?.textContent }; });
fail(/NANDO:/.test(sub.all) && /easy job/.test(sub.en ?? ""), `Nando speaks with an English subtitle (${sub.all})`);

// Away from the açaí stand, a route leads there.
await page.waitForTimeout(800);
s = await state();
fail(s.route > 2 && /Açaí do Arco/.test(s.line), `a route of ${s.route} points and the HUD names the stand (${s.line})`);
const cash0 = s.cash;
await go(s.target);
await press();
s = await state();
fail(s.cash === cash0 - 12 && s.job.step === "task" && s.job.bag.includes("acai"), `the açaí costs R$ 12 and is in the bag (${cash0} → ${s.cash}, ${JSON.stringify(s.job)})`);
await go(s.target);
s = await state();
fail(/Hand over to Caio/.test(s.hint), `at Caio the hint offers the hand-over (${s.hint})`);
await press();
s = await state();
fail(s.job.step === "back" && !s.job.bag.includes("acai"), `handed over: back to Nando (${JSON.stringify(s.job)})`);
const cash1 = s.cash;
await go(s.target); await press();
s = await state();
fail(!s.job && s.cash === cash1 + 350 && s.done.includes("nando-1"), `turned in: +R$ 350 once, nando-1 done (${cash1} → ${s.cash})`);
await press();
s = await state();
fail(s.job?.id === "nando-2", `F again starts nando-2, not a second payout (${JSON.stringify(s.job)}, R$ ${s.cash})`);

// nando-2: the pistol from the Armaria's own panel.
await go(s.target);
s = await state();
fail(/Armaria/.test(s.hint), `at the gun shop F opens the Armaria (${s.hint})`);
const cash2 = s.cash;
await page.evaluate(() => globalThis.__venues.buy(globalThis.__venues.stock.findIndex(r => r.id === "sidearm")));
await page.waitForTimeout(600);
s = await state();
fail(s.cash === cash2 - 400 && s.job.step === "task", `the pistol (R$ 400) meets the need (${cash2} → ${s.cash}, ${JSON.stringify(s.job)})`);
await go(s.target);
s = await state();
fail(s.job.step === "back" && s.job.bag.includes("envelope"), `at Largo da Lapa the envelope is taken (${JSON.stringify(s.job)})`);

// A reload keeps the step in hand, and the look picked on the map.
await page.evaluate(() => { const l = document.getElementById("look"); l.value = "bia"; l.dispatchEvent(new Event("change")); });
await page.waitForTimeout(600);
await page.reload(); await open();
s = await state();
const look = await page.evaluate(() => [...globalThis.__castPeople].find(p => p.kind === "player")?.id);
fail(s.job?.id === "nando-2" && s.job.step === "back" && s.done.includes("nando-1") && look === "bia", `after a reload: ${JSON.stringify(s.job)}, done ${s.done}, look ${look}`);
// Wanted at a turn-in: Nando refuses, the guidance moves to cover, and lying low at a counter (free) runs the star off.
const nandoAt = s.target;
await page.evaluate(() => { globalThis.__heat.add(14); globalThis.__money.wallet.earn(500); });
await page.waitForTimeout(500);
s = await state();
const stars = await page.evaluate(() => globalThis.__heat.stars);
fail(stars > 0 && /Lose the heat/.test(s.target?.text ?? ""), `wanted (${stars}★): the marker goes to cover (${s.target?.text})`);
const cover = s.target;
await go(nandoAt);
s = await state();
const refusedAt = s.cash;
await press();
s = await state();
fail(/Wanted/.test(s.hint) && s.job?.step === "back" && s.cash === refusedAt, `at Nando while wanted: refused (${s.hint})`);
await go(cover);
s = await state();
fail(/Lie low/.test(s.hint), `at cover the hint offers to lie low (${s.hint})`);
const c0 = s.cash; await press();
const still = await page.evaluate(() => globalThis.__heat.stars);
const lying = await page.evaluate(() => [...document.querySelectorAll("#toasts *")].map(t => t.textContent).find(t => /Lying low/.test(t)));
fail(still > 0 && lying, `lay low: taken ("${lying}"), no instant wipe (${still}★ just after F)`);
const lowFor = await page.evaluate(async () => { const t0 = performance.now(); while (globalThis.__heat.stars && performance.now() - t0 < 20000) await new Promise(r => setTimeout(r, 100)); return (performance.now() - t0) / 1000; });
s = await state();
const after = await page.evaluate(() => globalThis.__heat.stars);
// The 1★ clock is 12 s and a few have run already: three times as fast, what is left takes well under 6 s.
fail(after === 0 && lowFor < 6 && s.cash === c0 && /Go back to Nando/.test(s.target?.text ?? ""), `lay low: the star runs off in ${lowFor.toFixed(1)} s (under 6), free, back to Nando (${c0} → ${s.cash}, ${s.target?.text})`);
const cash3 = s.cash;
await go(s.target); await press();
s = await state();
fail(!s.job && s.cash === cash3 + 250, `nando-2 pays R$ 250 (${cash3} → ${s.cash})`);

// nando-3: a picklock, then a stolen car to the garage.
await press();
s = await state();
await go(s.target); await press();
s = await state();
fail(s.job?.id === "nando-3" && s.job.step === "task" && /Steal a car/.test(s.target.text), `the picklock bought; now steal a car (${s.target?.text})`);
const near = s.target;
await go(near, 2500);
const took = await page.evaluate(() => {
  const t = globalThis.__traffic, s = globalThis.__controller.state, d = globalThis.__raceCar.car.pos;
  const c = t.vehiclesNear(s.x, s.z, 200).find(c => c.type !== "bike" && c.type !== "bus" && !c.chase);
  if (!c) return false;
  t.seize(c);
  globalThis.__controller.reset({ x: c.x + Math.cos(c.yaw) * 1.65, z: c.z + Math.sin(c.yaw) * 1.65, yaw: c.yaw }, { x: d.x, z: d.z, yaw: 0 });
  return true;
});
fail(took, "a traffic car close to Mem de Sá");
await press("KeyE");
await page.waitForFunction(() => globalThis.__controller.state.mode === "drive", null, { timeout: 8000 }).catch(() => {});
s = await state();
fail(/Take the car/.test(s.target?.text ?? ""), `in the stolen car the marker moves to the garage (${s.target?.text})`);
// Set the car down at the garage, at rest.
await page.evaluate(({ x, z }) => {
  const car = globalThis.__fleet.current.car, y = globalThis.__groundHeight(x, z) + 1;
  car.body.setTranslation({ x: x + 3, y, z }, true); car.body.setLinvel({ x: 0, y: 0, z: 0 }, true); car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}, s.target);
await page.waitForTimeout(2500);
s = await state();
fail(s.job?.step === "back", `stopped at the garage: back to Nando (${JSON.stringify(s.job)})`);
await press("KeyE");
const cash4 = s.cash;
await page.waitForFunction(() => globalThis.__controller.state.mode === "foot", null, { timeout: 8000 }).catch(() => {});
await go(s.target); await press();
s = await state();
fail(!s.job && s.cash === cash4 + 300 && ["nando-1", "nando-2", "nando-3"].every(id => s.done.includes(id)), `nando-3 pays R$ 300; three jobs done (${cash4} → ${s.cash})`);
fail(!s.target, `Nando has no more work for now (${s.target?.text})`);

// The clubs are closed: walking straight at Pluma Dourada's door for 2.5 s leaves the player outside.
const venusShut = await page.evaluate(() => {
  const r = { x: -1102, z: 7082.95, yaw: 1.362, door: 3.2, d: 22.2 }, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  const lx = r.door, lz = r.d / 2 + 1.6, x = r.x + c * lx + s * lz, z = r.z - s * lx + c * lz, car = globalThis.__raceCar.car;
  globalThis.__controller.reset({ x, z, yaw: -r.yaw }, { x: car.pos.x, z: car.pos.z, yaw: car.yaw });
  return { x, z };
});
await page.waitForTimeout(3000);
await page.keyboard.down("KeyW"); await page.waitForTimeout(2500); await page.keyboard.up("KeyW");
const venusIn = await page.evaluate(() => { const s = globalThis.__controller.state; return { inside: !!globalThis.__venues.rooms.inside(s.x, s.z), moved: 0, x: s.x, z: s.z }; });
fail(!venusIn.inside, `Pluma Dourada is shut: walking at its door leaves the player outside (${JSON.stringify(venusIn)})`);

// New game clears them.
await page.evaluate(() => { globalThis.__controller.setActive(false); document.getElementById("new-game").click(); document.getElementById("new-game").click(); });
await page.waitForTimeout(600);
s = await state();
fail(!s.done.length && /Nando/.test(s.target?.text ?? ""), `New game: no jobs done, Nando has work again (${s.done})`);

await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : "\nall jobs checks passed");
process.exit(failures.length ? 1 : 0);
