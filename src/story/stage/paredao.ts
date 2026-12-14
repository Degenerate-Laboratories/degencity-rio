// Scenes 5.20 and 5.21 (docs/GANG-ROUTE.md §6 G6): the paredão going up on the party laje at golden hour, then the MC
// at the boca after dark. The campaign's gang route builds the laje, its paredão and the boca (campaign/gang-wings.ts,
// gang-compound.ts); these stages put the cast on them. Marks are metres in each set's frame (gang-places.ts).
import * as T from "three/webgpu";
import { borrowVenueLights } from "../../world/venue-kit";
import { cityOutput, unlockAudio } from "../../client/audio-context";
import { CastPerson } from "../../client/cast-person";
import { hasFaceRig } from "../../client/street-actor";
import { exhibit } from "../../campaign/evidence-art";
import { casaFrame, casaRoof, frameMark, gangCompound, partyEdge, partyFrame, quadraKerb, speedBump, type Frame } from "../../campaign/gang-places";
import { dressWound, wounds } from "../../campaign/gang-wounds";
import { performer } from "../performance";
import type { LineStage, SceneContext, SceneStage, StoryWorld } from "../types";

type Mark = [x: number, y: number, z: number];
const roof = () => gangCompound.party.y;
const spot = (f: Frame, base: () => number, [x, y, z]: Mark) => ({ ...frameMark(f, x, z, ""), y: base() + y });
const onRoof = (m: Mark) => spot(partyFrame, roof, m);
const shot = (from: { x: number; y: number; z: number }, look: { x: number; y: number; z: number }, fov: number) =>
  ({ kind: "fixed" as const, x: from.x, y: from.y, z: from.z, look: { x: look.x, y: look.y, z: look.z }, fov });
const roofShot = (from: Mark, to: Mark, fov: number) => shot(onRoof(from), onRoof(to), fov);
const glide = (from: Mark, to: Mark, fov: number, dx = .2, dz = .1) => ({ ...roofShot(from, to, fov), to: roofShot([from[0] + dx, from[1], from[2] + dz], to, fov) });

// The paredão stands on the east edge (x 5.8); Biel behind the DJ table in front of it, Léo up from the beco (north).
const marks = { biel: [5.05, 0, 1.8] as Mark, leo: [1.6, 0, -1.2] as Mark, liftA: [4.9, 0, -2.4] as Mark, liftB: [4.9, 0, -1.2] as Mark };
const head = (m: Mark): Mark => [m[0], 1.62, m[2]];
// Wide over the roof to the paredão and the wasp, Copacabana's roofs and the sea to the right, the sun behind the camera.
const wide = glide([-6.2, 2.4, -4.4], [5.4, 2.2, 1.2], 52, .5, .25);
const onBiel = glide([2.55, 1.5, .65], [marks.biel[0], 1.37, marks.biel[2]], 26, .12, .1);
const onLeo = glide([4.1, 1.5, .4], head(marks.leo), 34, -.1, .1);
const onRig = glide([.2, 1.2, 3.6], [5.6, 2.6, -.4], 44, .2, 0);
// Cut beneath the awning, with a rim and waterline in the same frame.
const casaPool = () => ({ ...frameMark(casaFrame, -1.2, 2, ""), y: gangCompound.casa.y + casaRoof + .8 });
const toPool = () => shot(spot(casaFrame, () => gangCompound.casa.y + casaRoof, [1.6, 1.9, .75]), casaPool(), 46);

