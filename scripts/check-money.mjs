// The money loop in the running game (dev server on BASE), solo. Checks that:
// - the player starts with R$ 100, bare hands and every weapon locked;
// - a walker who fights back, punched, squares up and takes the player's health down;
// - a walker killed leaves a green stack within 9 s, and walking onto it pays what it holds;
// - a click throws the next strike of the chain, which lands at its clip's contact and not before, and the one hit reels
//   with a reaction clip; a fist that finishes someone drops them with the knockdown clip before they lie as a body;
// - F with a gun drawn robs the walker in front, who drops cash at its feet; Q puts the gun away;
// - F at the gun shop opens its counter, a click buys a gun or two magazines for one owned, and what costs too much
//   is greyed out; F closes it;
// - Farol do Lido: its glass front stops the player beside the door, in through the door, a prato feito at the counter
//   costs R$ 15 and brings health back to full, and out again; a woman on its corner whose skin has a middle finger
//   only still closes her hands into fists;
// - F at Gerente Duda, in Farol do Lido, starts a delivery, which pays once picked up and dropped off;
// - inside the Farol with three stars: the helicopter comes but cannot see the player, and the clock that loses stars
//   stands still while nobody sees them; once outside the helicopter sees them;
// - Pluma Dourada: its front wall stops the player beside the door, in through it, four dancers on the stage, a tip there
//   costs R$ 20, and out again; a brawler follows the player in through the door and the curtain; Restart on the map
//   from inside puts the player back outside;
// - Clube Órion: in through its door (the hall's back wall stops the player) and the hall's curtain, a dose of whisky
//   at the bar costs R$ 50 and brings health back to full, and out again;
// - at the paint booth, with two stars, F is refused while the police can see the car, and once out of sight it
//   repaints the car, charges 500 + 500 per star and clears the stars;
// - knocked down inside the lounge, the player wakes 2.6 s later outside with the hospital bill paid, no weapons and
//   full health;
// - each venue is a map stop: fast travel lands the player outside its door, facing it and clear of walls, with the car
//   on a road near by, in the right district; in through the door, the counter's prompt shows, and Restart returns there;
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
// ?clubs: the nightclubs are off by default (src/content/flags.ts); this check covers them.
await page.goto(`${base}/?solo&time=11&weather=clear&clubs`);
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
  // One on its way back to its route would walk off along its trail.
  Object.assign(ped, { x, z, heading: Math.atan2(me.x - x, -(me.z - z)), mood: undefined, trail: undefined }); Object.assign(ped.spawn, { ax: x, bx: x, az: z, bz: z });
  for (let t = 0; t < 50 && !(person.actor && d(person) < metres + .3); t++) await new Promise(r => setTimeout(r, 100));
  globalThis.__picked = person;
  return { look: ped.spawn.look, drawn: !!person.actor, off: d(person) };
}, [fighter, metres]);

const inside = () => page.evaluate(() => { const s = globalThis.__controller.state; return globalThis.__venues.rooms.inside(s.x, s.z); });
// Where the player stands in a venue's own frame.
const there = venue => page.evaluate(venue => { const s = globalThis.__controller.state, v = globalThis.__venues.group.getObjectByName(venue).worldToLocal(globalThis.__camera.position.clone().set(s.x, 0, s.z)); return { x: v.x, z: v.z }; }, venue);
const walk = async (ms, key = "KeyW") => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
// Walk at a venue's front beside its door, from 13 m out: where the wall stops the player.
const bump = async (venue, x) => {
  const from = await local(venue, x, 13), to = await local(venue, x, 0);
  await stand(from.x, from.z, to.x, to.z); await page.waitForTimeout(1500); await walk(3500);
  return { ...await there(venue), inside: await inside() };
};
const calm = () => page.evaluate(() => { const me = globalThis.__controller.state; for (const c of globalThis.__traffic.near(me.x, me.z, 80)) { globalThis.__traffic.seize(c); globalThis.__traffic.retire(c); } });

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
fail(!!victim && (await hint()).includes("Rob"), `a walker in front: the hint reads "${await hint()}"`);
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

