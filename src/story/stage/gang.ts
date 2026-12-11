import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CastPerson, sitLift } from "../../client/cast-person";
import { kerb } from "../../client/destinations";
import { clubs, setPlumaCurtain, setStaged } from "../../client/interiors";
import { hasFaceRig } from "../../client/street-actor";
import { featherFan } from "../../client/pluma-feathers";
import { sampleFace } from "../../dialogue/player";
import { createWeaponArt } from "../../gyms/combat/weapon-art";
import { performer, sing } from "../performance";
import type { Beat, LineStage, SceneContext, SceneStage, StoryWorld } from "../types";
import { plumaSong, plumaWarning } from "./pluma-song";

type Mark = [x: number, y: number, z: number];
const club = clubs.venus, c = Math.cos(club.yaw), s = Math.sin(club.yaw);
const room = (x: number, z: number) => ({ x: club.x + c * x + s * z, z: club.z - s * x + c * z });
const spot = ([x, y, z]: Mark) => ({ ...room(x, z), y: club.y + y });
const shot = (from: Mark, to: Mark, fov: number) => ({ kind: "fixed" as const, ...spot(from), look: spot(to), fov });
type Fixed = ReturnType<typeof shot>;
const glide = (from: Fixed, to: Fixed, over?: number) => ({ ...from, to, over });
const near = (from: Mark, to: Mark, fov: number, dx = .19, dz = -.06) =>
  glide(shot(from, to, fov), shot([from[0] + dx, from[1], from[2] + dz], to, fov));

const stage: Mark = [-1, 2.1, -4.6], leadHead: Mark = [-1, 2.45, -4.5];
const fromStreet = { ...shot([6, .9, 17], [3.2, 2.2, 11.2], 45), push: .085 };
const boothFrom: Mark = [-3.5, 1.25, 3.7], neblinaHead: Mark = [-5.85, 1.24, 2.75];
const atBooth = near(boothFrom, neblinaHead, 30);
const onLeo = near([-5.98, 1.3, 2.22], [-4.15, 1.24, 3.3], 32, .065, .19);
const onThais = near([-3.85, 1.29, 4.85], [-5.35, .91, 3.72], 38, -.10, -.04);
const onKeys = near([-4.95, 1.4, 3], [-4.95, .64, 3.3], 30, .12, -.12);
const onLoan = near([-4.94, 1.53, 3.02], [-4.94, .68, 3.41], 32, .09, .02);
const endOfTable = near([-3.88, 1.55, 1.46], [-4.84, 1.21, 2.88], 41, -.08, -.04);
const arrival = { ...room(3.2, 13.45), yaw: -club.yaw };
const seats = { at: arrival, car: kerb(room(3.2, 16)) ?? { ...room(7, 18.6), yaw: Math.PI / 2 - club.yaw },
  hour: 8.5, weather: "clear" as const };
const singerMarks = [
  { x: -4.2, z: -4.7, id: "stripper-velvet", tint: 0x3fd6e8, dance: "samba" },
  { x: -2.6, z: -4.7, id: "stripper-gold", tint: 0xffc24a, dance: "samba2" },
  { x: -1, z: -4.5, id: "stripper-carnaval", dance: "samba3" },
  { x: .6, z: -4.7, id: "stripper-neon", tint: 0xff3d9a, dance: "samba4" },
  { x: 2.2, z: -4.7, id: "bikini-ipanema", tint: 0xffefd2, dance: "samba" },
];
const up = new T.Vector3(0, 1, 0);
const rowKey = (n: number) => `5.02.${String(n).padStart(2, "0")}`;

function microphone() {
  const parts = [new T.CylinderGeometry(.017, .022, .16, 10).translate(0, .015, 0),
    new T.CylinderGeometry(.02, .02, .008, 10).translate(0, .096, 0),
    new T.SphereGeometry(.028, 12, 8).translate(0, .12, 0)];
  const geometry = mergeGeometries(parts, true)!;
  parts.forEach(part => part.dispose());
  return new T.Mesh(geometry, [
    new T.MeshStandardMaterial({ color: 0x141218, roughness: .55 }),
    new T.MeshStandardMaterial({ color: 0xe4b44d, metalness: .7, roughness: .38 }),
    new T.MeshStandardMaterial({ color: 0xb8b9c0, metalness: .9, roughness: .35 }),
  ]);
}

