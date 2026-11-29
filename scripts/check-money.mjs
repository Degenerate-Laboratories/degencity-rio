// The money loop in the running game (dev server on BASE), solo. Checks that:
// - the player starts with R$ 100, bare hands and every weapon locked;
// - a walker who fights back, punched, squares up and takes the player's health down;
// - a walker killed leaves a green stack within 9 s, and walking onto it pays what it holds;
// - F with a gun drawn robs the walker in front, who drops cash at its feet; Q puts the gun away;
// - F at the gun shop opens its counter, a click buys a gun or two magazines for one owned, and what costs too much
//   is greyed out; F closes it;
// - the club's four dancers are on the stage, and a tip there costs R$ 20;
// - F at Gerente Duda starts a delivery, which pays once picked up and dropped off;
// - at the paint booth, with two stars, F is refused while the police can see the car, and once out of sight it
//   repaints the car, charges 150 + 250 per star and clears the stars;
// - knocked down, the player wakes 2.6 s later with the hospital bill paid, no weapons and full health;
// - the soft account: cash, weapons and rounds come back after a reload, and New game on the map starts again.
// Usage: node scripts/check-money.mjs [base url] [screenshot dir] [--headed]
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), plain = args.filter(a => !a.startsWith("--"));
const base = plain[0] ?? "http://127.0.0.1:5173", out = plain[1];
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: !args.includes("--headed"), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
const failures = [], fail = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) failures.push(text); };
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on("pageerror", e => { console.log("page error\n" + (e.stack || String(e)).split("\n").slice(0, 12).join("\n")); failures.push("page error: " + String(e).slice(0, 200)); });
await page.goto(`${base}/?solo&time=11&weather=clear`);
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__money && globalThis.__venues && globalThis.__heat && globalThis.__controller, null, { timeout: 60000 });
await page.waitForTimeout(5000);

const shot = name => out ? page.screenshot({ path: `${out}/${name}.png` }) : undefined;
const hint = () => page.evaluate(() => document.getElementById("hint").textContent);
const toasts = () => page.evaluate(() => [...document.querySelectorAll("#toasts div")].map(d => d.textContent));
const cash = () => page.evaluate(() => globalThis.__money.wallet.cash);
// On foot at x,z facing tx,tz (forward is sin, -cos of the heading); the car stays where it is unless given.
const stand = (x, z, tx, tz, car) => page.evaluate(([x, z, tx, tz, car]) => {
  const c = globalThis.__raceCar.car;
  globalThis.__controller.reset({ x, z, yaw: Math.atan2(tx - x, -(tz - z)) }, car ?? { x: c.pos.x, z: c.pos.z, yaw: c.yaw });
}, [x, z, tx, tz, car]);
// A point in a venue's own frame, in the world.
const local = (venue, x, z) => page.evaluate(([venue, x, z]) => {
  const g = globalThis.__venues.group.getObjectByName(venue), v = g.position.clone().set(x, 0, z);
  g.localToWorld(v); return { x: v.x, z: v.z };
}, [venue, x, z]);
// A calm street walker that fights back or not, brought to `metres` in front of the player and facing it, held there
// by its route, once its body is drawn.
const bring = async (fighter, metres) => page.evaluate(async ([fighter, metres]) => {
  const me = globalThis.__controller.state, cam = globalThis.__camera, look = cam.getWorldDirection(cam.position.clone()), f = Math.hypot(look.x, look.z);
  const d = p => Math.hypot(p.position.x - me.x, p.position.z - me.z), fights = globalThis.__money.fights;
  const person = [...globalThis.__castPeople].filter(p => p.kind === "street" && p.health > 0 && p.ped && !p.ped.external && p.ped.state === "walk" && p.ped.spawn.look >= 0
    && (!p.ped.mood || p.ped.mood === "returning") && fights(p.ped.spawn.look) === fighter && d(p) < 150).sort((a, b) => d(a) - d(b))[0];
  if (!person) return;
  const ped = person.ped, x = me.x + look.x / f * metres, z = me.z + look.z / f * metres;
  Object.assign(ped, { x, z, heading: Math.atan2(me.x - x, -(me.z - z)) }); Object.assign(ped.spawn, { ax: x, bx: x, az: z, bz: z });
  for (let t = 0; t < 50 && !(person.actor && d(person) < metres + .3); t++) await new Promise(r => setTimeout(r, 100));
  globalThis.__picked = person;
  return { look: ped.spawn.look, drawn: !!person.actor, off: d(person) };
}, [fighter, metres]);

