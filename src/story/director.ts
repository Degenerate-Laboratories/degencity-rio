import {cancelMorningRiders,prepareMorningRiders} from "../campaign/ride-cut";
// The director plays the compiled screenplay: it opens each scene where its staging says, plays the rows in order
// and hands the player the controls in the scenes that are played. Each scene is an async function the frame loop
// drives: its waits count scene time in `update`, so a paused game pauses the story.
import { courseThrough } from "../world/circuits";
import {castAttempts,retryCast} from "../client/cast-person";
import {recordCastWait} from "../client/shot-cast";
import { createRide } from "./ride";
import { missingCast, prepareFaces, speak } from "./performance";
import { acts, findScene, nextScene } from "./script";
import { createCameraRig } from "./shots";
import { gangStage } from "./stage/gang";
import { plumaWarning } from "./stage/pluma-song";
import { act1Stage } from "./stage/act-1";
import { cleanedClutter, finishArrival, flyInStart, prologueStage, restoreClutter } from "./stage/prologue";
import type { PrologueCheckpoint } from "./checkpoint";
import { createStoryUi } from "./ui";
import type { CarMount, ControllerState, CoursePoint, EventRow, LineRow, Ride, SceneContext, SceneScript, SceneStage, Seat, Shot, Story, StoryWorld } from "./types";

// ponytail: the cabin is empty and unlit until the cast is seated, so a speaker's seat cuts to an outside camera.
// Set CABIN once people sit in the car and the cabin has a light; the inside mounts are already placed in shots.ts.
const CABIN = false;
const seatMount: Record<Seat, CarMount> = CABIN
  ? { driver: "C2", front: "C3", rearLeft: "C4", rearRight: "C4" }
  : { driver: "C6", front: "C7", rearLeft: "C6", rearRight: "C7" };
// Seconds a shot is held before the camera may cut to the next speaker.
const HOLD = 2.5;