// Fists through the mouse: a click on a calm walker throws the chain's first strike, timed frame by frame. First the
// robbery's fright dies down, or the one brought here could catch it from a runner and go.
await page.waitForTimeout(3000);
await calm();
const boxer = await bring(true, 1.0);
console.log("     boxer", JSON.stringify(boxer));
await page.click("canvas"); await page.waitForFunction(() => document.pointerLockElement === document.querySelector("canvas"));
await page.waitForTimeout(1200);
const watch = page.evaluate(async () => {
  const person = globalThis.__picked, g = globalThis.__gun, h0 = person.health, n0 = g.thrown.n, frame = () => new Promise(r => requestAnimationFrame(r));
  let before = 0, at, dt = 0, last = performance.now();
  for (let t = 0; t < 90 && at === undefined; t++) {
    await frame(); const now = performance.now(); dt = Math.max(dt, (now - last) / 1000); last = now;
    if (g.thrown.n === n0) continue;
    if (person.health < h0) at = g.thrown.ago; else before = g.thrown.ago;
  }
  await new Promise(r => setTimeout(r, 150));
  return { name: g.thrown.name, contact: g.thrown.contact, before: +before.toFixed(3), at: at && +at.toFixed(3), dt: +dt.toFixed(3), react: person.react?.clip, clip: person.actor?.clip };
});
await page.waitForTimeout(50); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
const strike = await watch;
await shot("money-fist-reel");
fail(!!boxer && strike.at !== undefined && strike.before < strike.contact && strike.at >= strike.contact - .02 && strike.at < strike.contact + strike.dt + .05,
  `a click throws a ${strike.name} that lands at its contact (${strike.contact} s): unhurt at ${strike.before} s, hit at ${strike.at} s (frames up to ${strike.dt} s)`);
fail(/^(head[SLRB]|headBig|gut|gutBig|body|kidney|liver)$/.test(strike.react ?? "") && strike.clip === strike.react, `the one hit reels with a reaction clip (${strike.react}, playing ${strike.clip})`);
const ko = await page.evaluate(async () => {
  // A cross to the body as the player's fist lands it, on one left with 2 health.
  const person = globalThis.__picked, p = person.position, me = globalThis.__controller.state, d = Math.hypot(p.x - me.x, p.z - me.z); person.health = 2;
  const hit = globalThis.__injuries.hit(person, { x: p.x, y: p.y + 1.2, z: p.z }, { x: (p.x - me.x) / d, y: 0, z: (p.z - me.z) / d }, 12, false, { quiet: true, blunt: true, zone: "body", strike: "cross" });
  await new Promise(r => setTimeout(r, 350));
  const falling = { hit, health: person.health, ground: person.ped?.ground, clip: person.actor?.clip, state: person.ped?.state };
  return falling;
});
await shot("money-fist-ko");
await page.waitForTimeout(1500);
ko.after = await page.evaluate(() => globalThis.__picked.ped?.state);
fail(ko.health === 0 && ko.ground === "ko" && ko.clip === "ko" && ko.state === "walk", `a fist that finishes it plays the knockdown first (${JSON.stringify(ko)})`);
fail(ko.after === "ragdoll" || ko.after === "down", `then it lies as a body (${ko.after})`);
await page.evaluate(() => document.exitPointerLock());

// A punch on one who fights back.
await page.waitForTimeout(3000);
await calm();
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
fail(counter.rows[1]?.note.startsWith("Ammo") && !counter.rows[1].disabled, `the pistol already owned sells ammunition (${counter.rows[1]?.note})`);
fail(counter.rows[6]?.disabled && !counter.rows[2]?.disabled, "what costs more than the cash in hand is greyed out");
await shot("money-gun-panel");
let s0 = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, reserve: globalThis.__gun.weapons().find(c => c.id === "pistol").reserve }));
await page.click('#shop button[data-i="2"]'); await page.waitForTimeout(200);
let s1 = await page.evaluate(() => { const g = globalThis.__gun, c = g.weapons()[g.held]; return { cash: globalThis.__money.wallet.cash, owns: g.owns("compact"), held: c.name, ammo: g.ammo, magazine: c.magazine }; });
fail(s1.owns && s1.cash === s0.cash - 1200 && s1.held === "Mosquito SMG" && s1.ammo === s1.magazine, `a click buys the Mosquito SMG for R$ 1.200, loaded and in hand (${JSON.stringify(s1)})`);
await page.click('#shop button[data-i="1"]'); await page.waitForTimeout(200);
s1 = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, reserve: globalThis.__gun.weapons().find(c => c.id === "pistol").reserve, magazine: globalThis.__gun.weapons().find(c => c.id === "pistol").magazine }));
fail(s1.cash === s0.cash - 1250 && s1.reserve === s0.reserve + 2 * s1.magazine, `two pistol magazines for R$ 50 (spare ${s0.reserve} → ${s1.reserve})`);
await page.keyboard.press("KeyF"); await page.waitForTimeout(200);
fail(await page.evaluate(() => document.getElementById("shop").hidden && !document.getElementById("map").open), "F closes the counter");

