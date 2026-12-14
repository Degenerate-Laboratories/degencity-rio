// The cast's performance in a story scene: a speaker's mouth moves with the line's recording, everyone with a face
// blinks, and heads and eyes turn to whoever is speaking. It works on the story people flagged `face`
// (src/client/cast-person.ts), found among `people` as each scene opens and each line starts, and runs inside the cast
// renderer once each rig's clip is posed. The mouth curves are public/sound/story/faces.json and faces.u8: six mouth
// channels a frame, a byte each, for every line that has them. With no curves, or on a skin with no expressions, the
// face stays still and the rest carries on.
import * as T from "three/webgpu";
import { castInScene, people, type CastPerson } from "../client/cast-person";
import { bindFace, sampleFace } from "../dialogue/player";
import type { LineRow, LineStage } from "./types";

type Actor = NonNullable<CastPerson["actor"]>;

// How far past the curves each mouth shape opens: as solved they are a mumble on these faces.
const GAIN: Record<string, number> = { aa: 2.4, ih: 2, ee: 2.5, oh: 3, ou: 1.5 };
// Seconds a blink takes, and the wait before the next: two to six.
const BLINK = .16, untilBlink = () => 2 + Math.random() * 4;
// Gaze, in radians: the most a head turns to one side (CLAMP_YAW) and up or down (CLAMP_PITCH), and how far round
// someone may be before they are behind and not looked at. EASE is how fast the head gets there, per second.
const CLAMP_YAW = Math.PI / 3, CLAMP_PITCH = Math.PI / 5, BEHIND = Math.PI * 5 / 9, EASE = 6;
// How far above the head bone's own forward a face points, in radians, where a model was built with its chin up.
const CHIN: Record<string, number> = { tome: .26 };
// Metres from the head bone up to the eye line, where eyes look.
const EYE_LINE = .1;
// The feelings a face can hold (a person's `mood`), and how fast it gets to them, per second.
const MOODS = ["happy", "angry", "sad", "surprised", "relaxed"], SETTLE = 4;
// Leave part of the actor's own nods and turns in the performance. The eyes can
// keep contact through that small movement, even when a clip gestures broadly.
const HEAD_FREEDOM = .105;

interface Curves { fps: number; channels: string[]; lines: Record<string, [offset: number, frames: number]>; bytes: Uint8Array }
let curves: Curves | undefined, asked = false;
export function prepareFaces() {
  if (asked) return;
  asked = true;
  const get = (file: string) => fetch(new URL(`./sound/story/${file}`, document.baseURI)).then(r => r.ok ? r : Promise.reject());
  void Promise.all([get("faces.json").then(r => r.json()), get("faces.u8").then(r => r.arrayBuffer())]).then(([head, bytes]) => {
    if (head.fps > 0 && Array.isArray(head.channels) && head.lines) curves = { ...head, bytes: new Uint8Array(bytes) };
  }, () => {});
}

// Who the cast look at: the last person on stage to start a line, who that line is said to, and who spoke before.
let speaker: CastPerson | undefined, addressee: CastPerson | undefined, previous: CastPerson | undefined;
// The speaker's mouth for the line now being said.
let mouth: ((actor: Actor, dt: number) => void) | undefined;

const aim = new T.Vector3(), from = new T.Vector3(), dir = new T.Vector3(), faces = new T.Vector3(), want = new T.Vector3(), body = new T.Quaternion(), half = new T.Quaternion(),
  q = new T.Quaternion(), parent = new T.Quaternion(), still = new T.Quaternion(), bind = new T.Matrix4();
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** What undoes the head bone's rotation in the body's frame as the skin was bound, standing straight and facing +z. */
function boundHead(actor: Actor, head: T.Object3D) {
  let found: T.Quaternion | undefined;
  actor.root.traverse(node => {
    const skeleton = (node as T.SkinnedMesh).skeleton, at = skeleton?.bones.indexOf(head as T.Bone) ?? -1;
    if (!found && at >= 0) found = new T.Quaternion().setFromRotationMatrix(bind.copy(skeleton.boneInverses[at]).invert()).invert();
  });
  return found ?? new T.Quaternion();
}