// Entry.
const entry = await page.evaluate(() => {
  const g = globalThis.__gun, cards = g.weapons();
  return { held: cards[g.held].id, locked: cards.filter(c => c.locked).length, slots: cards.length, firearm: g.firearm, cash: globalThis.__money.wallet.cash,
    dataset: document.querySelector("canvas").dataset.cash, hud: document.getElementById("cash").textContent, aim: document.getElementById("aim").hidden };
});
fail(entry.held === "unarmed" && entry.locked === entry.slots - 1 && !entry.firearm && entry.aim, `unarmed start, ${entry.locked} of ${entry.slots} slots locked, no crosshair`);
fail(entry.cash === 100 && entry.dataset === "100" && entry.hud === "R$ 100", `R$ 100 to start (${entry.hud}, dataset ${entry.dataset})`);
await page.keyboard.press("3");
fail(await page.evaluate(() => globalThis.__gun.held) === 0, "a number key does nothing while the slot is locked");

// Mugging with a gun drawn, through F.
await page.evaluate(() => globalThis.__gun.grant("sidearm"));
const victim = await bring(false, 1.8);
console.log("     victim", JSON.stringify(victim));
await page.waitForTimeout(400);
fail(!!victim && (await hint()).includes("Assaltar"), `a walker in front: the hint reads "${await hint()}"`);
const stacks0 = await page.evaluate(() => globalThis.__money.drops.stacks.length);
await page.keyboard.press("KeyF");
const mug = await page.evaluate(async n => {
  const person = globalThis.__picked, ped = person.ped;
  for (let t = 0; t < 40; t++) {
    await new Promise(r => setTimeout(r, 100));
    const stacks = globalThis.__money.drops.stacks;
    if (stacks.length > n) { const s = stacks.at(-1); return { amount: s.amount, off: Math.hypot(s.x - ped.x, s.z - ped.z), mood: ped.mood, t: t / 10 }; }
  }
  return { mood: ped.mood };
}, stacks0);
fail(mug.amount >= 20 && mug.amount <= 90 && mug.off < 1.5, `F robs the walker held at gunpoint: R$ ${mug.amount} dropped ${mug.off?.toFixed(2)} m from its feet after ${mug.t} s (${mug.mood})`);
await page.keyboard.press("KeyQ");
fail(await page.evaluate(() => globalThis.__gun.held === 0 && !globalThis.__gun.firearm && globalThis.__gun.owns("sidearm")), "Q puts the gun away and keeps it");

// A punch on one who fights back.
await page.waitForTimeout(3000);
await page.evaluate(() => { const me = globalThis.__controller.state; for (const c of globalThis.__traffic.near(me.x, me.z, 60)) { globalThis.__traffic.seize(c); globalThis.__traffic.retire(c); } });
const foe = await bring(true, 1.0);
console.log("     fighter", JSON.stringify(foe));
await page.waitForTimeout(400);
const punch = !foe ? { hit: "" } : await page.evaluate(async () => {
  const person = globalThis.__picked, heat = globalThis.__heat, p = person.position;
  const hit = globalThis.__gun.punch({ x: p.x, y: p.y + 1.2, z: p.z });
  const after = { hit, health: person.health, mood: person.ped.mood };
  // Its mood when its first swing lands: a car running someone down near by reads as gunfire and ends a brawl.
  let lowest = heat.health, still;
  for (let t = 0; t < 50; t++) { await new Promise(r => setTimeout(r, 100)); if (heat.health < lowest && still === undefined) still = person.ped.mood; lowest = Math.min(lowest, heat.health); }
  return { ...after, lowest, still };
});
fail(!!foe && punch.hit.startsWith("body") && punch.health < 100 && punch.health > 0, `a jab lands (${punch.hit}, health ${punch.health})`);
fail(punch.mood === "brawling" && punch.still === "brawling", `the walker squares up (${punch.mood}, ${punch.still} when its first swing lands)`);
fail(punch.lowest < 100, `its swings take the player's health to ${Math.round(punch.lowest)}`);

