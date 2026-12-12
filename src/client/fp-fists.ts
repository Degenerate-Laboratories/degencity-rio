import * as T from "three/webgpu";
import url from "./assets/fp-fists.riomo?url";
import { unpack } from "./unpack";

/**
 * First-person boxing for the city's bare hands: a Mixamo guard and strikes baked by `make bake-fp-fists` (wrist, forearm
 * direction and hand frame per side), laid onto the shared view rig after ViewModel.update: each forearm runs back from
 * its wrist along the baked line (into the frame from its lower corner), the upper arm from the elbow toward an anchor out
 * past the frame's side, and the hand sits on the forearm's end. City only: the combat gym never loads it.
 */
type Clip = { name: string; frames: number; contact: number; side: number; data: Float32Array };
const stride = 21, fade = .08, deg = Math.PI / 180;
// Clicks run jab → cross → hook → uppercut, the hook from the other hand each time round; 0.8 s at guard starts over.
const chain = ["jab", "cross", "hookL", "upper", "jab", "cross", "hookR", "upper"];
// The bake is in the space the view's hip pose hangs in (viewmodel.ts), so the rig's own sway still moves the fists.
const toPose = new T.Matrix4().compose(new T.Vector3(.062, -.094, -.335), new T.Quaternion().setFromEuler(new T.Euler(1.2 * deg, 2.2 * deg, -2 * deg, "YXZ")), new T.Vector3(1, 1, 1)).invert();
const poseTurn = new T.Quaternion().setFromRotationMatrix(toPose);
// Thumb joints 20-22 in a fist, local rotations (x, y, z, w) per hand.
const thumbs = {
  R: [[-.4438, -.7496, .3447, .3498], [-.3941, -.0879, -.5493, .7316], [-.3082, -.0948, -.0204, .9464]],
  L: [[-.4863, .6208, -.1021, .6064], [-.0249, -.0305, .6352, .7713], [.0044, -.0086, .2892, .9572]],
} as Record<"L" | "R", [number, number, number, number][]>;
const Y = new T.Vector3(0, 1, 0), m = new T.Matrix4(), m2 = new T.Matrix4(), v = new T.Vector3(), v2 = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion(), sc = new T.Vector3();