/** One person's frame work, on their rig once its clip is posed: mouth, blink, head and eyes, then the face applied. */
export function performer(person: CastPerson,
  partner: () => CastPerson | T.Vector3 | T.Object3D | undefined = () => person === speaker ? addressee : speaker,
  animateMouth = (actor: Actor, dt: number) => { if (person === speaker) mouth?.(actor, dt); },
  eyeTarget?: () => T.Vector3 | undefined,
) {
  let blink = untilBlink(), yaw: number | undefined, pitch = 0, on: Actor | undefined, unbound = new T.Quaternion();
  // What the clip posed on the neck and head, and what this wrote over it: the mixer leaves a bone alone while its
  // clip holds it still, so each frame starts from the clip's own pose.
  const posed = [new T.Quaternion(), new T.Quaternion()], wrote = [new T.Quaternion(), new T.Quaternion()], felt = MOODS.map(() => 0);
  return (actor: Actor, dt: number) => {
    // Never vrm.update(): it rewrites the bones the clip just posed.
    const face = actor.vrm?.expressionManager, eyes = actor.vrm?.lookAt, neck = actor.bone("neck"), head = actor.bone("head");
    animateMouth(actor, dt);
    // The captured neck and head must settle with the body. Keep the voice through the final line.
    if(person.death){
      eyes?.reset();
      if(face?.getExpression("blink"))face.setValue("blink",person.death.eyesClosed);
      face?.update();
      return;
    }
    if (face) MOODS.forEach((name, i) => {
      felt[i] += ((person.mood?.[name] ?? 0) - felt[i]) * Math.min(1, SETTLE * dt);
      if (face.getExpression(name)) face.setValue(name, felt[i]);
    });
    if (face?.getExpression("blink")) {
      if ((blink -= dt) < -BLINK) blink = untilBlink();
      face.setValue("blink", blink < 0 ? Math.sin(-blink / BLINK * Math.PI) : 0);
    }
    let looking = false;
    if (head) {
      if (on !== actor) { on = actor; unbound = boundHead(actor, head); yaw = undefined; }
      const bones = [neck, head];
      bones.forEach((bone, i) => { if (bone) { if (bone.quaternion.equals(wrote[i])) bone.quaternion.copy(posed[i]); else posed[i].copy(bone.quaternion); } });
      (neck ?? head).updateWorldMatrix(false, true);
      // Where the clip has the face pointing, in the body's own frame, which faces +z.
      actor.root.getWorldQuaternion(body);
      still.copy(body).invert().multiply(head.getWorldQuaternion(q)).multiply(unbound);
      const chin = CHIN[person.id] ?? 0;
      faces.set(0, Math.sin(chin), Math.cos(chin)).applyQuaternion(still);
      let toYaw = Math.atan2(faces.x, faces.z), toPitch = Math.asin(clamp(faces.y, 1));
      // The speaker looks at who the line is for, everyone else at the speaker; with nobody to look at, where the clip looks.
      const who = partner(), point = eyeTarget?.();
      if (point || who && (who instanceof T.Vector3 || who instanceof T.Object3D || who !== person && who.root.visible && people.has(who))) {
        if (point) aim.copy(point);
        else if (who instanceof T.Vector3) aim.copy(who);
        else if (who instanceof T.Object3D) who.getWorldPosition(aim);
        else if (who) {
          const theirs = who.actor?.bone("head");
          if (theirs) theirs.getWorldPosition(aim); else aim.copy(who.position).setY(who.position.y + 1.5);
        }
        dir.copy(aim).sub(head.getWorldPosition(from)).applyQuaternion(q.copy(body).invert());
        const round = Math.atan2(dir.x, dir.z);
        if (Math.abs(round) < BEHIND) {
          const vertical = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
          // A specific prop or mark takes priority over the acting clip.
          const give = point || who instanceof T.Vector3 || who instanceof T.Object3D ? 0 : .28;
          toYaw = clamp(round + clamp((toYaw - round) * give, HEAD_FREEDOM), CLAMP_YAW);
          toPitch = clamp(vertical + clamp((toPitch - vertical) * give, HEAD_FREEDOM), CLAMP_PITCH);
          if (give) aim.y += EYE_LINE;
          looking = true;
        }
      }
      const k = yaw === undefined ? 1 : 1 - Math.exp(-EASE * dt);
      yaw = (yaw ?? 0) + (toYaw - (yaw ?? 0)) * k; pitch += (toPitch - pitch) * k;
      // Half the turn from where the clip faces to there on the neck, and the head carries the rest, about the body's
      // axes; all of it on the head where a rig has no neck.
      want.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      half.setFromUnitVectors(faces, want);
      if (neck) half.slerp(q.identity(), .5);
      half.premultiply(body).multiply(q.copy(body).invert());
      bones.forEach((bone, i) => {
        if (!bone) return;
        bone.getWorldQuaternion(q).premultiply(half);
        bone.quaternion.copy(bone.parent!.getWorldQuaternion(parent).invert().multiply(q));
        bone.updateWorldMatrix(false, true);
        wrote[i].copy(bone.quaternion);
      });
    }
    if (eyes) {
      if (looking) eyes.lookAt(aim); else eyes.reset();
      eyes.update(dt);
    }
    face?.update();
  };
}

/** Give speaking parts without expression shapes a body performance too.
 *  A preloaded speaker may be revealed by the first beat of their own line. */
function onStage(id: string) {
  // Nobody is looked at once their scene has struck them.
  if (speaker && !people.has(speaker)) speaker = mouth = undefined;
  if (addressee && !people.has(addressee)) addressee = undefined;
  if (previous && !people.has(previous)) previous = undefined;
  let prepared: CastPerson | undefined;
  for (const p of people) {
    if (p.kind !== "story" || p.id !== id) continue;
    if (p.root.visible) return p;
    if (p.preload) prepared = p;
  }
  return prepared;
}

