// Where the prologue happens: Léo and Luana's house at the top of Santa Marta (src/client/casa.ts) and the lane below
// it. Places are in the house's own frame (x across the front, +z out over the balcony, the floor at 0) and turned
// into world metres here.
import { CastPerson, type Pose as Act } from "../../client/cast-person";
import { casa, casaProps } from "../../client/interiors";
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
const shot = (from: [number, number, number], to: [number, number, number]) => ({
  kind: "fixed" as const, ...room(from[0], from[2]), y: casa.y + from[1], look: { ...room(to[0], to[2]), y: casa.y + to[1] },
});
// The player's car, parked out of the way down the hill: the house has no road.
const car: Pose = { x: -1431.6, z: 3862.5, yaw: 2.746 };
// The lane under the house, heading downhill.
const lane: Pose = { x: -1570.2, z: 3409.8, yaw: 2.0 };
const DUSK = 18, NIGHT = 23, SMALL_HOURS = 3.2, DAWN = 6.2;

// The cast on their marks. A person is the house's for the scene that put them there and leaves with it.
const cast = new Set<CastPerson>();
function put(id: string, x: number, z: number, facing: number, pose: Act = "idle") {
  const person = new CastPerson(id, "story", casaProps.root!);
  person.root.position.set(x, 0, z);
  person.root.rotation.y = facing;
  person.pose = pose;
  cast.add(person);
  return person;
}
const strike = () => { for (const person of cast) person.dispose(); cast.clear(); };
/** Turned to face a spot from another, as `rotation.y` turns the cast. */
const toward = (from: [number, number], to: [number, number]) => Math.atan2(to[0] - from[0], to[1] - from[1]);

// F: one listener for the whole prologue. A beat reads `pressed` on its own frame and clears it.
let pressed = false;
window.addEventListener("keydown", event => { if (event.code === "KeyF" && !event.repeat) pressed = true; });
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
  if (casaProps.bag) casaProps.bag.visible = bag;
  if (messy) for (const piece of casaProps.mess) piece.visible = true;
};

// Sunday evening. The weekend's mess is his to pick up or leave; either way the scene goes on when he waits for her
// at the balcony rail, so the first thing the game shows is the city.
const tidy: Beat = async (ctx, row) => {
  const total = casaProps.mess.length;
  let shown = "";
  await ctx.until(() => {
    const at = local(ctx.world.controller.state), left = casaProps.mess.filter(piece => piece.visible);
    const text = left.length ? `${row.strong} ${total - left.length} of ${total} picked up.` : "Wait for Luana on the balcony.";
    if (text !== shown) ctx.ui.objective(shown = text);
    const far = (piece: { position: { x: number; z: number } }) => Math.hypot(piece.position.x - at.x, piece.position.z - at.z);
    const piece = left.sort((a, b) => far(a) - far(b))[0], reach = piece && far(piece) <= 1.5;
    const rail = at.z > 4.9 && at.x > -4.9 && at.x < 2.9;
    ctx.ui.hint(reach ? "F · Pick up" : rail ? "F · Wait for Luana" : "");
    const took = pressed;
    pressed = false;
    if (took && reach) piece.visible = false;
    return took && !reach && rail;
  });
  ctx.ui.hint("");
  ctx.ui.objective();
};

// The opening shot: in over the roofs of the favela to the house at the top of it and its lit balcony.
const arrive: Beat = async (ctx) => {
  const { controller } = ctx.world, seconds = 12;
  const from = [-46, 26, 150], to = [-1.7, 1.95, 9.6], look = [[-6, -6, 40], [-1.8, 1.45, 0]];
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
  let t = 0;
  // Slow out of the wide view, slower still into the balcony.
  const frame = () => { const u = Math.min(1, t / seconds), k = u * u * (3 - 2 * u); ctx.cut(shot(mix(from, to, k), mix(look[0], look[1], Math.min(1, k * 1.6)))); };
  controller.setActive(false);
  ctx.world.hud(false);
  frame();
  const stop = ctx.eachFrame(dt => { t += dt; frame(); });
  await ctx.wait(1.2);
  ctx.ui.title("Santa Marta");
  await ctx.wait(seconds - 1.2);
  // Through black to his own eyes, looking back the way the camera came.
  await ctx.ui.black(true, .3);
  stop();
  ctx.rig.release();
  controller.setActive(true);
  ctx.world.hud(true);
  await ctx.ui.black(false, .5);
};