// Kills: the brawler and two others near by. Each pays R$ 5–60, though one in six carries nothing.
const kill = await page.evaluate(() => {
  const me = globalThis.__controller.state, street = globalThis.__street, d = p => Math.hypot(p.x - me.x, p.z - me.z);
  const dead = [globalThis.__picked.ped, ...street.peds.filter(p => p !== globalThis.__picked.ped && p.state === "walk" && !p.external && p.spawn.look >= 0 && d(p) < 80).sort((a, b) => d(a) - d(b)).slice(0, 2)];
  for (const p of dead) globalThis.__injuries.hitPed(p, { x: p.x, y: p.y + 1.3, z: p.z }, { x: 1, y: 0, z: 0 }, 500);
  return { killed: dead.filter(p => p.state === "ragdoll").length, stacks: globalThis.__money.drops.stacks.length, at: performance.now() };
});
const dropped = await page.waitForFunction(n => globalThis.__money.drops.stacks.length > n, kill.stacks, { timeout: 9000 }).then(() => true, () => false);
const wait = await page.evaluate(at => (performance.now() - at) / 1000, kill.at);
fail(kill.killed === 3 && dropped, `${kill.killed} killed, a stack on the ground ${wait.toFixed(1)} s later`);
if (dropped) {
  const stack = await page.evaluate(n => globalThis.__money.drops.stacks.at(-1), kill.stacks);
  // Seen from the side away from the car.
  const car = await page.evaluate(() => ({ x: globalThis.__raceCar.car.pos.x, z: globalThis.__raceCar.car.pos.z })), away = Math.atan2(stack.z - car.z, stack.x - car.x);
  await stand(stack.x + Math.cos(away) * 3, stack.z + Math.sin(away) * 3, stack.x, stack.z); await page.waitForTimeout(900);
  await shot("money-stack");
  const before = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, stacks: globalThis.__money.drops.stacks }));
  await stand(stack.x, stack.z, stack.x, stack.z - 1); await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, stacks: globalThis.__money.drops.stacks, dataset: document.querySelector("canvas").dataset.cash,
    toast: [...document.querySelectorAll("#toasts .cash")].map(d => d.textContent) }));
  const gone = before.stacks.filter(s => !after.stacks.some(a => a.x === s.x && a.z === s.z)), took = gone.reduce((n, s) => n + s.amount, 0);
  fail(gone.some(s => s.x === stack.x && s.z === stack.z) && after.cash === before.cash + took && after.dataset === String(after.cash) && after.toast.includes("+R$ " + stack.amount),
    `walking onto it pays R$ ${took}: ${before.cash} → ${after.cash} (${after.toast.join(" | ")})`);
}

