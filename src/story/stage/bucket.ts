// Scenes 5.04–5.06, the bucket on Casa do Neblina's pool laje (docs/GANG-ROUTE.md §6 G4). 5.04 is the set-up before
// the live window, which is campaign play (campaign/gang-bucket.ts); 5.05 is the table after it, its rows chosen by the
// flag `gangOutcome` (kill, early, bullet or miss), and 5.06 the close every branch shares. The Casa and its roof are
// the campaign's (campaign/gang-compound.ts); marks are metres in the Casa's frame (+x east, +z south) above the floor.
import * as T from "three/webgpu";
import { CastPerson, sitLift } from "../../client/cast-person";
import { hasFaceRig } from "../../client/street-actor";
import { createWeaponArt } from "../../gyms/combat/weapon-art";
import { casaFrame, casaGate, quadraKerb, frameMark } from "../../campaign/gang-places";
import { casaRoofY } from "../../campaign/gang-compound";
import { dressWound, polishedBoots, wounds } from "../../campaign/gang-wounds";
import { performer } from "../performance";
import type { LineStage, SceneContext, SceneStage, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
const spot = ([x, y, z]: Mark) => ({ ...frameMark(casaFrame, x, z, ""), y: casaRoofY() + y });
const shot = (from: Mark, to: Mark, fov: number) => {
  const { x, y, z } = spot(from), look = spot(to);
  return { kind: "fixed" as const, x, y, z, look: { x: look.x, y: look.y, z: look.z }, fov };
};
const glide = (from: Mark, to: Mark, fov: number, dx = .15, dz = .08) => ({ ...shot(from, to, fov), to: shot([from[0] + dx, from[1], from[2] + dz], to, fov) });
/** Where everyone is at the table (the Casa set's plastic table at 2.4, 1.4 and its four chairs). Shared with the
 *  campaign's live window so the cut from the scene to play does not move anybody. */
export const bucketMarks = {
  leo: [1.6, 0, 1.4] as Mark, neblina: [3.2, 0, 1.4] as Mark, thais: [2.4, 0, .5] as Mark, tiziu: [2.4, 0, 2.3] as Mark,
  bruna: [3.85, 0, 1.2] as Mark, biel: [.3, 0, -2.2] as Mark, fabinho: [1.25, 0, -.65] as Mark,
  // Behind and to the side of Neblina's chair, where Fabinho stops; his body falls just past it.
  behind: [4.4, 0, 2.6] as Mark, fallen: [4.75, 0, 3.0] as Mark,
};
export const toward = (a: Mark, b: Mark) => Math.atan2(b[0] - a[0], b[2] - a[2]);
const head = (m: Mark, seated = false): Mark => [m[0], seated ? 1.18 : 1.6, m[2]];
const M = bucketMarks;
const wide = glide([-3.6, 2.7, 4.3], [2.6, .8, 1.2], 46, .25, .1);
const onNeblina = glide([1.5, 1.42, .6], head(M.neblina, true), 30, .1, .12);
const onBruna = glide([2.05, 1.5, .25], head(M.bruna), 32, .1, .05);
const onThais = glide([3.4, 1.42, 2.25], head(M.thais, true), 32, .12, 0);
const onTiziu = glide([1.05, 1.5, .2], head(M.tiziu, true), 40, .1, 0);
const onFabinho = glide([3.3, 1.55, -.15], head(M.fabinho), 38, 0, .12);
const onLeo = glide([3.05, 1.35, 1.0], head(M.leo, true), 32, -.1, .08);
const boots = glide([2.05, .3, .15], [1.25, .12, -.62], 34, .08, 0);
const fallen = glide([2.5, 1.9, 3.4], [4.6, .2, 2.8], 40, .15, 0);
const phoneShot = glide([3.55, 1.25, 1.55], [4.3, .05, 2.2], 30, .04, .03);

/** Sits a story figure on a chair cushion, as the vouch does: the hips kept just above the 0.44 m seat. */
export function seatOnChair(p: CastPerson, base: () => number) {
  p.pose = "seat";
  p.root.position.y += sitLift;
  const sit = performer(p), hips = new T.Vector3();
  p.perform = (actor, dt) => {
    const bone = actor.bone("hips");
    if (bone) { actor.root.position.y += base() + .44 + .1 - bone.getWorldPosition(hips).y; actor.root.updateWorldMatrix(false, true); }
    sit(actor, dt);
  };
}
/** A prop held in a figure's right hand. */
export function holdInHand(p: CastPerson, prop: T.Object3D, at: [number, number, number] = [.02, .04, .06]) {
  const before = p.perform;
  p.perform = (actor, dt) => {
    before?.(actor, dt);
    const hand = actor.bone("rightHand");
    if (hand && prop.parent !== hand) { hand.add(prop); prop.position.set(...at); prop.rotation.set(0, Math.PI / 2, Math.PI / 2); }
  };
}
export function clippersProp() {
  const m = new T.Mesh(new T.BoxGeometry(.05, .16, .04), new T.MeshStandardMaterial({ color: 0x1d1f22, roughness: .4 }));
  m.name = "clippers"; return m;
}

function phoneMesh() {
  const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 256;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#0b0d12"; g.fillRect(0, 0, 128, 256);
  g.fillStyle = "#1d2a3a"; g.fillRect(8, 60, 112, 120);
  g.fillStyle = "#e9eef5"; g.font = "bold 64px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("F.", 64, 136);
  g.font = "16px system-ui, sans-serif"; g.fillStyle = "#9fb0c4"; g.fillText("calling…", 64, 166);
  g.fillStyle = "#38c172"; g.beginPath(); g.arc(64, 220, 16, 0, Math.PI * 2); g.fill();
  const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace;
  const body = new T.Mesh(new T.BoxGeometry(.075, .008, .155), new T.MeshStandardMaterial({ color: 0x111114, roughness: .3 }));
  const screen = new T.Mesh(new T.PlaneGeometry(.068, .145), new T.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: .3, roughness: .6 }));
  screen.rotation.x = -Math.PI / 2; screen.position.y = .0045; body.add(screen);
  return body;
}