const LEO: [number, number] = [-2.9, 3.5], LUANA: [number, number] = [-1.5, 4.25];

export const prologueStage: Record<string, SceneStage> = {
  // Léo alone in the living room at dusk, the balcony and the city in front of him, the weekend's mess about.
  "0.01": {
    enter: set(false, false, true),
    at: standing(-1.8, 1.2, 0), car, hour: DUSK, weather: "clear",
    on: { "shot:arrive": arrive, objective: tidy },
  },
  // Luana is home. The two of them at the balcony door, the city behind them, seen from the kitchen.
  "0.02": {
    enter: set(false, false), leave: strike,
    at: standing(-1.2, 2.6, 0), car, hour: DUSK + .3, weather: "clear",
    shot: shot([1.5, 1.55, 1.0], [-1.9, 1.2, 4.4]),
    on: {
      "cast:home": async (ctx) => { put("leo", ...LEO, toward(LEO, LUANA)); put("luana", ...LUANA, toward(LUANA, LEO)); await ctx.wait(.4); },
      "door:bathroom": async (ctx) => { casaProps.bag!.visible = true; strike(); await ctx.wait(1); },
    },
  },
  // Alone with the bag on the kitchen table, the shower running.
  "0.03": {
    enter: set(false, true),
    at: standing(.9, 1.3, Math.PI / 2), car, hour: NIGHT - 2, weather: "clear",
    on: { objective: async (ctx, row) => { ctx.ui.objective(row.strong); await press(ctx, 2.6, 2.38, "F · Look in the bag", 1.6); ctx.ui.objective(); } },
  },
  // The necklace. The film slot carries the scene; behind it Luana in the wash corner by the bathroom door, Léo by the table.
  "0.04": {
    enter: set(false, true), leave: strike,
    at: standing(1.3, 1.0, Math.PI * .6), car, hour: NIGHT - 2, weather: "clear",
    shot: shot([3.7, 1.6, 3.7], [1.0, 1.2, -1.3]),
    on: { "cast:necklace": async (ctx) => { put("luana", 1.0, -1.2, .3); put("leo", 1.9, .9, Math.PI); await ctx.wait(.2); } },
  },
  // To bed: through the bedroom door to the foot of the bed.
  "0.05": {
    enter: set(false, true),
    at: standing(-.7, .7, Math.PI), car, hour: NIGHT, weather: "clear",
    objective: state => { const at = local(state); return Math.hypot(at.x + 3.3, at.z + 1.7) <= 1.1; },
  },
  // 03:12. Up from the bed to the front door, Dani on the landing outside.
  "0.06": {
    enter: set(false, true), leave: strike,
    at: standing(-2.2, -2.5, .6), car, hour: SMALL_HOURS, weather: "clear",
    on: {
      objective: async (ctx, row) => {
        ctx.ui.objective(row.strong);
        put("dani", 4.15, 5.2, Math.PI);
        await press(ctx, 4.15, 3.9, "F · Open the door", 1.5);
        casaProps.setDoor(true);
        ctx.ui.objective();
      },
    },
  },
  // Os Corujas in the front room.
  "0.07": {
    enter: set(true, true), leave: strike,
    at: standing(-1, 1.6, Math.PI / 2), car, hour: SMALL_HOURS, weather: "clear",
    shot: shot([-3, 1.7, 3.9], [2.4, 1.1, 1.6]),
  },
  // Dawn on the lane under the house, Dani beside him. The prologue ends on the goal and hands the city over.
  "0.08": {
    at: lane, car, hour: DAWN, weather: "cloudy",
    on: {
      // Dani on the lane beside him: out of the house's frame, so she stands in world metres.
      "cast:lane": async (ctx) => {
        const dani = new CastPerson("dani", "story", ctx.world.scene);
        dani.root.position.set(lane.x + 1.4, ctx.world.ground(lane.x + 1.4, lane.z + .6), lane.z + .6);
        dani.root.rotation.y = Math.PI - lane.yaw;
        cast.add(dani);
        await ctx.wait(.2);
      },
      objective: async (ctx, row) => { ctx.ui.objective(row.strong); await ctx.wait(6); },
    },
    leave: () => { strike(); set(true, false)(); localStorage.setItem("degencity.prologue", "seen"); },
  },
};
