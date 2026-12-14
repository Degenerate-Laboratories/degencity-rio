// Scenes 5.04–5.06, the bucket on Casa do Neblina's pool laje (docs/GANG-ROUTE.md §6 G4). 5.04 is the set-up before
// the live window, which is campaign play (campaign/gang-bucket.ts); 5.05 is the table after it, its rows chosen by the
// flag `gangOutcome` (kill, early, bullet or miss), and 5.06 the close every branch shares. The Casa and its roof are
// the campaign's (campaign/gang-compound.ts); marks are metres in the Casa's frame (+x east, +z south) above the floor.
import * as T from "three/webgpu";
import { CastPerson } from "../../client/cast-person";
import { hasFaceRig } from "../../client/street-actor";
import { createWeaponArt } from "../../gyms/combat/weapon-art";
import { casaGate, quadraKerb } from "../../campaign/gang-places";
import { roofSpot as spot, roofStage } from "./casa-roof";
import { bower, dressFabinho, dressWound, noWings, reach, wounds } from "../../campaign/gang-wounds";
import { performer } from "../performance";
import type { LineStage, SceneContext, SceneStage, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
type Actor = NonNullable<CastPerson["actor"]>;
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
  bruna: [3.61, 0, 1.36] as Mark, biel: [.3, 0, -2.2] as Mark, bielUp: [.6, 0, -.6] as Mark, fabinho: [1.4, 0, .25] as Mark,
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
// Look back along the pool edge so the canopy clears the group and the table.
const wide = glide([.75, 2.35, 4.7], [2.15, 1, 1.18], 40, .25, .1);
const onNeblina = glide([1.5, 1.42, .6], head(M.neblina, true), 30, .1, .12);
const onBruna = glide([2.57, 1.44, .34], [3.39, 1.29, 1.46], 34, .06, .05);
const onBrunaUp = glide([3, 1.51, 1.21], [4.17, 1.41, 1.14], 31, .02, .08);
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
// Ferraz's initial is a clue. Keep the contact upright and clear of the subtitles.
const phoneMark: Mark = [4.25, .006, 2.15];
const phoneShot = glide([3.99, .62, 2.45], phoneMark, 24, .035, -.04);

/** Share the same fitted seat between the roof cutscene and its live handoff. */
export function seatOnChair(p: CastPerson, o: { look?: () => T.Vector3 | undefined; bow?: () => number } = {}) {
  p.pose = "seat";
  p.chair = {clip:"patio"};
  const sit = performer(p, undefined, undefined, o.look), lean = bower();
  p.perform = (actor, dt) => {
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
function clippersProp() {
  const m = new T.Mesh(new T.CylinderGeometry(.021, .025, .15, 10), new T.MeshStandardMaterial({ color: 0xd8d4cc, roughness: .5 }));
  const blade = new T.Mesh(new T.BoxGeometry(.052, .021, .026), new T.MeshStandardMaterial({ color: 0x41454a, roughness: .4, metalness: .4 }));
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
  const clippers = clippersProp(), blade = new T.Vector3(), grip = new T.Vector3(), wrist = new T.Quaternion();
  let t = 0;
  bruna.perform = (actor, dt) => {
    before?.(actor, dt);
    t += dt;
    const theirs = neblina.actor?.bone("head");
    const hand = actor.bone("rightHand");
    clippers.visible = on() && !!theirs && !!hand;
    if (!clippers.visible || !theirs || !neblina.actor || !hand) return;
    lean(actor, .37);
    theirs.getWorldPosition(crown);
    frame(neblina.actor); left.copy(side);
    // Keep the blade at the back of his head. The hand holds the handle
    // below it, instead of trying to reach all the way through the crown.
    blade.copy(crown).addScaledVector(ahead, -.01).addScaledVector(left, -.035 + .03 * Math.sin(t * 2.3));
    blade.y += .09 + .032 * Math.sin(t * 6);
    grip.copy(blade).addScaledVector(ahead, .135); grip.y -= .055;
    reach(actor, "right", grip);
    reach(actor, "left", v.copy(crown).addScaledVector(ahead, .025).addScaledVector(left, .09));
    actor.fist(true);
    if (clippers.parent !== hand) hand.add(clippers);
    const along = blade.sub(hand.getWorldPosition(grip)).normalize().applyQuaternion(hand.getWorldQuaternion(wrist).invert());
    // Roll the wrist so the curled knuckles follow the handle through the stroke.
    const finger = actor.bone("rightMiddleProximal");
    if (finger?.parent === hand) {
      const palm = v.copy(finger.position).normalize();
      hand.quaternion.multiply(wrist.setFromUnitVectors(palm, along));
      along.copy(palm);
    }
    clippers.position.copy(along).multiplyScalar(.067);
    clippers.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, along);
  };
  return clippers;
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
  const { group, walk, release } = roofStage(world, "Casa do Neblina · the bucket");
  const cast: CastPerson[] = [], props: T.Object3D[] = [];
  const put = (id: string, m: Mark, yaw: number, face = false) => {
    const p = new CastPerson(id, "story", group, cast.length * 6.7 + 11), at = spot(m);
    p.root.position.set(at.x, at.y, at.z); p.root.rotation.y = yaw; p.forced = true; p.face = face && hasFaceRig(id);
    cast.push(p); return p;
  };
  let cutting = true;
  const neblina = put("davi-19", M.neblina, -Math.PI / 2, true);
  const leo = put("leo", M.leo, Math.PI / 2, true);
  const thais = put("carol", M.thais, 0, true);
  const tiziu = put("serginho", M.tiziu, Math.PI);
  const bruna = put("passista-gold", M.bruna, -Math.PI / 2, true);
  const biel = put("gilvan-30", M.biel, toward(M.biel, M.neblina), true);
  const fabinho = put("local-flanelinha", M.fabinho, toward(M.fabinho, M.neblina));
  seatOnChair(neblina, bowedFor(neblina, () => cutting));
  for (const p of [leo, thais, tiziu]) seatOnChair(p);
  for (const p of [bruna, biel, fabinho]) p.perform = performer(p);
  noWings(bruna);
  props.push(haircut(bruna, neblina, () => cutting));
  const neblinaHands: Hands = {};
  hands(neblina, neblinaHands);
  dressWound(leo, "shoulder", () => wounds.shoulder);
  dressWound(neblina, "sling", () => wounds.sling);
  dressFabinho(fabinho);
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

  /** The table as the live window left it. */
  let settled = false;
  function aftermath(outcome: string) {
    if (settled) return;
    settled = true; cutting = false;
    // Hold the last frame behind the chair. This clip falls along local +X.
    const at = spot(M.behind);
    fabinho.root.position.set(at.x, at.y + .01, at.z);
    fabinho.root.rotation.y = fabinhoFalls - Math.PI / 2;
    fabinho.pose = "lie";
    fabinho.death = { clip: "sideFall", seconds: 2, eyesClosed: 1 };
    const b = spot(bucketOnTable), k = spot([2.15, .8, 1.1]);
    bucket.position.set(b.x, b.y, b.z);
    can.position.set(k.x, k.y, k.z);
    place(biel, M.bielUp, toward(M.bielUp, M.neblina));
    // Tiziu is up out of his chair at the body's feet, Fabinho's pistol in his hand.
    tiziu.perform = performer(tiziu); holdInHand(tiziu, pistol);
    place(tiziu, M.tiziuUp, toward(M.tiziuUp, M.neblina)); tiziu.pose = "idle";
    pistol.visible = true;
    if (outcome === "bullet") {
      // Neblina out of his chair at Léo's left shoulder, both hands pressing on it; Léo slumped in his, in pain.
      neblina.pose = "idle";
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
      if (n === 8) {
        const from = can.position.clone(), to = spot([2.15, .8, 1.1]);
        let elapsed = 0;
        const stop = ctx.eachFrame(dt => {
          const u = Math.min(1, (elapsed += dt) / .65);
          can.position.lerpVectors(from, to, u * (2 - u));
          if (u === 1) stop();
        });
      }
      if (n === 12) walk(ctx, biel, [M.bielUp], 2.2, toward(M.bielUp, M.neblina));
      if (n === 13) { const to = spot(bucketOnTable); bucket.position.set(to.x, to.y, to.z); }
      if (n === 14) walk(ctx, fabinho, [[1.9, 0, -1.2]], 1.6, toward([1.9, 0, -1.2], M.behind));
    },
    phone(ctx: SceneContext, held: boolean) {
      aftermath(ctx.flags.gangOutcome);
      const f = spot(phoneMark);
      if (!held) {
        // Behind the insert Neblina gets up for the phone, whatever the outcome left him doing.
        neblinaHands.mode = wounds.sling ? "clutch" : undefined; neblina.pose = "idle";
        place(neblina, M.neblinaUp, -Math.PI / 2);
        place(bruna, [4.17, 0, 1.03], -1.02);
        phone.visible = true; phone.position.set(f.x, f.y, f.z);
        phone.rotation.y = Math.atan2(phoneShot.x - f.x, phoneShot.z - f.z);
        ctx.cut({ ...phoneShot, over: 2.2 }); return;
      }
      phone.removeFromParent(); holdInHand(tiziu, phone, [.03, .03, .05]); pistol.visible = false; phone.visible = true;
    },
    stop() {
      release();
      for (const p of cast) p.dispose();
      for (const prop of props) { prop.removeFromParent(); prop.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); }); }
    },
  };
}

