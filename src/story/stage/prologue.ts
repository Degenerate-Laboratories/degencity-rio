import {ringtone} from "../../client/phone-ring";
import {earnGoodBoy} from "../../client/good-boy";
import {Vector3} from "three/webgpu";
import {farofa} from "../../campaign/dog-foley";
import {bower,reach} from "../../campaign/gang-wounds";
import {performer} from "../performance";
// Where the prologue happens: Léo and Luana's house at the top of Santa Marta (src/client/casa.ts) and the lane below
// it. Places are in the house's own frame (x across the front, +z out over the balcony, the floor at 0) and turned
// into world metres here.
import { CastPerson, type Pose as Act } from "../../client/cast-person";
import { casa, casaProps } from "../../client/interiors";
import { cityOutput } from "../../client/audio-context";
import type { Beat, Pose, SceneContext, SceneStage } from "../types";

const c = Math.cos(casa.yaw), s = Math.sin(casa.yaw);
/** A spot in the house's frame, in world metres. */
const room = (x: number, z: number) => ({ x: casa.x + c * x + s * z, z: casa.z - s * x + c * z });
/** A world point in the house's frame. */
const local = (p: { x: number; z: number }) => ({ x: (p.x - casa.x) * c - (p.z - casa.z) * s, z: (p.x - casa.x) * s + (p.z - casa.z) * c });
// The heading (clockwise from north) that looks out over the balcony: the house's +z.
const WINDOW = Math.PI - casa.yaw;
/** Standing at a spot in the house, turned `facing` from looking out over the balcony toward the house's +x (a
 *  quarter turn faces +x, as `rotation.y` turns the cast). */
const standing = (x: number, z: number, facing = 0): Pose => ({ ...room(x, z), yaw: WINDOW - facing });
/** A camera at a spot in the house, `y` over its floor, looking at another. */
const shot = (from: [number, number, number], to: [number, number, number], fov?: number) => ({
  kind: "fixed" as const, ...room(from[0], from[2]), y: casa.y + from[1], look: { ...room(to[0], to[2]), y: casa.y + to[1] }, fov,
});
// The player's car, parked out of the way down the hill: the house has no road.
const car: Pose = { x: -1431.6, z: 3862.5, yaw: 2.746 };
const DUSK = 18, NIGHT = 23, SMALL_HOURS = 3.2, DAWN = 6.2;

// The cast on their marks. A person is the house's for the scene that put them there and leaves with it. Each has a
// seed of their own, so no two stand breathing in step. `face` is for someone who speaks on screen: the skin whose
// face moves, on its rig however far the camera is.
const cast = new Set<CastPerson>();
function put(id: string, x: number, z: number, facing: number, pose: Act = "idle", { face = false } = {}) {
  const person = new CastPerson(id, "story", casaProps.root!, cast.size * 3.7 + 1);
  person.root.position.set(x, 0, z);
  person.root.rotation.y = facing;
  person.pose = pose;
  person.face = person.forced = face;
  cast.add(person);
  return person;
}
let taken: CastPerson[] = [];
// People on the move, each with the function that puts them on their last mark at once.
const walking = new Map<CastPerson, () => void>();
const strike = () => { walking.clear(); taken = []; for (const person of cast) person.dispose(); cast.clear(); };
/** Turned to face a spot from another, as `rotation.y` turns the cast. */
const toward = (from: [number, number], to: [number, number]) => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** Walks someone through marks in the house's frame at `pace` metres a second, then stands them in `then`, turned to
 *  `face`. With no marks they turn where they stand. A second walk puts them at the end of the first. */
function walk(ctx: SceneContext, person: CastPerson | undefined, marks: [number, number][], face?: [number, number], then: Act = "idle", pace = 1.2) {
  if (!person || !cast.has(person)) return;
  walking.get(person)?.();
  const at = person.root.position, last = marks.at(-1) ?? [at.x, at.z], facing = () => face ? toward(last, face) : person.root.rotation.y;
  let i = 0;
  // The walk clip strides at 1.4 metres a second.
  if (marks.length) { person.gesture = undefined; person.pose = "walk"; person.speed = pace / 1.4; }
  // Turns toward a heading the short way round, and says how far off it still is.
  const swing = (to: number, dt: number) => { const d = Math.atan2(Math.sin(to - person.root.rotation.y), Math.cos(to - person.root.rotation.y)); person.root.rotation.y += d * Math.min(1, 6 * dt); return Math.abs(d); };
  const arrive = () => { stop(); walking.delete(person); at.x = last[0]; at.z = last[1]; person.root.rotation.y = facing(); person.pose = then; };
  const stop = ctx.eachFrame(dt => {
    if (i === marks.length) { if (swing(facing(), dt) < .02) arrive(); return; }
    const [x, z] = marks[i], far = Math.hypot(x - at.x, z - at.z), step = pace * dt;
    if (far <= step) { at.x = x; at.z = z; if (++i === marks.length) person.pose = then; return; }
    at.x += (x - at.x) / far * step; at.z += (z - at.z) / far * step;
    swing(Math.atan2(x - at.x, z - at.z), dt);
  });
  walking.set(person, arrive);
}