function makeBucket(world: StoryWorld) {
  const group = new T.Group();
  group.name = "Casa do Neblina · the bucket";
  world.scene.add(group);
  const cast: CastPerson[] = [], walks = new Map<CastPerson, () => void>(), props: T.Object3D[] = [];
  const put = (id: string, m: Mark, yaw: number, face = false) => {
    const p = new CastPerson(id, "story", group, cast.length * 6.7 + 11), at = spot(m);
    p.root.position.set(at.x, at.y, at.z); p.root.rotation.y = yaw; p.forced = true; p.face = face && hasFaceRig(id);
    cast.push(p); return p;
  };
  const roof = casaRoofY;
  const neblina = put("davi-19", M.neblina, -Math.PI / 2, true);
  const leo = put("leo", M.leo, Math.PI / 2, true);
  const thais = put("carol", M.thais, 0, true);
  const tiziu = put("serginho", M.tiziu, Math.PI);
  const bruna = put("passista-gold", M.bruna, -Math.PI / 2, true);
  const biel = put("gilvan-30", M.biel, toward(M.biel, M.neblina), true);
  const fabinho = put("local-flanelinha", M.fabinho, toward(M.fabinho, M.neblina));
  for (const p of [neblina, leo, thais, tiziu]) seatOnChair(p, roof);
  for (const p of [bruna, biel]) p.perform = performer(p);
  dressWound(leo, "shoulder", () => wounds.shoulder);
  dressWound(neblina, "sling", () => wounds.sling);
  polishedBoots(fabinho);
  const clippers = clippersProp(); holdInHand(bruna, clippers); props.push(clippers);
  const pistol = createWeaponArt("sidearm"); pistol.visible = false; holdInHand(tiziu, pistol); props.push(pistol);
  // The bucket by Biel's feet, then on the table; the paredão cabinets under a tarp by the house stair.
  const bucket = new T.Mesh(new T.CylinderGeometry(.16, .13, .26, 16, 1, true), new T.MeshStandardMaterial({ color: 0x2a6fb4, roughness: .6, side: T.DoubleSide }));
  const b0 = spot([.55, .13, -2.0]); bucket.position.set(b0.x, b0.y, b0.z); group.add(bucket); props.push(bucket);
  const tarp = new T.Mesh(new T.BoxGeometry(1.9, 1.3, .9), new T.MeshStandardMaterial({ color: 0x24333f, roughness: .95 }));
  const t0 = spot([4.2, .65, -1.6]); tarp.position.set(t0.x, t0.y, t0.z); group.add(tarp); props.push(tarp);
  const can = new T.Mesh(new T.CylinderGeometry(.033, .033, .12, 12), new T.MeshStandardMaterial({ color: 0xc81e2a, roughness: .35, metalness: .5 }));
  const c0 = spot([2.15, .9, 1.9]); can.position.set(c0.x, c0.y, c0.z); group.add(can); props.push(can);
  const phone = phoneMesh(); phone.visible = false; group.add(phone); props.push(phone);

  function walk(ctx: SceneContext, p: CastPerson, to: Mark[], seconds: number, face?: number) {
    walks.get(p)?.();
    const points = [p.root.position.clone(), ...to.map(m => { const at = spot(m); return new T.Vector3(at.x, at.y, at.z); })];
    const lengths = points.slice(1).map((q, i) => q.distanceTo(points[i])), total = lengths.reduce((a, b) => a + b, 0);
    let travelled = 0, segment = 0;
    p.pose = "walk"; p.gesture = undefined; p.speed = Math.max(.6, total / seconds / 1.4);
    const stop = ctx.eachFrame(dt => {
      travelled += total / seconds * dt;
      while (segment < lengths.length && travelled >= lengths[segment]) travelled -= lengths[segment++];
      if (segment >= lengths.length) { p.root.position.copy(points[points.length - 1]); done(); if (face !== undefined) p.root.rotation.y = face; return; }
      const a = points[segment], b = points[segment + 1];
      p.root.position.lerpVectors(a, b, travelled / lengths[segment]);
      p.root.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    });
    function done() { stop(); walks.delete(p); p.pose = "idle"; }
    walks.set(p, done);
  }
  /** The table as the live window left it. */
  let settled = false;
  function aftermath(outcome: string) {
    if (settled) return;
    settled = true;
    const at = spot(M.fallen);
    fabinho.root.position.set(at.x, at.y, at.z); fabinho.root.rotation.y = toward(M.behind, M.fallen); fabinho.pose = "lie";
    // Tiziu is up out of his chair over the body, Fabinho's pistol in his hand.
    tiziu.perform = performer(tiziu); holdInHand(tiziu, pistol);
    const up = spot([3.9, 0, 3.05]); tiziu.root.position.set(up.x, up.y, up.z); tiziu.pose = "idle"; tiziu.root.rotation.y = toward([3.9, 0, 3.05], M.fallen);
    pistol.visible = true;
    if (outcome === "bullet") {
      // Neblina out of his chair at Léo's side; Léo slumped in his, the gauze already on the shoulder.
      neblina.perform = performer(neblina); neblina.pose = "idle";
      const by = spot([1.95, 0, 2.05]); neblina.root.position.set(by.x, by.y, by.z); neblina.root.rotation.y = toward([1.95, 0, 2.05], M.leo);
    }
  }
  return {
    neblina, tiziu, bruna, leo, fabinho, aftermath,
    beat(n: number, ctx: SceneContext) {
      if (n === 8) { const to = spot([2.3, .9, 1.55]); can.position.set(to.x, to.y, to.z); }
      if (n === 12) walk(ctx, biel, [[1.1, 0, .15]], 2.2, toward([1.1, 0, .15], M.neblina));
      if (n === 13) { const to = spot([2.75, .97, 1.1]); bucket.position.set(to.x, to.y, to.z); }
      if (n === 14) walk(ctx, fabinho, [[1.9, 0, -1.2]], 1.6, toward([1.9, 0, -1.2], M.behind));
    },
    phone(ctx: SceneContext, held: boolean) {
      aftermath(ctx.flags.gangOutcome);
      const f = spot([4.25, .02, 2.15]);
      if (!held) { phone.visible = true; phone.position.set(f.x, f.y, f.z); phone.rotation.y = .4 + Math.PI; ctx.cut({ ...phoneShot, over: 2.2 }); return; }
      phone.removeFromParent(); holdInHand(tiziu, phone, [.03, .03, .05]); pistol.visible = false; phone.visible = true;
    },
    stop() {
      for (const stop of walks.values()) stop();
      for (const p of cast) p.dispose();
      for (const prop of props) { prop.removeFromParent(); prop.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); }); }
      group.removeFromParent();
    },
  };
}