function makeGang(world: StoryWorld) {
  const group = new T.Group();
  group.name = "Pluma Dourada · story cast";
  group.position.set(club.x, club.y, club.z);
  group.rotation.y = club.yaw;
  world.scene.add(group);
  setStaged(club, true);
  const cast: CastPerson[] = [], song = plumaSong(), owned = new Set<T.Mesh>();
  const walks = new Map<CastPerson, () => void>();
  const put = (id: string, at: Mark, yaw: number, face = false) => {
    const person = new CastPerson(id, "story", group, cast.length * 7.3 + 2);
    person.root.position.set(...at);
    person.root.rotation.y = yaw;
    person.forced = true;
    person.face = face && hasFaceRig(id);
    if (face && !person.face) plumaWarning(`face rig for ${id} unavailable, using the body rig.`);
    cast.push(person);
    return person;
  };
  const prop = <M extends T.Mesh>(mesh: M) => { owned.add(mesh); return mesh; };
  function piece(parent: T.Object3D, geometry: T.BufferGeometry, color: number, at: Mark, metalness = .1) {
    const mesh = prop(new T.Mesh(geometry, new T.MeshStandardMaterial({ color, metalness, roughness: .48 })));
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  }

  let brunaLeft = false, brunaSpeaking = false, playbackBound = false, alive = true;
  const singers = singerMarks.map(({ x, z, id, tint, dance }, i) => {
    const lead = i === 2, person = put(id, [x, .82, z], -Math.sign(x + 1) * .12, lead);
    person.pose = "dance";
    person.gesture = dance;
    const mic = prop(microphone());
    const back = tint === undefined ? undefined : prop(featherFan(tint));
    const crown = tint === undefined ? undefined : prop(featherFan(tint, true));
    let samples = new Float32Array(0);
    const mouthChannels = ["aa"], envelope = new Float32Array(1);
    const face = sing(person, () => {
      if (!person.face || person.gesture !== "sing" || lead && (brunaLeft || brunaSpeaking)) return;
      const time = song.time(), data = song.face;
      if (!data) { envelope[0] = song.level; return { channels: mouthChannels, values: envelope }; }
      if (samples.length !== data.channels.length) samples = new Float32Array(data.channels.length);
      const frameCount = data.bytes.length / data.channels.length;
      return { channels: data.channels, values: sampleFace({ ...data, frameCount, offset: 0 }, data.bytes, time, samples) };
    });
    const grip = new T.Vector3(), target = new T.Vector3(), direction = new T.Vector3();
    const inverse = new T.Quaternion(), body = new T.Quaternion();
    person.perform = (actor, dt) => {
      face(actor, dt);
      const hand = actor.bone("rightHand"), head = actor.bone("head");
      if (!hand || !head) return;
      if (!lead || !brunaLeft) actor.fist(true);
      if (mic.parent !== hand) hand.add(mic);
      mic.visible = !lead || !brunaLeft;
      const knuckle = actor.bone("rightMiddleProximal");
      if (knuckle) mic.position.copy(hand.worldToLocal(knuckle.getWorldPosition(grip))).multiplyScalar(.65);
      target.set(0, -.015, .15).applyQuaternion(actor.root.getWorldQuaternion(body)).add(head.getWorldPosition(direction));
      direction.copy(target).sub(mic.getWorldPosition(grip)).normalize();
      mic.quaternion.setFromUnitVectors(up, direction).premultiply(hand.getWorldQuaternion(inverse).invert());
      const chest = actor.bone("upperChest") ?? actor.bone("chest") ?? actor.bone("spine");
      if (back && chest && back.parent !== chest) {
        back.position.copy(chest.worldToLocal(actor.root.localToWorld(grip.set(0, 1.18, -.18))));
        back.quaternion.copy(chest.getWorldQuaternion(inverse).invert().multiply(actor.root.getWorldQuaternion(body)));
        chest.add(back);
      }
      if (crown && crown.parent !== head) {
        crown.position.copy(head.worldToLocal(target.copy(head.getWorldPosition(direction)).add(grip.set(0, .18, .015).applyQuaternion(body))));
        crown.quaternion.copy(head.getWorldQuaternion(inverse).invert().multiply(actor.root.getWorldQuaternion(body)));
        head.add(crown);
      }
    };
    return { person, dance, lead };
  });
  const bruna = singers[2].person;
  const exteriorY = (x: number, z: number) => {
    const at = room(x, z);
    return world.ground(at.x, at.z) - club.y;
  };
  const leo = put("leo", [3.2, exteriorY(3.2, 15.5), 15.5], Math.PI, true);
  const neblina = put("davi-19", [-5.85, sitLift, 2.75], Math.PI / 2, true);
  // Inside the cushion's x range (-6.30 to -5.60), ahead of the backrest's front face at -6.15.
  const thais = put("carol", [-5.77, sitLift, 3.71], Math.PI / 2, true);
  const biel = put("gilvan-30", [2.79, 0, 7.94], .24);
  for (const person of [neblina, thais]) {
    person.pose = "seat";
    person.table = true;
  }
  biel.perform = performer(biel, () => leo);
  const hipsAt = new T.Vector3();
  const seated = (person: CastPerson) => {
    const face = performer(person);
    return (actor: NonNullable<CastPerson["actor"]>, dt: number) => {
      const hips = actor.bone("hips");
      if (person.pose === "seat" && hips) {
        // The joint sits inside the pelvis, 10 cm above the compressed cushion.
        actor.root.position.y += club.y + .46 + .10 - hips.getWorldPosition(hipsAt).y;
        actor.root.updateWorldMatrix(false, true);
      }
      face(actor, dt);
    };
  };
  leo.perform = seated(leo);
  thais.perform = seated(thais);

  const bottle = new T.Group();
  group.add(bottle);
  bottle.position.set(-5.26, .65, 3.02);
  piece(bottle, new T.LatheGeometry([
    new T.Vector2(.037, 0), new T.Vector2(.038, .021), new T.Vector2(.038, .153),
    new T.Vector2(.018, .182), new T.Vector2(.014, .202), new T.Vector2(.014, .258), new T.Vector2(.017, .26),
  ], 16), 0x49351d, [0, 0, 0], .28);
  const label = piece(bottle, new T.CylinderGeometry(.039, .039, .052, 16, 1, true, .3, Math.PI * 1.62), 0xe7d2a0, [0, .09, 0]);
  const watchNeblina = seated(neblina);
  neblina.perform = (actor, dt) => {
    watchNeblina(actor, dt);
    if (neblina.pose !== "seat" || bottle.parent !== group) return;
    const hand = actor.bone("rightHand");
    if (!hand) return;
    hand.add(bottle);
    bottle.position.set(.014, .05, .02);
    bottle.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion()).invert());
  };
  piece(group, new T.BoxGeometry(.24, .13, .19), 0x26252b, [-5.12, .707, 3.58]);
  piece(group, new T.BoxGeometry(.16, .013, .037), 0x4e8573, [-5.08, .778, 3.58]);
  const notes = new T.Group();
  group.add(notes);
  notes.position.set(-4.85, .65, 3.61);
  for (let i = 0; i < 8; i++) {
    piece(notes, new T.BoxGeometry(.143, .002, .067), i % 2 ? 0xa5b69a : 0x859a84, [0, i * .002, 0]).rotation.y = .045 * i;
  }
  const bill = piece(group, new T.BoxGeometry(.143, .002, .067), 0xb6c4ac, [-4.85, .673, 3.61]);
  const bag = piece(group, new T.BoxGeometry(.36, .22, .24), 0x24212b, [-5.16, .145, 3.93]);
  const keys = new T.Group();
  group.add(keys);
  keys.position.set(-5.17, .657, 3.31);
  piece(keys, new T.TorusGeometry(.022, .003, 6, 15).rotateX(Math.PI / 2), 0xb8b9bc, [0, 0, 0], .8);
  piece(keys, new T.BoxGeometry(.065, .006, .014), 0xc8b475, [.047, 0, .007], .75).rotation.y = .23;
  piece(keys, new T.BoxGeometry(.04, .013, .028), 0x222129, [-.035, 0, .006]).rotation.y = -.4;
  keys.visible = false;
  const sidearm = createWeaponArt("sidearm");
  sidearm.visible = false;
  group.add(sidearm);
  sidearm.position.set(-5.12, .688, 3.45);
  sidearm.rotation.set(0, -.9, Math.PI / 2);

  function walk(ctx: SceneContext, person: CastPerson, marks: Mark[], seconds: number, yaw?: number, done?: () => void) {
    walks.get(person)?.();
    const at = person.root.position, points = [at.clone(), ...marks.map(mark => new T.Vector3(...mark))];
    const lengths = points.slice(1).map((point, i) => point.distanceTo(points[i]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const speed = seconds > 0 ? total / seconds : 1.1;
    let travelled = 0, segment = 0;
    person.gesture = undefined;
    person.pose = "walk";
    person.speed = speed / 1.4;
    const stop = ctx.eachFrame(dt => {
      travelled += speed * dt;
      while (segment < lengths.length && travelled >= lengths[segment]) travelled -= lengths[segment++];
      if (segment === lengths.length) {
        at.copy(points[segment]);
        walkingDone();
        if (yaw !== undefined) person.root.rotation.y = yaw;
        done?.();
        return;
      }
      const from = points[segment], to = points[segment + 1];
      at.lerpVectors(from, to, travelled / lengths[segment]);
      const difference = Math.atan2(to.x - from.x, to.z - from.z) - person.root.rotation.y;
      person.root.rotation.y += Math.atan2(Math.sin(difference), Math.cos(difference)) * Math.min(1, 9 * dt);
    });
    function walkingDone() { stop(); walks.delete(person); person.pose = "idle"; }
    walks.set(person, walkingDone);
  }

  const cameraRight = new T.Vector3(), stageDirection = new T.Vector3();
  const stageMark = spot(stage), stagePosition = new T.Vector3(stageMark.x, stageMark.y, stageMark.z);
  function update(ctx: SceneContext, dt: number) {
    const camera = world.camera, dx = camera.position.x - club.x, dz = camera.position.z - club.z;
    const pan = stageDirection.copy(stagePosition).sub(camera.position).normalize()
      .dot(cameraRight.setFromMatrixColumn(camera.matrixWorld, 0));
    const talking = world.voiceTime() !== undefined;
    song.update(dt, dx * s + dz * c > 7.6, talking, pan * .65, world.soundEnabled());
    const time = song.time(), map = song.map;
    if (ctx.scene.id === "5.01") setPlumaCurtain(T.MathUtils.smoothstep(time, map.lines[3], map.lines[3] + 1.4));
    const chorus = time >= map.chorus && time < map.verse2 || time >= map.chorus2 && time < map.outro;
    const verse = time >= map.lines[0] && time < map.chorus || time >= map.verse2 && time < map.chorus2;
    for (const { person, dance, lead } of singers) {
      if (lead && brunaLeft) continue;
      person.gesture = time >= map.stop ? undefined : chorus || lead && verse ? "sing" : dance;
      person.pose = time >= map.stop ? "idle" : "dance";
    }
    if (neblina.pose === "seat") {
      label.rotation.y = .3 * Math.sin(time * 3);
      label.position.y = .09 + .007 * Math.sin(time * 3);
    }
    const feed = T.MathUtils.smoothstep(time % 1.6, 0, 1.2);
    bill.position.x = T.MathUtils.lerp(-4.85, -5.09, feed);
    bill.position.y = .675 + .111 * Math.sin(feed * Math.PI / 2);
    bill.position.z = T.MathUtils.lerp(3.61, 3.58, feed);
    if (ctx.scene.id === "5.01") document.body.dataset.plumaTime = String(time);
  }

  const setLeoSeated = () => {
    walks.get(leo)?.();
    leo.root.position.set(-4.15, sitLift, 3.3);
    leo.root.rotation.y = -Math.PI / 2;
    leo.pose = "seat";
    leo.table = true;
  };
  const bootSong: Beat = async ctx => {
    await ctx.castReady();
    let ready = false;
    void song.mapReady.then(() => { ready = true; });
    let elapsed = 0;
    const unbind = ctx.eachFrame(dt => { elapsed += dt; });
    await ctx.until(() => ready || elapsed >= .7);
    unbind();
  };

  const walkIn: Beat = async ctx => {
    const map = song.map;
    const marks = [0, 2 * map.bar, ...map.lines, map.build, map.chorus, map.chorus + 2 * map.bar];
    const duration = (i: number) => marks[i + 1] - marks[i];
    const waiting = (i: number) => ctx.until(() => song.time() >= marks[i]);
    const curtainShot = shot([0, 0, 0], stage, 50);
    const followCurtain = () => {
      const { x, y, z } = leo.root.position;
      // Stay on the aisle side and behind Léo even as he angles left out of the curtain.
      Object.assign(curtainShot, spot([x + .67, y + 2.12, z + 1.10]));
    };
    const shots = [
      fromStreet,
      glide(shot([2.6, 1.6, 8.2], [3.2, 1.5, 11.1], 40), shot([2.8, 1.6, 8.9], [3.2, 1.5, 11.1], 40), duration(1)),
      glide(shot([-1, 1.7, 1.6], leadHead, 34), shot([-1, 1.75, .4], leadHead, 26), duration(2)),
      glide(shot([.6, 1.32, -.68], [.6, 1.86, -4.7], 36), shot([-2.6, 1.32, -.68], [-2.6, 1.86, -4.7], 36), duration(3)),
      { ...shot([2.82, 1.6, 6.6], [2.79, 1.7, 7.94], 32), push: .037 },
      curtainShot,
      glide(shot([4.3, 3.5, 6.3], [-2.5, 1.2, 1], 46), shot([3.2, 2.5, 3.2], [-2.5, 1.2, 1], 46), duration(6)),
      { ...shot([-1, 1.2, 2], stage, 52), push: .061 },
    ];
    const actions: Record<number, () => void> = {
      0: () => walk(ctx, leo, [[3.2, exteriorY(3.2, 12.4), 12.4], [3.2, 0, 11]], duration(0)),
      1: () => walk(ctx, leo, [[3.2, 0, 8.4]], duration(1) * .85, Math.PI),
      5: () => walk(ctx, leo, [[3.2, 0, 7.2], [2.2, 0, 4.6]], duration(5)),
      6: () => walk(ctx, leo, [[-1.7, 0, 3.3], [-4.15, 0, 3.3]], duration(6), -Math.PI / 2),
    };
    song.start();
    ctx.ui.hint("N · Skip scene");
    ctx.eachFrame(dt => update(ctx, dt));
    for (let i = 0; i < shots.length; i++) {
      // A skipped wait resolves immediately. The sit-down owns the seek and final marks.
      if (!alive || i && song.time() < marks[i]) return;
      document.body.dataset.plumaShot = String(i + 1);
      document.body.dataset.plumaMidpoint = String((marks[i] + marks[i + 1]) / 2);
      const following = shots[i] === curtainShot;
      if (following) followCurtain();
      ctx.cut(shots[i]);
      actions[i]?.();
      // Update after the walk so both use the same actor position on every frame.
      const stopFollowing = following ? ctx.eachFrame(followCurtain) : undefined;
      await waiting(i + 1);
      stopFollowing?.();
    }
  };

  const sitDown = () => {
    const mark = song.map.chorus + 2 * song.map.bar;
    if (song.time() < mark) song.seek(mark);
    setLeoSeated();
    setPlumaCurtain(1);
    delete document.body.dataset.plumaShot;
    delete document.body.dataset.plumaTime;
    delete document.body.dataset.plumaMidpoint;
  };
  function slide(ctx: SceneContext, mesh: T.Object3D, to: number) {
    mesh.visible = true;
    const from = mesh.position.x;
    let time = 0;
    const stop = ctx.eachFrame(dt => {
      const t = Math.min(1, (time += dt) / .8);
      mesh.position.x = T.MathUtils.lerp(from, to, t * t * (3 - 2 * t));
      if (t === 1) stop();
    });
  }
  const beat = (n: number, ctx: SceneContext) => {
    if (!playbackBound) {
      playbackBound = true;
      ctx.eachFrame(dt => update(ctx, dt));
    }
    switch (n) {
      case 1:
        sitDown();
        break;
      case 2:
        brunaSpeaking = true;
        break;
      case 3:
        brunaSpeaking = false;
        break;
      case 12:
        slide(ctx, keys, -4.65);
        break;
      case 14:
        brunaLeft = true;
        walk(ctx, bruna, [[-1, .82, .65], [-1, 0, 1.5], [-3.6, 0, 2]], 4.2, -.4);
        break;
      case 16:
        slide(ctx, sidearm, -4.73);
        group.attach(bottle);
        bottle.position.set(-5.26, .65, 3.02);
        bottle.quaternion.identity();
        neblina.root.position.set(-5.4, 0, 2.55);
        neblina.pose = "idle";
        break;
      case 18: {
        const follow = shot([.5, 1.6, 4.5], [-5.4, 1.3, 2.55], 50);
        ctx.cut(follow);
        const track = ctx.eachFrame(() => {
          const { x, z } = neblina.root.position;
          Object.assign(follow.look, room(x, z));
        });
        walk(ctx, neblina, [[-4, 0, 2.55], [1.48, 0, 2.1], [3.24, 0, 1.99],
          [3.24, 0, -1.9], [3.5, 0, -3.35], [5.6, 0, -6], [5.6, 0, -7.8]],
          0, undefined, () => { neblina.root.visible = false; track(); });
        break;
      }
      case 19:
        notes.visible = bill.visible = false;
        bag.rotation.y = .14;
        break;
    }
  };
  return {
    bootSong, walkIn, beat,
    waitForExit: (ctx: SceneContext) => ctx.until(() => !walks.has(neblina)),
    stop() {
      alive = false;
      for (const stop of walks.values()) stop();
      song.stop();
      for (const mesh of owned) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (material instanceof T.MeshStandardMaterial) material.map?.dispose();
          material.dispose();
        }
      }
      for (const person of cast) person.dispose();
      group.removeFromParent();
      setStaged(club, false);
      delete document.body.dataset.plumaShot;
      delete document.body.dataset.plumaTime;
      delete document.body.dataset.plumaMidpoint;
    },
  };
}

