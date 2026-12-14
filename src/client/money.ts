// The player's cash: fictional reais, R$ 100 on a first visit, then kept with the weapons in this browser's soft
// account (the save below). Walkers who go down leave a green stack of notes where their body comes to rest, as in the old top-down
// crime games, and the player takes it by walking or driving over it.
import * as T from "three/webgpu";
import { fights, type Ped, type Street } from "../drive/street";
import { people, type CastPerson } from "./cast-person";
import { scripted } from "./city-crowd";
import { region } from "../world/regional";
import { isSurfaceStreet } from "../world/street-plan";
import { deliveryOffers, deliveryReplies } from "../content/city-dialogue";

type V3 = { x: number; y: number; z: number };
export const reais = (n: number) => "R$ " + n.toLocaleString("pt-BR");

/** The wallet. `onChange` is told the amount gained or spent, 0 for a reset. */
export const wallet = {
  cash: 100,
  onChange: undefined as ((change: number) => void) | undefined,
  earn(n: number) { n = Math.round(n); if (n <= 0) return; this.cash += n; this.onChange?.(n); },
  /** False, and nothing taken, when the player cannot afford it. */
  spend(n: number) { n = Math.round(n); if (n > this.cash) return false; this.cash -= n; this.onChange?.(-n); return true; },
  reset() { this.cash = 100; this.onChange?.(0); },
};

/**
 * The soft account: a random key and the player's progress (cash, weapons, rounds, look, jobs) in this browser's localStorage.
 * No server and nothing secret: clearing site data, or New game on the map, starts again.
 */
import {questStage} from "../campaign/quest-outline";
import {recordChoices,rememberQuest} from "./quest-replay";
import {replayEnabled,travelAssist} from "./qa-console";
import {seenEndings} from "../campaign/story-stages";
import type {CampaignState,Ending,WeaponKit} from "../campaign/types";
import {readCampaign} from "../campaign/save";
import {QA_SAVE,qaActive,visitSave} from "./qa-console";
import {readPrologue, type PrologueCheckpoint} from "../story/checkpoint";
import {readSaveSlot, writeSaveSlot} from "./save-storage";
import {copaLab} from "./settings";
const SAVE = copaLab ? "rio-copa-museum" : "rio-save";
export type Kit = { id: string; ammo: number; reserve: number }[];
/** E11 job progress (jobs.ts): jobs done and the one in hand. */
export type Work = { done: string[]; discovered?: string[]; job?: { id: string; step: "need" | "task" | "back"; bag: string[] } };
const strings = (a: unknown) => Array.isArray(a) ? a.filter((v): v is string => typeof v === "string") : [];
export const save = {
  campaign: undefined as CampaignState | undefined, key: "", kit: [] as WeaponKit, stars: 0, look: "", work: { done: [] } as Work,
  seenEndings: [] as Ending[],
  prologue: undefined as PrologueCheckpoint | undefined,
  savedAt:0,
  /** Read the save (or another tab's newer one, as `raw`). Anything malformed is dropped, not trusted. */
  load(raw = visitSave?JSON.stringify(visitSave()):readSaveSlot(qaActive ? QA_SAVE : SAVE, qaActive||copaLab)) {
    let s: { seenEndings?:unknown; campaign?:unknown; prologue?:unknown; key?: unknown; cash?: unknown; kit?: unknown; stars?: unknown; look?: unknown; work?: { done?: unknown; discovered?: unknown; job?: { id?: unknown; step?: unknown; bag?: unknown } } } = {};
    try { s = JSON.parse(raw ?? "{}") ?? {}; } catch { /* a broken save starts again */ }
    this.key = typeof s.key === "string" ? s.key : this.key || Math.random().toString(36).slice(2, 10);
    wallet.cash = typeof s.cash === "number" && Number.isFinite(s.cash) ? Math.max(0, Math.round(s.cash)) : 100;
    this.kit = Array.isArray(s.kit) ? s.kit.filter((k): k is WeaponKit[number] => !!k && typeof k === "object" && typeof k.id === "string") : [];
    this.stars = typeof s.stars === "number" ? Math.max(0, Math.min(5, Math.round(s.stars))) || 0 : 0;
    this.look = typeof s.look === "string" ? s.look : "";
    this.campaign=readCampaign(s.campaign);
    this.seenEndings=[...new Set([...this.seenEndings,...seenEndings({seenEndings:s.seenEndings,campaign:this.campaign})])];
    this.prologue=this.campaign ? undefined : readPrologue(s.prologue);
    const w = s.work && typeof s.work === "object" ? s.work : {}, j = w.job;
    this.work = { done: strings(w.done), discovered: strings(w.discovered), job: j && typeof j.id === "string" && (j.step === "need" || j.step === "task" || j.step === "back") ? { id: j.id, step: j.step, bag: strings(j.bag) } : undefined };
  },
  snapshot(){
    this.seenEndings=seenEndings(this);
    return {key:this.key,seenEndings:this.seenEndings,cash:wallet.cash,campaign:this.campaign,prologue:this.prologue,kit:this.kit,stars:this.stars,look:this.look,work:this.work,savedAt:this.savedAt};
  },
  /** `stars`: the police on the player's tail as the page goes, so a reload is no escape from them. */
  write(kit: WeaponKit, stars = 0) {
    this.kit = kit; this.stars = stars;this.savedAt=Date.now();
    const data = JSON.stringify(this.snapshot());
    if((replayEnabled||travelAssist)&&(this.campaign||this.prologue)){
      rememberQuest(questStage(this.campaign,wallet.cash,this.prologue?.scene),data);
      recordChoices(this.campaign?.decisions);
    }
    return writeSaveSlot(qaActive ? QA_SAVE : SAVE, data, qaActive||copaLab);
  },
};

