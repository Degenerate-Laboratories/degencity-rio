// The story system's contract. The screenplay is the program: `make story` compiles game-content/story/screenplay.md
// into an ActScript, the director plays each scene's rows in order, and a scene's staging says only where it happens
// and how it is shot. A new plotline is screenplay rows plus a few lines of staging.
import type { Object3D, PerspectiveCamera } from "three/webgpu";
import type { CityDrive } from "../drive/city";
import type { ControllerState } from "../world/controller";
import type { CoursePoint } from "../world/circuits";

export type { ControllerState, CoursePoint };

// --- the compiled screenplay ------------------------------------------------------------------------------------

/** STORY and RIDE are watched. DRIVE, PLAY and MISSION hand the player control. */
export type Mode = "STORY" | "RIDE" | "DRIVE" | "PLAY" | "MISSION";

export interface LineRow {
  kind: "line";
  /** `act.scene.line`, e.g. "1.07.12". Win and lose takes share the number and differ in `take`. */
  id: string;
  /** As written in the screenplay, e.g. "LÉO", "LÉO-8", "SPECTATOR-1". */
  speaker: string;
  /** The parenthesised direction, without the channel word. */
  note?: string;
  /** How the voice reaches us, taken from the direction: a phone, a radio, a tape, or off screen. */
  channel?: "PHONE" | "RADIO" | "TAPE" | "O.S.";
  /** Empty for a wordless take such as a whistle. */
  text: string;
  /** Present when the line plays only after a win ("w"), a loss ("l") or a win the player chose to buy ("c"). */
  take?: "w" | "l" | "c";
}

export interface EventRow {
  kind: "event";
  /** The part before the colon: "route", "marker", "door", "objective", "cut", "race", "call", "shot". */
  family: string;
  /** The part after the colon, if any: "45%", "mare-alta", "front", "black", "finished(win|lose)". */
  arg?: string;
  /** The prose after the "·", markdown removed. Bold text is kept in `strong`. */
  note: string;
  /** The first bold phrase in the note, e.g. the objective "Get in the car." */
  strong?: string;
}

export type Row = LineRow | EventRow;

export interface SceneScript {
  /** "1.04" */
  id: string;
  title: string;
  mode: Mode;
  /** The slug line after the mode, e.g. "EXT. FOOT OF SANTA MARTA, RUA MARECHAL FRANCISCO DE MOURA · DUSK, 2026". */
  slug: string;
  rows: Row[];
}

export interface ActScript {
  act: number;
  title: string;
  scenes: SceneScript[];
}

// --- staging ----------------------------------------------------------------------------------------------------

/** A point on the ground and a clockwise heading from north in radians, as the world controller uses. */
export interface Pose { x: number; z: number; yaw: number }

/**
 * Car cameras from the screenplay. C1 windshield two-shot from the hood, C2 driver close, C3 front passenger close,
 * C4 back seat from between the headrests, C5 over the driver's shoulder, C6 exterior side track at the driver's
 * window, C7 high wide behind, C8 fixed kerb camera where the car is now.
 */
export type CarMount = "C1" | "C2" | "C3" | "C4" | "C5" | "C6" | "C7" | "C8";

export type Shot =
  /** A camera standing in the world. `push` moves it toward the target in metres a second. `to` is a second framing
   *  it eases to over `over` seconds, slow out and slow in. */
  | { kind: "fixed"; x: number; y: number; z: number; look: { x: number; y: number; z: number }; fov?: number; push?: number;
      to?: { x: number; y: number; z: number; look: { x: number; y: number; z: number }; fov?: number }; over?: number }
  /** A camera circling a point, `rate` in radians a second. */
  | { kind: "orbit"; centre: { x: number; y: number; z: number }; radius: number; height: number; rate: number; fov?: number }
  /** A camera on the story car. */
  | { kind: "car"; mount: CarMount; fov?: number };

export type Seat = "driver" | "front" | "rearLeft" | "rearRight";

/** What a beat can reach while it runs. */
export interface SceneContext {
  /** Aborted when the whole story is discarded, including a live chapter change. */
  readonly signal: AbortSignal;
  readonly world: StoryWorld;
  readonly scene: SceneScript;
  readonly stage: SceneStage;
  readonly ui: StoryUi;
  readonly rig: CameraRig;
  /** The story car, in RIDE scenes. */
  readonly ride?: Ride;
  /** Facts that carry across scenes: `outcome` is "win" or "lose" after the race, and every ask the player
   *  answered is here as `choice:<arg>` with "yes" or "no". */
  readonly flags: Record<string, string>;
  /** Persist progress inside a playable prologue beat, such as picking something up. */
  checkpoint(): void;
  /** Include prepared, off-screen rigs for a cut that the player can trigger. */
  castReady(includePrepared?: boolean): Promise<void>;
  /** Resolves after `seconds` of scene time. Resolves at once when the scene is being skipped. */
  wait(seconds: number): Promise<void>;
  /** Resolves on the first frame `test` is true. Skipping the scene (N) resolves it at once, like `wait`. */
  until(test: () => boolean): Promise<void>;
  /** Run `fn` every frame for the rest of the scene: per-frame work a beat needs, such as a staged race's view.
   *  Returns the function that stops it. Cleared when the scene ends. */
  eachFrame(fn: (dt: number) => void): () => void;
  cut(shot: Shot): void;
}