// Farol do Lido: the glass front, the door, a prato feito at the counter.
const front0 = await bump("Farol do Lido", 8.3);
fail(!front0.inside && front0.z > 8.5 && front0.z < 9.6, `the Farol's glass front stops the player beside the door (z ${front0.z.toFixed(2)})`);
const farolIn = await local("Farol do Lido", 0, 13), farolHall = await local("Farol do Lido", 0, 0);
await stand(farolIn.x, farolIn.z, farolHall.x, farolHall.z); await page.waitForTimeout(1500);
await shot("money-farol-door");
await walk(4000);
fail(await inside(), "walks in through the Farol's door");
const bar = await local("Farol do Lido", -8.6, 1.6), meal = await page.evaluate(() => globalThis.__venues.spots.meal);
await stand(meal.x, meal.z, bar.x, bar.z); await page.waitForTimeout(3000);
await page.evaluate(() => globalThis.__heat.hurt(40)); await page.waitForTimeout(300);
s0 = await cash();
fail((await hint()).includes("Plate lunch R$ 15"), `at the counter the hint reads "${await hint()}"`);
await shot("money-farol-counter");
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 - 15 && await page.evaluate(() => globalThis.__heat.health) === 100, "a prato feito costs R$ 15 and brings health back to full");
const farolDoor = await local("Farol do Lido", 0, 4);
await stand(farolDoor.x, farolDoor.z, farolIn.x, farolIn.z); await page.waitForTimeout(300); await walk(4000);
fail(!await inside(), "walks out through the Farol's door");
// A skin with a middle finger only (the corner's umbrella seller) still closes its hands: the fingertips come back into
// the palm, mean distance along the hand from the wrist, open and clenched.
await page.waitForFunction(() => [...globalThis.__castPeople].some(p => p.id === "local-umbrella-seller" && p.actor), null, { timeout: 20000 }).catch(() => {});
const mitten = await page.evaluate(() => {
  const a = [...globalThis.__castPeople].find(p => p.id === "local-umbrella-seller" && p.actor)?.actor, V = globalThis.__camera.position.constructor, M = globalThis.__camera.matrix.constructor;
  if (!a || a.bone("leftIndexProximal")) return;
  const along = side => {
    const hand = a.bone(side + "Hand"), v = new V(); let sum = 0, n = 0; a.root.updateMatrixWorld(true);
    a.root.traverse(m => {
      if (!m.isSkinnedMesh) return;
      for (const b of m.skeleton.bones) b.updateWorldMatrix(true, false);
      const h = m.skeleton.bones.indexOf(hand), k = m.skeleton.bones.indexOf(a.bone(side + "MiddleProximal")); if (h < 0 || k < 0) return;
      const bind = new M().copy(m.skeleton.boneInverses[h]).invert(), at = new V().setFromMatrixPosition(bind), axis = new V().setFromMatrixPosition(new M().copy(m.skeleton.boneInverses[k]).invert()).sub(at), r = axis.length();
      // Skinned by hand from the bones alone, then into the hand's frame as bound: no mesh or parent transform enters.
      const back = new M().multiplyMatrices(bind, new M().copy(hand.matrixWorld).invert()), pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      for (let i = 0; i < pos.count; i++) {
        const p0 = new V().fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix), b = p0.clone().sub(at), t = b.dot(axis) / r / r;
        if (t < 1.35 || t > 2.2 || b.addScaledVector(axis, -t).length() > .8 * r) continue;
        v.set(0, 0, 0);
        for (let k = 0; k < 4; k++) { const j = si.getComponent(i, k), w = sw.getComponent(i, k); if (w) v.addScaledVector(p0.clone().applyMatrix4(m.skeleton.boneInverses[j]).applyMatrix4(m.skeleton.bones[j].matrixWorld), w); }
        sum += v.applyMatrix4(back).sub(at).dot(axis) / r; n++;
      }
    });
    return sum / Math.max(1, n);
  };
  a.fist(false); const open = ["left", "right"].map(along); a.fist(true); const shut = ["left", "right"].map(along); a.fist(false);
  return { open: open.map(x => +x.toFixed(3)), shut: shut.map(x => +x.toFixed(3)) };
});
fail(!!mitten && mitten.shut.every((x, i) => x < mitten.open[i] * .7), `a hand with one finger rigged closes into a fist (fingertips ${JSON.stringify(mitten)} m along the hand)`);

