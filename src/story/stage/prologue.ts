// Where the prologue happens: Léo and Luana's room on the roof of a house at the top of Santa Marta
// (src/client/interiors.ts `casa`), and the lane below it. Places are in the room's own frame (x across the window
// wall, +z out of the window) and turned into world metres here.
import { CastPerson, type Pose as Act } from "../../client/cast-person";
import { casa, casaProps } from "../../client/interiors";
import type { Beat, Pose, SceneContext, SceneStage } from "../types";

const c = Math.cos(casa.yaw), s = Math.sin(casa.yaw);
/** A spot in the room's frame, in world metres. */
const room = (x: number, z: number) => ({ x: casa.x + c * x + s * z, z: casa.z - s * x + c * z });
// The heading (clockwise from north) that looks out of the window: the room's +z.
const WINDOW = Math.PI - casa.yaw;
/** Standing at a spot in the room, turned `facing` from looking out of the window toward the room's +x (a quarter
 *  turn faces +x, as `rotation.y` turns the cast). */
const standing = (x: number, z: number, facing = 0): Pose => ({ ...room(x, z), yaw: WINDOW - facing });
/** A camera at a spot in the room, `y` over its floor, looking at another. */
const shot = (from: [number, number, number], to: [number, number, number]) => ({
  kind: "fixed" as const, ...room(from[0], from[2]), y: casa.y + from[1], look: { ...room(to[0], to[2]), y: casa.y + to[1] },
});
// The player's car, parked out of the way down the hill: the room has no road.
const car: Pose = { x: -1431.6, z: 3862.5, yaw: 2.746 };
// The lane under the house, heading downhill.
const lane: Pose = { x: -1570.2, z: 3409.8, yaw: 2.0 };
const DUSK = 17.7, NIGHT = 23, SMALL_HOURS = 3.2, DAWN = 6.2;

// The cast on their marks. A person is the room's for the scene that put them there and leaves with it.
const cast = new Set<CastPerson>();
function put(id: string, x: number, z: number, facing: number, pose: Act = "idle", y = 0) {
  const person = new CastPerson(id, "story", (casaProps.door?.parent ?? undefined)!);
  // The room's own group is the parent, so its frame is the room's: +z out of the window, the floor at 0.
  person.root.position.set(x, y, z);
  person.root.rotation.y = facing;
  person.pose = pose;
  cast.add(person);
  return person;
}
const strike = () => { for (const person of cast) person.dispose(); cast.clear(); };

// F at a spot: the hint shows within reach, and the press is taken there.
let pressed = false;
const key = (event: KeyboardEvent) => { if (event.code === "KeyF" && !event.repeat) pressed = true; };
function press(ctx: SceneContext, x: number, z: number, hint: string, reach = 1.3) {
  const at = room(x, z);
  pressed = false;
  window.addEventListener("keydown", key);
  return ctx.until(() => {
    const { state } = ctx.world.controller, near = Math.hypot(state.x - at.x, state.z - at.z) <= reach;
    ctx.ui.hint(near ? hint : "");
    const done = near && pressed;
    pressed = false;
    return done;
  }).then(() => { window.removeEventListener("keydown", key); ctx.ui.hint(""); });
}

// The weekend's mess: each piece picked up with F, the objective counting them down.
const tidy: Beat = async (ctx, row) => {
  for (const piece of casaProps.mess) piece.visible = true;
  casaProps.bag!.visible = false;
  casaProps.door!.visible = true;
  for (;;) {
    const left = casaProps.mess.filter(piece => piece.visible);
    ctx.ui.objective(`${row.strong} ${casaProps.mess.length - left.length} of ${casaProps.mess.length}`);
    if (!left.length) break;
    const { state } = ctx.world.controller;
    // The nearest piece still lying about is the one F picks up.
    const local = left.map(piece => ({ piece, at: room(piece.position.x, piece.position.z) }))
      .sort((a, b) => Math.hypot(a.at.x - state.x, a.at.z - state.z) - Math.hypot(b.at.x - state.x, b.at.z - state.z))[0];
    await press(ctx, local.piece.position.x, local.piece.position.z, "F · Pick up", 1.4);
    local.piece.visible = false;
  }
  ctx.ui.objective();
};

