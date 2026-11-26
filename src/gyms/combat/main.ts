// Combat / Movement gym: a running circuit and repeatable combat drills. Standalone page with its own reset, drills and results.
import "./combat.css";
import * as THREE from "three/webgpu";
import { createReviewRenderer, rendererLabel } from "../../review/renderer";
import { loadModel } from "./assets";
import { GymAudio } from "./audio";
import { CameraRig } from "./camera";
import { Character, loadCharacterKit, type ActorView } from "./character";
import { loadCostume } from "./costume";
import { playerSpawn } from "./court";
import { loadCourtArmory } from "./court-armory";
import { credits } from "./credits";
import { Effects } from "./fx";
import { CombatMetrics, metricsMarkup } from "./metrics";
import { CombatSim, STEP, heading, limitAimPitch, maxCourtOpponents, tuning, tuningDefaults, type StepInput } from "./sim";
import { buildStage, type GraphicsQuality } from "./stage";
import { ViewModel } from "./viewmodel";
import { courtWeaponNames, firearmSlots, weaponChoices, weapons, type WeaponId } from "./weapons";
import { WorkshopEffects } from "./workshop-fx";

function weaponOption(id: WeaponId) {
  const key = firearmSlots.indexOf(id);
  const shortcut = key < 0 ? "" : (key + 1) % 10 + " · ";
  return `<option value="${id}">${shortcut}${courtWeaponNames[id] ?? weapons[id].label}</option>`;
}
const packIds = weaponChoices.map(([id]) => id).filter(id => !weapons[id].blade && id !== "launcher");
const weaponOptions = `<optgroup label="Weapon pack · ${packIds.length}">${packIds.map(weaponOption).join("")}</optgroup>
  <optgroup label="Court tools">${["launcher", "knife", "cleaver"].map(id => weaponOption(id as WeaponId)).join("")}</optgroup>`;
const app = document.querySelector<HTMLDivElement>("#gym")!;
app.innerHTML = `
  <canvas id="view" tabindex="0" aria-label="Combat and movement court"></canvas>
  <div class="hud" id="hud">
    <div class="cross" id="cross"><i></i><i></i><i></i><i></i><b></b></div>
    <div class="marker" id="marker"></div>
    <div class="arc" id="arc"></div>
    <div class="vitals"><div class="health"><span id="health"></span></div></div>
    <div class="ammo" id="ammo"><strong>6</strong><span id="ammo-name">${courtWeaponNames.pump}</span></div>
    <p class="prompt" id="prompt" role="status"></p>
  </div>
  ${metricsMarkup}
  <aside class="panel" id="panel" aria-label="Instruments">
    <h1>Combat / Movement</h1>
    <p>Quadra da Lapa · <span id="renderer"></span> · <button class="link" type="button" data-credits>Credits</button></p>
    <p><a href="./workshop/">Bloody Mess workshop</a> · <a href="../../review/#gym">Review hub</a></p>
    <h2>Drill</h2>
    <div class="drill-options">
      <label>Weapon <select id="loadout">${weaponOptions}</select></label>
      <label>Cast <select id="cast"><option value="mixed">Lia + Davi</option><option value="lia">Lia Nascimento</option><option value="davi">Davi Vale</option></select></label>
      <label>Court drill <select id="enemy-count"><option value="10">Ten runners</option><option value="1">One opponent</option><option value="2">Two opponents</option><option value="3">Three opponents</option></select></label>
      <label class="blood-choice"><input type="checkbox" id="blood" checked> Body damage + blood</label>
      <label>Blood pressure <input id="blood-pressure" type="range" min="0.25" max="3" step="0.25" value="1"></label>
    </div>
    <div class="keys">
      <button id="retry" type="button">Reset court <kbd>Enter</kbd></button>
      <button id="route" type="button">Run route <kbd>B</kbd></button>
      <button id="mode" type="button" aria-pressed="true">Opponent active <kbd>O</kbd></button>
      <button id="viewKey" type="button">First person <kbd>V</kbd></button>
      <button id="slow" type="button" aria-pressed="false">Slow motion <kbd>G</kbd></button>
      <button id="motion" type="button" aria-pressed="false">Reduce motion <kbd>M</kbd></button>
      <button id="hudKey" type="button" aria-pressed="true">HUD + performance <kbd>H</kbd></button>
      <button id="panelKey" type="button">Hide panel <kbd>P</kbd></button>
    </div>
    <h2>Frame</h2><dl id="frame"></dl>
    <h2>Player</h2><dl id="player"></dl>
    <h2>Shots</h2><dl id="shots"></dl>
    <h2>Opponent</h2><dl id="opponent"></dl>
    <h2>Tuning</h2>
    <label>Death blend <output id="blendOut"></output><input id="blend" type="range" min="0" max="0.8" step="0.02"></label>
    <label>Recoil <output id="recoilOut"></output><input id="recoil" type="range" min="0" max="1.6" step="0.05"></label>
    <label>Opponent aim error <output id="errorOut"></output><input id="error" type="range" min="0.4" max="2.5" step="0.1"></label>
    <h2>Last route</h2><pre id="result">Not run.</pre>
  </aside>
  <div class="entry" id="entry"><div>
    <small>DegenCity Rio · standalone gym</small>
    <h1>Combat / Movement</h1>
    <p>Fictional combat with firearms, blades, explosions and optional blood effects. Start with the SPAS-12 shotgun and ten runners on the court.</p>
    <ul>
      <li><b>WASD</b> move</li><li><b>Mouse</b> look · fire · aim</li>
      <li><b>Shift</b> sprint</li><li><b>Space</b> jump</li>
      <li><b>C / Ctrl</b> crouch</li><li><b>R</b> reload</li>
      <li><b>V</b> shoulder view</li><li><b>Enter</b> reset court</li>
      <li><b>1–0</b> switch guns · <b>5</b> minigun</li><li><b>H</b> HUD and performance</li>
    </ul>
    <p class="entry-metrics" id="entry-metrics">During play, the gym automatically sends anonymous performance summaries to help diagnose stutter. Reports include timings, graphics settings, and the OS and browser family. Play works offline.</p>
    <label class="entry-reports"><input id="auto-reports" type="checkbox" checked aria-describedby="entry-metrics"> Send automatic performance reports</label>
    <button id="play" type="button" disabled>Loading…</button>
    <p class="entry-credits">Built on three.js WebGPU and Rapier. <button class="link" type="button" data-credits>Asset credits</button></p>
  </div></div>
  <dialog class="credits" id="credits" aria-labelledby="credits-title">
    <h2 id="credits-title">Credits</h2>
    <p>Fictional people and game-specific damage. Code is original to DegenCity Rio. These assets are used under their licences.</p>
    <ul>${credits.map(c => `<li><b>${c.part}</b> · <a href="${c.href}" target="_blank" rel="noreferrer">${c.work}</a> by ${c.author} · ${c.license}${c.note ? `<small>${c.note}</small>` : ""}</li>`).join("")}</ul>
    <form method="dialog"><button type="submit">Close</button></form>
  </dialog>`;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>("view");
