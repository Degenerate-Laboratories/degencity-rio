// Scene 5.03, the vouch on Casa do Neblina's pool laje (docs/GANG-ROUTE.md §6 G3). The campaign's gang route builds the
// Casa and its roof (campaign/gang-compound.ts); this stage puts the cast on it. Marks are metres in the Casa's frame
// (gang-places.ts casaFrame: +x east, +z south) and above the roof floor.
import * as T from "three/webgpu";
import { CastPerson } from "../../client/cast-person";
import { hasFaceRig } from "../../client/street-actor";
import { casaGate, quadraKerb } from "../../campaign/gang-places";
import { roofSpot as spot, roofStage } from "./casa-roof";
import { performer } from "../performance";
import type { LineStage, SceneContext, SceneStage, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
const shot = (from: Mark, to: Mark, fov: number) => {
  const { x, y, z } = spot(from), look = spot(to);
  return { kind: "fixed" as const, x, y, z, look: { x: look.x, y: look.y, z: look.z }, fov };
};
const glide = (from: Mark, to: Mark, fov: number, dx = .2, dz = -.08) => ({ ...shot(from, to, fov), to: shot([from[0] + dx, from[1], from[2] + dz], to, fov) });
// Where everyone stands: Neblina in the chair at the table's east end, Thaís at the table, Léo come up from the gate.
const marks = {
  neblina: [3.2, 0, 1.4] as Mark, thais: [2.35, 0, .45] as Mark, leo: [.55, 0, -.55] as Mark,
  bruna: [-.4, 0, -3] as Mark, brunaVouch: [1.25, 0, .55] as Mark, tiziu: [4.45, 0, -1.7] as Mark,
  // Sorriso comes up the house stair at the laje's back corner, behind the tank plinth, and round its end.
  sorriso: [4.75, 0, -3.16] as Mark, sorrisoBy: [4.7, 0, -2.6] as Mark, sorrisoTop: [3.7, 0, -2.4] as Mark,
};
const dancers: [string, Mark][] = [["bikini-copacabana", [-4.2, 0, -3.2]], ["bikini-leme", [-3.2, 0, -2.4]],
  ["bikini-barra", [-2.2, 0, -3.3]], ["bikini-ipanema", [-1.2, 0, -2.4]]];
const head = (m: Mark, seated = false): Mark => [m[0], seated ? 1.18 : 1.58, m[2]];
const wide = glide([-4.6, 2.8, 4.5], [2, .9, 0], 50, .3, .1);
const onNeblina = glide([1.45, 1.45, .55], head(marks.neblina, true), 30, .1, .12);
const onLeo = glide([3, 1.4, 1], head(marks.leo), 32, -.12, .08);
const onThais = glide([2.75, 1.45, 2.45], head(marks.thais), 34, .14, 0);
// Bruna, Tiziu and Sorriso are filmed from Léo's side of the table, in front of them, with nobody in the line of sight.
const onBruna = glide([2.2, 1.5, -.7], head(marks.brunaVouch), 32, .12, -.05);
const onTiziu = glide([1.95, 1.6, -.95], [4.45, 1.31, -1.7], 35, .1, 0);
const onSorriso = glide([1.72, 1.6, -1.25], [3.8, 1.36, -2.5], 34, .1, 0);
// Wide enough to hold the four dancers and Bruna stepping out of their line toward the table.
const rehearsal = glide([-.9, 1.6, 1.8], [-1.7, 1, -2.6], 44, .2, 0);

function makeVouch(world: StoryWorld) {
  const { group, walk, release } = roofStage(world, "Casa do Neblina · story cast");
  const cast: CastPerson[] = [];
  const put = (id: string, m: Mark, yaw: number, face = false) => {
    const p = new CastPerson(id, "story", group, cast.length * 5.1 + 3), at = spot(m);
    p.root.position.set(at.x, at.y, at.z);
    p.root.rotation.y = yaw;
    p.forced = true;
    p.face = face && hasFaceRig(id);
    cast.push(p);
    return p;
  };
  const toward = (a: Mark, b: Mark) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const neblina = put("davi-19", marks.neblina, -Math.PI / 2, true);
  const thais = put("carol", marks.thais, 0, true);
  const leo = put("leo", marks.leo, toward(marks.leo, marks.neblina), true);
  const bruna = put("passista-gold", marks.bruna, Math.PI, true);
  const tiziu = put("serginho", marks.tiziu, toward(marks.tiziu, marks.leo));
  const sorriso = put("faisca", marks.sorriso, toward(marks.sorriso, marks.leo));
  sorriso.root.visible = false;
  sorriso.preload = true;
  for (const [id, m] of dancers) { const d = put(id, m, Math.PI); d.pose = "dance"; }
  bruna.pose = "dance";
  neblina.pose = "seat";
  neblina.chair = {clip:"patio"};
  neblina.perform = performer(neblina);
  for (const p of [thais, leo, bruna]) p.perform = performer(p);
  // The bag on the table, tipped out at Thaís's line.
  const bag = new T.Mesh(new T.BoxGeometry(.38, .22, .26), new T.MeshStandardMaterial({ color: 0x24212b, roughness: .6 }));
  const table = spot([2.4, .84, 1.4]);
  bag.position.set(table.x, table.y, table.z);
  group.add(bag);
  const notes = new T.Mesh(new T.BoxGeometry(.5, .05, .32), new T.MeshStandardMaterial({ color: 0x8fa58a, roughness: .7 }));
  notes.position.set(table.x - .1, table.y - .08, table.z + .05);
  notes.visible = false;
  group.add(notes);

  const beat = (n: number, ctx: SceneContext) => {
    // She tells it to Neblina and to the new boy both: facing between them, toward the table.
    if (n === 2) walk(ctx, bruna, [[.4, 0, -1.4], marks.brunaVouch], 2.4, toward(marks.brunaVouch, [(marks.neblina[0] + marks.leo[0]) / 2, 0, (marks.neblina[2] + marks.leo[2]) / 2]));
    if (n === 3) { bag.rotation.z = Math.PI / 2; bag.position.y -= .05; notes.visible = true; }
    if (n === 10) { sorriso.preload = false; sorriso.root.visible = true; walk(ctx, sorriso, [marks.sorrisoBy, marks.sorrisoTop], 1.25, toward(marks.sorrisoTop, marks.leo)); }
  };
  return {
    beat,
    stop() {
      release();
      for (const p of cast) p.dispose();
      for (const mesh of [bag, notes]) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); }
    },
  };
}