/** Readiness includes silent extras and passengers. Hidden cast can prepare for the next cut. */
export function missingCast(scene:T.Object3D, includePrepared: boolean) {
  const missing: CastPerson[] = [];
  for (const person of people) {
    if (person.hideBody || person.kind !== "story" && person.kind !== "story passenger") continue;
    if (castInScene(person,scene)) {
      if (person.face) person.perform ??= performer(person);
      if (!person.actor?.root.visible) missing.push(person);
    } else if (includePrepared && person.preload && !person.actor && castInScene(person,scene,true)) missing.push(person);
  }
  return missing;
}

const aliases: Record<string, string> = { neblina: "davi-19", bruna: "passista-gold", thais: "carol", biel: "gilvan-30", tiziu: "serginho", sorriso: "faisca", fabinho: "local-flanelinha" };
function castId(name: string) {
  const id = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return aliases[id] ?? id;
}

/** Give a singer the normal story face and gaze with a separate, continuous music clock. */
export function sing(person: CastPerson, sample: () => { channels: string[]; values: Float32Array } | undefined) {
  let on: Actor | undefined, channels: string[] | undefined, bound: ReturnType<typeof bindFace> | undefined;
  return performer(person, undefined, (actor, dt) => {
    // Dialogue takes the mouth on Bruna's spoken lines.
    if (person === speaker && mouth) {
      bound?.reset();
      mouth(actor, dt);
      return;
    }
    const frame = sample(), expressions = actor.vrm?.expressionManager;
    if (!frame || !expressions) { bound?.reset(); return; }
    if (on !== actor || channels !== frame.channels) {
      bound?.reset();
      on = actor;
      channels = frame.channels;
      bound = bindFace(channels, { expressions });
    }
    bound?.apply(frame.values);
  });
}

/**
 * A line starts. Its speaker, if they are on stage, talks until the returned function is called: the mouth
 * follows `clock` (seconds into the recording) or scene time where that is undefined, and a speaker standing idle
 * plays a talking clip. A line's mood stays on its speaker's face until another line changes it. A voice on a phone or
 * off screen moves nobody.
 */
export function speak(line: LineRow, staged: LineStage | undefined, clock: () => number | undefined, live?: CastPerson, jaw?: (seconds: number | undefined) => number) {
  prepareFaces();
  const id = castId(line.speaker);
  const person = line.channel ? undefined : live ?? onStage(id);
  if (!person) return () => {};
  person.perform ??= performer(person);
  if (staged?.mood) person.mood = staged.mood;
  if (speaker !== person) previous = speaker;
  speaker = person;
  addressee = staged?.toward ? [...people].find(p => p.kind === "story" && p.root.visible && p.id === castId(staged.toward!)) : previous;

  let own = 0, on: Actor | undefined, bound: ReturnType<typeof bindFace> | undefined, samples: Float32Array | undefined;
  let fallback: Actor | undefined;
  const resetJaw=()=>{
    fallback?.vrm?.expressionManager?.setValue("aa",0);
    fallback=undefined;
  };
  mouth = (actor, dt) => {
    const face = actor.vrm?.expressionManager, at = curves?.lines[line.id];
    if (!face)return;
    if (!curves || !at || at[0] + at[1] * curves.channels.length > curves.bytes.length) {
      if(jaw){
        if(fallback!==actor)resetJaw();
        fallback=actor;
        face.setValue("aa",jaw(clock()));
      }
      own+=dt;
      return;
    }
    if(fallback)resetJaw();
    if (on !== actor) {
      on = actor;
      samples = new Float32Array(curves.channels.length);
      bound = bindFace(curves.channels, { expressions: { getValue: name => face.getValue(name), setValue: (name, value) => face.setValue(name, Math.min(1, value * (GAIN[name] ?? 1))) } });
    }
    bound!.apply(sampleFace({ fps: curves.fps, channels: curves.channels, offset: at[0], frameCount: at[1] }, curves.bytes, clock() ?? own, samples!));
    own += dt;
  };
  // Save broad gestures for angry lines. Pair neighbouring line numbers so
  // alternating speakers both vary their delivery, including after a restart.
  const talk = (person.mood?.angry ?? 0) >= .5 ? "argue" : Number(line.id.slice(-2)) & 2 ? "talk2" : "talk";
  const gesture = person.pose === "walk" ? undefined : staged?.gesture ?? (person.pose === "idle" && !person.gesture ? talk : undefined), before = person.gesture;
  if (gesture) person.gesture = gesture;
  const said = mouth;
  return () => {
    resetJaw();
    bound?.reset();
    if (mouth === said) mouth = undefined;
    // Only the gesture this line set is taken back: one a beat gave meanwhile stays.
    if (gesture && person.gesture === gesture) person.gesture = before;
  };
}

/** Campaign close-ups use the envelope of their own recorded line and the story cast’s gaze. */
export function campaignPerformance(cast:CastPerson[],talker:CastPerson,listener:CastPerson,level:()=>number){
  speaker=talker;addressee=listener;
  for(const p of cast){
    p.perform??=performer(p);
    p.actor?.vrm?.expressionManager?.setValue("aa",0);
  }
  mouth=actor=>actor.vrm?.expressionManager?.setValue("aa",level());
}