// A delivery for Gerente Duda.
const duda = await page.evaluate(() => globalThis.__venues.spots.duda), desk = await local("Farol do Lido", 2.6, -4.3);
await stand(duda.x, duda.z, desk.x, desk.z); await page.waitForTimeout(400);
fail((await hint()).includes("Ask for work"), `at Duda the hint reads "${await hint()}"`);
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
    const done = await page.evaluate(() => ({ job: globalThis.__money.jobs.current, cash: globalThis.__money.wallet.cash, line: (j => j.hidden || !/DELIVER|PICK UP/.test(j.textContent))(document.getElementById("job")) }));
    fail(!done.job && done.cash === s0 + pay && done.line && (await toasts()).some(t => t === "Delivered · +R$ " + pay.toLocaleString("pt-BR")), `delivered: R$ ${s0} → ${done.cash} (+${pay})`);
  }
}

// Three stars inside the Farol: the helicopter comes but cannot see in, and the stars stay while the player is unseen.
const room = await local("Farol do Lido", 3, -1), beach = await local("Farol do Lido", 0, 20);
await stand(room.x, room.z, farolIn.x, farolIn.z); await page.waitForTimeout(1500);
await page.evaluate(() => { globalThis.__heat.immortal = true; globalThis.__heat.add(50); });
const watched = [];
for (let i = 0; i < 44; i++) {
  await page.waitForTimeout(500);
  watched.push(await page.evaluate(() => { const c = globalThis.__chopper, h = globalThis.__heat, s = globalThis.__controller.state, p = c.position;
    return { stars: h.stars, clearing: h.clearing, searching: h.searching, spotted: c.spotted, d: p ? Math.hypot(p.x - s.x, p.z - s.z) : 999, inside: globalThis.__venues.rooms.inside(s.x, s.z) }; }));
}
// One slow frame may tick the clock before the room counts the player inside; standing still means no more than that.
const over = watched.filter(w => w.d < 60), hiding = watched.filter(w => w.searching);
fail(over.length > 5 && watched.every(w => w.inside && !w.spotted), `the helicopter circles ${Math.round(Math.min(...over.map(w => w.d)))} m off but never sees the player inside (${over.length} looks)`);
fail(hiding.length > 10 && watched.every(w => w.stars === 3 && w.clearing >= 25.75), `unseen inside for ${hiding.length / 2} s, the clock that loses stars stands still (${Math.min(...watched.map(w => w.clearing)).toFixed(2)} s left of 26)`);
await stand(beach.x, beach.z, farolIn.x, farolIn.z);
const seenOut = await page.waitForFunction(() => globalThis.__chopper.spotted, null, { timeout: 15000 }).then(() => true, () => false);
await page.waitForTimeout(600);
await shot("money-farol-wanted");
fail(seenOut, "outside on the beach the helicopter sees the player");
await page.evaluate(() => { globalThis.__heat.clear(); globalThis.__chopper.clear(); globalThis.__heat.immortal = false; });