function makeParedao(world: StoryWorld) {
  // Warm the short mix during the cabinet lift. Its sub drop hits the pool cut at +0.9 s.
  const load = new AbortController();
  let check: AudioBuffer | undefined, source: AudioBufferSourceNode | undefined;
  if (world.soundEnabled()) {
    const audio = unlockAudio();
    void fetch(new URL("./sound/club/paredao.ogg", document.baseURI), { signal: load.signal })
      .then(r => r.arrayBuffer()).then(bytes => audio.decodeAudioData(bytes))
      .then(buffer => { if (!load.signal.aborted) check = buffer; }).catch(() => {});
  }
  const group = new T.Group();
  group.name = "Party laje · story cast";
  world.scene.add(group);
  const cast: CastPerson[] = [];
  const put = (id: string, m: Mark, yaw: number, face = false) => {
    const p = new CastPerson(id, "story", group, cast.length * 4.3 + 7), at = onRoof(m);
    p.root.position.set(at.x, at.y, at.z); p.root.rotation.y = yaw; p.forced = true; p.face = face && hasFaceRig(id);
    cast.push(p); return p;
  };
  const toward = (a: Mark, b: Mark) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const biel = put("gilvan-30", marks.biel, -Math.PI / 2, true);
  const leo = put("leo", [0, 0, -5], toward([0, 0, -5], marks.leo), true);
  const lifters = [put("protester-masked", marks.liftA, Math.PI / 2), put("local-flanelinha", marks.liftB, Math.PI / 2)];
  for (const p of [biel, leo]) p.perform = performer(p);
  dressWound(leo, "shoulder", () => wounds.shoulder);
  // The last cabinet, carried between the two and set on top of the stack at the paredão event.
  const cabinet = new T.Mesh(new T.BoxGeometry(.85, .8, .86), new T.MeshStandardMaterial({ color: 0x111113, roughness: .44 }));
  const carry = onRoof([4.85, 1.05, -1.8]);
  cabinet.position.set(carry.x, carry.y, carry.z); group.add(cabinet);
  return {
    async paredao(ctx: SceneContext) {
      // Léo comes up off the beco while the two lift the cabinet onto the top row.
      const from = onRoof([0, 0, -5]), to = onRoof(marks.leo);
      for (const p of lifters) p.pose = "idle";
      leo.pose = "walk";
      const top = onRoof([5.8, 2.09, -1.8]);
      let t = 0;
      const stop = ctx.eachFrame(dt => {
        t = Math.min(1, t + dt / 3);
        leo.root.position.lerpVectors(new T.Vector3(from.x, from.y, from.z), new T.Vector3(to.x, to.y, to.z), t);
        const lift = Math.min(1, Math.max(0, (t - .2) / .7));
        cabinet.position.set(carry.x + (top.x - carry.x) * lift, carry.y + (top.y - carry.y) * Math.sin(lift * Math.PI / 2), carry.z + (top.z - carry.z) * lift);
        if (t >= 1) { leo.pose = "idle"; leo.root.rotation.y = toward(marks.leo, marks.biel); }
      });
      ctx.cut(wide);
      await ctx.wait(3.2);
      stop();
      leo.pose = "idle"; leo.root.rotation.y = toward(marks.leo, marks.biel);
      for (const p of lifters) { p.pose = "idle"; p.root.rotation.y = -Math.PI / 2; }
    },
    async bass(ctx: SceneContext) {
      // One hit on the paredão: the camera on the rig jolts, then up the hill the pool shivers on the long lens.
      let t = 0;
      if (check && world.soundEnabled()) {
        const audio = unlockAudio(), gain = audio.createGain();
        gain.gain.value = .7;
        source = audio.createBufferSource();
        source.buffer = check;
        source.connect(gain).connect(cityOutput("music"));
        source.start();
      }
      ctx.cut({ ...onRig, over: .9 });
      await ctx.wait(.9);
      const pool = toPool();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        ctx.cut(pool);
        await ctx.wait(1.8);
        return;
      }
      const jitter = ctx.eachFrame(dt => {
        t += dt;
        const k = Math.max(0, 1 - t / 1.8) * .05;
        ctx.cut({ ...pool, x: pool.x + (Math.random() - .5) * k, y: pool.y + (Math.random() - .5) * k });
      });
      await ctx.wait(1.8);
      jitter();
    },
    stop() {
      load.abort();
      source?.stop();
      for (const p of cast) p.dispose();
      cabinet.geometry.dispose(); (cabinet.material as T.Material).dispose();
      group.removeFromParent();
    },
  };
}