/** What an EVENT row does. Resolve when the beat is over. */
export type Beat = (ctx: SceneContext, row: EventRow) => void | Promise<void>;

/** How one line is played. Everything is optional; a line with no entry plays on the shot the scene is already on. */
export interface LineStage {
  /** Whether this take fits the choices the player made earlier. */
  when?: (flags: SceneContext["flags"]) => boolean;
  /** The camera cuts here as the line starts. A fixed shot with `to` and no `over` moves for as long as the line is held. */
  shot?: Shot;
  /** The crowd clip the speaker plays for the line. */
  gesture?: string;
  /** What the speaker's face holds from this line on: how much of happy, angry, sad, surprised and relaxed, each 0 to 1. */
  mood?: Record<string, number>;
  /** Who the speaker looks at, by cast id. Left out, the last person on stage who spoke. */
  toward?: string;
  /** Runs alongside the line, which does not wait for it: a step, a turn. */
  beat?: (ctx: SceneContext, line: LineRow) => void | Promise<void>;
  /** Hold the staging after the caption clears until the accompanying action finishes. */
  after?: (ctx: SceneContext) => void | Promise<void>;
}

/** Where a scene happens and how it is shot. Everything is optional; an unstaged scene still plays its lines. */
export interface SceneStage {
  /** Where the player stands when the scene opens. */
  at?: Pose;
  /** Where the player's car stands. Beside the player if left out. */
  car?: Pose;
  /** DRIVE and MISSION: the scene opens with the player already at the wheel. */
  inCar?: boolean;
  /** Hour of the day held for the whole scene, 0 to 24. */
  hour?: number;
  weather?: "clear" | "cloudy" | "rain";
  /**
   * RIDE: points the story car's route passes through; the road graph fills in the streets between.
   * DRIVE: the same, and the last point is where the player has to arrive.
   */
  route?: [number, number][];
  /** RIDE cruising speed in metres a second. Default 15. */
  cruise?: number;
  /** The camera when the scene opens. RIDE defaults to C7; STORY defaults to wherever the camera was. */
  shot?: Shot;
  /** An already staged shot in the same set can cut directly from the previous scene. */
  cutFromPrevious?: (previous: string | undefined, flags: SceneContext["flags"]) => Shot | undefined;
  /** Who sits where, by screenplay speaker name. In a RIDE the camera cuts to the mount for the speaker's seat. */
  seats?: Record<string, Seat>;
  /** Targets for `marker:<name>` rows: the player has to come within `r` metres (default 12). */
  marks?: Record<string, { x: number; z: number; r?: number }>;
  /** Completes the scene's `objective` row. Default: completes at once. */
  objective?: (state: ControllerState) => boolean;
  /** Beats for this scene's EVENT rows, keyed by "family:arg" or just "family". These replace the default beat. */
  on?: Record<string, Beat>;
  /** How single lines are played, keyed by line id ("0.07.01"). */
  lines?: Record<string, LineStage>;
  /** Runs once as the scene opens, behind black: set the place as this scene needs it. */
  enter?: (world: StoryWorld, freshOpening: boolean, flags: SceneContext["flags"]) => void;
  /** Also hold the opening for prepared actors who enter during the scene. */
  waitForPreparedCast?: boolean;
  /** Runs once, when the scene ends and the next one opens: strike anything the scene built, such as a staged race. */
  leave?: (nextScene?: string) => void;
}

// --- the pieces -------------------------------------------------------------------------------------------------

/** The story's own screen layer: captions, objective, cards. It sits outside the game HUD so the HUD can hide. */
export interface StoryUi {
  /** Hold the black across loading phases, with a delayed status or an immediate retry. */
  loading(message?: string, retry?: () => void): void;
  /** Show a line. `channel` styles a phone, radio, tape or off-screen voice. */
  caption(speaker: string, text: string, channel?: LineRow["channel"], note?: string): void;
  clearCaption(): void;
  /** The current objective, or nothing to clear it. */
  objective(text?: string): void;
  /** A mission or act title that shows for a few seconds. */
  title(text: string): void;
  /** Fade to black (true) or back in (false). Resolves when the fade is done. */
  black(on: boolean, seconds?: number): Promise<void>;
  /** Text on the black screen, one entry per line. Call with nothing to clear. */
  card(lines?: string[]): void;
  /** A cutscene slot over the scene: public/film/cutscenes/<id>.mp4, else stills/<id>.webp, else `note` as text.
   *  Resolves after playback, fallback, or skip. */
  film(id: string, note: string, muted: boolean, options?: {optional?: boolean; title?: string; start?: number}): Promise<void>;
  stopFilm(): void;
  muteFilm(muted: boolean): void;
  /** A small key hint, e.g. "Space · Skip". */
  hint(text?: string): void;
  /** An ask the game carries on around: resolves "yes" or "no". Used for choices such as the race cheat. */
  choose(prompt: string, id?: string): Promise<"yes" | "no">;
  dispose(): void;
}