// Pluma Dourada: the front wall, in through the door, the dancers, a tip, and out again.
// Bare-handed: a gun pointed at a dancer puts her hands up and sends her off the stage.
await page.evaluate(() => globalThis.__gun.equip(0));
const front1 = await bump("Pluma Dourada", -2.5);
fail(!front1.inside && front1.z > 11.1 && front1.z < 12.2, `the club's front wall stops the player beside the door (z ${front1.z.toFixed(2)})`);
const street = await local("Pluma Dourada", 3.2, 16), hall = await local("Pluma Dourada", 3.2, 0), stage = await local("Pluma Dourada", -1, -4);
await stand(street.x, street.z, hall.x, hall.z); await page.waitForTimeout(3000);
await shot("money-venus-door");
await page.keyboard.down("KeyW"); await page.waitForTimeout(4500); await page.keyboard.up("KeyW");
fail(await inside(), "walks in through the club's door");
const dancers = await page.waitForFunction(() => [...globalThis.__castPeople].filter(p => p.root.userData.role === "dancer" && p.actor && p.pose === "dance").length === 4, null, { timeout: 30000 }).then(() => true, () => false);
fail(dancers, "four dancers on the club's stage");
const tip = await page.evaluate(() => globalThis.__venues.spots.stage);
await stand(tip.x, tip.z, stage.x, stage.z); await page.waitForTimeout(1500);
await shot("money-venus-stage");
s0 = await cash();
fail((await hint()).includes("Tip R$ 20"), `at the stage the hint reads "${await hint()}"`);
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 - 20 && (await toasts()).some(t => t.startsWith("Tip")), "a tip at the stage costs R$ 20");
await stand(hall.x, hall.z, street.x, street.z); await page.waitForTimeout(300);
await page.keyboard.down("KeyW"); await page.waitForTimeout(5000); await page.keyboard.up("KeyW");
fail(!await inside(), "walks out through the door");
// A brawler punched on the pavement follows the player, who backs in, through the door and the curtain.
const pavement = await local("Pluma Dourada", 3.2, 13.6), avenue = await local("Pluma Dourada", 3.2, 30);
await stand(pavement.x, pavement.z, avenue.x, avenue.z); await page.waitForTimeout(3000);
await calm(); await page.evaluate(() => globalThis.__heat.immortal = true);
const chaser = await bring(true, 1.0);
console.log("     chaser", JSON.stringify(chaser));
await page.evaluate(() => { const p = globalThis.__picked.position; globalThis.__gun.punch({ x: p.x, y: p.y + 1.2, z: p.z }); });
const followed = [];
await page.keyboard.down("KeyS");
for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(500);
  if (i === 14) await page.keyboard.up("KeyS");
  const f = await page.evaluate(() => { const p = globalThis.__picked.ped, s = globalThis.__controller.state, g = globalThis.__venues.group.getObjectByName("Pluma Dourada"), v = g.worldToLocal(globalThis.__camera.position.clone().set(p.x, 0, p.z));
    return { z: +v.z.toFixed(2), mood: p.mood, state: p.state, off: +Math.hypot(p.x - s.x, p.z - s.z).toFixed(2) }; });
  followed.push(f);
  if (i === 7) await shot("money-venus-brawler");
}
const last = followed.at(-1);
console.log("     followed", followed.map(f => f.z).join(" "));
fail(!!chaser && followed.some(f => f.z > 11.1) && last.z < 7.6 && last.off < 2 && last.mood === "brawling" && last.state === "walk", `a brawler follows the player in through the door and the curtain (${JSON.stringify(last)})`);
await page.evaluate(() => globalThis.__heat.immortal = false);
await page.keyboard.press("KeyM"); await page.waitForTimeout(400);
await page.locator("#game-tab").click(); await page.click("#restart"); await page.waitForTimeout(1500);
const restarted = await page.evaluate(() => ({ mode: globalThis.__controller.state.mode, brawling: globalThis.__street.peds.filter(p => p.mood === "brawling").length, map: document.getElementById("map").open }));
fail(!await inside() && restarted.mode === "foot" && !restarted.brawling && !restarted.map, `Restart from inside the club: back outside, on foot, the fight over (${JSON.stringify(restarted)})`);