export const prologueStage: Record<string, SceneStage> = {
  // Léo alone in the room at dusk, by the window, the mess about him.
  "0.01": {
    at: standing(1.4, 1.6, 0), car, hour: DUSK, weather: "clear",
    on: { objective: tidy },
  },
  // Luana comes in from the lane. Seen from the back corner, the window and the city behind them.
  "0.02": {
    leave: strike,
    at: standing(.2, .9, Math.PI * .6), car, hour: DUSK + .3, weather: "clear",
    shot: shot([-3.6, 1.85, .7], [1.8, 1.05, .3]),
    on: {
      // Luana just in the door with her swim bag, Léo by the table: the player stands in for him off camera.
      "cast:home": async (ctx) => { for (const piece of casaProps.mess) piece.visible = false; put("luana", 2.5, 1.6, -Math.PI * .6); put("leo", .3, .5, Math.PI * .45); await ctx.wait(.4); },
      "door:bathroom": async (ctx) => {
        casaProps.bag!.visible = true;
        for (const person of cast) person.dispose();
        cast.clear();
        await ctx.wait(1);
      },
    },
  },
  // Alone with the bag on the table, the shower running.
  "0.03": {
    at: standing(1.6, 1.2, Math.PI), car, hour: NIGHT - 2, weather: "clear",
    on: { objective: async (ctx, row) => { ctx.ui.objective(row.strong); await press(ctx, .75, -.3, "F · Look in the bag"); ctx.ui.objective(); } },
  },
  // The necklace. The film slot carries the scene; behind it the two of them by the table.
  "0.04": {
    at: standing(1.6, .6, Math.PI), car, hour: NIGHT - 2, weather: "clear",
    shot: shot([3.4, 1.6, 2.2], [-1, 1.2, -1.6]),
    on: { "cast:necklace": async (ctx) => { put("luana", -.6, -2.2, 0); put("leo", .9, .4, Math.PI); await ctx.wait(.2); } },
    leave: strike,
  },
  // To bed.
  "0.05": {
    at: standing(-.8, .8, -Math.PI / 2), car, hour: NIGHT, weather: "clear",
    objective: state => { const bed = room(-2.4, -.9); return Math.hypot(state.x - bed.x, state.z - bed.z) <= 1.2; },
  },
  // 03:12. Up from the bed to the front door, Dani on the slab outside.
  "0.06": {
    at: standing(-1.5, -.2, Math.PI * .35), car, hour: SMALL_HOURS, weather: "clear",
    on: {
      objective: async (ctx, row) => {
        ctx.ui.objective(row.strong);
        put("dani", 2.9, 3.7, Math.PI, "idle");
        await press(ctx, 2.9, 2.3, "F · Open the door", 1.5);
        casaProps.door!.visible = false;
        ctx.ui.objective();
      },
    },
    leave: strike,
  },
  "0.07": { at: standing(.2, .3, 0), car, hour: SMALL_HOURS, weather: "clear", leave: strike },
  // Dawn on the lane under the house, Dani beside him. The prologue ends on the goal and hands the city over.
  "0.08": {
    at: lane, car, hour: DAWN, weather: "cloudy",
    on: {
      // Dani on the lane beside him: the room's frame no longer, so she stands in world metres.
      "cast:lane": async (ctx) => {
        const dani = new CastPerson("dani", "story", ctx.world.scene);
        dani.root.position.set(lane.x + 1.4, ctx.world.ground(lane.x + 1.4, lane.z + .6), lane.z + .6);
        dani.root.rotation.y = Math.PI - lane.yaw;
        cast.add(dani);
        await ctx.wait(.2);
      },
      objective: async (ctx, row) => { ctx.ui.objective(row.strong); await ctx.wait(6); },
    },
    leave: () => { strike(); casaProps.door!.visible = true; casaProps.bag!.visible = false; localStorage.setItem("degencity.prologue", "seen"); },
  },
};
