// Bake Mixamo boxing clips into first-person fist motion for the city's bare hands (src/client/fp-fists.ts).
// Usage: node tools/combat/bake-fp-fists.mjs <mixamo library folder holding catalog.json>
// Output: src/client/assets/fp-fists.riomo, gzip of a u32 length, a JSON header (clip ids, sha256, timing) and Float32
// frames at 30 fps of playback. Per frame and side (left, right): the wrist, the forearm's direction (elbow to wrist) and
// the hand's frame as a quaternion (along the knuckles, across index to pinky), all in the view rig's life-size camera
// space (x right, y up, -z ahead); last, the chest's turn against the guard's.
import {readFileSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {join} from "node:path";
globalThis.self = globalThis; globalThis.window = globalThis;
const T = await import("three");
const {FBXLoader} = await import("three/examples/jsm/loaders/FBXLoader.js");

// Game name, Mixamo id, striking side (0 left, 1 right), source segment from → to, contact and playback rate (seconds of
// source). The guard loops whole. Each contact is the frame of the striking arm's peak extension, measured on the FBX.
const pick = [
  ["guard", "Bouncing_Fight_Idle"],
  ["jab", "Lead_Jab", 0, .2, .62, .37, 1],
  ["cross", "Punching", 1, .1, .72, .37, 1.2],
  ["hookL", "Punching_4", 0, .33, .97, .6, 1.15],
  ["hookR", "Punching_2", 1, .13, .92, .43, 1.3],
  ["upper", "Boxing_7", 1, .33, 1.02, .7, 1.4],
];
// Framing. Mixamo holds a guard under the chin, out of a 52° view: each wrist is drawn at `k` of its offset from the eye,
// from a point `lift` ahead of it, so the guard sits low in frame and a straight lands near the middle. The rig's forearm
// (0.21 m) runs back from the wrist mostly (`follow`) toward a shoulder low beside the view rather than along the boxer's
// own, so it reaches into the frame from its lower corner as a first-person arm does and the wrist is seen end on; the fist
// turns half that way with it. Its upper arm (0.14 m) runs from the elbow out and back toward `anchors`, past the frame's
// side, so neither a shoulder nor the sleeve's cut end shows.
const fps = 30, k = .36, lift = [[-.065, -.04, -.29], [.085, -.06, -.32]], bones = [.14, .208];
const shoulders = [[-.22, -.45, .05], [.22, -.45, .05]], follow = .85, anchors = [[-.5, -.3, .15], [.5, -.3, .15]];
const aim = -5 * Math.PI / 180;
const library = process.argv[2];
if (!library) throw Error("Pass the Mixamo library folder (with catalog.json).");
const catalog = JSON.parse(readFileSync(join(library, "catalog.json"), "utf8"));
const header = {library: catalog.source, revision: catalog.revision, terms: catalog.terms, fps, k, lift, shoulders, follow, anchors, clips: []}, chunks = [], stride = 21;
const Y = new T.Vector3(0, 1, 0), v = new T.Vector3(), q = new T.Quaternion(), m = new T.Matrix4();
let guardChest = 0, guardRows;
for (const [name, id, side, from, to, hit, rate] of pick) {
  const entry = catalog.clips.find(c => c.id === id);
  if (!entry) throw Error("Not in catalog: " + id);
  const raw = readFileSync(join(library, entry.file));
  if (createHash("sha256").update(raw).digest("hex") !== entry.sha256) throw Error("Hash differs: " + id);
  const asset = new FBXLoader().parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), "");
  const clip = asset.animations[0], g = n => asset.getObjectByName("mixamorig" + n);
  asset.updateMatrixWorld(true);
  const s = .98 / g("Hips").getWorldPosition(v).y, bind = n => g(n).getWorldQuaternion(new T.Quaternion()).invert();
  const headBind = bind("Head"), chestBind = bind("Spine2");
  const mixer = new T.AnimationMixer(asset); mixer.clipAction(clip).play();
  const turn = (node, rest) => { const f = new T.Vector3(0, 0, 1).applyQuaternion(node.getWorldQuaternion(q).multiply(rest)); return Math.atan2(f.x, f.z); };
  const pose = t => { mixer.setTime(Math.min(t, clip.duration)); asset.updateMatrixWorld(true); };
  // The view's frame keeps the clip's opening head turn: a camera does not swing with a boxer's head through a hook.
  pose(name === "guard" ? 0 : from);
  const yaw = turn(g("Head"), headBind), toCam = new T.Quaternion().setFromAxisAngle(Y, Math.PI - yaw);
  const span = name === "guard" ? clip.duration : (to - from) / rate, frames = Math.round(span * fps) + 1;
  const data = new Float32Array(frames * stride), contact = name === "guard" ? 0 : (hit - from) / rate;
  const sample = f => {
    pose(name === "guard" ? f / fps : from + f / fps * rate);
    const P = n => g(n).getWorldPosition(new T.Vector3()).multiplyScalar(s);
    const eye = P("Head").add(new T.Vector3(0, .07, .09).applyAxisAngle(Y, yaw)), cam = p => p.sub(eye).applyQuaternion(toCam);
    const out = ["Left", "Right"].map(n => {
      const E = cam(P(n + "ForeArm")), W = cam(P(n + "Hand")), a = cam(P(n + "HandIndex1")), b = cam(P(n + "HandPinky1"));
      const along = a.clone().add(b).multiplyScalar(.5).sub(W).normalize(), across = a.sub(b).projectOnPlane(along).normalize();
      const hand = new T.Quaternion().setFromRotationMatrix(m.makeBasis(along, across, along.clone().cross(across)));
      return {W, fore: W.clone().sub(E).normalize(), hand};
    });
    return {out, chest: turn(g("Spine2"), chestBind) - yaw};
  };
  const rows = Array.from({length: frames}, (_, f) => sample(f));
  if (name === "guard") guardChest = rows.reduce((a, r) => a + r.chest, 0) / frames;
  for (const r of rows) for (const [i, o] of r.out.entries()) o.W = new T.Vector3(...lift[i]).addScaledVector(o.W, k);
  // The other hand stays mostly in its guard: Mixamo tucks it to the chin, which in first person covers the view.
  if (name === "guard") guardRows = rows;
  else rows.forEach((r, f) => {
    const o = r.out[1 - side], home = guardRows[f % guardRows.length].out[1 - side];
    o.W.lerp(home.W, .65); o.fore.lerp(home.fore, .65).normalize(); o.hand.slerp(home.hand, .65);
  });
  // Aim: the striking arm turns about the eye, fully at contact and not at all at either end, until the fist (the rig's
  // knuckles, 0.105 m past its wrist, and the curled fingers a little more) is 5° under the crosshair.
  if (name !== "guard") {
    const at = rows[Math.round(contact * fps)].out[side], fist = at.W.clone().addScaledVector(new T.Vector3(1, 0, 0).applyQuaternion(at.hand), .11);
    const turnTo = new T.Quaternion().setFromUnitVectors(fist.normalize(), new T.Vector3(0, Math.sin(aim), -Math.cos(aim)));
    rows.forEach((r, f) => {
      const t = f / fps, w = t < contact ? T.MathUtils.smoothstep(t, 0, contact) : 1 - T.MathUtils.smoothstep(t, contact, span), o = r.out[side];
      const by = new T.Quaternion().slerp(turnTo, w);
      for (const x of [o.W, o.fore]) x.applyQuaternion(by);
      o.hand.premultiply(by);
    });
  }
  for (const r of rows) for (const [i, o] of r.out.entries()) {
    const was = o.fore.clone();
    o.fore.lerp(o.W.clone().sub(new T.Vector3(...shoulders[i])).normalize(), follow).normalize();
    o.hand.premultiply(new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(was, o.fore), .5));
  }
  let seen = 0;
  const inView = p => p.z < 0 && Math.abs(p.y) < -p.z * .55 && Math.abs(p.x) < -p.z * .95;
  rows.forEach((r, f) => {
    let o = f * stride;
    for (const [i, {W, fore, hand}] of r.out.entries()) {
      for (const x of [W, fore, hand]) { x.toArray(data, o); o += x.isQuaternion ? 4 : 3; }
      // The upper arm, sleeve and its cut end must stay out of the view (half 26° high, 41° wide at 16:9): its middle
      // and the shoulder end; the elbow itself may show in a corner.
      const E = W.clone().addScaledVector(fore, -bones[1]), S = E.clone().addScaledVector(new T.Vector3(...anchors[i]).sub(E).normalize(), bones[0]);
      if (inView(S) || inView(E.clone().lerp(S, .5))) seen++;
    }
    data[o] = r.chest - guardChest;
  });
  header.clips.push({name, source: id, sha256: entry.sha256, frames, contact: +contact.toFixed(4), side});
  const c = rows[Math.round(contact * fps)].out[side ?? 0].W;
  console.log(name.padEnd(6), id.padEnd(20), `${clip.duration.toFixed(2)} s source, ${span.toFixed(2)} s played, contact ${contact.toFixed(2)} s`,
    `wrist there ${c.toArray().map(n => n.toFixed(2))}` + (seen ? `, the upper arm in view in ${seen} frames` : ""));
  chunks.push(Buffer.from(data.buffer));
}
const json = Buffer.from(JSON.stringify(header));
const out = gzipSync(Buffer.concat([Buffer.from(new Uint32Array([json.length]).buffer), json, Buffer.alloc((4 - json.length % 4) % 4), ...chunks]), {level: 9});
writeFileSync(new URL("../../src/client/assets/fp-fists.riomo", import.meta.url), out);
console.log(`${header.clips.length} clips, ${out.length} bytes → src/client/assets/fp-fists.riomo`);