// Clube Órion: in through the door and the curtain, a dose at the bar, and out again.
const kerb = await local("Clube Órion", 3.8, 17), hall2 = await local("Clube Órion", 3.8, 11), curtain = await local("Clube Órion", -1.5, 5);
await stand(kerb.x, kerb.z, hall2.x, hall2.z); await page.waitForTimeout(3000);
await shot("money-orion-door");
await page.keyboard.down("KeyW"); await page.waitForTimeout(5000); await page.keyboard.up("KeyW");
let at = await there("Clube Órion");
fail(await inside() && at.z > 9 && at.z < 10, `walks in through the lounge's door, and the hall's back wall stops the player (z ${at.z.toFixed(2)})`);
const lounge = await local("Clube Órion", -1.5, 12);
await stand(lounge.x, lounge.z, curtain.x, curtain.z); await page.waitForTimeout(300);
await page.keyboard.down("KeyW"); await page.waitForTimeout(1500); await page.keyboard.up("KeyW");
at = await there("Clube Órion");
fail(await inside() && at.z < 8.5, `through the hall's curtain into the lounge (z ${at.z.toFixed(2)})`);
const dose = await page.evaluate(() => globalThis.__venues.spots.dose), shelf = await local("Clube Órion", -7, 2);
await stand(dose.x, dose.z, shelf.x, shelf.z); await page.waitForTimeout(2500);
await page.evaluate(() => globalThis.__heat.hurt(40)); await page.waitForTimeout(300);
s0 = await cash();
fail((await hint()).includes("Shot of whisky R$ 50"), `at the bar the hint reads "${await hint()}"`);
await shot("money-orion-bar");
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 - 50 && await page.evaluate(() => globalThis.__heat.health) === 100, "a dose costs R$ 50 and brings health back to full");
await stand(hall2.x, hall2.z, kerb.x, kerb.z); await page.waitForTimeout(300);
await page.keyboard.down("KeyW"); await page.waitForTimeout(3000); await page.keyboard.up("KeyW");
fail(!await inside(), "walks out through the lounge's door");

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
await page.evaluate(() => { globalThis.__heat.add(30); globalThis.__money.wallet.earn(2000); }); await page.waitForTimeout(400);
const paint0 = await colours();
fail(await page.evaluate(() => globalThis.__heat.stars) === 2 && (await hint()).includes("Repaint R$ 1.500"), `two stars: the hint reads "${await hint()}"`);
s0 = await cash();
await page.evaluate(() => globalThis.__heat.spot());
await page.keyboard.press("KeyF"); await page.waitForTimeout(300);
fail(await cash() === s0 && await page.evaluate(() => globalThis.__heat.stars) === 2 && (await toasts()).some(t => t.startsWith("They can see you")), "refused while the police can see the car");
// Out of sight: no unit or officer has eyes on the car for 2 s.
const hidden = await page.waitForFunction(() => globalThis.__heat.searching, null, { timeout: 40000 }).then(() => true, () => false);
await page.keyboard.press("KeyF"); await page.waitForTimeout(500);
const painted = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, stars: globalThis.__heat.stars, units: globalThis.__heat.units }));
const paint1 = await colours();
fail(hidden && painted.cash === s0 - 1500 && painted.stars === 0 && painted.units === 0, `out of sight it paints for R$ 1.500 and the stars go (${JSON.stringify(painted)})`);
fail(paint1 !== paint0, `the car takes a new colour (${paint0} → ${paint1})`);
await page.waitForTimeout(2500);
await shot("money-paint-after");

// Knocked down inside the lounge: the bill, the weapons, and a fresh start outside.
await page.keyboard.up("Space");
await stand(lounge.x, lounge.z, curtain.x, curtain.z); await page.waitForTimeout(1500);
const downIn = await inside();
await page.evaluate(() => globalThis.__money.wallet.earn(3000));
const pre = await cash(), bill = Math.min(pre, Math.max(100, Math.round(pre * .1)));
await page.evaluate(() => globalThis.__heat.hurt(999)); await page.waitForTimeout(500);
const notice = await page.evaluate(() => document.getElementById("down").textContent);
await shot("money-down");
fail(notice.includes(`Hospital · −R$ ${bill.toLocaleString("pt-BR")} · weapons lost`), `the notice: "${notice}"`);
await page.waitForTimeout(2800);
const woke = await page.evaluate(() => { const g = globalThis.__gun; return { cash: globalThis.__money.wallet.cash, held: g.held, locked: g.weapons().filter(c => c.locked).length, slots: g.weapons().length,
  owns: g.owns("compact") || g.owns("sidearm"), health: globalThis.__heat.health, hidden: document.getElementById("down").hidden }; });
fail(woke.cash === pre - bill, `the hospital bills R$ ${bill}: ${pre} → ${woke.cash}`);
fail(woke.held === 0 && !woke.owns && woke.locked === woke.slots - 1, `every weapon lost (${woke.locked} locked, holding slot ${woke.held})`);
fail(woke.health === 100 && woke.hidden, `awake at full health (${woke.health})`);
fail(downIn && !await inside(), "knocked down inside the lounge, the player wakes outside");