const deg = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, wrap(to - from)));
const maxFrameSeconds = 0.1;
const maxSimSteps = Math.round(maxFrameSeconds / STEP);
type GraphicsMode = "auto" | GraphicsQuality;

async function boot() {
  const renderer = await createReviewRenderer(canvas, true);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  const audio = new GymAudio();
  const [stage, kit, sidearm, playerCostume, opponentCostume, armory] = await Promise.all([
    buildStage(renderer), loadCharacterKit(), loadModel("p226"), loadCostume("davi"), loadCostume("lia"), loadCourtArmory(), audio.load(),
  ]);
  const sim = await CombatSim.create(kit.segments);
  const { scene, camera } = stage;
  const rig = new CameraRig();
  const body = new Character(kit, true, playerCostume, armory);
  const requestedCast = new URLSearchParams(location.search).get("actor");
  const cast = requestedCast === "davi" || requestedCast === "lia" ? requestedCast : "mixed";
  const opponents = Array.from({ length: maxCourtOpponents }, (_, i) => new Character(kit, false,
    cast === "davi" || (cast === "mixed" && i % 2) ? playerCostume : opponentCostume));
  el<HTMLSelectElement>("cast").value = cast;
  el("cast").addEventListener("change", event => {
    const url = new URL(location.href);
    url.searchParams.set("actor", (event.target as HTMLSelectElement).value);
    location.assign(url.href);
  });
  const opponent = opponents[0];
  scene.add(body.root, ...opponents.map(actor => actor.root));
  const viewmodel = new ViewModel(sidearm.scene, armory);
  camera.add(viewmodel.root);
  const fx = new Effects(scene, stage.flash);
  const workshop = new WorkshopEffects(scene, maxCourtOpponents);
  const floorBelow = (at: Parameters<CombatSim["floorBelow"]>[0]) => sim.floorBelow(at);
  fx.mountFlash(0, viewmodel.muzzleNode, 0.44);
  fx.mountFlash(1, opponent.muzzle, 0.6);
  fx.mountFlash(2, body.muzzle, 0.6);
  fx.onClink = (at, speed) => audio.clink(at, speed);
  el("renderer").textContent = rendererLabel(renderer);
  const moduleFile = new URL(import.meta.url).pathname.split("/").at(-1) ?? "";
  const build = /^index-[\w-]+\.js$/.test(moduleFile) ? moduleFile : "development";
  const panel = el("panel");
  const entry = el("entry");
  const performancePanel = el("performance");
  const requestedQuality = new URLSearchParams(location.search).get("quality");
  let graphicsMode: GraphicsMode = requestedQuality === "low" || requestedQuality === "balanced" || requestedQuality === "standard"
    ? requestedQuality : requestedQuality === "high" ? "standard" : "auto";
  let quality: GraphicsQuality = graphicsMode === "auto" ? "balanced" : graphicsMode;
  const pace = { ms: 0, frames: 0, slow: 0, windows: 0 };

  // ───── input ─────
  const keys = new Set<string>();
  const press = { jump: false, fire: false, reload: false };
  let crouchToggle = false, aimHeld = false, fireHeld = false, lookX = 0, lookY = 0;
  let timeScale = 1, hurtPulse = 0, arc = 0, lastShot = 9, promptTime = 0;
  const metrics = new CombatMetrics(renderer, canvas, performancePanel, rendererLabel(renderer), build,
    () => ({
      view: rig.view, opponent: sim.mode, speed: timeScale, reducedMotion: rig.motion !== 1, quality,
      weapon: sim.selectedWeapon, enemies: sim.opponentCount, blood: workshop.blood,
      bloodPressure: workshop.pressure, blasts: sim.stats.blasts,
    }));
  const locked = () => document.pointerLockElement === canvas;
  const baseFov = () => 2 * Math.atan(Math.tan(50 * deg) / camera.aspect) / deg;
  const capture = () => { canvas.focus(); void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); };

  function reset(count = sim.opponentCount) {
    sim.setOpponentCount(count);
    enemyCount.value = String(sim.opponentCount);
    rig.reset(playerSpawn.yaw);
    for (const [index, actor] of opponents.entries()) {
      actor.root.visible = index < sim.opponentCount;
      actor.gun.visible = sim.mode !== "runners";
      actor.revive();
    }
    body.revive(); viewmodel.reset(); fx.clear(); workshop.clear(); stage.restoreProps();
    crouchToggle = false; fireHeld = false; hurtPulse = 0; arc = 0;
    press.jump = press.fire = press.reload = false;
    lastShot = 9;
    audio.dull = 0;
    route.active = false;
    el("prompt").textContent = "";
  }
  const toggles = {
    mode() { if (sim.mode === "runners") return; sim.mode = sim.mode === "active" ? "passive" : "active"; metrics.clear(); reset(); },
    view() { rig.view = rig.view === "first" ? "shoulder" : "first"; metrics.clear(); },
    slow() { timeScale = timeScale === 1 ? 0.25 : 1; metrics.clear(); },
    motion() { rig.motion = rig.motion === 1 ? 0.3 : 1; metrics.clear(); },
    hud() {
      const hud = el("hud");
      hud.hidden = !hud.hidden;
      if (entry.hidden) performancePanel.hidden = hud.hidden;
    },
    panel() { el("panel").hidden = !el("panel").hidden; },
  };
  function labels() {
    const modeButton = el<HTMLButtonElement>("mode");
    modeButton.disabled = sim.mode === "runners";
    modeButton.textContent = sim.mode === "runners" ? "Running circuit" : sim.mode === "active" ? "Opponent active " : "Opponent passive ";
    if (!modeButton.disabled) modeButton.append(Object.assign(document.createElement("kbd"), { textContent: "O" }));
    el("mode").setAttribute("aria-pressed", String(sim.mode === "active"));
    el("viewKey").firstChild!.textContent = rig.view === "first" ? "First person " : "Shoulder ";
    el("slow").setAttribute("aria-pressed", String(timeScale !== 1));
    el("motion").setAttribute("aria-pressed", String(rig.motion !== 1));
    el("hudKey").setAttribute("aria-pressed", String(!el("hud").hidden));
  }
  const bind = (id: string, action: () => void) => el(id).addEventListener("click", () => { action(); labels(); canvas.focus(); });
  bind("retry", reset); bind("mode", toggles.mode); bind("viewKey", toggles.view); bind("slow", toggles.slow);
  bind("motion", toggles.motion); bind("hudKey", toggles.hud); bind("panelKey", toggles.panel); bind("route", () => void runRoute());
  const loadout = el<HTMLSelectElement>("loadout"), enemyCount = el<HTMLSelectElement>("enemy-count");
  function equip(id: WeaponId) {
    sim.selectWeapon(id);
    viewmodel.equip(id);
    body.equip(id);
    loadout.value = id;
    el("ammo-name").textContent = courtWeaponNames[id] ?? sim.weapon.label;
    metrics.clear();
  }
  loadout.addEventListener("change", () => { equip(loadout.value as WeaponId); canvas.focus(); });
  enemyCount.addEventListener("change", () => {
    const count = Number(enemyCount.value);
    if (count === maxCourtOpponents) sim.mode = "runners";
    else if (sim.mode === "runners") sim.mode = "active";
    reset(count); labels(); metrics.clear(); canvas.focus();
  });
  el<HTMLInputElement>("blood").addEventListener("change", event => {
    workshop.blood = sim.destructionEnabled = (event.target as HTMLInputElement).checked;
    if (!workshop.blood) reset();
    metrics.clear();
  });
  el<HTMLInputElement>("blood-pressure").addEventListener("input", event => {
    workshop.pressure = Number((event.target as HTMLInputElement).value);
    metrics.clear();
  });
  const slider = (id: string, key: "deathBlend" | "recoil" | "opponentError") => {
    const input = el<HTMLInputElement>(id), show = () => { el(id + "Out").textContent = tuning[key].toFixed(2); };
    input.value = String(tuning[key]); show();
    input.addEventListener("input", () => { tuning[key] = Number(input.value); show(); });
  };
  slider("blend", "deathBlend"); slider("recoil", "recoil"); slider("error", "opponentError");

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-credits]")) button.addEventListener("click", () => {
    if (locked()) document.exitPointerLock();
    el<HTMLDialogElement>("credits").showModal();
  });
  window.addEventListener("keydown", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || el<HTMLDialogElement>("credits").open) return;
    if (event.code === "Tab" && !locked()) return;
    if ((event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)
      && (event.code === "Space" || event.code === "Enter")) return;
    if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    if (entry.hidden && /^Digit[0-9]$/.test(event.code)) {
      equip(firearmSlots[(Number(event.code.slice(-1)) + 9) % 10]);
      return;
    }
    keys.add(event.code);
    const action = ({
      Space: () => { press.jump = true; }, KeyR: () => { press.reload = true; }, KeyF: () => { press.fire = true; },
      KeyC: () => { crouchToggle = !crouchToggle; }, Enter: reset, Backspace: reset, KeyB: () => void runRoute(),
      KeyV: toggles.view, KeyG: toggles.slow, KeyO: toggles.mode, KeyM: toggles.motion, KeyH: toggles.hud, KeyP: toggles.panel, Tab: toggles.panel,
    } as Record<string, () => void>)[event.code];
    if (action) { action(); labels(); }
  });
  window.addEventListener("keyup", event => keys.delete(event.code));
  window.addEventListener("blur", () => { keys.clear(); aimHeld = fireHeld = false; });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("mousedown", event => {
    audio.resume();
    if (!locked()) capture();
    if (event.button === 0) press.fire = fireHeld = true;
    if (event.button === 2) aimHeld = true;
  });
  window.addEventListener("mouseup", event => {
    if (event.button === 0) fireHeld = false;
    if (event.button === 2) aimHeld = false;
  });
  document.addEventListener("pointerlockchange", () => { if (!locked()) fireHeld = false; });
  window.addEventListener("mousemove", event => {
    // Without mouse capture a held button drags the view, so the gym still works where pointer lock is refused.
    if (!locked() && !(event.buttons & 3)) return;
    if (Math.abs(event.movementX) > 600 || Math.abs(event.movementY) > 600 || route.active) return;
    rig.look(event.movementX, event.movementY, baseFov());
    lookX += event.movementX; lookY += event.movementY;
  });

  // ───── the repeatable route ─────
  type Leg = { to: [number, number]; sprint?: boolean } | { hold: number; crouch?: boolean } | { engage: true };
  const legs: Leg[] = [
    { to: [1.5, 2.3], sprint: true }, { hold: 0.7, crouch: true }, { engage: true },
    { to: [-0.9, 1.7] }, { to: [-1.2, -4.5] }, { to: [-1.2, -7.25] }, { to: [-4.6, -7.25] }, { to: [-9.75, -6.6] }, { to: [-9.75, -1.4] },
    { to: [-5.7, 2.7] }, { to: [-5.7, 6.6] }, { to: [-9.6, 6.6] }, { hold: 0.5 },
  ];
  const route = { active: false, leg: 0, t: 0, since: 0, fired: 0, frames: [] as number[], started: 0, done: (_: unknown) => {} };
  function routeInput(): Partial<StepInput> {
    const leg = legs[route.leg], p = sim.player, o = sim.opp;
    route.t += STEP; route.since += STEP;
    const next = () => { route.leg++; route.t = 0; };
    if (p.down || route.leg >= legs.length) { finishRoute(); return {}; }
    if ("to" in leg) {
      const dx = leg.to[0] - p.pos.x, dz = leg.to[1] - p.pos.z, yaw = Math.atan2(-dx, -dz);
      rig.yaw = toward(rig.yaw, yaw, 5 * STEP); rig.pitch = toward(rig.pitch, 0, 2 * STEP);
      if (Math.hypot(dx, dz) < 0.3 || route.t > 8) next();
      return { moveZ: Math.abs(wrap(yaw - rig.yaw)) < 0.5 ? 1 : 0, sprint: !!leg.sprint };
    }
    if ("hold" in leg) { if (route.t > leg.hold) next(); return { crouch: !!leg.crouch }; }
    // Engage: bring the sights to the opponent's chest and fire when they are on and the lane is open.
    const eye = sim.eyeHeight, dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, dy = o.pos.y + (o.crouched ? 0.8 : 1.3) - (p.pos.y + eye);
    const yaw = Math.atan2(-dx, -dz) - p.recoil.yaw, pitch = Math.atan2(dy, Math.hypot(dx, dz)) - p.recoil.pitch;
    rig.yaw = toward(rig.yaw, yaw, 6 * STEP); rig.pitch = toward(rig.pitch, pitch, 6 * STEP);
    const on = Math.abs(wrap(yaw - rig.yaw)) < 0.008 && Math.abs(pitch - rig.pitch) < 0.008 && o.sees;
    const fire = on && route.since > 0.3 && p.aim > 0.95;
    if (fire) { route.since = 0; route.fired++; }
    if (o.dead || route.fired >= 14 || route.t > 14) next();
    return { aim: true, fire };
  }
  function finishRoute() {
    if (!route.active) return;
    route.active = false;
    const frames = [...route.frames].sort((a, b) => a - b), o = sim.opp, s = sim.stats, p = sim.player;
    const result = {
      renderer: rendererLabel(renderer), view: rig.view, speed: timeScale, size: `${canvas.width}x${canvas.height}`,
      seconds: +sim.time.toFixed(2), frames: frames.length,
      medianMs: +(frames[Math.floor(frames.length / 2)] ?? 0).toFixed(2), p95Ms: +(frames[Math.floor(frames.length * 0.95)] ?? 0).toFixed(2),
      shots: s.shots, hits: s.hits, head: s.head, blocked: s.blocked, kills: s.kills, killTime: +s.killTime.toFixed(2),
      damageTaken: s.taken, opponentSettled: o.settled, playerDown: p.down, end: [p.pos.x, p.pos.y, p.pos.z].map(n => +n.toFixed(2)),
    };
    el("result").textContent = Object.entries(result).map(([key, value]) => `${key}: ${value}`).join("\n");
    route.done(result);
  }
  function runRoute() {
    if (sim.selectedWeapon !== "sidearm") equip("sidearm");
    if (sim.mode === "runners") sim.mode = "active";
    reset(1); labels();
    Object.assign(route, { active: true, leg: 0, t: 0, since: 0, fired: 0, frames: [], started: performance.now() });
    return new Promise(resolve => { route.done = resolve; });
  }

  /** A fixed capture camera for review shots: eye then target. */
  let watch: number[] | null = null;
  // ───── simulation events to picture and sound ─────
  const muzzle = new THREE.Vector3(), port = new THREE.Vector3(), q = new THREE.Quaternion(), side = new THREE.Vector3();
  function mark(kind: string) {
    const marker = el("marker");
    marker.className = "marker";
    void marker.offsetWidth;
    marker.className = `marker ${kind}`;
  }
  function drain() {
    const p = sim.player;
    for (const event of sim.events) switch (event.type) {
      case "aimKick": rig.yaw += event.yaw; rig.pitch = limitAimPitch(rig.pitch + event.pitch); break;
      case "shot": {
        const first = rig.view === "first" && !watch, mine = event.by === "player";
        const weapon = event.weapon ? weapons[event.weapon] : weapons.sidearm;
        if (mine) {
          if (first) { viewmodel.muzzleWorld(muzzle); viewmodel.portWorld(port); }
          else { body.muzzle.getWorldPosition(muzzle); port.copy(muzzle); }
          if (!event.secondary) {
            lastShot = 0;
            body.shoot();
            if (weapon.blade) { viewmodel.swing(); audio.swing(); }
            else {
              viewmodel.fire(p.ammo === 0, p.aim); rig.shot(p.aim); audio.playerShot(weapon.tone);
              fx.flash(first ? 0 : 2, muzzle, 18);
              side.set(1, 0, 0).applyQuaternion(camera.quaternion);
              if (!weapon.blast) sim.spawnDebris(false, port, q.random(),
                { x: side.x * (2.2 + Math.random() * 1.2) + p.vel.x, y: 1.2 + Math.random() + p.vel.y * 0.3, z: side.z * (2.2 + Math.random() * 1.2) + p.vel.z },
                { x: Math.random() * 40 - 20, y: Math.random() * 40 - 20, z: Math.random() * 40 - 20 });
            }
          }
          if (event.result === "hit" || event.result === "kill") {
            if (!event.secondary || event.result === "kill") {
              mark(event.result === "kill" ? "kill" : event.zone === "head" ? "head" : "hit");
              audio.hitConfirm(event.result === "kill", event.zone === "head");
            }
            if (event.result === "kill") rig.kill();
          }
        } else {
          const actor = opponents[event.actor ?? 0];
          actor.shoot();
          actor.muzzle.getWorldPosition(muzzle);
          fx.mountFlash(1, actor.muzzle, 0.6);
          fx.flash(1, muzzle, 14);
          audio.opponentShot(event.from);
        }
        if (!weapon.blade && !event.secondary) fx.tracer(muzzle, event.to, !mine);
        if (event.surface && event.normal) {
          fx.impact(event.to, event.normal, event.surface);
          if (!event.secondary) audio.impact(event.surface, event.to);
        }
        break;
      }
      case "blast": {
        if (event.barrel !== undefined) stage.setBarrelSpent(event.barrel);
        workshop.blast(event.at);
        audio.blast(event.at);
        const distance = camera.position.distanceTo(muzzle.set(event.at.x, event.at.y, event.at.z));
        if (distance < 12) rig.hurt(24 * (1 - distance / 12));
        break;
      }
      case "dry": audio.dry(); break;
      case "reload": audio.reload(event.empty, p.reloadDur); body.reload(p.reloadDur); break;
      case "footstep": audio.footstep(event.surface, event.loud, event.by === "opponent" ? event.at : undefined); break;
      case "land": rig.land(event.speed); audio.land(event.speed); break;
      case "hurt": {
        rig.hurt(event.amount); audio.hurt();
        hurtPulse = Math.min(1, hurtPulse + event.amount / 40);
        const f = heading(rig.yaw);
        el("arc").style.transform = `rotate(${Math.atan2(-event.dir.x * -f.z - event.dir.z * f.x, -event.dir.x * f.x - event.dir.z * f.z)}rad)`;
        arc = 1.6;
        break;
      }
      case "down": body.die(); audio.dull = 1; el("prompt").innerHTML = "Downed · <kbd>Enter</kbd> to retry"; break;
      case "injury":
        opponents[event.actor].destruction?.impact(event.link, event.point, event.dir, event.amount, event.severed, sim.weapon.blade);
        break;
      case "flinch":
        opponents[event.actor].flinch(event.zone, event.dir);
        // event.dir is the round's travel; the burst sprays back out of the entry wound, toward the shooter.
        workshop.impact(event.point, { x: -event.dir.x, y: -event.dir.y, z: -event.dir.z }, sim.weapon.blade, event.lethal);
        if (event.lethal) {
          opponents[event.actor].die();
          if (sim.stats.kills >= sim.opponentCount && !p.down) {
            el("prompt").innerHTML = "Court clear · <kbd>Enter</kbd> to run it again";
            promptTime = 3;
          }
        }
        break;
      case "whiz": audio.whiz(event.at); break;
    }
    sim.events.length = 0;
  }
  viewmodel.onMagazineDrop = () => {
    viewmodel.magazineWorld(muzzle);
    sim.spawnDebris(true, muzzle, camera.quaternion, { x: sim.player.vel.x, y: -0.6, z: sim.player.vel.z }, { x: 2, y: 0.5, z: -3 });
  };

  // ───── frame ─────
  const times: number[] = [];
  let last = performance.now(), bank = 0, steps = 0, readout = 0;
  const idle = { moveX: 0, moveZ: 0, sprint: false, crouch: false, aim: false, jump: false, fire: false, reload: false };
  const ahead = new THREE.Vector3(), up = new THREE.Vector3();
  const previousRows = new Map<string, string>();
  const row = (id: string, pairs: Record<string, string | number>) => {
    const html = Object.entries(pairs).map(([key, value]) => `<dt>${key}</dt><dd>${value}</dd>`).join("");
    if (previousRows.get(id) !== html) {
      previousRows.set(id, html);
      el(id).innerHTML = html;
    }
  };

  function frame(now: number, live = true) {
    const measure = live && entry.hidden && !document.hidden;
    const started = measure ? performance.now() : 0;
    const frameMs = Math.max(0, now - last);
    const real = Math.min(maxFrameSeconds, frameMs / 1000);
    last = now;
    times.push(frameMs);
    if (times.length > 600) times.shift();
    if (route.active) route.frames.push(frameMs);
    const dt = entry.hidden ? real * timeScale : 0, p = sim.player, o = sim.opp;
    if (!route.active && !locked()) {
      const turn = 110 * real;
      rig.look(((keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0)) * turn * 8, ((keys.has("ArrowDown") ? 1 : 0) - (keys.has("ArrowUp") ? 1 : 0)) * turn * 8, baseFov());
    }

    const simStart = measure ? performance.now() : 0;
    bank += dt; steps = 0;
    while (bank >= STEP && steps < maxSimSteps) {
      const manual = route.active ? routeInput() : {
        moveX: (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0), moveZ: (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0),
        sprint: keys.has("ShiftLeft") || keys.has("ShiftRight"), crouch: crouchToggle || keys.has("ControlLeft"), aim: aimHeld, ...press,
        fire: press.fire || (fireHeld && sim.weapon.automatic),
      };
      sim.step({ ...idle, ...manual, yaw: rig.yaw, pitch: rig.pitch, aimOrigin: rig.aimOrigin, aimSkip: rig.aimSkip });
      press.jump = press.fire = press.reload = false;
      rig.step(p.stepRise);
      drain();
      bank -= STEP; steps++;
    }
    const dropped = Math.floor(bank / STEP) * STEP;
    bank -= dropped;
    const simMs = measure ? performance.now() - simStart : 0;
    const alpha = bank / STEP, mix = (a: number, b: number) => a + (b - a) * alpha;
    lastShot += dt;
    if (viewmodel.rotor && body.rotor) {
      viewmodel.rotor.rotation.z += dt * 30 * Math.exp(-7 * lastShot);
      body.rotor.rotation.z = viewmodel.rotor.rotation.z;
    }

    const fov = rig.update(dt, sim, alpha, camera);
    const first = rig.view === "first", f = heading(rig.yaw);
    // The player's own body sits a hand behind the eye in first person so a look down shows chest and legs, not the inside of them.
    const back = first ? 0.1 + 0.24 * Math.max(0, -Math.sin(rig.pitch)) : 0;
    const mine: ActorView = {
      x: mix(p.prev.x, p.pos.x) - f.x * back, y: mix(p.prev.y, p.pos.y), z: mix(p.prev.z, p.pos.z) - f.z * back, yaw: rig.yaw + p.recoil.yaw,
      pitch: first ? 0 : limitAimPitch(rig.pitch + p.recoil.pitch), vx: p.vel.x, vz: p.vel.z, crouched: p.crouched,
      // In first person the body always holds the raised pose, so its arms stay above the cut and out of the rig's way.
      aim: first || (!p.sprinting && (p.aim > 0.2 || lastShot < 2.5 || p.reloadT > 0)),
    };
    body.cut.value = first && !p.down && !watch ? mine.y + sim.eyeHeight - 0.48 : 1000;
    body.gun.visible = !first || p.down;
    body.update(dt, mine);
    for (let index = 0; index < sim.opponentCount; index++) {
      const o = sim.opponentAt(index), actor = opponents[index];
      if (o.ragdoll) {
        actor.readRagdoll(sim, alpha, index);
      } else {
        actor.update(dt, {
          x: mix(o.prev.x, o.pos.x), y: mix(o.prev.y, o.pos.y), z: mix(o.prev.z, o.pos.z), yaw: o.yaw, vx: o.vel.x, vz: o.vel.z,
          pitch: Math.atan2(p.pos.y + sim.eyeHeight - 0.25 - (o.pos.y + 1.45), Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z)),
          crouched: o.crouched, aim: o.aim,
        });
        actor.writePose(sim, index);
      }
    }

    if (watch) { camera.position.set(watch[0], watch[1], watch[2]); camera.lookAt(watch[3], watch[4], watch[5]); }
    viewmodel.root.visible = first && !p.down && !watch;
    viewmodel.update({
      dt, fov, aim: p.aim, sprint: rig.sprint, reduce: rig.motion, bobX: rig.bobX, bobY: rig.bobY, bobRoll: rig.bobRoll,
      lookX: lookX / Math.max(real, 0.004) * 0.016, lookY: lookY / Math.max(real, 0.004) * 0.016,
      reloading: p.reloadT > 0, reloadProgress: sim.reloadProgress, reloadEmpty: p.reloadEmpty, empty: p.ammo === 0,
    });
    lookX = lookY = 0;
    const fxStart = measure ? performance.now() : 0;
    fx.update(dt, sim, alpha);
    for (let i = 0; i < sim.opponentCount; i++) opponents[i].destruction?.update(dt, sim, scene, workshop);
    workshop.update(dt, floorBelow);
    const effectsMs = measure ? performance.now() - fxStart : 0;
    camera.updateMatrixWorld();
    ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    audio.listen(camera.position, ahead, up);

    hurtPulse = Math.max(0, hurtPulse - 1.8 * dt); arc = Math.max(0, arc - dt);
    if (promptTime > 0 && (promptTime -= real) <= 0 && !p.down) el("prompt").textContent = "";
    stage.hurt.value = hurtPulse;
    stage.fade.value = p.down ? 1 : Math.max(0, (45 - p.health) / 45) * 0.6;
    el("arc").style.opacity = String(Math.min(1, arc * 1.5));
    const gap = 4 + Math.tan(sim.spread * deg) / Math.tan(fov * deg / 2) * window.innerHeight / 2;
    const cross = el("cross");
    cross.style.setProperty("--gap", `${gap.toFixed(1)}px`);
    cross.style.opacity = String(p.down || p.reloadT ? 0 : first ? Math.max(0, 1 - p.aim * 2.5) : 1);

    if ((readout += real) > 0.2) {
      readout = 0;
      el("health").style.width = `${p.health}%`;
      el("health").style.background = p.health < 35 ? "#ff6a4d" : "#e9e4d8";
      el("ammo").firstElementChild!.textContent = sim.weapon.blade ? "—" : String(p.ammo);
      el("ammo").classList.toggle("low", !sim.weapon.blade && p.ammo <= 3);
      if (!panel.hidden) {
        const s = sim.stats;
        row("frame", {
          "Sim steps": `${steps} × ${(STEP * 1000).toFixed(1)} ms`, Speed: timeScale === 1 ? "1×" : `${timeScale}×`,
        });
        row("player", {
          Speed: `${sim.playerSpeed.toFixed(2)} m/s`, Stance: p.down ? "downed" : p.crouched ? "crouch" : p.sprinting ? "sprint" : p.grounded ? "stand" : "air",
          Weapon: p.reloadT ? `reload ${(sim.reloadProgress * 100).toFixed(0)}%` : p.raise ? "raising" : p.aim > 0.95 ? "aimed" : "ready",
          "Base damage": sim.weapon.blast ? "Area effect" : sim.weapon.pellets > 1 ? `${sim.weapon.damage} HP × ${sim.weapon.pellets}` : `${sim.weapon.damage} HP`,
          Spread: `${sim.spread.toFixed(2)}°`, Recoil: `${(p.recoil.pitch / deg).toFixed(2)}°`, Health: p.health.toFixed(0),
        });
        row("shots", {
          Last: s.last, "Hits / shots": `${s.hits} / ${s.shots}`, Head: s.head, Blocked: s.blocked, Missed: s.misses, "On a defeated actor": s.spent,
          "First shot to defeat": s.killTime < 0 ? "—" : `${s.killTime.toFixed(2)} s`, Blasts: s.blasts,
        });
        row("opponent", {
          State: o.dead ? (o.settled ? "settled" : o.ragdoll ? "physics settle" : "authored fall") : o.state, Health: o.hp.toFixed(0),
          "Sees player": o.sees ? "yes" : "no", Rounds: sim.mode === "runners" ? "Unarmed" : `${o.ammo} · fired ${o.fired}`,
          Remaining: `${sim.opponentCount - s.kills} / ${sim.opponentCount}`,
          Cast: opponent.castId === "davi" ? "Davi Vale" : "Lia Nascimento",
          "Body cuts": opponent.destruction?.severed.size ?? 0,
          "Blood remaining": `${Math.round((opponent.destruction?.bloodRemaining ?? 1) * 100)}%`,
        });
      }
    }
    if (measure) metrics.beforeRender(now);
    const renderStart = measure ? performance.now() : 0;
    stage.render(now);
    if (measure) {
      const end = performance.now(), cpu = end - started;
      metrics.record({
        at: now, frame: frameMs, cpu, sim: simMs, render: end - renderStart, steps,
        lost: Math.max(0, frameMs - real * 1000) * timeScale + dropped * 1000,
        effects: effectsMs, particles: workshop.active, stains: workshop.pools,
      });
      paceGraphics(frameMs, cpu);
    }
  }

  const size = () => { stage.resize(window.innerWidth, window.innerHeight); metrics.clear(); };
  const qualitySelect = el<HTMLSelectElement>("perf-quality");
  qualitySelect.value = graphicsMode;
  function setQuality(next: GraphicsQuality) {
    quality = next;
    stage.setQuality(next);
    size();
  }
  function paceGraphics(frameMs: number, cpuMs: number) {
    if (graphicsMode !== "auto" || quality !== "balanced" || route.active || frameMs <= 0) return;
    pace.ms += Math.min(frameMs, 100);
    pace.frames++;
    if (frameMs > 25 && frameMs <= 100 && cpuMs < frameMs / 2) pace.slow++;
    if (pace.ms < 4_000) return;
    pace.windows = pace.slow >= pace.frames / 2 ? pace.windows + 1 : 0;
    pace.ms = pace.frames = pace.slow = 0;
    if (pace.windows >= 2) setQuality("low");
  }
  qualitySelect.addEventListener("change", () => {
    graphicsMode = qualitySelect.value as GraphicsMode;
    pace.ms = pace.frames = pace.slow = pace.windows = 0;
    setQuality(graphicsMode === "auto" ? "balanced" : graphicsMode);
    canvas.focus({ preventScroll: true });
  });
  window.addEventListener("resize", size);
  document.addEventListener("visibilitychange", () => {
    last = performance.now();
    pace.ms = pace.frames = pace.slow = pace.windows = 0;
  });
  setQuality(quality);
  // Every opponent owns its wound material: compile them all, then draw a few frames so the
  // render-target variants of the active pipeline are built before Play too.
  equip("pump");
  sim.mode = "runners";
  reset(opponents.length);
  for (const actor of opponents) actor.destruction?.warm(true);
  fx.warm(true); workshop.warm(true);
  await renderer.compileAsync(scene, camera);
  for (let k = 0; k < 3; k++) stage.render(performance.now() + k * 40);
  for (const actor of opponents) actor.destruction?.warm(false);
  fx.warm(false); workshop.warm(false);
  reset(maxCourtOpponents); labels();
  last = performance.now();
  renderer.setAnimationLoop(now => frame(now));

  const play = el<HTMLButtonElement>("play");
  play.disabled = false; play.textContent = "Play";
  play.addEventListener("click", () => {
    entry.hidden = true;
    metrics.start(el<HTMLInputElement>("auto-reports").checked);
    el("hud").hidden = false;
    labels();
    last = performance.now();
    audio.resume();
    capture();
  });
  play.focus();

  // Hooks for the browser check and for capture scripts.
  Object.assign(window, {
    __gym: {
      sim, rig, tuning, tuningDefaults, reset, runRoute, toggles, body, opponent, opponents, viewmodel, camera, scene, renderer, workshop, equip, gaitSpeeds: kit.speed,
      frameStats() { const sorted = [...times].sort((a, b) => a - b); return { median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.floor(sorted.length * 0.95)], frames: sorted.length }; },
      place(x: number, z: number, yaw = 0, pitch = 0) {
        sim.player.pos = { x, y: 0, z }; sim.player.prev = { x, y: 0, z }; sim.player.vel = { x: 0, y: 0, z: 0 };
        sim.movePlayer(x, 0, z); rig.yaw = yaw; rig.pitch = pitch;
      },
      press(name: "fire" | "jump" | "reload") { press[name] = true; },
      hold(code: string, on: boolean) { if (on) keys.add(code); else keys.delete(code); },
      aim(on: boolean) { aimHeld = on; },
      watch(view: number[] | null) { watch = view; },
      speed(scale: number) { timeScale = scale; metrics.clear(); },
      /** Capture mode: the page stops drawing on its own and each tick advances exactly one frame, CSS included. */
      manual() { renderer.setAnimationLoop(null); },
      async tick(ms = 1000 / 60) {
        for (const animation of document.getAnimations()) {
          const held = animation as Animation & { captured?: number };
          if (held.captured === undefined) { held.pause(); held.captured = 0; }
          held.currentTime = held.captured += ms;
        }
        frame(last + ms, false);
        await new Promise(resolve => requestAnimationFrame(resolve));
      },
      running: () => route.active,
    },
  });
  canvas.dataset.ready = "true";
}

boot().catch(error => {
  console.error(error);
  el("play").textContent = "Could not start";
  el("entry").querySelector("p")!.textContent = `The gym failed to load: ${error instanceof Error ? error.message : error}`;
});