// The shower running behind the bathroom door: hissing noise, until the returned function is called.
function shower() {
  const out = cityOutput("ambience"), ctx = out.context, noise = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise.buffer = buffer; noise.loop = true;
  band.type = "bandpass"; band.frequency.value = 2600; band.Q.value = .5;
  gain.gain.value = 0; gain.gain.setTargetAtTime(.035, ctx.currentTime, .4);
  noise.connect(band).connect(gain).connect(out); noise.start();
  return () => { gain.gain.setTargetAtTime(0, ctx.currentTime, .25); noise.stop(ctx.currentTime + 1.5); };
}
let water = () => {};
// Farofa's bark, from the recordings in public/sound/home.
const barks: AudioBuffer[] = [];
function bark(signal: AbortSignal) {
  if (signal.aborted) return;
  const out = cityOutput(), ctx = out.context as AudioContext;
  if (!barks.length) for (const name of ["bark-1", "bark-2"]) void fetch(new URL(`./sound/home/${name}.ogg`, document.baseURI), { signal })
    .then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b))
    .then(b => { if (!signal.aborted) { barks.push(b); if (barks.length === 1) bark(signal); } }, () => {});
  const buffer = barks[Math.floor(Math.random() * barks.length)];
  if (!buffer) return;
  const voice = ctx.createBufferSource(), gain = ctx.createGain();
  voice.buffer = buffer; gain.gain.value = .7;
  voice.connect(gain).connect(out); voice.start();
  const stop = () => voice.stop();
  signal.addEventListener("abort", stop, { once: true });
  voice.onended = () => signal.removeEventListener("abort", stop);
}

// F belongs to the interaction shown on screen. Start each beat with a fresh press.
let pressed = false, tabbed = false;
window.addEventListener("keydown", event => { if (event.code === "Tab") tabbed = true; }, true);
let turboLane: number | undefined;
window.addEventListener("keydown", event => {
  if (event.repeat || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
      document.querySelector("dialog[open], #wheel:not([hidden])")) return;
  if (event.code === "KeyF") pressed = true;
  if (turboLane !== undefined) {
    if (event.code === "KeyA" || event.code === "ArrowLeft") turboLane = Math.max(-1, turboLane - 1);
    if (event.code === "KeyD" || event.code === "ArrowRight") turboLane = Math.min(1, turboLane + 1);
  }
});
/** F at a spot: the hint shows within reach, and the press is taken there. */
function press(ctx: SceneContext, x: number, z: number, hint: string, reach = 1.4) {
  pressed = false;
  return ctx.until(() => {
    const at = local(ctx.world.controller.state), near = Math.hypot(at.x - x, at.z - z) <= reach;
    ctx.ui.hint(near ? hint : "");
    const done = near && pressed;
    pressed = false;
    return done;
  }).then(() => ctx.ui.hint(""));
}

/** How the house stands when a scene opens: the door shut or open, Luana's bag on the table or not. */
const set = (door: boolean, bag: boolean, messy?: boolean) => () => {
  casaProps.setDoor(door);
  if (casaProps.dog) casaProps.dog.visible = !door;
  if (casaProps.bag) casaProps.bag.visible = bag;
  if (casaProps.bagContents) casaProps.bagContents.visible = false;
  if (casaProps.bagChain) casaProps.bagChain.visible = false;
  if (messy) for (const piece of casaProps.mess) piece.visible = true;
};

export const cleanedClutter = () => casaProps.mess.filter(piece => !piece.visible).map(piece => piece.name);
export function restoreClutter(cleaned: string[]) {
  for (const piece of casaProps.mess) piece.visible = !cleaned.includes(piece.name);
}