// The MC at the boca: a moto-taxi up from Siqueira Campos to the speed bump, the MC off the back, the line going up.
function makeBoca(world: StoryWorld) {
  const group = new T.Group();
  group.name = "The boca · story cast";
  world.scene.add(group);
  const prop = exhibit(); group.add(prop.root);
  const bike = prop.vehicle("bike", 0xd8c21e);
  const people: CastPerson[] = [];
  const person = (id: string, seed: number) => { const p = new CastPerson(id, "story", group, seed); p.forced = true; people.push(p); return p; };
  const rider = person("city-motoboy", 51), mc = person("city-student", 52);
  rider.pose = "seat"; rider.motorcycleClip = "motorcycle"; mc.pose = "seat"; mc.motorcycleClip = "pillion";
  const line = ["bikini-leme", "beach-altinha", "bikini-barra", "city-student", "local-biscoito", "bikini-ipanema", "beach-volley", "protester-resident"].map((id, i) => person(id, 60 + i));
  // From Siqueira Campos up the Ladeira's foot to the speed bump.
  const a = { x: -791, z: 5664 }, b = { x: speedBump.x + 1.5, z: speedBump.z + 3 };
  const len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, turn = Math.atan2(dx, dz);
  const place = (o: T.Object3D, x: number, z: number, yaw: number, lift = 0) => { o.position.set(x, world.ground(x, z, world.ground(b.x, b.z) + 4) + lift, z); o.rotation.y = yaw; };
  const walkers = line.map((p, i) => ({ p, s: -3 - i * 1.3, side: i % 2 ? .9 : -.9 }));
  return {
    async mc(ctx: SceneContext) {
      let t = 0;
      const stop = ctx.eachFrame(dt => {
        t += dt;
        // The moto brakes to the bump over five seconds; the MC swings off and walks up past the lookouts.
        const along = len * (1 - (1 - Math.min(1, t / 5)) ** 2), x = a.x + dx * along, z = a.z + dz * along;
        place(bike, x, z, turn); place(rider.root, x, z, turn, .026);
        if (t < 5.6) place(mc.root, x, z, turn, .026);
        else { mc.pose = "walk"; mc.motorcycleClip = undefined; const s = (t - 5.6) * 1.3; place(mc.root, b.x + dx * s + dz * .9, b.z + dz * s - dx * .9, turn); }
        for (const w of walkers) {
          w.s += dt * 1.25; const s = w.s + len;
          w.p.pose = "walk";
          place(w.p.root, a.x + dx * s - dz * w.side, a.z + dz * s + dx * w.side, turn);
        }
      });
      const cam = { x: b.x + dx * 5 - dz * 3, z: b.z + dz * 5 + dx * 3 };
      const deck = world.ground(b.x, b.z);
      ctx.cut(shot({ ...cam, y: deck + 3.8 }, { x: b.x - dx * 6, y: deck + .8, z: b.z - dz * 6 }, 60));
      await ctx.wait(7.5);
      stop();
    },
    stop() { for (const p of people) p.dispose(); prop.dispose(); group.removeFromParent(); },
  };
}

let lights: ReturnType<typeof borrowVenueLights> | undefined;
let paredao: ReturnType<typeof makeParedao> | undefined, boca: ReturnType<typeof makeBoca> | undefined;
const lines: Record<string, LineStage> = {
  "5.20.01": { shot: onBiel, toward: "Léo" },
  "5.20.02": { shot: onLeo },
  "5.20.03": { shot: onBiel, toward: "Léo" },
};

export const paredaoStage: Record<string, SceneStage> = {
  "5.20": {
    at: { x: partyEdge.x, z: partyEdge.z, yaw: 0 }, car: { x: quadraKerb.x, z: quadraKerb.z, yaw: quadraKerb.yaw }, hour: 17.15,
    enter(world) {
      paredao ??= makeParedao(world);
      // Warm bounce off the open slab, with the blue and pink truss lamps behind Biel.
      lights = borrowVenueLights(world.scene, [
        [onRoof([2.9, 2.55, .85]), 0xffdbad, 12, 6],
        [onRoof([4.95, 3.6, 3.2]), 0x58caff, 8, 5],
        [onRoof([4.4, 3.7, -2.8]), 0xff5484, 6, 5],
      ]);
    },
    leave() { lights?.release(); lights = undefined; paredao?.stop(); paredao = undefined; },
    shot: wide,
    lines,
    on: { paredao: async ctx => { await paredao?.paredao(ctx); }, bass: async ctx => { await paredao?.bass(ctx); } },
  },
  "5.21": {
    at: { x: -818, z: 5652, yaw: 0 }, car: { x: quadraKerb.x, z: quadraKerb.z, yaw: quadraKerb.yaw }, hour: 22,
    enter(world) {
      boca ??= makeBoca(world);
      // Follow the pool of streetlight up to the quebra-mola and the vendor's canopy.
      const street = (x: number, z: number, h: number) => ({ x, y: world.ground(x, z) + h, z });
      lights = borrowVenueLights(world.scene, [
        [street(-800, 5658, 5), 0xffbd7b, 26, 12],
        [street(-804, 5647, 5), 0xffdda9, 34, 14],
        [street(-798, 5650, 3), 0x65c6ff, 17, 9],
      ]);
    },
    leave() { lights?.release(); lights = undefined; boca?.stop(); boca = undefined; },
    on: { mc: async ctx => { await boca?.mc(ctx); } },
  },
};