let bucket: ReturnType<typeof makeBucket> | undefined;
/** The campaign's live window strikes its own table as the scene's cast goes up behind black. */
export const bucketHandoff: { onEnter?: () => void } = {};
const enter = (world: StoryWorld) => { bucketHandoff.onEnter?.(); bucketHandoff.onEnter = undefined; bucket ??= makeBucket(world); };
const leave = (next?: string) => { if (next === "5.06") return; bucket?.stop(); bucket = undefined; };
const id = (scene: string, n: number) => `${scene}.${String(n).padStart(2, "0")}`;
const is = (...outcomes: string[]) => (f: Record<string, string>) => outcomes.includes(f.gangOutcome);

// The line, its shot and who it is said to. Tiziu (serginho) and Fabinho (local-flanelinha) have no face rig: medium shots
// and profile only. Fabinho is not on rafa, the cast sheet's placeholder, because rafa rides in a motorcycle helmet.
// Kauã is on the radio and Ferraz down the phone, over the wide.
const setUp: [number, ReturnType<typeof glide>, string?][] = [
  [1, wide], [2, onNeblina, "Bruna"], [3, wide], [4, onNeblina, "Léo"], [5, onBruna, "Neblina"], [6, onTiziu, "Neblina"],
  [7, onThais, "Tiziu"], [8, onTiziu, "local-flanelinha"], [9, onFabinho, "serginho"], [10, onTiziu, "local-flanelinha"], [11, onFabinho, "serginho"],
  [12, onNeblina, "gilvan-30"], [13, onBruna, "Neblina"], [14, onFabinho, "Neblina"],
];
const after: [number, ReturnType<typeof glide>, string?, LineStage["when"]?][] = [
  [1, onThais, "Léo", is("early")], [2, onTiziu, "Léo", is("early")],
  [3, onTiziu, "Léo", is("kill", "early")], [4, onNeblina, "Léo", is("kill", "early")], [5, onNeblina, "Bruna", is("kill", "early")],
  [6, onTiziu, "Léo", is("kill", "early")], [7, onNeblina, "serginho", is("kill", "early")],
  [8, onLeo, "Léo", is("bullet")], [9, onTiziu, "Léo", is("bullet")], [10, onLeo, "Neblina", is("bullet")],
  [11, onLeo, "Léo", is("bullet")], [12, onTiziu, "Léo", is("bullet")],
  [13, onNeblina, "Léo", is("miss")], [14, onThais, "Neblina", is("miss")], [15, onNeblina, "Léo", is("miss")],
];
const close: [number, ReturnType<typeof glide>, string?][] = [
  [1, phoneShot], [2, onTiziu, "Neblina"], [3, onThais, "Neblina"], [4, onBruna, "Neblina"], [5, onNeblina, "Bruna"], [6, onTiziu, "Neblina"], [7, onNeblina, "Léo"],
];
const lines: Record<string, LineStage> = {
  ...Object.fromEntries(setUp.map(([n, shot, to]) => [id("5.04", n), { shot, toward: to, beat: ctx => bucket?.beat(n, ctx) } satisfies LineStage])),
  ...Object.fromEntries(after.map(([n, shot, to, when]) => [id("5.05", n), { shot, toward: to, when } satisfies LineStage])),
  ...Object.fromEntries(close.map(([n, shot, to]) => [id("5.06", n), { shot, toward: to } satisfies LineStage])),
};
const place = { at: { x: casaGate.x, z: casaGate.z, yaw: 0 }, car: { x: quadraKerb.x, z: quadraKerb.z, yaw: quadraKerb.yaw }, hour: 15.1 };

export const bucketStage: Record<string, SceneStage> = {
  "5.04": {
    ...place, enter, leave, shot: wide, lines,
    on: {
      clippers: async ctx => { ctx.cut({ ...wide, over: 3 }); await ctx.wait(3); },
      boots: async ctx => { ctx.cut({ ...boots, over: 2.6 }); await ctx.wait(2.6); },
    },
  },
  "5.05": {
    ...place, enter, leave, shot: fallen, lines,
    on: { aftermath: async ctx => { bucket?.aftermath(ctx.flags.gangOutcome); ctx.cut({ ...fallen, over: 2.4 }); await ctx.wait(2.4); } },
  },
  "5.06": {
    ...place, enter, leave, shot: phoneShot, lines,
    cutFromPrevious: previous => previous === "5.05" ? phoneShot : undefined,
    on: {
      phone: async ctx => { bucket?.phone(ctx, false); await ctx.wait(2.2); },
      hangup: async ctx => { bucket?.phone(ctx, true); ctx.cut({ ...onNeblina, over: 1.4 }); await ctx.wait(1.4); },
    },
  },
};
export const bucketShots = { wide, onLeo, fallen };
