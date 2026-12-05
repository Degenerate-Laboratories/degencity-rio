// Driving / Racing gym: one street circuit, six race cars, three rivals and a street full of things to hit.
// Standalone page with its own reset, race modes, instruments and results.
import "./driving.css";
import * as THREE from "three/webgpu";
import { carTuning, type Car } from "../../drive/car";
import { cars as roster, rivalNames } from "../../drive/cars";
import { gunnerTuning } from "../../drive/gunner";
import { Race, type RaceMode } from "../../drive/race";
import { Rival } from "../../drive/rival";
import { DriveSim, STEP, type DriveEvent } from "../../drive/sim";
import { streetTuning } from "../../drive/street";
import { createReviewRenderer, rendererLabel } from "../../review/renderer";
import { GymAudio } from "./audio";
import { ChaseCamera } from "./camera";
import { CarView, loadCarKit } from "./carview";
import { Effects } from "./fx";
import { LifeView } from "./life";
import { buildStage } from "./scene";
import { buildTrack, installTrack } from "./track";

const params = new URLSearchParams(location.search);
const app = document.querySelector<HTMLDivElement>("#gym")!;
app.innerHTML = `
  <canvas id="view" tabindex="0" aria-label="Street circuit"></canvas>
  <div class="hud" id="hud">
    <div class="place"><strong id="place">–</strong><span id="lap"></span></div>
    <div class="clock"><strong id="time">0:00.0</strong><span id="gate"></span></div>
    <div class="banner" id="banner" role="status"></div>
    <div class="toasts" id="toasts" role="log"></div>
    <canvas class="map" id="map" width="200" height="200" aria-label="Circuit map"></canvas>
    <div class="dash">
      <div class="tyres" id="tyres" aria-label="Tyres"><i></i><i></i><i></i><i></i></div>
      <div class="gun" id="gun"><strong>12</strong><span>Passenger <kbd>X</kbd></span></div>
      <div class="speed"><strong id="speed">0</strong><span>km/h · <b id="gear">1</b></span>
        <div class="bar rev"><span id="rev"></span></div><div class="bar nos"><span id="nos"></span></div></div>
    </div>
  </div>
  <aside class="panel" id="panel" aria-label="Instruments">
    <h1>Driving / Racing</h1>
    <p>Circuito da Orla · <span id="renderer"></span> · <a href="../../review/#gym">review hub</a></p>
    <h2>Race</h2>
    <div class="keys">
      <button id="circuit" type="button">Circuit <kbd>1</kbd></button>
      <button id="sprint" type="button">Sprint <kbd>2</kbd></button>
      <button id="checkpoint" type="button">Checkpoints <kbd>3</kbd></button>
      <button id="roam" type="button">Free roam <kbd>Esc</kbd></button>
      <button id="reset" type="button">Back on the road <kbd>R</kbd></button>
      <button id="fix" type="button">Fix tyres <kbd>T</kbd></button>
    </div>
    <label>Car <select id="car">${roster.map(c => `<option value="${c.id}">${c.name} · ${c.cls}</option>`).join("")}</select></label>
    <label>Laps <select id="laps"><option>1</option><option selected>2</option><option>3</option></select></label>
    <div class="keys">
      <button id="dirty" type="button" aria-pressed="true">Rivals shoot <kbd>G</kbd></button>
      <button id="assist" type="button" aria-pressed="true">Steering help <kbd>F</kbd></button>
      <button id="motion" type="button" aria-pressed="false">Reduce motion <kbd>N</kbd></button>
      <button id="mute" type="button" aria-pressed="false">Mute <kbd>M</kbd></button>
    </div>
    <h2>Frame</h2><dl id="frame"></dl>
    <h2>Car</h2><dl id="carStats"></dl>
    <h2>Street</h2><dl id="street"></dl>
    <h2>Tuning</h2>
    <label>Car gravity <output id="gravityOut"></output><input id="gravity" type="range" min="1" max="3.5" step="0.1"></label>
    <label>Street drama <output id="dramaOut"></output><input id="drama" type="range" min="0.4" max="2.5" step="0.1"></label>
    <label>Passenger aim error <output id="errorOut"></output><input id="error" type="range" min="0.3" max="3" step="0.1"></label>
    <label>Flat lasts <output id="flatOut"></output><input id="flat" type="range" min="0" max="60" step="5"></label>
  </aside>
  <div class="count" id="count"></div>
  <dialog class="results" id="results" aria-labelledby="results-title">
    <h2 id="results-title"></h2><table id="table"></table><dl id="tally"></dl>
    <form method="dialog"><button type="submit">Close</button> <span>Enter races again</span></form>
  </dialog>
  <div class="entry" id="entry"><div>
    <small>DegenCity Rio · standalone gym</small>
    <h1>Driving / Racing</h1>
    <p>A street circuit with a beachfront straight, a crest, a chicane and a narrow lane. Three rivals, traffic and people on the street. Fictional drivers and crews.</p>
    <ul>
      <li><b>W A S D</b> or arrows drive</li><li><b>Space</b> handbrake</li>
      <li><b>Shift</b> nitro</li><li><b>X</b> passenger shoots tyres</li>
      <li><b>R</b> back on the road</li><li><b>C</b> look back</li>
      <li><b>Enter</b> start a race</li><li><b>P</b> panel · <b>H</b> HUD</li>
    </ul>
    <button id="play" type="button" disabled>Loading…</button>
    <p class="entry-credits">Built on three.js WebGPU and Rapier. Fictional cars on CC0 models with badges removed. Traffic models by Innerscene and the sky by Poly Haven, both CC0. All sound is synthesised in the page.</p>
  </div></div>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
const clockText = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]}`;