// The gun shop, through F and the counter's buttons.
const gunRing = await page.evaluate(() => globalThis.__venues.spots.gun), shop = await local("Armaria Tiro Certo", 0, 0), front = await local("Armaria Tiro Certo", 0, 10);
await stand(front.x, front.z, shop.x, shop.z); await page.waitForTimeout(1500);
await shot("money-gun-shop");
await stand(gunRing.x, gunRing.z, shop.x, shop.z); await page.waitForTimeout(500);
fail((await hint()).includes("Armaria"), `at the gun shop the hint reads "${await hint()}"`);
await page.evaluate(() => globalThis.__money.wallet.earn(2000));
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
const counter = await page.evaluate(() => ({ open: !document.getElementById("shop").hidden, rows: [...document.querySelectorAll("#shop button")].map(b => ({ name: b.querySelector("b").textContent, note: b.querySelector("small").textContent, disabled: b.disabled })) }));
fail(counter.open && counter.rows.length === 7, `F opens the counter (${counter.rows.map(r => r.name).join(", ")})`);
fail(counter.rows[1]?.note.startsWith("Munição") && !counter.rows[1].disabled, `the pistol already owned sells ammunition (${counter.rows[1]?.note})`);
fail(counter.rows[6]?.disabled && !counter.rows[2]?.disabled, "what costs more than the cash in hand is greyed out");
await shot("money-gun-panel");
let s0 = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, reserve: globalThis.__gun.weapons().find(c => c.id === "pistol").reserve }));
await page.click('#shop button[data-i="2"]'); await page.waitForTimeout(200);
let s1 = await page.evaluate(() => { const g = globalThis.__gun, c = g.weapons()[g.held]; return { cash: globalThis.__money.wallet.cash, owns: g.owns("compact"), held: c.name, ammo: g.ammo, magazine: c.magazine }; });
fail(s1.owns && s1.cash === s0.cash - 1200 && s1.held === "Sub Mosquito" && s1.ammo === s1.magazine, `a click buys the Sub Mosquito for R$ 1.200, loaded and in hand (${JSON.stringify(s1)})`);
await page.click('#shop button[data-i="1"]'); await page.waitForTimeout(200);
s1 = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, reserve: globalThis.__gun.weapons().find(c => c.id === "pistol").reserve, magazine: globalThis.__gun.weapons().find(c => c.id === "pistol").magazine }));
fail(s1.cash === s0.cash - 1250 && s1.reserve === s0.reserve + 2 * s1.magazine, `two pistol magazines for R$ 50 (spare ${s0.reserve} → ${s1.reserve})`);
await page.keyboard.press("KeyF"); await page.waitForTimeout(200);
fail(await page.evaluate(() => document.getElementById("shop").hidden && !document.getElementById("map").open), "F closes the counter");

// The club: dancers on the stage, and a tip.
const stage = await local("Lua Vermelha", -6, 3.6), view = await local("Lua Vermelha", -4, 17);
await stand(view.x, view.z, stage.x, stage.z);
const dancers = await page.waitForFunction(() => [...globalThis.__castPeople].filter(p => p.kind === "dancer" && p.actor).length === 4, null, { timeout: 30000 }).then(() => true, () => false);
await page.waitForTimeout(1500);
fail(dancers, "four dancers on the club's stage");
await shot("money-club-stage");
const tip = await page.evaluate(() => globalThis.__venues.spots.stage);
await stand(tip.x, tip.z, stage.x, stage.z); await page.waitForTimeout(400);
s0 = await cash();
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 - 20 && (await toasts()).some(t => t.startsWith("Gorjeta")), "a tip at the stage costs R$ 20");

// A delivery for Gerente Duda.
const duda = await page.evaluate(() => globalThis.__venues.spots.duda);
await stand(duda.x, duda.z, stage.x, stage.z); await page.waitForTimeout(400);
fail((await hint()).includes("Pedir trampo"), `at Duda the hint reads "${await hint()}"`);
await page.keyboard.press("KeyF"); await page.waitForTimeout(400);
let job = await page.evaluate(() => globalThis.__money.jobs.current);
fail(job?.stage === "pickup", `F at Duda starts a job: ${JSON.stringify(job)}`);
if (job) {
  const leg = async (radius, name) => {
    // 25 m off along a clear line, so the light shows.
    const to = job.target, from = await page.evaluate(to => {
      const free = (x, z) => !globalThis.__carBlocked(x, z, .5);
      for (let a = 0; a < 6.28; a += .2) if ([.2, .4, .6, .8, 1].every(k => free(to.x + Math.cos(a) * 25 * k, to.z + Math.sin(a) * 25 * k))) return { x: to.x + Math.cos(a) * 25, z: to.z + Math.sin(a) * 25 };
      return { x: to.x - 25, z: to.z };
    }, to);
    await stand(from.x, from.z, to.x, to.z); await page.waitForTimeout(4000);
    job = await page.evaluate(() => globalThis.__money.jobs.current);
    if (name) await shot(name);
    await stand(job.target.x - radius + .5, job.target.z, job.target.x, job.target.z); await page.waitForTimeout(600);
  };
  await leg(4, "money-delivery");
  job = await page.evaluate(() => globalThis.__money.jobs.current);
  fail(job?.stage === "dropoff", `picked up: ${JSON.stringify(job)}`);
  if (job) {
    const pay = job.pay; s0 = await cash();
    await leg(5);
    const done = await page.evaluate(() => ({ job: globalThis.__money.jobs.current, cash: globalThis.__money.wallet.cash, line: document.getElementById("job").hidden }));
    fail(!done.job && done.cash === s0 + pay && done.line && (await toasts()).some(t => t === "Entrega feita · +R$ " + pay.toLocaleString("pt-BR")), `delivered: R$ ${s0} → ${done.cash} (+${pay})`);
  }
}

