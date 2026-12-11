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
import { bower, dressFabinho, dressWound, noWings, reach, wounds } from "../../campaign/gang-wounds";
import { performer } from "../performance";
import type { LineStage, SceneContext, SceneStage, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
type Actor = NonNullable<CastPerson["actor"]>;
const spot = ([x, y, z]: Mark) => ({ ...frameMark(casaFrame, x, z, ""), y: casaRoofY() + y });
const shot = (from: Mark, to: Mark, fov: number) => {
  const { x, y, z } = spot(from), look = spot(to);
  return { kind: "fixed" as const, x, y, z, look: { x: look.x, y: look.y, z: look.z }, fov };
};
const glide = (from: Mark, to: Mark, fov: number, dx = .15, dz = .08) => ({ ...shot(from, to, fov), to: shot([from[0] + dx, from[1], from[2] + dz], to, fov) });
/** Where everyone is at the table (the Casa set's plastic table at 2.4, 1.4, its top 0.74 up, and its four chairs).
 *  Shared with the campaign's live window so the cut from the scene to play does not move anybody. */
export const bucketMarks = {
  leo: [1.6, 0, 1.4] as Mark, neblina: [3.2, 0, 1.4] as Mark, thais: [2.4, 0, .5] as Mark, tiziu: [2.4, 0, 2.3] as Mark,
  // Bruna behind Neblina's chair with the clippers; Fabinho at the table's corner by Léo and Thaís, where the can reaches.
  bruna: [3.72, 0, 1.25] as Mark, biel: [.3, 0, -2.2] as Mark, bielUp: [.6, 0, -.6] as Mark, fabinho: [1.4, 0, .25] as Mark,
  // Behind and to the side of Neblina's chair, where Fabinho stops. He goes down there, falling toward the north.
  behind: [4.4, 0, 2.6] as Mark,
  // The table after: Tiziu up at the body's feet, Neblina up for the phone, Neblina at Léo's shoulder (the bullet).
  tiziuUp: [4.7, 0, 2.75] as Mark, neblinaUp: [3.75, 0, 1.75] as Mark, press: [1.55, 0, .72] as Mark,
};
/** The bucket of phones on the table, and the can, where Léo sees them from his chair. */
export const bucketOnTable: Mark = [2.65, .87, 1.05];
/** Which way Fabinho falls, a heading in the Casa's frame: north, onto the open floor behind Bruna. */
export const fabinhoFalls = Math.PI;
export const toward = (a: Mark, b: Mark) => Math.atan2(b[0] - a[0], b[2] - a[2]);
const head = (m: Mark, seated = false): Mark => [m[0], seated ? 1.18 : 1.6, m[2]];
const M = bucketMarks;
const wide = glide([-3.6, 2.7, 4.3], [2.6, .8, 1.2], 46, .25, .1);
const onNeblina = glide([1.5, 1.42, .6], head(M.neblina, true), 30, .1, .12);
const onBruna = glide([2.2, 1.42, .5], [3.6, 1.28, 1.25], 34, .1, .05);
const onThais = glide([3.4, 1.42, 2.25], head(M.thais, true), 32, .12, 0);
// Tiziu and Fabinho have no face rig: Tiziu over Thaís's shoulder, wide enough that the mouth does not lead; Fabinho
// over his own shoulder or side on.
const onTiziu = glide([2.95, 1.55, -.45], [2.4, 1.0, 2.3], 42, .1, 0);
// The whole table, Fabinho standing at its corner, for "have a drink".
const tableWide = glide([-.9, 2.2, 3.2], [2.1, .9, .9], 42, .12, 0);
const onFabinho = glide([1.15, 1.78, -.75], [2.4, 1.0, 2.3], 44, .08, 0);
// "Going to the bathroom": from behind the table as he walks off toward the tanks.
const fabinhoLeaves = glide([.75, 1.7, 1.15], [1.9, 1.1, -1.1], 40, 0, .08);
const boots = glide([2.55, .3, 1.2], [1.4, .1, .25], 38, .06, 0);
const fallen = glide([3.0, 2.1, 3.6], [4.4, .2, 1.85], 42, .15, 0);
const onTiziuUp = glide([2.45, 1.6, 2.7], [4.7, 1.3, 2.75], 42, .1, 0);
const onNeblinaUp = glide([2.1, 1.55, 1.2], [3.75, 1.55, 1.75], 32, .08, .06);
const onPress = glide([2.9, 1.5, .55], [1.6, 1.0, 1.15], 36, 0, .08);
const onSling = glide([2.0, 1.75, 2.6], [3.2, .95, 1.4], 36, .1, 0);
const phoneShot = glide([3.6, 1.15, 2.85], [4.3, .05, 2.2], 30, .04, .03);

/** Sits a story figure on a chair cushion, as the vouch does: the hips kept just above the 0.44 m seat. `look` is
 *  where the eyes go instead of the speaker, `bow` how far the spine leans (radians), `seated` whether it is still
 *  in the chair (up, it stands where it is put and keeps its face and gaze). */
export function seatOnChair(p: CastPerson, base: () => number, o: { look?: () => T.Vector3 | undefined; bow?: () => number; seated?: () => boolean } = {}) {
  p.pose = "seat";
  p.root.position.y += sitLift;
  const sit = performer(p, undefined, undefined, o.look), hips = new T.Vector3(), lean = bower();
  p.perform = (actor, dt) => {
    const bone = actor.bone("hips");
    if (bone && (o.seated?.() ?? true)) { actor.root.position.y += base() + .44 + .1 - bone.getWorldPosition(hips).y; actor.root.updateWorldMatrix(false, true); }
    const angle = o.bow?.() ?? 0;
    if (angle) lean(actor, angle);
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
/** Hair clippers: a pale body and a dark cutting head, nothing that reads as a gun in her hand. */
export function clippersProp() {
  const m = new T.Mesh(new T.CylinderGeometry(.021, .025, .15, 10), new T.MeshStandardMaterial({ color: 0xd8d4cc, roughness: .5 }));
  const blade = new T.Mesh(new T.BoxGeometry(.052, .018, .014), new T.MeshStandardMaterial({ color: 0x9aa0a6, roughness: .3, metalness: .7 }));
  blade.position.y = .083; m.add(blade);
  m.name = "clippers"; return m;
}

const v = new T.Vector3(), w = new T.Vector3(), side = new T.Vector3(), ahead = new T.Vector3();
/** The figure's left (from its right shoulder to its left) and ahead, level. */
function frame(actor: Actor) {
  const l = actor.bone("leftUpperArm"), r = actor.bone("rightUpperArm");
  if (l && r) side.copy(l.getWorldPosition(v)).sub(r.getWorldPosition(w)).setY(0).normalize();
  ahead.set(0, 1, 0).cross(side).normalize();
}
/**
 * Bruna at Neblina's head with the clippers (5.04, and the live window until a shot): her right hand over his crown
 * going back and forth, her left on the other side of his head, and Neblina's head down for her. `on` says whether
 * she is still cutting.
 */
export function haircut(bruna: CastPerson, neblina: CastPerson, on: () => boolean = () => true) {
  const before = bruna.perform, lean = bower(), crown = new T.Vector3(), left = new T.Vector3();
  let t = 0;
  bruna.perform = (actor, dt) => {
    before?.(actor, dt);
    t += dt;
    const theirs = neblina.actor?.bone("head");
    if (!on() || !theirs || !neblina.actor) return;
    lean(actor, .3);
    theirs.getWorldPosition(crown);
    frame(neblina.actor); left.copy(side);
    reach(actor, "right", v.copy(crown).addScaledVector(T.Object3D.DEFAULT_UP, .13 + .02 * Math.sin(t * 9)).addScaledVector(left, .07 * Math.sin(t * 2.3)));
    reach(actor, "left", v.copy(crown).addScaledVector(T.Object3D.DEFAULT_UP, .04).addScaledVector(left, -.11));
  };
}
/** Neblina's eyes on the table in front of him while the clippers go: his head is down for them. */
export function bowedFor(neblina: CastPerson, on: () => boolean) {
  const table = spot([2.4, .74, 1.4]), at = new T.Vector3(table.x, table.y, table.z);
  return { look: () => on() ? at : undefined, bow: () => on() ? .22 : 0 };
}

export type Hands = { mode?: "waist" | "aim" | "press" | "clutch"; target?: T.Vector3; other?: CastPerson };
/**
 * A figure's hands by what the beat needs, over its clip, each frame: under the shirt at the waistband (Fabinho's
 * draw), a pistol up in both hands on `target` (the gun, if given, laid along the aim from the right hand), both hands
 * pressed on `other`'s left shoulder, or the right hand clutching its own left arm.
 */
export function hands(p: CastPerson, state: Hands, gun?: T.Object3D) {
  const before = p.perform, muzzle = new T.Vector3(), from = new T.Vector3(), grip = new T.Vector3();
  p.perform = (actor, dt) => {
    before?.(actor, dt);
    const mode = state.mode;
    if (!mode || p.health <= 0) return;
    frame(actor);
    const shoulder = actor.bone("rightUpperArm"), hips = actor.bone("hips");
    if (mode === "waist" && hips) {
      reach(actor, "right", hips.getWorldPosition(v).addScaledVector(ahead, .14).addScaledVector(side, -.11).add(w.set(0, .05, 0)));
    } else if (mode === "aim" && state.target && shoulder) {
      shoulder.getWorldPosition(from);
      const along = v.copy(state.target).sub(from).normalize();
      grip.copy(from).addScaledVector(along, .5).addScaledVector(side, .06);
      reach(actor, "right", grip);
      reach(actor, "left", w.copy(grip).addScaledVector(side, .03).addScaledVector(along, -.05).add(muzzle.set(0, -.03, 0)));
      if (gun) {
        const hand = actor.bone("rightHand");
        if (hand) hand.getWorldPosition(gun.position);
        gun.lookAt(muzzle.copy(gun.position).multiplyScalar(2).sub(state.target));
      }
    } else if (mode === "press" && state.other?.actor) {
      const theirs = state.other.actor.bone("leftUpperArm");
      if (theirs) {
        theirs.getWorldPosition(grip).add(v.set(0, .04, 0));
        reach(actor, "right", grip); reach(actor, "left", w.copy(grip).addScaledVector(side, .07).add(v.set(0, .03, 0)));
      }
    } else if (mode === "clutch") {
      const arm = actor.bone("leftUpperArm"), elbow = actor.bone("leftLowerArm");
      if (arm && elbow) reach(actor, "right", arm.getWorldPosition(grip).lerp(elbow.getWorldPosition(v), .4).addScaledVector(ahead, .05));
    }
  };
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
  let cutting = true;
  const neblina = put("davi-19", M.neblina, -Math.PI / 2, true);
  const leo = put("leo", M.leo, Math.PI / 2, true);
  const thais = put("carol", M.thais, 0, true);
  const tiziu = put("serginho", M.tiziu, Math.PI);
  const bruna = put("passista-gold", M.bruna, -Math.PI / 2, true);
  const biel = put("gilvan-30", M.biel, toward(M.biel, M.neblina), true);
  const fabinho = put("local-flanelinha", M.fabinho, toward(M.fabinho, M.neblina));
  let neblinaSeated = true;
  seatOnChair(neblina, roof, { ...bowedFor(neblina, () => cutting), seated: () => neblinaSeated });
  for (const p of [leo, thais, tiziu]) seatOnChair(p, roof);
  for (const p of [bruna, biel, fabinho]) p.perform = performer(p);
  noWings(bruna);
  haircut(bruna, neblina, () => cutting);
  const neblinaHands: Hands = {};
  hands(neblina, neblinaHands);
  dressWound(leo, "shoulder", () => wounds.shoulder);
  dressWound(neblina, "sling", () => wounds.sling);
  dressFabinho(fabinho);
  const clippers = clippersProp(); holdInHand(bruna, clippers); props.push(clippers);
  const pistol = createWeaponArt("sidearm"); pistol.visible = false; holdInHand(tiziu, pistol); props.push(pistol);
  // The bucket by Biel's feet, then on the table; the paredão cabinets under a tarp by the house stair.
  const bucket = new T.Mesh(new T.CylinderGeometry(.16, .13, .26, 16, 1, true), new T.MeshStandardMaterial({ color: 0x2a6fb4, roughness: .6, side: T.DoubleSide }));
  const b0 = spot([.55, .13, -2.0]); bucket.position.set(b0.x, b0.y, b0.z); group.add(bucket); props.push(bucket);
  const tarp = new T.Mesh(new T.BoxGeometry(1.9, 1.3, .9), new T.MeshStandardMaterial({ color: 0x24333f, roughness: .95 }));
  const t0 = spot([4.2, .65, -1.6]); tarp.position.set(t0.x, t0.y, t0.z); group.add(tarp); props.push(tarp);
  const can = new T.Mesh(new T.CylinderGeometry(.033, .033, .12, 12), new T.MeshStandardMaterial({ color: 0xc81e2a, roughness: .35, metalness: .5 }));
  const c0 = spot([2.3, .8, 1.75]); can.position.set(c0.x, c0.y, c0.z); group.add(can); props.push(can);
  const phone = phoneMesh(); phone.visible = false; group.add(phone); props.push(phone);
  const place = (p: CastPerson, m: Mark, yaw: number) => { const at = spot(m); p.root.position.set(at.x, at.y, at.z); p.root.rotation.y = yaw; };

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
    settled = true; cutting = false;
    // Fabinho where he went down behind the chair, laid out toward the north; a lying clip, not the live window's body.
    const at = spot(M.behind);
    fabinho.root.position.set(at.x, at.y, at.z); fabinho.root.rotation.y = fabinhoFalls + Math.PI; fabinho.pose = "lie";
    // Tiziu is up out of his chair at the body's feet, Fabinho's pistol in his hand.
    tiziu.perform = performer(tiziu); holdInHand(tiziu, pistol);
    place(tiziu, M.tiziuUp, toward(M.tiziuUp, M.neblina)); tiziu.pose = "idle";
    pistol.visible = true;
    if (outcome === "bullet") {
      // Neblina out of his chair at Léo's left shoulder, both hands pressing on it; Léo slumped in his, in pain.
      neblinaSeated = false; neblina.pose = "idle";
      place(neblina, M.press, toward(M.press, M.leo));
      Object.assign(neblinaHands, { mode: "press", other: leo });
      leo.mood = { sad: .6, angry: .4 };
    }
    if (outcome === "miss") { neblinaHands.mode = "clutch"; neblina.mood = { angry: .7 }; }
  }
  return {
    neblina, tiziu, bruna, leo, fabinho, aftermath,
    beat(n: number, ctx: SceneContext) {
      // Tiziu pushes the can across to Fabinho's corner.
      if (n === 8) { const to = spot([2.15, .8, 1.1]); can.position.set(to.x, to.y, to.z); }
      if (n === 12) walk(ctx, biel, [M.bielUp], 2.2, toward(M.bielUp, M.neblina));
      if (n === 13) { const to = spot(bucketOnTable); bucket.position.set(to.x, to.y, to.z); }
      if (n === 14) walk(ctx, fabinho, [[1.9, 0, -1.2]], 1.6, toward([1.9, 0, -1.2], M.behind));
    },
    phone(ctx: SceneContext, held: boolean) {
      aftermath(ctx.flags.gangOutcome);
      const f = spot([4.25, .02, 2.15]);
      if (!held) {
        // Behind the insert Neblina gets up for the phone, whatever the outcome left him doing.
        neblinaSeated = false; neblinaHands.mode = wounds.sling ? "clutch" : undefined; neblina.pose = "idle";
        place(neblina, M.neblinaUp, -Math.PI / 2);
        phone.visible = true; phone.position.set(f.x, f.y, f.z); phone.rotation.y = .4 + Math.PI; ctx.cut({ ...phoneShot, over: 2.2 }); return;
      }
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

// The line, its shot and who it is said to. Tiziu (serginho) and Fabinho (local-flanelinha) have no face rig: wide,
// over a shoulder or side on, never a front-on close-up. Fabinho is not on rafa, the cast sheet's placeholder, because
// rafa rides in a motorcycle helmet. Kauã is on the radio and Ferraz down the phone, over the wide.
const setUp: [number, ReturnType<typeof glide>, string?][] = [
  [1, wide], [2, onNeblina, "Bruna"], [3, wide], [4, onNeblina, "Léo"], [5, onBruna, "Neblina"], [6, onTiziu, "Neblina"],
  [7, onThais, "Tiziu"], [8, tableWide, "local-flanelinha"], [9, onFabinho, "serginho"], [10, onTiziu, "local-flanelinha"], [11, onFabinho, "serginho"],
  [12, onNeblina, "gilvan-30"], [13, onBruna, "Neblina"], [14, fabinhoLeaves, "Neblina"],
];
const after: [number, ReturnType<typeof glide>, string?, LineStage["when"]?][] = [
  [1, onThais, "Léo", is("early")], [2, onTiziuUp, "Léo", is("early")],
  [3, onTiziuUp, "Léo", is("kill", "early")], [4, onNeblina, "Léo", is("kill", "early")], [5, onNeblina, "Bruna", is("kill", "early")],
  [6, onTiziuUp, "Léo", is("kill", "early")], [7, onNeblina, "serginho", is("kill", "early")],
  [8, onPress, "Léo", is("bullet")], [9, onTiziuUp, "Léo", is("bullet")], [10, onPress, "Neblina", is("bullet")],
  [11, onPress, "Léo", is("bullet")], [12, onTiziuUp, "Léo", is("bullet")],
  [13, onSling, "Léo", is("miss")], [14, onThais, "Neblina", is("miss")], [15, onSling, "Léo", is("miss")],
];
const close: [number, ReturnType<typeof glide>, string?][] = [
  [1, phoneShot], [2, onTiziuUp, "Neblina"], [3, onThais, "Neblina"], [4, onBruna, "Neblina"], [5, onNeblinaUp, "Bruna"], [6, onTiziuUp, "Neblina"], [7, onNeblinaUp, "Léo"],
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
      hangup: async ctx => { bucket?.phone(ctx, true); ctx.cut({ ...onNeblinaUp, over: 1.4 }); await ctx.wait(1.4); },
    },
  },
};
export const bucketShots = { wide, onLeo: onPress, fallen };