// Down beside Farofa, seen from the kitchen.
async function pet(ctx: SceneContext) {
  // Cover loading and both fades too. The wheel and the world both listen
  // independently, and neither owns an interaction until the shot is over.
  const block = (event: KeyboardEvent) => {
    if (event.code !== "KeyF" && event.code !== "Tab") return;
    if (document.querySelector("dialog[open]")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener("keydown", block, { capture: true, signal: ctx.signal });
  try { await petShot(ctx); }
  finally {
    if (!ctx.signal.aborted) pressed = false;
    window.removeEventListener("keydown", block, true);
  }
}

async function petShot(ctx: SceneContext) {
  const { controller } = ctx.world, knee: [number, number] = [-.26, 3.05], dog: [number, number] = [.45, 3.2];
  if (!await Promise.race([casaProps.loadDog(), ctx.wait(5).then(() => false)]) || ctx.signal.aborted) return;
  ctx.ui.objective();
  await ctx.ui.black(true, .25);
  controller.setActive(false); ctx.world.hud(false);
  const leo=put("leo", ...knee, toward(knee, dog), "crouch", {face:true});
  const hound=casaProps.dog!,head=hound.getObjectByName("DEF-spine009")??hound;
  const paw=hound.getObjectByName("DEF-front_toeL"),pad=new Vector3();
  const lean=bower(),look=performer(leo,()=>head),hand=new Vector3(),other=new Vector3();
  let time=0;
  leo.mood={happy:.65,relaxed:.25};
  leo.perform=(actor,dt)=>{
    time+=dt;
    // When Farofa stands, meet the lifted paw instead of following his head out of reach.
    const raised=paw?Math.min(1,Math.max(0,(paw.getWorldPosition(pad).y-casa.y-.14)*3)):0;
    lean(actor,.43-.29*raised);
    look(actor,dt);
    // Follow the moving head through the play bow. The free hand rests on his knee.
    head.getWorldPosition(hand);
    hand.y+=.125;
    const stroke=.06*Math.sin(time*6)-.07;
    hand.x+=c*stroke;
    hand.z-=s*stroke;
    pad.y+=.045;
    pad.x-=c*.09;pad.z+=s*.09;
    hand.lerp(pad,raised);
    reach(actor,"left",hand);
    const leg=actor.bone("rightLowerLeg");
    if(leg){leg.getWorldPosition(other);other.y+=.07;reach(actor,"right",other);}
  };
  ctx.cut(shot([.17,.76,4.34], [.13,.60,3.2], 65));
  await ctx.castReady();
  if (ctx.signal.aborted) return;
  casaProps.petYaw=toward(dog,knee);
  casaProps.pet();
  earnGoodBoy();
  if(ctx.world.soundEnabled())farofa("play",.54);
  await ctx.ui.black(false, .25);
  await ctx.wait(3.6);
  await ctx.ui.black(true, .25);
  casaProps.petYaw=undefined;
  ctx.ui.hint("");
  strike();
  ctx.rig.release(); controller.setActive(true); ctx.world.hud(true);
  await ctx.ui.black(false, .25);
}

const playLabel = "Play video game";
const raceSeconds = 3.4;
// A quiet two-note start cue for Luana to hear from the doorway.
function turboStart() {
  const out = cityOutput(), ctx = out.context, start = ctx.currentTime;
  const tone = ctx.createOscillator(), volume = ctx.createGain();
  tone.type = "square";
  volume.gain.value = 0;
  for (const [delay, hz] of [[0, 523], [.09, 784]]) {
    const at = start + delay;
    tone.frequency.setValueAtTime(hz, at);
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(.028, at + .004);
    volume.gain.linearRampToValueAtTime(0, at + .08);
  }
  tone.connect(volume).connect(out);
  tone.start(start);
  tone.stop(start + .18);
}

// Give the TV its own shot. A player who still wants to tidy can put the game down
// before the reunion commits the next checkpoint.
async function game(ctx: SceneContext) {
  ctx.world.controller.setActive(false);
  ctx.world.hud(false);
  ctx.ui.objective();
  turboLane = 0;
  casaProps.tv(0, turboLane);
  if (ctx.world.soundEnabled()) turboStart();
  ctx.cut(shot([-3.90, 1.16, 2.91], [-4.2, .95, 4.03], 39));
  pressed = false;
  ctx.ui.hint("A / D · Steer | F · Keep tidying");
  let elapsed = 0;
  const stop = ctx.eachFrame(dt => { elapsed += dt; casaProps.tv(elapsed, turboLane); });
  await ctx.until(() => pressed || elapsed >= raceSeconds);
  stop();
  turboLane = undefined;
  casaProps.tv();
  ctx.ui.hint("");
  if (pressed) {
    ctx.rig.release();
    ctx.world.controller.setActive(true);
    ctx.world.hud(true);
    return false;
  }
  ctx.flags.homeArrival = casaProps.mess.some(piece => piece.visible) ? "tv-mess" : "tv-clean";
  ctx.checkpoint();
  revealReunion();
  ctx.cut(HER2);
  return true;
}

// A brief first-person shower before she gets home. Afterwards he can finish
// tidying, repeat the shower or wait at the rail.
async function showerBeforeDinner(ctx: SceneContext) {
  const { controller } = ctx.world;
  await ctx.ui.black(true, .2);
  controller.setActive(false); ctx.world.hud(false);
  ctx.ui.objective();
  casaProps.shower(true, true);
  water = ctx.world.soundEnabled() ? shower() : () => {};
  ctx.cut(shot([3.69, 1.49, -3.60], [3.90, 1.82, -4.04], 52));
  await ctx.ui.black(false, .2);
  await ctx.wait(2.2);
  ctx.cut(shot([3.76, 1.30, -3.64], [3.91, .02, -3.48], 55));
  await ctx.wait(1.25);
  await ctx.ui.black(true, .2);
  stopShower();
  ctx.rig.release(); controller.setActive(true); ctx.world.hud(true);
  await ctx.ui.black(false, .2);
}

function stopShower() {
  casaProps.shower(false);
  water(); water = () => {};
}

// Sunday evening, and the game's controls. The weekend's mess is his to pick up or leave, the dog is there to pet and
// the television to play on: the wheel (Tab) offers them. Both the balcony and the television bring Luana home.
const tidyClues:Record<string,string>={
  pizza:"Pizza box on the crate",cans:"Cans by the crate",dishes:"Dishes by the sink",
  shirt:"Shirt on the bedroom floor",towel:"Towel on the sofa",shorts:"Shorts at the foot of the bed",
};
const tidy: Beat = async (ctx, row) => {
  await ctx.castReady(true);
  if (ctx.signal.aborted) return;
  const { controller } = ctx.world, total = casaProps.mess.length, from = { x: controller.state.x, z: controller.state.z };
  const objective = row.strong ?? row.note;
  let shown = "", todo = "", walked = false, trackClutter = false;
  tabbed = false;
  const playGame = () => { todo = "game"; };
  let petting = false;
  const petFarofa = () => {
    if (petting || todo) return;
    todo = "pet";
  };
  ctx.world.actions([
    { id: "phone", name: "Phone", pick: () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP" })) },
    { id: "wait", name: "Wait for Luana", pick: () => { todo = "wait"; } },
    { id: "paw", name: "Pet Farofa", pick: petFarofa },
    { id: "pad", name: playLabel, pick: playGame },
    { id: "shower", name: "Take a shower", pick: () => { todo = "shower"; } },
    { id: "broom", name: "Tidy up", pick: () => { trackClutter = true; } },
  ]);
  while (!ctx.signal.aborted) {
    pressed = false;
    let offered = "";
    await ctx.until(() => {
      if (todo) return true;
      const me = controller.state, at = local(me), left = casaProps.mess.filter(piece => piece.visible);
      walked ||= Math.hypot(me.x - from.x, me.z - from.z) > 1.2;
      const far = (piece: { position: { x: number; z: number } }) => Math.hypot(piece.position.x - at.x, piece.position.z - at.z);
      const piece = left.sort((a, b) => far(a) - far(b))[0];
      const text = piece ? (trackClutter ? tidyClues[piece.name] + " · " : objective + " Optional cleanup · ")
        + (total-left.length) + " of " + total + " picked up." : objective;
      if (text !== shown) ctx.ui.objective(shown = text);
      const pieceDistance = piece ? far(piece) : Infinity;
      const dogDistance = Math.hypot(at.x - .45, at.z - 3.2);
      const tvDistance = Math.hypot(at.x + 4.2, at.z - 3.35); // reachable floor in front of the set
      const byDog = dogDistance <= 1.4 && dogDistance <= pieceDistance;
      const byTV = tvDistance <= 1.4 && tvDistance <= pieceDistance;
      // The balcony is the direct route, even if Léo never walked or opened the wheel.
      const teach = !walked ? "WASD · Walk     Mouse · Look" : !tabbed ? "Hold Tab · Things to do" : "";
      const rail = at.z > 4.9 && at.x > -4.9 && at.x < 2.9;
      const bath = Math.hypot(at.x - 2.2, at.z + 1.4) < 1.1;
      const action = bath ? "Take a shower" : byDog ? "Pet Farofa" : byTV ? playLabel
        : pieceDistance <= 1.5 ? "Pick up" : rail ? "Wait for Luana" : "";
      ctx.ui.hint(action === "Wait for Luana" && !walked ? "F · Wait for Luana  |  WASD · Walk  |  Mouse · Look" : action ? "F · " + action : teach);
      // A pickup can expose a different action in the same spot. Let the new
      // prompt draw before a second F can commit it.
      const took = pressed && offered === action;
      offered = action;
      pressed = false;
      if (took && action === "Take a shower") todo = "shower";
      if (took && action === "Pet Farofa") petFarofa();
      if (took && action === playLabel) playGame();
      if (took && action === "Pick up") {
        piece.visible = false;
        ctx.checkpoint();
      }
      return !!todo || took && action === "Wait for Luana";
    });
    ctx.ui.hint("");
    if (!todo) break;
    const what = todo; todo = "";
    if (what === "shower") await showerBeforeDinner(ctx);
    else if (what === "pet") {
      petting = true;
      try { await pet(ctx); }
      finally { petting = false; }
    }
    else if (what === "wait" || await game(ctx)) break;
    shown = "";
  }
  if (ctx.signal.aborted) return;
  ctx.world.actions();
  ctx.ui.objective();
};

// Keep the seven-second approach past the kites, with the original easing into the balcony.
export const flyInStart = 5;
const arrive: Beat = async (ctx) => {
  const { controller } = ctx.world, seconds = 12;
  const from = [-46, 26, 150], to = [-1.7, 1.95, 9.6], look = [[-6, -6, 40], [-1.8, 1.45, 0]];
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
  let t = flyInStart;
  const frame = () => { const u = Math.min(1, t / seconds), k = u * u * (3 - 2 * u); ctx.cut(shot(mix(from, to, k), mix(look[0], look[1], Math.min(1, k * 1.6)))); };
  controller.setActive(false);
  ctx.world.hud(false);
  frame();
  const stop = ctx.eachFrame(dt => { t += dt; frame(); });
  await ctx.wait(1.2);
  ctx.ui.title("Santa Marta");
  await ctx.wait(seconds - flyInStart - 1.2);
  // Through black to his own eyes at the rail, the city in front of him.
  await ctx.ui.black(true, .3);
  stop();
  finishArrival(ctx);
  await ctx.ui.black(false, .5);
};

export function finishArrival(ctx: SceneContext) {
  strike();
  ctx.rig.release();
  // He can look about and walk while he talks; the HUD comes with the controls, after the call.
  ctx.world.controller.setActive(true);
}

// Léo answers after one double ring. F can pick up sooner, including on resume.
let endHomeRing: (() => void) | undefined;
const ring: Beat = async (ctx) => {
  if (ctx.world.soundEnabled()) endHomeRing = ringtone();
  ctx.world.phone("look", "ring");
  ctx.ui.hint("Incoming call · Luana · F · Answer");
  pressed = false;
  let elapsed = 0;
  const stop = ctx.eachFrame(dt => { elapsed += dt; });
  await ctx.until(() => pressed || elapsed >= 1.2);
  stop();
  pressed = false;
  endHomeRing?.();
  endHomeRing = undefined;
  ctx.ui.hint("On the phone · Luana");
  ctx.world.phone("look", "call");
  await ctx.wait(.25);
  ctx.world.phone("ear");
  await ctx.wait(.3);
};
const hang: Beat = async (ctx) => {
  ctx.ui.hint("");
  ctx.world.phone("look");
  await ctx.wait(.3);
  ctx.world.phone("down");
  await ctx.wait(.3);
  ctx.world.hud(true);
};

const LEO: [number, number] = [-2.9, 3.5], LUANA: [number, number] = [-1.5, 4.25];
// Build both reunion rigs during the opening. The active scene's strike never takes down the waiting pair.
let reunion: CastPerson[] = [];
function prepareReunion() {
  if (reunion.length) return;
  reunion = [put("leo", ...LEO, toward(LEO, LUANA), "idle", {face:true}),
    put("luana", ...LUANA, toward(LUANA, LEO), "idle", {face:true})];
  for (const person of reunion) {
    cast.delete(person);
    person.root.visible = false;
    person.preload = true;
  }
}
export function revealReunion() {
  prepareReunion();
  for (const person of reunion) {
    person.preload = false;
    person.root.visible = true;
  }
}
// Scene 0.07's marks for the three who stay put.
const LEO7: [number, number] = [.7, 1.1], DANI7: [number, number] = [-.2, .85], LUANA7: [number, number] = [4.0, 3.35];
// The two close views of scenes 0.02 and 0.04: her from beside him, him from beside her.
const HER2 = shot([-2.4, 1.5, 3.31], [-1.5, 1.5, 4.25], 34), HIM2 = shot([-1.62, 1.5, 3.74], [-2.9, 1.55, 3.5], 34);
const HOME = shot([1.5, 1.55, 1.0], [-1.9, 1.2, 4.4]);
const HER4 = shot([.5, 1.5, .3], [1.0, 1.5, -.9], 32), HIM4 = shot([.8, 1.5, -.25], [.2, 1.55, .9], 32);
/** A camera that moves from one framing to another for as long as its line is held. */
const glide = (from: ReturnType<typeof shot>, to: ReturnType<typeof shot>) => ({ ...from, to });
/** Someone in the scene's cast, by id. */
const on = (id: string) => [...cast].find(person => person.id === id);
export const prologueStage: Record<string, SceneStage> = {
  // Léo alone on his balcony at dusk, the city in front of him and the weekend's mess behind.
  "0.01": {
    enter: (_world, freshOpening) => {
      set(false, false, true)();
      if (freshOpening) put("leo", -1.8, 5.95, 0, "idle", {face:true});
      prepareReunion();
    },
    at: standing(-1.8, 5.9, 0), car, hour: DUSK, weather: "clear", leave: next => {
      if (next !== "0.02") { for (const person of reunion) person.dispose(); reunion = []; }
      endHomeRing?.(); endHomeRing = undefined;
      casaProps.petYaw=undefined; pressed = tabbed = false; turboLane = undefined; casaProps.tv(); stopShower(); strike();
    },
    lines: { "0.01.06": { when: flags => !flags.homeArrival } },
    on: { "shot:arrive": arrive, "phone:ring": ring, "phone:hang": hang, objective: tidy },
  },
  // Luana is home. The two of them at the balcony door, the city behind them, seen from the kitchen.
  "0.02": {
    enter: () => {
      set(false, false)();
      revealReunion();
      for (const person of reunion) cast.add(person);
      reunion = [];
    },
    leave: next => { if (next !== "0.03") stopShower(); casaProps.tv(); strike(); },
    at: standing(-1.2, 2.6, 0), car, hour: DUSK + .3, weather: "clear",
    shot: HOME,
    cutFromPrevious: (previous, flags) => previous === "0.01" && flags.homeArrival ? HER2 : undefined,
    // The room while she greets the dog and when she goes; between, each of them from beside the other.
    lines: {
      "0.02.14": { when: flags => !!flags.homeArrival, shot: HIM2, toward: "luana", mood: { surprised: .75 } },
      "0.02.15": { when: flags => !!flags.homeArrival, shot: HER2, toward: "leo", mood: { happy: .35 } },
      "0.02.13": { when: flags => flags.homeArrival === "tv-mess", shot: HER2, toward: "leo", mood: { angry: .3 } },
      "0.02.01": { shot: HOME, mood: { happy: .3 } },
      "0.02.02": { shot: HIM2, mood: { happy: .3 } }, "0.02.03": { when: flags => flags.homeArrival !== "tv-mess", shot: HER2, mood: { happy: .5 } },
      "0.02.04": { when: flags => flags.homeArrival !== "tv-mess", shot: HIM2 }, "0.02.05": { shot: HER2 },
      "0.02.06": { shot: HIM2 }, "0.02.07": { shot: HER2 }, "0.02.08": { shot: HER2, mood: {} }, "0.02.09": { shot: HIM2, mood: {} },
      "0.02.10": { shot: HER2, mood: { sad: .4 } }, "0.02.11": { shot: HIM2, mood: { happy: .3 } }, "0.02.12": {
        shot: shot([2.90, 1.15, 2.91], [2.60, .88, 2.38], 37), mood: { happy: .6 },
        beat: () => { casaProps.bag!.visible=true; casaProps.bagChain!.visible=true; },
      },
    },
    on: {
      "cast:home": ctx => {
        // The edge of the TV is visible in Léo’s close-up, including after a reload.
        if (ctx.flags.homeArrival) casaProps.tv(raceSeconds);
        return ctx.wait(.4);
      },
      "door:bathroom": async (ctx) => { casaProps.bag!.visible = true; strike(); casaProps.shower(true); await ctx.wait(1); },
    },
  },
  // Alone with the bag on the kitchen table, the shower running.
  "0.03": {
    enter: () => {
      set(false, true)();
      casaProps.shower(true);
      const luana = put("luana", 3.90, -3.88, toward([3.90,-3.88],[2.2,-1.4]), "idle", { face: true });
      luana.skin = "luana-towel";
      luana.gesture = "rinse";
    },
    leave: () => { stopShower(); strike(); },
    at: standing(.53, 1.06, toward([.53,1.06],[3.90,-3.88])), car, hour: NIGHT - 2, weather: "clear",
    lines: { "0.03.01": { beat: ctx => { water = ctx.world.soundEnabled() ? shower() : () => {}; } } },
    on: { objective: async (ctx, row) => {
      ctx.ui.objective(row.strong);
      await press(ctx, 2.6, 2.38, "F · Look in the bag", 1.6);
      ctx.ui.objective();
      ctx.world.controller.setActive(false); ctx.world.hud(false);
      ctx.cut(shot([2.85, 1.48, -2.38], [3.90, 1.10, -3.88], 46));
      await ctx.wait(2.6);
      if (casaProps.bagContents) casaProps.bagContents.visible = true;
      ctx.cut(shot([2.28, 1.17, 2.85], [2.49, .84, 2.41], 37));
    } },
  },
  // The necklace. Luana in the wash-corner doorway and Léo facing her, seen past his shoulder.
  "0.04": {
    enter: () => { set(false, true)(); if (casaProps.bagContents) casaProps.bagContents.visible = true; put("luana", 1.0, -.9, toward([1, -.9], [.2, .9]), "idle", { face: true }).skin = "luana-towel"; put("leo", .2, .9, toward([.2, .9], [1.0, -.9]), "idle", { face: true }); },
    leave: strike,
    at: standing(1.3, 1.0, Math.PI * .6), car, hour: NIGHT - 2, weather: "clear",
    shot: shot([2.5, 1.55, 2.3], [.75, 1.25, -.5]),
    // Past his shoulder to open and for the plan; between, each of them from beside the other.
    lines: {
      "0.04.01": { shot: glide(shot([.5, 1.38, .65], [1.0, 1.32, -.9], 38), HER4), toward: "leo" },
      "0.04.02": { shot: shot([.57, 1.36, .40], [1.0, 1.25, -.9], 39) },
      "0.04.15": { shot: HIM4 }, "0.04.16": { shot: HER4 },
      "0.04.03": { shot: HER4 }, "0.04.04": { shot: HIM4 }, "0.04.05": { shot: HER4 }, "0.04.06": { shot: HIM4 },
      "0.04.07": { shot: glide(HER4, shot([.58, 1.5, .05], [1.0, 1.5, -.9], 30)), mood: { sad: .6 } },
      "0.04.08": { shot: HIM4, mood: { sad: .4 } }, "0.04.09": { shot: HER4 },
      "0.04.10": { shot: glide(HIM4, shot([.72, 1.52, -.05], [.2, 1.55, .9], 30)), mood: { sad: .5, angry: .3 } },
      "0.04.11": { shot: HER4, mood: { happy: .5 } }, "0.04.12": { shot: HIM4, mood: { happy: .3 } },
      "0.04.13": { shot: shot([2.5, 1.55, 2.3], [.75, 1.25, -.5]), mood: {} }, "0.04.14": { shot: HER4, mood: { happy: .8 } },
    },
    on: { "cast:necklace": ctx => ctx.wait(.2) },
  },
  // To bed: through the bedroom door to the foot of the bed.
  "0.05": {
    enter: set(false, true),
    at: standing(-.7, .7, Math.PI), car, hour: NIGHT, weather: "clear",
    objective: state => { const at = local(state); return Math.hypot(at.x + 3.3, at.z + 1.7) <= 1.1; },
  },
  // 03:12. Up from the bed to the front door, Dani on the landing outside.
  "0.06": {
    enter: () => { set(false, true)(); put("dani", 4.15, 5.2, Math.PI, "idle", {face:true}); }, leave: strike,
    at: standing(-2.2, -2.5, .6), car, hour: SMALL_HOURS, weather: "clear",
    on: {
      objective: async (ctx, row) => {
        ctx.ui.objective(row.strong);
        await press(ctx, 4.15, 3.9, "F · Open the door", 1.5);
        casaProps.setDoor(true);
        ctx.ui.objective();
      },
    },
  },
  // Luana is held beside the front door, where the action film picks her up.
  // Tomé crosses from the balcony to her, then to Léo and back to the door.
  "0.07": {
    enter: () => {
      set(true, true)();
      put("leo", ...LEO7, toward(LEO7, [-1.9, 3.7]), "handsUp", { face: true }).mood = { sad: .35, angry: .3 };
      put("dani", ...DANI7, toward(DANI7, [-1.9, 3.7]), "handsUp", { face: true }).mood = { sad: .8 };
      const luana = put("luana", ...LUANA7, toward(LUANA7, [-1.9, 3.7]), "cower", { face: true });
      luana.gesture = "kneel"; luana.mood = { sad: .7, surprised: .4 };
      const tome = put("tome", -1.9, 3.7, 0, "idle", { face: true });
      // He looks out at the city until he turns.
      tome.gesture = "idle";
      taken = [luana, put("coruja-rider", 4.58, 3.50, toward([4.58, 3.50], LUANA7)), put("coruja-big", -.9, 1.5, toward([-.9, 1.5], LEO7)),
        put("coruja-lieutenant", 3.9, 1.0, toward([3.9, 1.0], LEO7)), put("coruja-young", 4.15, 5.3, 0)];
    },
    leave: strike,
    at: standing(-1, 1.6, Math.PI / 2), car, hour: SMALL_HOURS, weather: "clear",
    shot: shot([2.2, 1.7, .9], [-1.9, 1.35, 3.7], 50),
    lines: {
      // Past the two with their hands up to the man in the balcony door, and in on him as he turns.
      "0.07.01": { shot: glide(shot([2.2, 1.7, .9], [-1.9, 1.35, 3.7], 50), shot([.6, 1.55, 2.4], [-1.9, 1.5, 3.7], 38)), gesture: "idle",
        // Unless the line was skipped and he is already on his way in to her.
        beat: async ctx => { const tome = on("tome"); await ctx.wait(3.3); if (!tome || walking.has(tome) || tome.root.position.z !== 3.7) return; tome.gesture = undefined; walk(ctx, tome, [], LEO7); } },
      // He comes in to her; from beside her, low.
      "0.07.02": { shot: glide(shot([2.3, 1.65, 1.9], [-1.8, 1.4, 3.7], 53), shot([2.3, 1.65, 1.9], [3.25, 1.42, 3.55], 53)), toward: "luana",
        beat: ctx => walk(ctx, on("tome"), [[3.15, 3.65]], LUANA7, "idle", 1.1) },
      "0.07.03": { shot: shot([3.08, 1.32, 3.23], [4, .95, 3.35], 38), toward: "tome",
        beat: ctx => walk(ctx, on("tome"), [], LUANA7) },
      "0.07.04": { shot: shot([3.86, 1.32, 3.22], [3.15, 1.57, 3.65], 42), toward: "luana", gesture: "idle" },
      "0.07.05": { shot: shot([.1, 1.5, 2.6], [.3, 1.5, 1.0], 38), toward: "tome" },
      // He leaves her and crosses to Léo.
      "0.07.06": { shot: glide(shot([1.9, 1.6, .5], [2.9, 1.45, 3.55], 45), shot([1.9, 1.6, .5], [-.4, 1.45, 2.5], 45)), toward: "leo",
        beat: ctx => walk(ctx, on("tome"), [[-.1, 2.4]], LEO7, "idle", .9) },
      "0.07.07": { shot: glide(shot([.5, 1.55, 1.5], [-.1, 1.6, 2.4], 32), shot([.4, 1.57, 1.7], [-.1, 1.6, 2.4], 32)), toward: "leo", gesture: "idle",
        beat: ctx => walk(ctx, on("tome"), [], LEO7) },
      "0.07.08": { shot: shot([.42, 1.52, 1.85], [.7, 1.58, 1.1], 34), toward: "tome" },
      // They close in. She recoils on her mark until the film takes over the action.
      "0.07.09": { shot: glide(shot([1.4, 1.6, 1.75], [2.4, 1.12, 3.3], 54), shot([1.55, 1.6, 1.85], [3.9, 1.28, 3.45], 48)), toward: "leo",
        beat: ctx => {
          if(ctx.world.soundEnabled())bark(ctx.signal);
          const luana = on("luana");
          if (luana) { luana.gesture = "terrified"; luana.mood = { angry: .45, surprised: .5 }; }
          walk(ctx, on("coruja-big"), [[3.35, 3.46]], LUANA7);
          walk(ctx, on("tome"), [[4.15, 4.45]], LEO7);
        } },
      // His hands come down, and the lieutenant comes over.
      "0.07.10": { shot: glide(shot([.6, 1.5, 2.5], [.7, 1.58, 1.1], 30), shot([.62, 1.52, 2.2], [.7, 1.58, 1.1], 30)), toward: "tome", gesture: "argue", mood: { angry: .5, sad: .5 },
        beat: ctx => { const leo = on("leo"); if (leo) leo.pose = "idle"; walk(ctx, on("coruja-lieutenant"), [[2.0, .9]], LEO7); } },
      // The door from inside the room, Tomé in it over the three: where the drag-off film opens.
      "0.07.11": { shot: shot([3.48, 1.48, 2.55], [4.15, 1.58, 4.45], 34), toward: "leo", gesture: "idle",
        beat: () => { for (const arrive of [...walking.values()]) arrive(); } },
      "0.07.12": { shot: shot([3.29, 1.16, 2.24], [4, 1.10, 3.35], 36), toward: "leo",
        beat: ctx => { walk(ctx, on("leo"), [], LUANA7); if(ctx.world.soundEnabled())bark(ctx.signal); } },
      "0.07.13": { shot: glide(shot([1.9, 1.5, 2.15], [.7, 1.58, 1.1], 30), shot([1.6, 1.52, 1.9], [.7, 1.58, 1.1], 30)), toward: "luana", gesture: "idle", mood: { sad: .7 } },
      // The others are gone. Tomé turns back from the landing to deliver the deadline.
      "0.07.14": { shot: shot([3.66, 1.48, 3.06], [4.15, 1.52, 4.83], 36), toward: "leo", gesture: "idle",
        beat: () => {
          for (const person of taken) { person.dispose(); cast.delete(person); }
          taken = [];
          const tome = on("tome")!;
          tome.root.position.set(4.15, 0, 4.83);
          tome.root.rotation.y = toward([4.15, 4.83], LEO7);
        } },
    },
  },
  // Dawn in the living room. Reveal Dani in the open door after the title, then cut to the visor.
  "0.08": {
    at: standing(.6, 3.3, Math.atan2(4.15 - .6, 4.4 - 3.3)), car, hour: DAWN, weather: "cloudy",
    enter: () => { set(true, false)(); put("dani", 4.15, 4.18, toward([4.15, 4.18], [.6, 3.3]), "idle", {face:true}); },
    on: {
      "cast:lane": ctx => ctx.ui.black(false, .3),
      objective: async (ctx, row) => { ctx.ui.objective(row.strong); await ctx.wait(2); },
    },
    leave: () => { strike(); set(true, false)(); },
  },
};