// The paint booth in Copacabana, in the car, with two stars.
const paint = await page.evaluate(() => globalThis.__venues.spots.paint);
const colours = () => page.evaluate(() => { const c = new Set(); globalThis.__raceCar.car && globalThis.__camera.parent.traverse(n => { for (const m of [n.material ?? []].flat()) if (m.clearcoat === 1) c.add(m.color.getHexString()); }); return [...c].sort().join(); });
await page.evaluate(p => { const c = globalThis.__raceCar.car; globalThis.__controller.reset({ x: p.x - .61, z: p.z + 2.53, yaw: 1.808 }, { x: p.x, z: p.z, yaw: 1.808 }); }, paint);
await page.waitForTimeout(5000);
await page.evaluate(p => { for (const c of globalThis.__traffic.near(p.x, p.z, 40)) { globalThis.__traffic.seize(c); globalThis.__traffic.retire(c); } }, paint);
await page.keyboard.press("KeyE"); await page.waitForTimeout(1500);
await page.keyboard.down("Space");
fail(await page.evaluate(() => globalThis.__controller.state.mode) === "drive", "in the car at the paint booth");
await shot("money-paint");
await page.evaluate(() => { globalThis.__heat.add(13); globalThis.__money.wallet.earn(1000); }); await page.waitForTimeout(400);
const paint0 = await colours();
fail(await page.evaluate(() => globalThis.__heat.stars) === 2 && (await hint()).includes("Pintar R$ 650"), `two stars: the hint reads "${await hint()}"`);
s0 = await cash();
await page.evaluate(() => globalThis.__heat.spot());
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 && await page.evaluate(() => globalThis.__heat.stars) === 2 && (await toasts()).some(t => t.startsWith("Estão te vendo")), "refused while the police can see the car");
// Out of sight: no unit or officer has eyes on the car for 2 s.
const hidden = await page.waitForFunction(() => globalThis.__heat.searching, null, { timeout: 40000 }).then(() => true, () => false);
await page.keyboard.press("KeyF"); await page.waitForTimeout(500);
const painted = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, stars: globalThis.__heat.stars, units: globalThis.__heat.units }));
const paint1 = await colours();
fail(hidden && painted.cash === s0 - 650 && painted.stars === 0 && painted.units === 0, `out of sight it paints for R$ 650 and the stars go (${JSON.stringify(painted)})`);
fail(paint1 !== paint0, `the car takes a new colour (${paint0} → ${paint1})`);
await page.waitForTimeout(2500);
await shot("money-paint-after");
await page.keyboard.up("Space");