export async function createFpFists(root: T.Object3D) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw Error("The fist clips could not load.");
  const buf = await unpack(r);
  const n = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let at = 4 + n + (4 - n % 4) % 4;
  const clips = new Map<string, Clip>(head.clips.map((c: Clip) => { const data = new Float32Array(buf, at, c.frames * stride); at += data.byteLength; return [c.name, { ...c, data }]; }));
  const span = (c: Clip) => (c.frames - 1) / head.fps, guard = clips.get("guard")!;

  const rig = root.children[0], poseInv = new T.Matrix4(), find = (name: string) => root.getObjectByName(name)!;
  let skin!: T.SkinnedMesh; root.traverse(o => { if ((o as T.SkinnedMesh).skeleton?.bones.some(b => b.name === "Hand_R")) skin = o as T.SkinnedMesh; });
  const bind = (o: T.Object3D) => skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(o as T.Bone)];
  root.updateMatrixWorld(true);
  const inPose = (node: T.Object3D, out: T.Matrix4) => out.multiplyMatrices(poseInv, node.matrixWorld);
  const place = (node: T.Object3D) => (inPose(node, m).decompose(v, q, sc), [v, q, sc] as const);
  poseInv.copy(rig.matrixWorld).invert();
  const arms = ["L", "R"].map(x => {
    const upper = find("UpArm_" + x), fore = find("Forearm_" + x), end = find(`BoneTwist_01${x}_end`), ctrl = find("IK_Hand_Cntrl_" + x), hand = find("Hand_" + x), tw = find("BoneTwist_01" + x);
    const spot = (o: T.Object3D) => new T.Vector3().setFromMatrixPosition(inPose(o, m));
    const [a, b, c, w, i, k] = [upper, fore, end, hand, find(`Bone_${x}005`), find(`Bone_${x}017`)].map(spot);
    // The hand's knuckle frame on the rig, as the bake measures it on the Mixamo hand, and the bone's turn from it.
    const along = i.clone().add(k).multiplyScalar(.5).sub(w).normalize(), across = i.clone().sub(k).projectOnPlane(along).normalize();
    const frame = new T.Quaternion().setFromRotationMatrix(m2.makeBasis(along, across, along.clone().cross(across)));
    const offset = frame.invert().multiply(place(hand)[1].clone());
    // How the forearm sits about its own length against the hand at rest, so it can turn with the fist.
    const twist = place(hand)[1].clone().invert().multiply(place(fore)[1]);
    // ViewModel.bare() curls the right hand's fingers; the left keeps its support grip unless curled here, as the right's
    // mirror image (80° at each knuckle). Both thumbs wrap across the index and middle fingers, from its root: joints 20-22
    // as solved on the rig against the curled fingers (tip on the middle finger's second joint, 1 cm proud of it).
    const thumb = thumbs[x as "L" | "R"], fist = (n: number) => n >= 20 ? new T.Quaternion(...thumb[n - 20]) : new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 80 * deg);
    const fingers = (x === "R" ? [20, 21, 22] : [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19, 20, 21, 22]).map(n => { const bone = find("Bone_" + x + "0" + String(n).padStart(2, "0")); return { bone, fist: fist(n), grip: bone.quaternion.clone() }; });
    const rest = [upper, fore, ctrl, tw].map(o => [o.position.clone(), o.quaternion.clone(), o.scale.clone()] as const);
    // The wrist where the skin was bound, and the bound frames of the bones either side of it.
    const binds = [fore, hand, tw].map(bind), wrist = new T.Vector3().setFromMatrixPosition(binds[1].clone().invert()), twBound = binds[2].clone().invert();
    return { upper, fore, end, ctrl, hand, tw, offset, twist, fingers, rest, binds, wrist, twBound, lengths: [a.distanceTo(b), b.distanceTo(c)] };
  });

  /** Turns a bone so its length (+y) points at a pose-space target. */
  function point(joint: T.Object3D, toward: T.Vector3) {
    inPose(joint, m).decompose(v, q, sc);
    const want = toward.clone().sub(v).normalize(), turn = q.clone();
    q2.setFromUnitVectors(v2.copy(Y).applyQuaternion(turn), want).multiply(turn);
    joint.quaternion.copy(place(joint.parent!)[1].invert().multiply(q2));
    joint.updateMatrixWorld(true);
  }

  const out = new Float32Array(stride), entry = new Float32Array(stride), sample = new Float32Array(stride);
  function read(c: Clip, t: number, into: Float32Array) {
    const f = Math.min(c.frames - 1, Math.max(0, t * head.fps)), i = Math.min(c.frames - 2, Math.floor(f)), u = f - i;
    for (let j = 0; j < stride; j++) into[j] = c.data[i * stride + j] * (1 - u) + c.data[(i + 1) * stride + j] * u;
  }
  function blend(a: Float32Array, b: Float32Array, u: number, into: Float32Array) {
    for (const o of [6, 16]) { const d = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3]; if (d < 0) for (let j = 0; j < 4; j++) b[o + j] = -b[o + j]; }
    for (let j = 0; j < stride; j++) into[j] = a[j] + (b[j] - a[j]) * u;
  }

  let prop: T.Object3D | undefined;
  let on = false, guardT = 0, strike: { clip: Clip; t: number } | undefined, step = 0, idle = 9;
  const anchors = head.anchors.map((a: number[]) => new T.Vector3(...a).applyMatrix4(toPose));
  const S = new T.Vector3(), E = new T.Vector3(), W = new T.Vector3(), fore = new T.Vector3(), want = new T.Quaternion(), H = new T.Matrix4();
  const X = new T.Vector3(1, 0, 0), have = new T.Vector3(), need = new T.Vector3(), axis = new T.Vector3();
  /** Rolls a bone about its length until the x axis of `rel` under it (the bone's own, by default) lies toward `toward`. */
  function roll(joint: T.Object3D, toward: T.Vector3, rel?: T.Quaternion) {
    const now = place(joint)[1];
    axis.copy(Y).applyQuaternion(now); have.copy(X).applyQuaternion(rel ? now.multiply(rel) : now).projectOnPlane(axis); need.copy(toward).projectOnPlane(axis);
    // Near the bone's own line neither says which way round: leave it.
    if (have.length() < .2 || need.length() < .2) return;
    joint.quaternion.multiply(q.setFromAxisAngle(Y, have.angleTo(need) * Math.sign(axis.dot(v2.copy(have).cross(need)))));
    joint.updateMatrixWorld(true);
  }
  function apply(p: Float32Array) {
    poseInv.copy(rig.matrixWorld).invert();
    arms.forEach((arm, i) => {
      const o = i * 10, [a, b] = arm.lengths;
      W.fromArray(p, o).applyMatrix4(toPose); fore.fromArray(p, o + 3).applyQuaternion(poseTurn);
      want.fromArray(p, o + 6).normalize().premultiply(poseTurn);
      if(i===1){
        gauze.position.copy(W);gauze.quaternion.copy(want);
        if(prop){prop.position.copy(W);prop.quaternion.copy(want);}
      }
      want.multiply(arm.offset);
      E.copy(W).addScaledVector(fore, -b); S.copy(anchors[i]).sub(E).setLength(a).add(E);
      arm.upper.position.copy(S).applyMatrix4(inPose(arm.upper.parent!, m).invert());
      arm.upper.quaternion.copy(arm.rest[0][1]); arm.fore.quaternion.copy(arm.rest[1][1]); arm.tw.position.copy(arm.rest[3][0]); arm.tw.quaternion.copy(arm.rest[3][1]);
      arm.upper.updateMatrixWorld(true);
      // Both bones of the arm take the fist's roll about their length (as the forearm bound under the fist sits), the upper
      // arm as its forearm would at rest under it, so neither the elbow nor the wrist wrings.
      const toward = new T.Vector3(1, 0, 0).applyQuaternion(q.copy(want).multiply(arm.twist));
      point(arm.upper, E); roll(arm.upper, toward, arm.rest[1][1]);
      point(arm.fore, W); roll(arm.fore, toward);
      const tip = new T.Vector3().setFromMatrixPosition(inPose(arm.end, m));
      H.compose(tip, want, place(arm.hand)[2].clone()).multiply(m2.copy(arm.hand.matrix).invert());
      m.copy(inPose(arm.ctrl.parent!, m2)).invert().multiply(H).decompose(arm.ctrl.position, arm.ctrl.quaternion, arm.ctrl.scale);
      arm.ctrl.updateMatrixWorld(true);
      // The wrist's skin hangs between the forearm's last twist bone and the hand's. Léo's right hand is bound bent 90° off
      // its forearm for the pistol, so a fist straightens it a long way from there: the twist bone takes half the turn from
      // the forearm to the hand, about the wrist, so the skin there bends in two steps instead of pinching in one.
      m.multiplyMatrices(arm.fore.matrixWorld, arm.binds[0]).decompose(v, q, sc);
      m2.multiplyMatrices(arm.hand.matrixWorld, arm.binds[1]).decompose(v, q2, sc);
      v.copy(arm.wrist).applyMatrix4(m2); m.compose(v2.set(0, 0, 0), q.slerp(q2, .5), sc);
      m.setPosition(v.sub(v2.copy(arm.wrist).applyMatrix4(m))).multiply(arm.twBound).premultiply(m2.copy(arm.tw.parent!.matrixWorld).invert());
      m.decompose(arm.tw.position, arm.tw.quaternion, arm.tw.scale); arm.tw.updateMatrixWorld(true);
    });
  }

  const gauze=new T.Group(),cloth=new T.MeshStandardMaterial({color:0xe9e0c9,roughness:1});
  const weave=new T.TorusGeometry(.043,.008,7,20).rotateY(Math.PI/2);
  const stained=weave.clone(),positions=stained.attributes.position,colors=[];
  const offWhite=new T.Color(0xe9e0c9),red=new T.Color(0xa45146);
  for(let i=0;i<positions.count;i++){
    const top=T.MathUtils.smoothstep(positions.getZ(i),.029,.049);
    const side=1-T.MathUtils.smoothstep(Math.abs(positions.getY(i)-.015),.008,.032);
    const color=offWhite.clone().lerp(red,top*side*.66);
    colors.push(color.r,color.g,color.b);
  }
  stained.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const stainedCloth=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  for(const x of [.023,.033,.043,.053,.063]){
    const wrap=new T.Mesh(x===.043?stained:weave,x===.043?stainedCloth:cloth);
    wrap.position.set(x,-.007,-.009);wrap.scale.set(1,.84,.83);gauze.add(wrap);
  }
  gauze.visible=false;rig.add(gauze);
  return {
    bandage(on:boolean){gauze.visible=on;},
    /** A pose held in place of the guard and the strikes, in the bake's layout (per side: wrist, forearm direction, hand
     *  frame). The phone uses it (fp-phone.ts). */
    pose: undefined as Float32Array | undefined,
    /** A prop that rides the right hand's frame: x along the fingers, y toward the index finger, z out of the back of the hand. */
    carry(object?: T.Object3D) { prop?.removeFromParent(); prop = object; if (object) rig.add(object); },
    /** For screenshots: hold one clip at one moment, e.g. `{ clip: "jab", t: 0.17 }`. */
    hold: undefined as { clip: string; t: number } | undefined,
    /** The next strike in the chain: when it lands, and how soon the next may follow. */
    strike() {
      if (idle > .8) step = 0;
      const clip = clips.get(chain[step++ % chain.length])!;
      entry.set(out); strike = { clip, t: 0 }; idle = 0;
      return { name: clip.name, side: clip.side, contact: clip.contact, interval: clip.contact + (span(clip) - clip.contact) * .6 };
    },
    cancel() { strike = undefined; },
    /** The chest's turn from the guard, radians, for the view to sway with. */
    get sway() { return on ? out[20] : 0; },
    /** After ViewModel.update. `bare`: fists up; otherwise the rig is handed back as the weapon pose left it. */
    update(dt: number, bare: boolean) {
      if (bare !== on) {
        on = bare;
        for (const arm of arms) {
          // Back to the grip the rig was authored with (taken before ViewModel.bare() folds the right thumb), as equip() expects.
          for (const f of arm.fingers) f.bone.quaternion.copy(on ? f.fist : f.grip);
          if (!on) [arm.upper, arm.fore, arm.ctrl, arm.tw].forEach((o, k) => { o.position.copy(arm.rest[k][0]); o.quaternion.copy(arm.rest[k][1]); o.scale.copy(arm.rest[k][2]); });
        }
        strike = undefined;
      }
      if (!on) return;
      // ViewModel.bare() on a later select folds the right thumb its own way: the fist is laid on every frame.
      for (const arm of arms) for (const f of arm.fingers) f.bone.quaternion.copy(f.fist);
      guardT = (guardT + dt) % span(guard);
      if (!strike) idle += dt;
      read(guard, guardT, out);
      const held = this.hold && clips.get(this.hold.clip);
      if (held) read(held, this.hold!.t, out);
      else if (strike) {
        const c = strike.clip, t = (strike.t += dt), end = span(c);
        if (t >= end) strike = undefined;
        else {
          read(c, t, sample);
          if (t < fade) blend(entry, sample, t / fade, sample);
          else if (t > end - fade) blend(sample, out, (t - end + fade) / fade, sample);
          out.set(sample);
        }
      }
      if (this.pose) out.set(this.pose);
      apply(out);
    },
  };
}