let vouch: ReturnType<typeof makeVouch> | undefined;
const id = (n: number) => `5.03.${String(n).padStart(2, "0")}`;
// The line, its shot and who it is said to. Tiziu and Sorriso have no face rig yet: they are kept to medium shots.
const plan: [number, ReturnType<typeof glide>, string?, LineStage["when"]?][] = [
  [1, onNeblina, "Léo"], [2, rehearsal, "Neblina"], [3, onThais, "Neblina"], [4, onNeblina, "Léo"],
  [5, onBruna, "Neblina", f => f.gangRammed === "1"], [6, onBruna, "Neblina", f => f.gangRammed !== "1"],
  [7, onBruna, "Neblina", f => f.gangYellow === "1"], [8, onThais, "Neblina"], [9, onTiziu, "Léo"],
  [10, onSorriso, "Léo"], [11, onThais, "faisca"], [12, onSorriso, "carol"], [13, onNeblina, "Léo"],
];
const lines: Record<string, LineStage> = Object.fromEntries(plan.map(([n, shot, toward, when]) =>
  [id(n), { shot, toward, when, beat: ctx => vouch?.beat(n, ctx) } satisfies LineStage]));

export const vouchStage: Record<string, SceneStage> = {
  "5.03": {
    at: { x: casaGate.x, z: casaGate.z, yaw: 0 }, car: { x: quadraKerb.x, z: quadraKerb.z, yaw: quadraKerb.yaw }, hour: 12.6,
    enter(world) { vouch ??= makeVouch(world); },
    waitForPreparedCast: true,
    leave() { vouch?.stop(); vouch = undefined; },
    shot: wide,
    lines,
    on: {},
  },
};
export const vouchShots = { wide, onLeo, rehearsal };