export function createStory(world: StoryWorld, options: {
  start?: string; outcome?: "win" | "lose";
  resume?: PrologueCheckpoint; onCheckpoint?: (checkpoint: PrologueCheckpoint) => void;
  /** The story bridge (client/main.ts playStory): stop after this scene, call `onDone` behind black and never begin
   *  the campaign, which is already running. `flags` seeds the scene flags, as a line's `when` reads them. */
  through?: string; onDone?: () => void; flags?: Record<string, string>;
} = {}): Story {
  const lifetime = new AbortController(), { signal } = lifetime;
  const ui = createStoryUi(signal), rig = createCameraRig(world.camera, world.ground);
  prepareFaces();
  const flags: Record<string, string> = { ...options.flags };
  let resume = options.resume;
  if (resume?.homeArrival) flags.homeArrival = resume.homeArrival;
  let opening = resume?.opening ?? "phone";
  function checkpoint() {
    if (signal.aborted || !options.onCheckpoint || !scene || !scene.id.startsWith("0.")) return;
    const arrival = flags.homeArrival;
    const homeArrival = arrival === "tv-mess" || arrival === "tv-clean" ? arrival : undefined;
    const id = scene.id === "0.01" && homeArrival ? "0.02" : scene.id;
    options.onCheckpoint({scene: id, opening: id === "0.01" ? opening : undefined, cleaned: cleanedClutter(), homeArrival});
  }
  // What `update` resolves: a wait counts scene time down, an until is asked every frame.
  const pending = new Set<{ left?: number; test?: () => boolean; done: () => void; loading?: boolean }>();
  // Per-frame work the current scene's beats registered, such as a staged race's view.
  const updaters = new Set<(dt: number) => void>();
  let scene: SceneScript | undefined, stage: SceneStage = {}, row = -1;
  let watched = false, skipping = false, quiet = true, weathered = false;
  // Still on the black a scene opened behind: one skipped while it loaded never lifts it, so the next scene cannot
  // match-cut out of it.
  let dark = false;
  let hour: number | undefined, ride: Ride | undefined;
  // The scene's route, the metres from its start to each point, and how far along it the player has come.
  let course: CoursePoint[] = [], along = [0], reached = 0;
  // The car mount the camera is on, and the seconds before it may leave it.
  let mount: CarMount | undefined, shotLeft = 0;
  let showingFilm = false;
  let waitingForCast = false, waitingForScenery = false;
  let endLine: (() => void) | undefined;
  let stopSpeaking: (() => void) | undefined;
  function clearLine() {
    endLine = undefined;
    stopSpeaking?.();
    stopSpeaking = undefined;
    world.say("");
    ui.clearCaption();
  }

  const wait = (seconds: number) => skipping ? Promise.resolve() : new Promise<void>(done => pending.add({ left: seconds, done }));
  const until = (test: () => boolean, loading = false) => skipping ? Promise.resolve() : new Promise<void>(done => pending.add({ test, done, loading }));
  async function castReady(includePrepared = false) {
    if (skipping || !missingCast(world.scene,includePrepared).length) { ui.loading(); return; }
    waitingForCast = true;
    const loading = "Loading characters…";
    ui.loading(loading);
    const start = performance.now();
    let interrupted = false;
    await until(() => {
      const missing = missingCast(world.scene,includePrepared);
      if (!missing.length) return true;
      if (!interrupted && missing.some(person=>person.failedLoads>=castAttempts)) {
        interrupted = true;
        ui.loading("Character download interrupted. Try again.", () => {
          for(const person of missingCast(world.scene,includePrepared))if(person.failedLoads>=castAttempts)retryCast(person);
          interrupted = false;
          ui.loading(loading);
        });
      }
      return false;
    }, true);
    waitingForCast = false;
    if(!skipping)recordCastWait("story:"+(scene?.id??"scene"),start);
    ui.loading();
  }
  // For what the frame loop does not drive, a fade or the city loading. A story disposed of meanwhile stops here
  // for good, as it does in a wait.
  async function real(promise: Promise<void>) {
    await promise;
    if (signal.aborted) await new Promise(() => {});
  }

  function cut(shot: Shot, hold = HOLD) {
    rig.cut(shot, ride);
    mount = shot.kind === "car" ? shot.mount : undefined;
    shotLeft = hold;
  }

  /** Gives the player the controls, the HUD, their car and their own camera. */
  function handOver() {
    watched = false;
    mount = undefined;
    ui.hint();
    world.hud(true);
    world.playerCar(!scene || !prologueStage[scene.id]);
    rig.release();
    world.controller.setActive(true);
  }

  /** Takes down what the last scene left standing. Called on a black screen. */
  function strike() {
    ride?.dispose();
    ride = undefined;
    course = []; along = [0]; reached = 0;
    ui.card();
    ui.stopFilm();
  }

  async function open(next: SceneScript) {
    const previous = scene?.id;
    const nextStage = prologueStage[next.id] ?? gangStage[next.id] ?? (import.meta.env.DEV ? act1Stage[next.id] : undefined) ?? {};
    scene = next; row = -1; skipping = false;
    updaters.clear();
    watched = next.mode === "STORY" || next.mode === "RIDE";
    document.body.dataset.storyScene = next.id;
    document.body.dataset.storyRow = "-1";
    world.controller.setActive(false);
    const matchCut = dark ? undefined : nextStage.cutFromPrevious?.(previous, flags);
    if (!matchCut) { await real(ui.black(true)); dark = true; }
    stage.leave?.(next.id);
    stage = nextStage;
    strike();

    stage.enter?.(world, next.id === "0.01" && !resume?.opening, flags);
    if (resume) restoreClutter(resume.cleaned);
    checkpoint();
    const { at } = stage;
    if (at && !matchCut) world.moveTo(at, stage.car ?? { x: at.x + 3 * Math.cos(at.yaw), z: at.z + 3 * Math.sin(at.yaw), yaw: at.yaw });
    hour = stage.hour;
    if (hour !== undefined) world.lighting.setHour(hour);
    if (stage.weather) { world.lighting.setWeather(stage.weather); weathered = true; }
    if (stage.route && next.mode !== "STORY") {
      course = courseThrough(stage.route);
      for (let i = 1; i < course.length; i++) along[i] = along[i - 1] + Math.hypot(course[i].x - course[i - 1].x, course[i].z - course[i - 1].z);
    }
    const riding = next.mode === "RIDE" && course.length > 1;
    if (riding) world.stream(course[0].x, course[0].z);
    // Give the surrounding city up to ten seconds. The staged cast has a separate readiness check.
    if (!matchCut) {
      waitingForScenery = true;
      ui.loading("Loading Rio…");
      try {await Promise.race([real(world.settle()),wait(10)]);}
      finally {waitingForScenery = false;}
    }
    if (signal.aborted) return;
    if(next.id==="0.08"){
      world.parkMotorcycle();
      prepareMorningRiders(world.scene);
    }
    world.disarm();

    if (riding) {
      world.controller.setActive(false);
      world.hud(false);
      world.playerCar(false);
      ride = createRide(world.scene, course, world.ground, stage.cruise, stage.seats);
      cut(stage.shot ?? { kind: "car", mount: "C7" });
    } else if (watched) {
      world.controller.setActive(false);
      world.hud(false);
      world.playerCar(!prologueStage[next.id]);
      const shot = matchCut ?? stage.shot;
      if (shot) cut(shot);
    }
    await castReady(stage.waitForPreparedCast);
    if (skipping || signal.aborted) return;
    if(!riding&&!watched){handOver();if(stage.inCar)world.controller.ride();}
    // Dawn starts on the title card. Reveal Dani when the card clears.
    if (!matchCut && next.id !== "0.08") { await real(ui.black(false)); dark = false; }
    ui.hint(watched ? "Space · Skip" : "");
  }

  async function say(line: LineRow, ctx: SceneContext) {
    const staged = stage.lines?.[line.id];
    if (staged?.when && !staged.when(flags)) return;
    const won = (flags.outcome ?? options.outcome ?? "win") === "win";
    // Takes: w plays on any win, l on a loss, c on a win the player chose to buy (any answered choice was yes).
    const bought = won && Object.values(flags).some(value => value === "yes");
    if (line.take === "c" ? !bought : line.take && (line.take === "w") !== won) return;
    await castReady();
    if(skipping || signal.aborted)return;
    if (ride) {
      // A filtered voice has no face in the car, so it plays over the wide shot the scene opened on.
      const wide = stage.shot?.kind === "car" && stage.shot.mount === "C1" ? "C1" : "C7", seat = stage.seats?.[line.speaker];
      const to = line.channel === "PHONE" || line.channel === "RADIO" ? wide : seat && seatMount[seat];
      if (to && to !== mount && shotLeft <= 0) cut({ kind: "car", mount: to });
    }
    ui.caption(line.speaker, line.text, line.channel, line.note);
    // The line stays up for its recording, or for a reading time where there is none.
    const words = line.text.split(/\s+/).filter(Boolean).length, spoken = world.say(line.id);
    if (import.meta.env.DEV && scene?.id === "5.02" && !spoken) plumaWarning("some dialogue clips are unavailable, holding their subtitles.");
    const hold = spoken ? spoken + 0.35 : words ? Math.max(1.4, 0.55 + 0.32 * words) : 1.2;
    const shot = staged?.shot;
    if (shot) cut(shot.kind === "fixed" && shot.to && shot.over === undefined ? { ...shot, over: hold } : shot);
    stopSpeaking = speak(line, staged, () => world.voiceTime(), undefined, world.voiceJaw);
    void staged?.beat?.(ctx, line);
    await Promise.race([wait(hold), new Promise<void>(done => { endLine = done; })]);
    if (signal.aborted) return;
    clearLine();
    await staged?.after?.(ctx);
    await wait(0.25);
  }

  async function route(event: EventRow) {
    const fraction = parseFloat(event.arg ?? "") / 100, length = along[along.length - 1], car = ride;
    if (!(fraction >= 0)) return;
    if (car) {
      // The jump cut: a ride that has not come this far by the time the lines are said skips ahead. The last
      // row of a route picks the car up 150 m short of the end and lets it arrive.
      const to = fraction < 1 ? fraction : 1 - 150 / length;
      if (car.progress < to) {
        const spot = course.find((_, i) => along[i] >= to * length) ?? course[course.length - 1];
        world.stream(spot.x, spot.z);
        car.jumpTo(to);
        cut({ kind: "car", mount: "C7" }, 2);
        if (fraction < 1) await wait(2);
      }
      if (fraction >= 1) await until(() => car.done);
    } else if (!watched && course.length) await until(() => reached >= fraction * length);
  }

  /** The player stops being in control from here: the camera holds where it is until the scene cuts. */
  function watch() {
    watched = true;
    world.controller.setActive(false);
    world.hud(false);
    ui.hint("Space · Skip");
  }

  async function marker(event: EventRow) {
    const mark = stage.marks?.[event.arg ?? ""];
    // On a ride a marker is where the car is going, so the car arrives there.
    if (ride) await route({ ...event, arg: "100%" });
    else if (mark && !watched) await until(() => Math.hypot(world.controller.state.x - mark.x, world.controller.state.z - mark.z) <= (mark.r ?? 12));
    // "STORY from here." in the note turns a played scene into a watched one once the mark is reached.
    if (!watched && /^STORY from here/i.test(event.note)) watch();
  }

  async function objective(event: EventRow) {
    ui.objective(event.strong);
    const title = /Mission title:\s*([^.]+)/.exec(event.note)?.[1];
    if (title) ui.title(title);
    const met = stage.objective;
    if (met) {
      // The player has to be able to do it, so a watched scene hands over here.
      if (watched) handOver();
      await until(() => met(world.controller.state));
    }
    ui.objective();
  }

  async function blackout(event: EventRow) {
    ui.hint();
    if (row !== 0) await real(ui.black(true));
    // "Title: DEGENCITY RIO. Card: 2026." is two lines of card.
    ui.card(event.note.split(/\.(?:\s+|$)/).flatMap(piece => /^\s*\w+:\s*(.+)/.exec(piece)?.[1] ?? []));
    await wait(3);
    ui.card();
  }

  // A stand-in until a scene stages the real race: the start is immediate, each split of the race takes six
  // seconds and the result is the one the story was started with. A staged "race:*" beat replaces all of this.
  async function race(event: EventRow) {
    if (event.arg === "start") return;
    if (event.arg?.startsWith("finished")) flags.outcome = options.outcome ?? "win";
    else await wait(6);
  }

  /** An ask the player answers without losing the controls: the answer lands in flags as `choice:<arg>`. */
  async function choose(event: EventRow) {
    const answer = await ui.choose(event.note, event.arg ?? event.family);
    flags[`choice:${event.arg ?? event.family}`] = answer;
    await wait(0.3);
  }

  async function play(ctx: SceneContext, event: EventRow) {
    const on = stage.on ?? {}, staged = (event.arg && on[`${event.family}:${event.arg}`]) || on[event.family];
    const flyIn = ctx.scene.id === "0.01" && event.family === "shot" && event.arg === "arrive"
      && !new URLSearchParams(location.search).has("live-fly-in");
    if (flyIn) {
      world.controller.setActive(false);
      world.hud(false);
      showingFilm = true;
      ui.hint("Space · Skip");
      try {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
          await real(ui.film("santa-marta-fly-in", event.note, true, {optional: true, title: "Santa Marta", start: flyInStart}));
        }
      } finally {
        showingFilm = false;
        ui.hint();
        finishArrival(ctx);
      }
    }
    else if (staged) await staged(ctx, event);
    else if (event.family === "route") await route(event);
    else if (event.family === "marker") await marker(event);
    else if (event.family === "objective") await objective(event);
    else if (event.family === "cut" && event.arg === "black") await blackout(event);
    else if (event.family === "race") await race(event);
    else if (event.family === "choice") await choose(event);
    else if (event.family === "film" && event.arg) {
      showingFilm = true;
      ui.hint("Space · Skip");
      try { await real(ui.film(event.arg, event.note, !world.soundEnabled())); }
      finally { showingFilm = false; }
    }
    else await wait(0.8);
  }

  async function perform(next: SceneScript) {
    await open(next);
    if (signal.aborted) return;
    // These two beats enter safely with the controller active and the phone down.
    const startRow = next.id === "0.01" && resume?.opening ? next.rows.findIndex(r => r.kind === "event" &&
      (resume!.opening === "tidy" ? r.family === "objective" : r.family === "phone" && r.arg === "ring")) : 0;
    resume = undefined;
    const ctx: SceneContext = { signal, world, scene: next, stage, ui, rig, ride, flags, wait, until, checkpoint, castReady,
      eachFrame: fn => { updaters.add(fn); return () => updaters.delete(fn); }, cut: shot => cut(shot) };
    for (row = Math.max(0, startRow); row < next.rows.length && !skipping && !signal.aborted; row++) {
      document.body.dataset.storyRow = String(row);
      const now = next.rows[row];
      if (next.id === "0.01" && now.kind === "event" && now.family === "objective") {
        opening = "tidy";
        checkpoint();
      }
      if (now.kind === "line") await say(now, ctx); else await play(ctx, now);
    }

  }

  async function run() {
    const start = options.start ?? resume?.scene;
    let next: SceneScript | undefined = (start && findScene(start)) || acts[0].scenes[0];
    for (; next; next = next.id === options.through ? undefined : nextScene(next.id)) {
      // A scene that fails is reported and the story carries on from the next one.
      try { await perform(next); } catch (error) { if (!signal.aborted) console.error(`Story scene ${next.id} stopped.`, error); }
      if (signal.aborted) return;
      // A failed staging callback can bypass the end of say(). Invalidate the
      // audio source and any in-flight decode before the next scene opens.
      clearLine();
      ui.loading();
      pending.clear();
      ui.objective();
      ui.hint();
    }
    await real(ui.black(true));
    strike();
    stage.leave?.();
    updaters.clear();
    const reachedDawn=scene?.id==="0.08";
    scene = undefined; hour = undefined; quiet = false;
    delete document.body.dataset.storyScene;
    delete document.body.dataset.storyRow;
    if (weathered) world.lighting.setWeather("auto");
    handOver();
    if (options.through) options.onDone?.();
    else if(reachedDawn)world.beginCampaign();
    await ui.black(false);
  }

  /** Ends the scene: every wait and until resolves now and the rows that are left do nothing. */
  function skipScene() {
    if (!scene) return;
    skipping = true;
    if(waitingForCast){void ui.black(true,0);dark=true;}
    ui.stopFilm();
    for (const waiting of pending) waiting.done();
    pending.clear();
    endLine?.();
  }

  function keydown(event: KeyboardEvent) {
    if (!scene || event.metaKey || event.ctrlKey || event.altKey) return;
    if(event.target instanceof HTMLButtonElement&&event.target.classList.contains("story-retry"))return;
    const skip = event.code === "KeyN";
    if (!skip && !((watched || showingFilm) && (event.code === "Space" || event.code === "Enter"))) return;
    if (document.querySelector("dialog[open]") || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (skip) skipScene(); else if (showingFilm) ui.stopFilm(); else endLine?.();
  }
  window.addEventListener("keydown", keydown, { capture: true, signal });

  // For browser checks.
  const probe = globalThis as { __story?: unknown };
  probe.__story = { get scene() { return scene?.id; }, get row() { return row; }, next: skipScene, skipLine: () => endLine?.(), flags };

  run();

  return {
    update(dt) {
      if (signal.aborted) return;
      if(waitingForCast){
        for(const waiting of pending)if(waiting.loading&&waiting.test!()){pending.delete(waiting);waiting.done();}
        return;
      }
      if (showingFilm) ui.muteFilm(!world.soundEnabled());
      if (hour !== undefined) world.lighting.setHour(hour);
      shotLeft -= dt;
      ride?.update(dt);
      for (const fn of updaters) fn(dt);
      if (!watched) {
        // The furthest point of the route the player has come within 30 m of.
        const { x, z } = world.controller.state;
        for (let i = course.length - 1; along[i] > reached; i--) {
          if (Math.hypot(course[i].x - x, course[i].z - z) <= 30) { reached = along[i]; break; }
        }
      }
      for (const waiting of pending) {
        if (waiting.left !== undefined ? (waiting.left -= dt) <= 0 : waiting.test!()) { pending.delete(waiting); waiting.done(); }
      }
      rig.update(dt);
    },
    get focus(): ControllerState | undefined {
      if (!ride) return undefined;
      const { x, z, yaw, speed } = ride.pose;
      return { mode: "drive", x, z, heading: yaw, carX: x, carZ: z, carHeading: yaw, speedKmh: speed * 3.6, canEnter: false, canExit: false, cruise: false };
    },
    get sceneId() { return scene?.id; },
    get loading() { return waitingForCast?"characters":waitingForScenery?"scenery":undefined; },
    get playingIntro() { return showingFilm && scene?.id === "0.01" && row === 0; },
    get quiet() { return quiet; },
    advance() {
      // Playtest Space: a film, then the line being said, then whatever the scene is waiting on (a timed beat,
      // an answer, a walk). Only the cast loading is left to finish.
      if (!scene) return false;
      if (showingFilm) { ui.stopFilm(); return true; }
      if (endLine) { endLine(); return true; }
      const waits = [...pending].filter(wait => !wait.loading);
      for (const wait of waits) { pending.delete(wait); wait.done(); }
      return waits.length > 0;
    },
    get watching() { return !!scene && watched; },
    dispose() {
      if (signal.aborted) return;
      lifetime.abort();
      cancelMorningRiders(world.scene);
      pending.clear();
      updaters.clear();
      if (scene) {
        clearLine();
        stage.leave?.();
        world.actions();
        if (scene.id === "0.01") world.phone("down");
        world.hud(true);
        world.playerCar(true);
        if (weathered) world.lighting.setWeather("auto");
      }
      scene = undefined;
      quiet = showingFilm = false;
      ride?.dispose();
      ride = undefined;
      ui.dispose();
      rig.release();
      delete document.body.dataset.storyScene;
      delete document.body.dataset.storyRow;
      delete probe.__story;
    },
  };
}