/** Civilians carry R$ 5–60, mostly little, and about one in six nothing; officers and soldiers R$ 40–150. */
function purse(ped: Ped) {
  if (ped.spawn.look < 0) return 40 + Math.round(Math.random() * 110);
  return Math.random() < 1 / 6 ? 0 : 5 + Math.round(55 * Math.random() ** 2);
}

interface Stack { x: number; y: number; z: number; amount: number; age: number; spin: number; taken: number }
const SLOTS = 64, LIFE = 90, BLINK = 10, TAKE = .35;

/**
 * Stacks on the street. `skip` names falls that pay nothing (the player's own body, a campaign scene); `picked` is
 * told of each stack taken, after the wallet has the money.
 */
export function createCashDrops(scene: T.Scene, street: Street, hooks: { skip(ped: Ped): boolean; picked(at: V3, amount: number): void }) {
  const notes = new T.MeshStandardMaterial({ color: 0x55b85c, emissive: 0x1f9a38, emissiveIntensity: .85, roughness: .75 });
  const band = new T.MeshStandardMaterial({ color: 0x1d5427, emissive: 0x0b3b15, emissiveIntensity: .6, roughness: .85 });
  const glow = new T.MeshBasicMaterial({ color: 0x5dff7a, transparent: true, opacity: .32, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const [bundle, strap, ring] = [new T.InstancedMesh(new T.BoxGeometry(.2, .06, .1), notes, SLOTS), new T.InstancedMesh(new T.BoxGeometry(.045, .064, .104), band, SLOTS),
    new T.InstancedMesh(new T.RingGeometry(.14, .34, 24).rotateX(-Math.PI / 2), glow, SLOTS)];
  const group = new T.Group();
  group.name = "Cash stacks";
  for (const mesh of [bundle, strap, ring]) { mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; group.add(mesh); }
  scene.add(group);
  const stacks: (Stack | undefined)[] = [], falling: { ped: Ped; t: number; amount: number }[] = [];
  const matrix = new T.Matrix4(), hidden = new T.Matrix4().makeScale(0, 0, 0), q = new T.Quaternion(), p = new T.Vector3(), size = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  let time = 0;
  street.onFall = ped => {
    if (hooks.skip(ped)) return;
    const amount = purse(ped);
    if (amount) falling.push({ ped, t: 0, amount });
  };

  function drop(x: number, y: number, z: number, amount: number) {
    let slot = stacks.findIndex(s => !s);
    if (slot < 0) slot = stacks.length < SLOTS ? stacks.length : stacks.reduce((o, s, i) => s!.age > stacks[o]!.age ? i : o, 0);
    stacks[slot] = { x, y, z, amount, age: 0, spin: Math.random() * 6, taken: -1 };
  }

  return {
    drop,
    /** Stacks still lying on the street, for checks. */
    get stacks() { return stacks.filter((s): s is Stack => !!s && s.taken < 0).map(({ x, y, z, amount, age }) => ({ x, y, z, amount, age })); },
    /** A new district: bodies and their money are gone. */
    clear() { stacks.length = falling.length = 0; for (const mesh of [bundle, strap, ring]) { mesh.count = 0; mesh.visible = false; } },
    /** Each frame. The player takes a stack within `reach` of `at` (0 for none). */
    update(dt: number, at: V3, reach: number) {
      time += dt;
      // A body pays out once it comes to rest, or after 8 s if it is still sliding: the notes land beside it, where
      // the body does not hide them, unless that is inside a wall.
      for (let i = falling.length; i--;) {
        const f = falling[i];
        if (f.ped.state !== "gone" && f.ped.state !== "down" && (f.t += dt) < 8) continue;
        falling.splice(i, 1);
        const body = f.ped.state === "gone" ? undefined : street.partPose(f.ped, 0)?.p;
        if (!body) continue;
        const a = Math.random() * Math.PI * 2;
        let x = body.x + Math.cos(a) * .7, z = body.z + Math.sin(a) * .7;
        if (street.walkable && !street.walkable(x, z)) { x = body.x; z = body.z; }
        drop(x, street.floorAt(x, z, body.y) ?? body.y - .15, z, f.amount);
      }
      let top = 0;
      stacks.forEach((s, i) => {
        if (!s) return;
        s.age += dt;
        if (s.taken < 0 && reach && Math.hypot(s.x - at.x, s.z - at.z) < reach && Math.abs(s.y - at.y) < 2.5) {
          s.taken = 0; wallet.earn(s.amount); hooks.picked(s, s.amount);
        }
        if (s.taken >= 0) s.taken += dt;
        if (s.age > LIFE || s.taken > TAKE) { stacks[i] = undefined; for (const mesh of [bundle, strap, ring]) mesh.setMatrixAt(i, hidden); return; }
        top = i + 1;
        // Bobbing and turning, blinking in its last seconds; once taken it lifts and shrinks as its ring opens out.
        const lift = s.taken < 0 ? 0 : s.taken / TAKE, shown = s.age < LIFE - BLINK || Math.floor(s.age * 6) % 2 === 0;
        p.set(s.x, s.y + .24 + Math.sin(time * 3 + s.spin) * .05 + lift * .8, s.z);
        matrix.compose(p, q.setFromAxisAngle(up, time * 2 + s.spin), size.setScalar(1 - lift));
        bundle.setMatrixAt(i, shown ? matrix : hidden); strap.setMatrixAt(i, shown ? matrix : hidden);
        matrix.compose(p.set(s.x, s.y + .03, s.z), q.identity(), size.setScalar(lift ? 1 + lift * 2.5 : 1 + .1 * Math.sin(time * 4 + s.spin)));
        ring.setMatrixAt(i, shown ? matrix : hidden);
      });
      for (const mesh of [bundle, strap, ring]) { mesh.count = top; mesh.visible = top > 0; mesh.instanceMatrix.needsUpdate = top > 0; }
    },
  };
}

/**
 * Mugging, on F: the nearest civilian in front within 2.2 m. With a gun drawn everyone gives in; bare-handed (or with
 * a blade) those who fight back square up instead. One who keeps its hands up for a second drops its cash at its
 * feet and runs. Each pays once a visit, and each mugging is 3 heat if someone sees it (the victim may phone it in).
 */
export function createMugging(street: Street, drops: ReturnType<typeof createCashDrops>, hooks: {
  where(): { x: number; z: number; ux: number; uz: number }; adopt(x: number, z: number, radius: number): void;
  firearm(): boolean; heat(n: number): void; foe: { x: number; z: number };
}) {
  const robbed = new Set<object>(), held: { ped: Ped; person: CastPerson; t: number; up: number }[] = [];
  function target() {
    const { x, z, ux, uz } = hooks.where();
    let best: CastPerson | undefined, near = 2.2;
    for (const p of people) {
      const ped = p.ped;
      if (!p.visible || p.health <= 0 || robbed.has(p) || (ped ? ped.state !== "walk" || ped.external || ped.spawn.look < 0 || ped.mood === "brawling" || robbed.has(ped) : !scripted.has(p.kind))) continue;
      const dx = p.position.x - x, dz = p.position.z - z, d = Math.hypot(dx, dz);
      if (d < near && dx * ux + dz * uz > d * .5) { best = p; near = d; }
    }
    return best;
  }
  return {
    target,
    /** Rob the one in front, or `person`. False when there is no one to rob. */
    start(person = target()) {
      if (!person) return false;
      if (!person.ped) hooks.adopt(person.position.x, person.position.z, .5);
      const ped = person.ped, { x, z } = hooks.where();
      if (!ped || ped.state !== "walk") return false;
      if (!hooks.firearm() && fights(ped.spawn.look) && person.actor?.clenches !== false) street.provoke(ped, hooks.foe, true);
      else {
        street.threat("aim", x, z, 25, 4, .8, ped);
        if (!held.some(h => h.ped === ped)) held.push({ ped, person, t: 0, up: 0 });
      }
      return true;
    },
    update(dt: number) {
      const { x, z } = hooks.where();
      for (let i = held.length; i--;) {
        const h = held[i], ped = h.ped, close = Math.hypot(ped.x - x, ped.z - z) < 3;
        if (ped.state === "walk" && ped.mood === "handsUp" && ped.threat === "aim" && close) h.up += dt;
        if (h.up >= 1) {
          robbed.add(ped).add(h.person);
          drops.drop(ped.x, street.floorAt(ped.x, ped.z, ped.y) ?? ped.y, ped.z, 20 + Math.round(Math.random() * 70));
          street.provoke(ped, hooks.foe, false); hooks.heat(3);
        }
        if (h.up >= 1 || (h.t += dt) > 3 || ped.state !== "walk" || !close) held.splice(i, 1);
      }
    },
    /** A new district: everyone has cash again. */
    clear() { robbed.clear(); held.length = 0; },
  };
}

type Spot = { x: number; z: number };
type Kind = "Pacote" | "Produto";
const streets = /^(residential|unclassified|living_street|tertiary|secondary|primary)$/;
const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

/**
 * A point at the edge of the roadway of a real, named street, `min`–`max` m from `from`, that a car can stand on and nothing
 * solid covers, on another street than `avoid`. `centre` is the middle of the road there, a fallback once the ground
 * streams in. Nothing after 80 tries.
 */
function kerb(from: Spot, min: number, max: number, solid: (x: number, z: number, r: number) => boolean, avoid?: string) {
  for (let i = 0; i < 80; i++) {
    const a = Math.random() * Math.PI * 2, r = min + Math.random() * (max - min), { s, t } = region.nearbyRoad(from.x + Math.cos(a) * r, from.z + Math.sin(a) * r, true);
    if (!s?.road.name || s.road.name === avoid || !isSurfaceStreet(s.road) || !streets.test(s.road.kind)) continue;
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1, edge = Math.max(0, s.road.width / 2 - 1) * (Math.random() < .5 ? -1 : 1);
    const centre = { x: s.a[0] + dx * t, z: s.a[1] + dz * t }, x = centre.x - dz / l * edge, z = centre.z + dx / l * edge, d = Math.hypot(x - from.x, z - from.z);
    if (d < min || d > max || !region.inside(x, z) || region.isOcean(x, z) || !region.canMove(x, z, .8, true) || solid(x, z, .6)) continue;
    return { x, z, centre };
  }
}

/**
 * Gerente Duda's deliveries. A "Pacote" pays R$ 200–400 by distance; a "Produto", a sealed parcel that draws the
 * police once picked up, pays three times that. Pick it up at the yellow light, drop it at the green one, each leg
 * against its own clock (40 s plus the straight distance at 14 m/s). The clock runs on game time, so the map and the
 * weapon wheel pause or slow it. Late, knocked down or gone elsewhere, the job is lost; Duda has the next one ten
 * seconds after.
 */
export function createDeliveries(scene: T.Scene, hooks: {
  ground(x: number, z: number): number; solid(x: number, z: number, r: number): boolean;
  heat(n: number): boolean; toast(text: string, kind?: "cash"): void; paid(): void;
}) {
  const light = new T.MeshBasicMaterial({ transparent: true, opacity: .3, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false, fog: false });
  const floor = new T.MeshBasicMaterial({ transparent: true, opacity: .6, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
  const column = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 90, 20, 1, true).translate(0, 44, 0), light), ring = new T.Mesh(new T.RingGeometry(3, 3.6, 40).rotateX(-Math.PI / 2), floor);
  const marker = new T.Group();
  marker.name = "Delivery marker"; marker.visible = false; marker.add(column, ring); ring.position.y = .1; ring.renderOrder = 2;
  scene.add(marker);
  let job: { kind: Kind; stage: "pickup" | "dropoff"; pickup: ReturnType<typeof kerb> & {}; dropoff: ReturnType<typeof kerb> & {}; left: number; pay: number; checked: boolean } | undefined;
  let next: Kind = "Pacote", rest = 0, time = 0;
  const target = () => job && (job.stage === "pickup" ? job.pickup : job.dropoff);
  const leg = (a: Spot, b: Spot) => 40 + Math.hypot(a.x - b.x, a.z - b.z) / 14;
  function end(text?: string) {
    if (!job) return;
    if (text) hooks.toast(text);
    job = undefined; rest = 10; marker.visible = false;
  }
  return {
    /** For checks and the radar: the job in hand and where it leads now. */
    get current() { const at = target(); return job && at && { kind: job.kind, stage: job.stage, target: { x: at.x, z: at.z }, left: job.left, pay: job.pay }; },
    /** Asked for work at `from`: a job starts, or Duda says why not. Returns Duda's line. */
    offer(from: Spot, kind = next): [pt: string, en: string] {
      if (job) return deliveryReplies.busy;
      if (rest > 0) return deliveryReplies.rest;
      const pickup = kerb(from, 150, 600, hooks.solid), dropoff = pickup && kerb(pickup, 600, 1800, hooks.solid, region.roadName(pickup.x, pickup.z));
      if (!pickup || !dropoff) return deliveryReplies.none;
      const far = Math.hypot(dropoff.x - pickup.x, dropoff.z - pickup.z), pay = (200 + Math.round(Math.min(1, (far - 600) / 1200) * 20) * 10) * (kind === "Produto" ? 3 : 1);
      job = { kind, stage: "pickup", pickup, dropoff, left: leg(from, pickup), pay, checked: false };
      next = kind === "Pacote" ? "Produto" : "Pacote";
      const [a, b] = [region.roadName(pickup.x, pickup.z), region.roadName(dropoff.x, dropoff.z)];
      return deliveryOffers[kind](a, b, reais(pay));
    },
    /** The HUD line, or nothing. */
    line(at: Spot) {
      const to = target();
      if (!job || !to) return;
      return `${job.stage === "pickup" ? (job.kind === "Pacote" ? "PICK UP PACKAGE" : "PICK UP PRODUCT") : "DELIVER"} · ${clock(job.left)} · ${Math.round(Math.hypot(to.x - at.x, to.z - at.z) / 10) * 10} m`;
    },
    /** Lost: knocked down, or off to another district. */
    fail(text = "Delivery lost") { end(text); },
    update(dt: number, at: Spot) {
      time += dt; rest -= dt;
      const to = target();
      if (!job || !to) return;
      const d = Math.hypot(to.x - at.x, to.z - at.z);
      // Far ground has no buildings yet: once it has streamed in, a spot under a wall moves to the road's middle.
      if (!job.checked && d < 150) { job.checked = true; if (hooks.solid(to.x, to.z, .6)) Object.assign(to, to.centre); }
      if ((job.left -= dt) <= 0) return end("Out of time · delivery lost");
      if (job.stage === "pickup" && d < 4) {
        job.stage = "dropoff"; job.left = leg(job.pickup, job.dropoff); job.checked = false;
        if (job.kind === "Produto") hooks.toast(hooks.heat(6) ? "Hot product · the police saw the pickup" : "Hot product · picked up unseen");
        else hooks.toast("Package in hand · take it to " + region.roadName(job.dropoff.x, job.dropoff.z));
      } else if (job.stage === "dropoff" && d < 5) {
        wallet.earn(job.pay); hooks.paid(); hooks.toast("Delivered · +" + reais(job.pay), "cash"); end();
        return;
      }
      const now = target()!, yellow = job.stage === "pickup";
      light.color.setHex(yellow ? 0xffd23f : 0x4fe36a); floor.color.copy(light.color);
      marker.position.set(now.x, hooks.ground(now.x, now.z), now.z); marker.visible = true;
      const pulse = 1 + .08 * Math.sin(time * 3.2); ring.scale.set(pulse, 1, pulse);
      // The last ten seconds, the light blinks.
      light.opacity = job.left < 10 && Math.floor(time * 4) % 2 ? .12 : .3;
    },
  };
}