async function boot() {
  const track = buildTrack(), sim = await DriveSim.create(track.course);
  installTrack(sim, track);
  const renderer = await createReviewRenderer(canvas);
  $("renderer").textContent = rendererLabel(renderer);
  const stage = await buildStage(renderer, track);

  // The player starts last on the grid. Rivals take the other cars in the roster.
  const playerSpec = roster.find(c => c.id === params.get("car")) ?? roster[0], others = roster.filter(c => c !== playerSpec);
  $<HTMLSelectElement>("car").value = playerSpec.id;
  const names = ["You", ...rivalNames];
  const field = track.grid.map((pose, i) => i === 3 ? sim.addCar(playerSpec, pose) : sim.addCar(others[i], pose, { skill: 0.74 + i * 0.07 }));
  const player = field[3], playerIndex = 3;
  player.assist = true;
  const label = (car: Car) => car === player ? names[0] : names[1 + field.indexOf(car)];
  // `?auto=1` hands the player's car to the rival driver, for captures and the browser check.
  const autopilot = params.has("auto") ? new Rival(player, track.course, 0.9, 9) : undefined;
  const kits = await Promise.all(field.map(car => loadCarKit(car.spec)));
  const glows = [0xff2d78, 0x39e6ff, 0xffb020, 0x7a5cff];
  const views = field.map((car, i) => new CarView(car, kits[i], car.spec.colors[car === player ? 0 : 1 + (i % 4)], true, glows[i]));
  const life = new LifeView(sim.street), fx = new Effects(), camera = new ChaseCamera(stage.camera, sim.world), audio = new GymAudio();
  audio.ownEvents = false;   // the gym fires shift/backfire/blow-off itself, per car (incl. rivals), below.
  stage.scene.add(...views.map(v => v.group), life.group, fx.group);
  void life.load();

  let race: Race | undefined, playing = false, hudOn = true;
  /** Inputs set by a capture script in place of the keyboard. */
  let scripted: Partial<Car["input"]> | undefined;
  const tally = { props: 0, people: 0, wrecks: 0, tyres: 0, top: 0 };
  const jets: { at: THREE.Vector3; until: number }[] = [];
  const frames: number[] = [];

  function toast(text: string, tone = "") {
    const item = document.createElement("p");
    item.textContent = text; item.className = tone;
    $("toasts").prepend(item);
    while ($("toasts").children.length > 4) $("toasts").lastChild!.remove();
    setTimeout(() => item.remove(), 3200);
  }
  const banner = (text: string) => { $("banner").textContent = text; };

  function snap() { views.forEach(v => v.snap()); camera.snap(); }

  function roam() {
    race?.stop();
    race = sim.race = undefined;
    for (const car of field) car.frozen = car !== player;
    $<HTMLDialogElement>("results").close();
    banner("Free roam. Enter starts a race.");
  }

  function start(mode: RaceMode) {
    $<HTMLDialogElement>("results").close();
    sim.street.reset();
    life.refresh();
    field.forEach((car, i) => car.reset(track.grid[i]));
    Object.assign(tally, { props: 0, people: 0, wrecks: 0, tyres: 0, top: 0 });
    race = sim.race = new Race(mode === "sprint" ? track.gates.slice(0, 8) : track.gates, mode, Number($<HTMLSelectElement>("laps").value));
    field.forEach(car => race!.add(car, label(car), car === player));
    race.start();
    $("count").textContent = "3";
    banner("");
    snap();
    canvas.focus();
  }

  function resetPlayer() {
    const entrant = race?.entrants[playerIndex];
    if (race && entrant && race.state === "running") player.reset(race.resetPose(entrant), false);
    else {
      const i = track.course.nearest(player.pos.x, player.pos.z), t = track.course.at(i);
      player.reset({ x: t.x, y: t.y, z: t.z, yaw: Math.atan2(t.fx, -t.fz) }, false);
    }
    snap();
  }

  function finish(title: string) {
    if (!race) return;
    $("results-title").textContent = title;
    const order = [...race.entrants].sort((a, b) => a.place - b.place);
    $("table").innerHTML = order.map(e => `<tr class="${e.player ? "me" : ""}"><td>${e.place}</td><td>${e.name}</td><td>${e.car.spec.name}</td><td>${e.finish !== undefined ? clockText(e.finish) : "–"}</td></tr>`).join("");
    $("tally").innerHTML = `<dt>Top speed</dt><dd>${(tally.top * 3.6).toFixed(0)} km/h</dd><dt>Furniture</dt><dd>${tally.props}</dd><dt>People</dt><dd>${tally.people}</dd><dt>Wrecks</dt><dd>${tally.wrecks}</dd><dt>Tyres shot</dt><dd>${tally.tyres}</dd>`;
    $<HTMLDialogElement>("results").show();
  }

  /** How loud something is from the player's seat. */
  const near = (at: { x: number; z: number }) => Math.max(0, 1 - Math.hypot(at.x - player.pos.x, at.z - player.pos.z) / 70);

  function handle(events: DriveEvent[]) {
    for (const e of events) {
      if (e.type === "crash") {
        const force = Math.min(1, e.force / (field[e.car].spec.mass * 400));
        if (e.car === playerIndex) { audio.crash(force); stage.hurt.value = Math.min(1, stage.hurt.value + force * 0.6); }
        else if (force > 0.3) audio.crash(force * 0.6, near(e.at));
        if (force > 0.25) fx.burst(e.at, Math.round(force * 14), 6);
      } else if (e.type === "break") {
        if (e.car === playerIndex) tally.props++;
        if (propHeavy(e.kind)) audio.crash(0.5, near(e.at)); else audio.clatter(near(e.at));
        fx.puff(e.at, 0xcfc6b4, 2.2, 0.8);
        if (e.kind === "lamp" || e.kind === "sign" || e.kind === "hydrant") fx.burst(e.at, 14, 8);
        if (e.kind === "hydrant") jets.push({ at: new THREE.Vector3(e.at.x, e.at.y - 0.3, e.at.z), until: sim.time + 9 });
      } else if (e.type === "pedHit") {
        if (e.car === playerIndex) tally.people++;
        audio.thud(near(e.at));
        fx.puff(e.at, 0xd8cdb8, 1.4, 0.5);
      } else if (e.type === "wreck") {
        if (e.car === playerIndex) tally.wrecks++;
        audio.crash(0.8, near(e.at));
        fx.burst(e.at, 18, 9);
      } else if (e.type === "shot") {
        fx.tracer(e.from, e.to);
        audio.shot(e.car === playerIndex ? 1 : near(e.from));
        if (e.hit !== "none" && e.hit !== "tyre") fx.burst(e.to, 5, 5);
      } else if (e.type === "tyre") {
        audio.pop(Math.max(near(e.at), e.target === playerIndex ? 1 : 0));
        fx.puff(e.at, 0x3a3a3c, 2, 0.7);
        fx.burst(e.at, 10, 6);
        if (e.car === playerIndex) { tally.tyres++; toast(`Tyre out on ${label(field[e.target])}`, "good"); }
        else if (e.target === playerIndex) toast(`${label(field[e.car])} shot your tyre`, "bad");
      } else if (e.type === "noTarget" && e.car === playerIndex) toast("Nobody in range");
      else if (e.type === "reload" && e.car === playerIndex) toast("Passenger reloading");
      else if (e.type === "count") { $("count").textContent = String(e.n); audio.beep(440); }
      else if (e.type === "go") { $("count").textContent = "GO"; audio.beep(880, 0.4); setTimeout(() => { $("count").textContent = ""; }, 700); }
      else if (e.type === "gate" && e.entrant === playerIndex) audio.beep(1320, 0.09, 0.12);
      else if (e.type === "lap" && e.entrant === playerIndex) toast(`Lap ${e.lap} · ${clockText(e.time)}`);
      else if (e.type === "finish" && e.entrant === playerIndex) finish(`${ordinal(e.place)} place · ${clockText(e.time)}`);
      else if (e.type === "timeout") finish("Out of time");
      else if (e.type === "righted") views[e.car].snap();
    }
  }
  const propHeavy = (kind: string) => kind === "lamp" || kind === "kiosk" || kind === "bench" || kind === "hydrant" || kind === "stall";

  // Input.
  const keys = new Set<string>();
  const toggle = (id: string, on: boolean) => $(id).setAttribute("aria-pressed", String(on));
  const actions: Record<string, () => void> = {
    Enter: () => start(race?.mode ?? "circuit"), Digit1: () => start("circuit"), Digit2: () => start("sprint"), Digit3: () => start("checkpoint"),
    Escape: roam, KeyR: resetPlayer, KeyX: () => sim.gunners[playerIndex].trigger(),
    KeyT: () => { for (const w of player.wheels) w.flat = false; },
    KeyG: () => { sim.dirty = !sim.dirty; toggle("dirty", sim.dirty); },
    KeyF: () => { player.assist = !player.assist; toggle("assist", player.assist); },
    KeyN: () => { camera.reduceMotion = !camera.reduceMotion; toggle("motion", camera.reduceMotion); },
    KeyM: () => { audio.muted = !audio.muted; toggle("mute", audio.muted); },
    KeyH: () => { hudOn = !hudOn; $("hud").hidden = !hudOn; },
    KeyP: () => { $("panel").hidden = !$("panel").hidden; },
  };
  addEventListener("keydown", e => {
    if (!playing || (e.target as HTMLElement).tagName === "SELECT") return;
    keys.add(e.code);
    if (!e.repeat && actions[e.code]) actions[e.code]();
    if (e.code === "Space" || e.code.startsWith("Arrow") || actions[e.code]) e.preventDefault();
  });
  addEventListener("keyup", e => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  for (const [id, code] of [["circuit", "Digit1"], ["sprint", "Digit2"], ["checkpoint", "Digit3"], ["roam", "Escape"], ["reset", "KeyR"], ["fix", "KeyT"], ["dirty", "KeyG"], ["assist", "KeyF"], ["motion", "KeyN"], ["mute", "KeyM"]]) {
    $(id).addEventListener("click", () => { actions[code](); canvas.focus(); });
  }
  $("car").addEventListener("change", e => { params.set("car", (e.target as HTMLSelectElement).value); location.search = params.toString(); });
  const slider = (id: string, get: () => number, set: (v: number) => void, text: (v: number) => string) => {
    const input = $<HTMLInputElement>(id), out = $(id + "Out");
    input.value = String(get()); out.textContent = text(get());
    input.addEventListener("input", () => { set(Number(input.value)); out.textContent = text(Number(input.value)); });
  };
  slider("gravity", () => carTuning.gravity, v => { carTuning.gravity = v; }, v => `${v.toFixed(1)} g`);
  slider("drama", () => streetTuning.drama, v => { streetTuning.drama = v; }, v => `× ${v.toFixed(1)}`);
  slider("error", () => gunnerTuning.error, v => { gunnerTuning.error = v; }, v => `× ${v.toFixed(1)}`);
  slider("flat", () => carTuning.flatSeconds, v => { carTuning.flatSeconds = v; }, v => v ? `${v} s` : "until reset");

  function drive() {
    const I = player.input, down = (...codes: string[]) => codes.some(c => keys.has(c));
    if (scripted) { Object.assign(I, { throttle: 0, brake: 0, steer: 0, handbrake: 0, nos: 0 }, scripted); return; }
    if (autopilot) { autopilot.update(STEP, [...field, ...sim.street.movers], 0, race?.state === "running"); return; }
    I.throttle = down("KeyW", "ArrowUp") ? 1 : 0;
    I.brake = down("KeyS", "ArrowDown") ? 1 : 0;
    I.steer = (down("KeyD", "ArrowRight") ? 1 : 0) - (down("KeyA", "ArrowLeft") ? 1 : 0);
    I.handbrake = down("Space") ? 1 : 0;
    I.nos = down("ShiftLeft", "ShiftRight") ? 1 : 0;
  }

  // Minimap: the circuit outline, the next gate and every car.
  const map = $<HTMLCanvasElement>("map").getContext("2d")!, st = track.course.stations;
  const xs = st.map(t => t.x), zs = st.map(t => t.z), minX = Math.min(...xs), minZ = Math.min(...zs);
  const scale = 176 / Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ);
  const mx = (x: number) => 12 + (x - minX) * scale, mz = (z: number) => 12 + (z - minZ) * scale;
  function drawMap() {
    map.clearRect(0, 0, 200, 200);
    map.lineJoin = "round";
    for (const [width, style] of [[7, "rgba(8,12,14,0.75)"], [3, "#e9e4d8"]] as const) {
      map.beginPath();
      st.forEach((t, i) => i ? map.lineTo(mx(t.x), mz(t.z)) : map.moveTo(mx(t.x), mz(t.z)));
      map.closePath(); map.lineWidth = width; map.strokeStyle = style; map.stroke();
    }
    const gate = race && race.state !== "idle" ? race.gates[race.entrants[playerIndex].next] : undefined;
    if (gate) { map.fillStyle = "#ffd23c"; map.beginPath(); map.arc(mx(gate.x), mz(gate.z), 5, 0, 7); map.fill(); }
    field.forEach(car => {
      map.fillStyle = car === player ? "#ff5a36" : "#3db4ff";
      map.beginPath(); map.arc(mx(car.pos.x), mz(car.pos.z), car === player ? 4.5 : 3.5, 0, 7); map.fill();
    });
  }

  let shown = 0;
  function hud(now: number) {
    const entrant = race?.entrants[playerIndex];
    $("speed").textContent = player.kmh.toFixed(0);
    $("gear").textContent = player.vLong < -0.5 ? "R" : String(player.gear);
    $("rev").style.width = `${Math.min(100, player.rpm / player.spec.redline * 100)}%`;
    $("nos").style.width = `${player.nos * 100}%`;
    $("nos").classList.toggle("on", player.nosActive);
    player.wheels.forEach((w, i) => $("tyres").children[i].classList.toggle("flat", w.flat));
    const gunner = sim.gunners[playerIndex];
    $("gun").firstElementChild!.textContent = gunner.state === "reload" ? "…" : String(gunner.ammo);
    $("gun").classList.toggle("busy", gunner.state !== "idle");
    if (race && entrant && race.state !== "idle") {
      $("place").textContent = `${entrant.place} / ${race.entrants.length}`;
      $("lap").textContent = race.mode === "circuit" ? `Lap ${Math.min(race.laps, Math.max(1, entrant.lap))} / ${race.laps}` : race.mode === "sprint" ? "Sprint" : "Checkpoints";
      $("time").textContent = race.mode === "checkpoint" ? race.timeLeft.toFixed(1) : clockText(race.state === "countdown" ? 0 : entrant.finish ?? race.clock);
      $("time").classList.toggle("low", race.mode === "checkpoint" && race.timeLeft < 6);
      $("gate").textContent = `Gate ${Math.min(entrant.passed + 1, race.mode === "sprint" ? race.gates.length : 999)}${race.mode === "sprint" ? ` / ${race.gates.length}` : ""} · ${track.names[track.course.nearest(player.pos.x, player.pos.z)]}`;
      banner(race.state === "running" && entrant.wrongWay > 1.2 ? "Wrong way" : "");
    } else { $("place").textContent = "–"; $("lap").textContent = "Free roam"; $("time").textContent = ""; $("gate").textContent = track.names[track.course.nearest(player.pos.x, player.pos.z)]; }
    drawMap();
    if (now - shown < 250) return;
    shown = now;
    const sorted = [...frames].sort((a, b) => a - b), pick = (t: number) => sorted[Math.floor(sorted.length * t)] ?? 0;
    $("frame").innerHTML = `<dt>Median</dt><dd>${pick(0.5).toFixed(1)} ms</dd><dt>95th</dt><dd>${pick(0.95).toFixed(1)} ms</dd><dt>Sim</dt><dd>${Math.round(1 / STEP)} Hz</dd>`;
    $("carStats").innerHTML = `<dt>Speed</dt><dd>${player.kmh.toFixed(0)} km/h</dd><dt>Inputs</dt><dd>T ${player.input.throttle.toFixed(1)} · B ${player.input.brake.toFixed(1)} · S ${player.input.steer.toFixed(1)}</dd><dt>Slide</dt><dd>${(player.beta * 57.3).toFixed(0)}°</dd><dt>Wheels down</dt><dd>${player.grounded}</dd><dt>RPM</dt><dd>${player.rpm.toFixed(0)}</dd>`;
    const street = sim.street;
    $("street").innerHTML = `<dt>Bodies</dt><dd>${sim.world.bodies.len()}</dd><dt>Loose props</dt><dd>${street.props.filter(p => p.broken && !p.gone).length}</dd><dt>Ragdolls</dt><dd>${street.peds.filter(p => p.state === "ragdoll").length}</dd><dt>Down</dt><dd>${street.peds.filter(p => p.state === "down").length}</dd><dt>Wrecks</dt><dd>${street.movers.filter(m => m.state === "wreck").length}</dd>`;
  }

  // Frame loop: fixed sim steps, then one interpolated picture.
  // Play stays on "Loading…" until the picture draws smoothly: the first frames compile every shader, and that
  // stutter belongs behind the loading screen, not under the player's first seconds at the wheel.
  const play = $<HTMLButtonElement>("play"), opened = performance.now();
  let smooth = 0;
  let last = performance.now(), pending = 0, shifted = player.gear, manual = false;
  const boost = field.map(() => 0);
  const aim = new THREE.Vector3();
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!manual) advance(dt, now);
  }
  /** One picture: run the sim steps that fit in `dt`, then draw. Clip capture calls this with a fixed step. */
  function advance(dt: number, now = performance.now()) {
    frames.push(dt * 1000);
    if (frames.length > 240) frames.shift();
    if (playing) {
      pending += dt;
      let steps = 0;
      while (pending >= STEP && steps < 14) {
        drive();
        sim.step();
        handle(sim.events);
        for (const view of views) view.capture();
        pending -= STEP; steps++;
      }
      if (steps === 14) pending = 0;
    }
    tally.top = Math.max(tally.top, player.speed);
    if (player.gear !== shifted) { shifted = player.gear; audio.shift(); if (player.backfire > 0.8) { audio.backfire(); views[playerIndex].pop(0.12); } }
    views.forEach((view, i) => {
      const target = sim.gunners[i].target, car = view.car;
      // Boost builds while the throttle is down at revs. Lifting off dumps it: a hiss, a flutter and a lick of flame.
      const loaded = car.input.throttle > 0.6 && car.rpm > car.spec.redline * 0.5 && !car.frozen;
      if (loaded) boost[i] = Math.min(1, boost[i] + dt * 1.6);
      else {
        if (boost[i] > 0.7 && car.input.throttle < 0.2) {
          view.pop();
          audio.blowOff(car === player ? 1 : near(car.pos) * 0.6);
          fx.burst({ x: car.pos.x + car.forward.x * -car.spec.length / 2, y: car.pos.y - 0.1, z: car.pos.z + car.forward.z * -car.spec.length / 2 }, 4, 3, { x: -car.forward.x, y: 0.2, z: -car.forward.z });
        }
        boost[i] = Math.max(0, boost[i] - dt * 4);
      }
      view.update(pending / STEP, sim.gunners[i], target >= 0 ? aim.set(field[target].pos.x, field[target].pos.y, field[target].pos.z) : undefined, dt);
      fx.car(car);
    });
    life.update();
    for (const jet of jets) if (sim.time < jet.until) fx.puff(jet.at, 0xd9ecf5, 1.3, 1.1, { x: (Math.random() - 0.5) * 1.5, y: 9, z: (Math.random() - 0.5) * 1.5 }, 0.5);
    const entrant = race?.entrants[playerIndex], running = race && race.state !== "idle" && entrant?.finish === undefined;
    fx.showGates(running ? race!.gates[entrant!.next] : undefined, running && race!.mode !== "sprint" ? race!.gates[(entrant!.next + 1) % race!.gates.length] : undefined, player.pos);
    fx.update(dt);
    camera.back = keys.has("KeyC");
    const at = views[playerIndex].group.position;
    camera.update(dt, player, at);
    stage.follow(at.x, at.y, at.z);
    stage.rush.value = camera.reduceMotion ? 0 : Math.min(1, (player.speed / 85) ** 2 + (player.nosActive ? 0.3 : 0));
    stage.hurt.value = Math.max(0, stage.hurt.value - dt * 2.2);
    audio.update(player);
    if (hudOn) hud(now);
    stage.render();
    if (play.disabled) {
      smooth = dt < 0.04 ? smooth + 1 : 0;
      if (smooth >= 12 || now - opened > 9000) { play.disabled = false; play.textContent = "Play"; }
    }
  }

  const resize = () => stage.resize(innerWidth, innerHeight);
  addEventListener("resize", resize);
  resize();
  roam();
  snap();
  requestAnimationFrame(frame);

  play.addEventListener("click", () => {
    $("entry").remove();
    playing = true;
    void audio.start(player);
    canvas.focus();
    if (params.get("race")) start(params.get("race") as RaceMode);
  });
  // Handles for the browser check.
  Object.assign(window, { __gym: { sim, track, player, field, tally, frames, camera, race: () => race, start, roam, advance, manual: (on = true) => { manual = on; }, script: (input?: Partial<Car["input"]>) => { scripted = input; } } });
}

boot().catch(error => {
  console.error(error);
  app.insertAdjacentHTML("beforeend", `<p class="failed">The gym could not start: ${String(error.message ?? error)}</p>`);
});