let gang: ReturnType<typeof makeGang> | undefined;
function enter(world: StoryWorld) { gang ??= makeGang(world); }
function leave(next?: string) {
  if (next === "5.02") return;
  gang?.stop();
  gang = undefined;
}
const lineShots: [Fixed, string][] = [
  [near([-6.13, 1.62, 4.6], [-4.5, 1.3, 2.7], 44, .12, -.32), "Bruna"],
  [near([-4, 1.4, 2], leadHead, 22), "Neblina"],
  [atBooth, "Léo"], [onLeo, "Neblina"], [atBooth, "Léo"], [onThais, "Neblina"],
  [atBooth, "Léo"], [onLeo, "Neblina"], [atBooth, "Léo"], [atBooth, "Léo"], [onLeo, "Neblina"],
  [onKeys, "Léo"], [onLeo, "Neblina"], [atBooth, "Léo"],
  [glide(shot([-3.7, 1.48, 3.01], [-1, 1.55, .6], 42), shot([-3.9, 1.34, 3.2], [-3.6, 1.55, 2], 36)), "Léo"],
  [onLoan, "Léo"], [endOfTable, "Neblina"],
  [shot([.5, 1.6, 4.5], [-5.4, 1.3, 2.55], 50), "Léo"],
  [onThais, "Léo"],
];
const lines: Record<string, LineStage> = Object.fromEntries(lineShots.map(([shot, toward], index) => {
  const n = index + 1;
  return [rowKey(n), {
    shot, toward, beat: ctx => gang?.beat(n, ctx),
    after: n === 18 ? ctx => gang?.waitForExit(ctx) : undefined,
  } satisfies LineStage];
}));

export const gangStage: Record<string, SceneStage> = {
  "5.01": {
    ...seats, enter, leave, shot: fromStreet,
    on: {
      "song:pluma": async (ctx, row) => { await gang?.bootSong(ctx, row); },
      walkin: async (ctx, row) => { await gang?.walkIn(ctx, row); },
    },
  },
  "5.02": {
    ...seats, enter, leave, shot: atBooth,
    cutFromPrevious: previous => previous === "5.01" ? lineShots[0][0] : undefined,
    lines,
    on: {
      keys: async ctx => {
        ctx.cut({ ...onKeys, over: 2 });
        await ctx.wait(2);
      },
    },
  },
};