let bucket: ReturnType<typeof makeBucket> | undefined;
/** The campaign's live window strikes its own table as the scene's cast goes up behind black. */
export const bucketHandoff: { onEnter?: () => void } = {};
const enter = (world: StoryWorld) => { bucketHandoff.onEnter?.(); bucketHandoff.onEnter = undefined; bucket ??= makeBucket(world); };
// Pose everyone before the scene is uncovered, including on checkpoint reload.
const enterAfter: SceneStage["enter"] = (world, _, flags) => { enter(world); bucket?.aftermath(flags.gangOutcome); };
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
  [1, phoneShot], [2, onTiziuUp, "Neblina"], [3, onThais, "Neblina"], [4, onBrunaUp, "Neblina"], [5, onNeblinaUp, "Bruna"], [6, onTiziuUp, "Neblina"], [7, onNeblinaUp, "Léo"],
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
    ...place, enter: enterAfter, leave, shot: fallen, lines,
    on: { aftermath: async ctx => { ctx.cut({ ...fallen, over: 2.4 }); await ctx.wait(2.4); } },
  },
  "5.06": {
    ...place, enter: enterAfter, leave, shot: phoneShot, lines,
    cutFromPrevious: previous => previous === "5.05" ? phoneShot : undefined,
    on: {
      phone: async ctx => { bucket?.phone(ctx, false); await ctx.wait(2.2); },
      hangup: async ctx => { bucket?.phone(ctx, true); ctx.cut({ ...onNeblinaUp, over: 1.4 }); await ctx.wait(1.4); },
    },
  },
};
export const bucketShots = { wide, onLeo: onPress, fallen };