// Knocked down: the bill, the weapons, and a fresh start.
await page.evaluate(() => globalThis.__money.wallet.earn(3000));
const pre = await cash(), bill = Math.min(pre, Math.max(100, Math.round(pre * .1)));
await page.evaluate(() => globalThis.__heat.hurt(999)); await page.waitForTimeout(500);
const notice = await page.evaluate(() => document.getElementById("down").textContent);
await shot("money-down");
fail(notice.includes(`Hospital · −R$ ${bill.toLocaleString("pt-BR")} · armas perdidas`), `the notice: "${notice}"`);
await page.waitForTimeout(2800);
const woke = await page.evaluate(() => { const g = globalThis.__gun; return { cash: globalThis.__money.wallet.cash, held: g.held, locked: g.weapons().filter(c => c.locked).length, slots: g.weapons().length,
  owns: g.owns("compact") || g.owns("sidearm"), health: globalThis.__heat.health, hidden: document.getElementById("down").hidden }; });
fail(woke.cash === pre - bill, `the hospital bills R$ ${bill}: ${pre} → ${woke.cash}`);
fail(woke.held === 0 && !woke.owns && woke.locked === woke.slots - 1, `every weapon lost (${woke.locked} locked, holding slot ${woke.held})`);
fail(woke.health === 100 && woke.hidden, `awake at full health (${woke.health})`);

// The soft account: a reload brings back the cash, the pistol and its rounds, with fists out.
await page.evaluate(() => { globalThis.__gun.grant("sidearm"); globalThis.__money.wallet.earn(77); globalThis.__heat.add(13); });
await page.waitForFunction(() => globalThis.__heat.stars === 2, null, { timeout: 5000 });
const kept = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, kit: globalThis.__gun.kit() }));
await page.waitForTimeout(800);
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rio-save")));
fail(stored?.cash === kept.cash && stored.kit.length === 1 && typeof stored.key === "string", `saved in this browser (${JSON.stringify(stored)})`);
await page.reload();
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__money && globalThis.__gun, null, { timeout: 60000 });
const back = await page.evaluate(() => ({ stars: globalThis.__heat.stars, cash: globalThis.__money.wallet.cash, hud: document.getElementById("cash").textContent, kit: globalThis.__gun.kit(), held: globalThis.__gun.held,
  key: JSON.parse(localStorage.getItem("rio-save")).key }));
fail(back.cash === kept.cash && back.hud.includes(kept.cash.toLocaleString("pt-BR")) && JSON.stringify(back.kit) === JSON.stringify(kept.kit) && back.held === 0 && back.key === stored.key,
  `a reload brings it back (R$ ${back.cash}, ${JSON.stringify(back.kit)}, holding slot ${back.held})`);
fail(back.stars === 2, `and the two stars with it: a reload is no escape (${back.stars})`);
// A reload during the knockdown notice still pays the bill and loses the gun.
await page.evaluate(() => globalThis.__heat.immortal = false);
const before = await cash(), owed = Math.min(before, Math.max(100, Math.round(before * .1)));
await page.evaluate(() => globalThis.__heat.hurt(999)); await page.waitForTimeout(300);
await page.reload();
await page.waitForFunction(() => document.querySelector("canvas")?.dataset.ready === "true", null, { timeout: 240000 });
await page.click("#play");
await page.waitForFunction(() => globalThis.__money && globalThis.__gun, null, { timeout: 60000 });
const after = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, owns: globalThis.__gun.owns("sidearm") }));
fail(after.cash === before - owed && !after.owns, `a reload while knocked down still bills R$ ${owed} and takes the gun (${before} → ${after.cash})`);
await page.evaluate(() => globalThis.__gun.grant("sidearm"));
// New game: the first click asks, the second starts over.
await page.keyboard.press("KeyM"); await page.waitForTimeout(400);
await page.click("#new-game"); await page.waitForTimeout(200);
const asked = await page.evaluate(() => globalThis.__money.wallet.cash);
await page.click("#new-game"); await page.waitForTimeout(400);
const fresh = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, owns: globalThis.__gun.owns("sidearm"), saved: JSON.parse(localStorage.getItem("rio-save")) }));
fail(asked === after.cash && fresh.cash === 100 && !fresh.owns && fresh.saved.cash === 100 && fresh.saved.kit.length === 0, `New game asks once, then starts over (${JSON.stringify(fresh)})`);

await browser.close();
if (failures.length) { console.error("\n" + failures.join("\n")); process.exit(1); }