// The venues on the map: each a stop with its own button; fast travel lands the player on foot outside its door (or
// beside the car in the paint booth), clear of every wall, facing it, with the car on a road near by; from there the
// door leads in, and at the counter the venue's prompt shows.
const stops = { "gun-shop": ["Armaria Tiro Certo", 0, 2, "lapa", "gun", "Armaria"], "paint-shop": ["Pintura Rápida Copa", 0, 0, "copa", "", "Repaint"],
  farol: ["Farol do Lido", 0, 8.5, "copa", "meal", "Plate lunch"], venus: ["Pluma Dourada", 3.2, 11.1, "copa", "stage", "Tip"], orion: ["Clube Órion", 3.8, 13.7, "copa", "dose", "Shot of whisky"] };
for (const [id, [venue, dx, dz, district, spot, prompt]] of Object.entries(stops)) {
  await page.keyboard.press("KeyM"); await page.waitForTimeout(400);
  const button = page.locator(`#places [data-id=${id}]`), listed = await button.count();
  if (listed) { await button.click(); await page.locator("#arrive").click(); }
  await page.waitForTimeout(3000);
  const door = await local(venue, dx, dz);
  const a = await page.evaluate(([door, venue]) => {
    const s = globalThis.__controller.state, ahead = Math.sin(s.heading) * (door.x - s.x) - Math.cos(s.heading) * (door.z - s.z), off = Math.hypot(door.x - s.x, door.z - s.z);
    return { mode: s.mode, off: +off.toFixed(1), facing: +(ahead / off).toFixed(2), blocked: globalThis.__carBlocked(s.x, s.z, .34), inside: globalThis.__venues.rooms.inside(s.x, s.z),
      car: +Math.hypot(s.carX - s.x, s.carZ - s.z).toFixed(1), road: globalThis.__details.surface.canMove(s.carX, s.carZ, 1.3, true), district: document.querySelector("canvas").dataset.district,
      title: document.getElementById("district-name").textContent, map: document.getElementById("map").open };
  }, [door, venue]);
  fail(listed === 1 && a.title === venue && !a.map && a.mode === "foot" && a.off < 15 && a.facing > .9 && !a.blocked && !a.inside && a.car < 15 && a.road && a.district === district,
    `the map's ${venue}: fast travel lands outside, ${a.off} m from the door, facing it, the car ${a.car} m off on a road (${JSON.stringify(a)})`);
  await shot("money-stop-" + id);
  if (id === "paint-shop") { await page.keyboard.press("KeyE"); await page.waitForTimeout(1500); }
  else if (id !== "gun-shop") {
    await walk(4500);
    fail(await inside(), `and walks straight in through the ${venue}'s door`);
    const at = await page.evaluate(spot => globalThis.__venues.spots[spot], spot); await stand(at.x, at.z, door.x, door.z);
  } else await walk(1500);
  await page.waitForTimeout(600);
  fail((await hint()).includes(prompt), `there the hint reads "${await hint()}"`);
}
// Restart in the lounge, the last stop: back outside its door.
await page.keyboard.press("KeyM"); await page.waitForTimeout(400); await page.locator("#game-tab").click(); await page.click("#restart"); await page.waitForTimeout(1500);
const orionDoor = await local("Clube Órion", 3.8, 13.7), redo = await page.evaluate(d => { const s = globalThis.__controller.state; return +Math.hypot(s.x - d.x, s.z - d.z).toFixed(1); }, orionDoor);
fail(!await inside() && redo < 15, `Restart at the lounge puts the player back outside its door (${redo} m)`);

// The soft account: a reload brings back the cash, the pistol and its rounds, with fists out.
await page.evaluate(() => { globalThis.__gun.grant("sidearm"); globalThis.__money.wallet.earn(77); globalThis.__heat.add(30); });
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
await page.click("#game-tab"); await page.click("#new-game"); await page.waitForTimeout(200);
const asked = await page.evaluate(() => globalThis.__money.wallet.cash);
await page.click("#new-game"); await page.waitForTimeout(400);
const fresh = await page.evaluate(() => ({ cash: globalThis.__money.wallet.cash, owns: globalThis.__gun.owns("sidearm"), saved: JSON.parse(localStorage.getItem("rio-save")) }));
fail(asked === after.cash && fresh.cash === 100 && !fresh.owns && fresh.saved.cash === 100 && fresh.saved.kit.length === 0, `New game asks once, then starts over (${JSON.stringify(fresh)})`);

await browser.close();
if (failures.length) { console.error("\n" + failures.join("\n")); process.exit(1); }