/** A car that drives a route by itself. The story owns it; it is not the player's physics car. */
export interface Ride {
  /** The car model's root, for camera mounts. */
  readonly group: Object3D;
  readonly pose: { x: number; y: number; z: number; yaw: number; speed: number };
  /** Distance travelled along the route as a fraction, 0 to 1. */
  readonly progress: number;
  /** True once the car has stopped at the end of the route. */
  readonly done: boolean;
  /** Cruising speed cap in metres a second. */
  cruise: number;
  /** Jump to a fraction of the route and carry on at cruising speed. This is the jump cut. */
  jumpTo(fraction: number): void;
  update(dt: number): void;
  dispose(): void;
}

export interface CameraRig {
  /** Take the camera and hold `shot` until the next cut. `car` is needed for car mounts. */
  cut(shot: Shot, car?: Ride): void;
  /** Write the camera for this frame. Call after the world controller has run. Does nothing when released. */
  update(dt: number): void;
  /** True while the rig owns the camera. */
  readonly active: boolean;
  /** Give the camera back to the world controller. */
  release(): void;
}

/** The city's physics race car, when the game runs one: a staged race borrows it and its simulation. */
export interface StoryDrive {
  readonly city: CityDrive;
  /** Teleport the car, streaming the city in around it. */
  place(pose: Pose, y: number): void;
}

/** What the game hands the story. Built in src/client/main.ts; nothing else in the game knows about the story. */
export interface StoryWorld {
  scene: Object3D;
  camera: PerspectiveCamera;
  controller: {
    readonly state: ControllerState;
    reset(foot: Pose, car: Pose): void;
    setActive(active: boolean): void;
    /** Seat the player in the car where it stands. */
    ride(): void;
  };
  lighting: { setHour(hour: number): void; setWeather(weather: "clear" | "cloudy" | "rain" | "auto"): void };
  /** Road or ground height at a point. `from` picks the level where roads are stacked. */
  ground(x: number, z: number, from?: number): number;
  /** Put the player and the car somewhere and bring the city, traffic and map in around them. */
  moveTo(foot: Pose, car: Pose): void;
  parkMotorcycle():void;
  beginCampaign():void;
  /** Bring the city in around a point without moving the player, before a cut. */
  stream(x: number, z: number): void;
  /** Resolves when the ground and buildings around the last streamed point have loaded. */
  settle(): Promise<void>;
  /** Show or hide the game HUD. */
  hud(show: boolean): void;
  /** Put the weapon away. */
  disarm(): void;
  /** Plays the recording of a line, by its id, and stops the one before it. Returns its length in seconds (0 if there is none). */
  say(line: string): number;
  soundEnabled(): boolean;
  /** Seconds into the recording now being heard, or undefined when none is: the clock a speaker's mouth keeps. */
  voiceTime(): number | undefined;
  voiceJaw?(seconds: number | undefined): number;
  /** Léo's phone in first person: out of sight, held up to read, or at his ear; `screen` is what it shows. */
  phone(hold: "down" | "look" | "ear", screen?: "ring" | "call"): void;
  /** Things to do on the Tab wheel in place of the weapons, each with its icon (`id`) and what picking it does. None gives the weapons back. */
  actions(cards?: { id: string; name: string; pick(): void }[]): void;
  /** Show or hide the player's physics car, which a RIDE replaces with the story car. */
  playerCar(show: boolean): void;
  /** The city's own physics race car, when it exists. A staged race uses it. */
  race?: StoryDrive;
}

/** The running story, as the game's frame loop sees it. */
export interface Story {
  readonly playingIntro: boolean;
  readonly sceneId: string | undefined;
  readonly loading: "characters" | "scenery" | undefined;
  /** Advance one frame. Call after the world controller has updated and before anything reads the camera. */
  update(dt: number): void;
  /**
   * Where the city should stream, populate traffic and draw the map while the story has the player off the
   * controller, e.g. on a ride. Undefined when the controller's own state is right.
   */
  readonly focus: ControllerState | undefined;
  /** True while police heat, the helicopter and street reactions should not run. */
  readonly quiet: boolean;
  /** Playtest: stops the film, cuts the line being said, or ends the wait in hand (a timed beat, a walk, a press). False if there is none. */
  advance(): boolean;
  /** True while the player is watching: the game must not give the controller back, e.g. when the map closes. */
  readonly watching: boolean;
  dispose(): void;
}
