// Bake chosen Mixamo clips into VRM-normalized humanoid motion for the street crowd.
// Usage: node tools/crowd/bake-crowd-clips.mjs <mixamo library folder holding catalog.json>
// Output: src/client/assets/crowd/clips.riomo (gzip of a JSON header + Int16 quaternion and hips data).
import {readFileSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {join} from "node:path";
import {freestyleFrames, waterDiveFrames, waterMotion} from "./freestyle.mjs";
globalThis.self = globalThis; globalThis.window = globalThis;
const T = await import("three");
const {FBXLoader} = await import("three/examples/jsm/loaders/FBXLoader.js");

// Game name → Mixamo clip id, or [id, from, to, rate]: a segment of the source in seconds, played at `rate`.
// Ambient idles, then fright reactions, then dances.
const pick = {
  phone: "Talking_On_A_Cell_Phone", texting: "Texting_While_Standing", look: "Look_Around",
  talk: "Talking", talk2: "Talking_2", argue: "Standing_Arguing", happy: "Happy_Idle",
  rinse: "Wiping_Sweat",
  drink: "Drinking", wait: "Standing_Idle_Looking_Ver._1", old: "Old_Man_Idle", clap: "Clapping",
  terrified: "Terrified", scared: "Scared", handsUp: "Hostage_Situation_Idle_-_Hostage", kneel: "Kneeling_Idle",
  samba: "Samba_Dancing", samba2: "Samba_Dancing_2", samba3: "Samba_Dancing_4", samba4: "Samba_Dancing_5", sing: "Singing",
  hit2: "Hit_To_Body", hit3: "Head_Hit",
  injuredRun: "Injured_Run", injuredWalk: "Injured_Walk", injuredIdle: "Injured_Hurting_Idle",
  rifleAim: "Rifle_Aiming_Idle", rifleFire: "Firing_Rifle", rifleRun: "Rifle_Run", rifleWalk: "Rifle_Walk",
  rifleKneel: "Rifle_Kneel_Idle", cover: "Cover_Idle",
  // Under fire: dive (from standing or at a run), lie flat or crawl away, get up into a sprint; duck at a distant shot.
  // Standing_Dive_Forward is a somersault back up to a crouch: Run_To_Dive lands flat and serves both.
  dive: "Run_To_Dive", prone: "Prone_Idle", crawl: "Low_Crawl", crawl2: "Crawling",
  rise: "Prone_To_Crouch_Transition", ducking: "Ducking", sprint: "Sprint", crouch: "Crouch_Idle_02_Looking_Around",
  // The beach: sunbathers lying and sitting on the sand, swimmers off the shore.
  lie: "Female_Laying_Pose", lie2: "Female_Laying_Pose_2", lie3: "Female_Laying_Pose_3", lie4: "Female_Laying_Pose_4",
  sit: "Female_Sitting_Pose", sit2: "Female_Sitting_Pose_4", tread: "Treading_Water",
  // A walker who fights back. Guards; swings cut to a short wind-up, contact in seconds into the segment (street.ts
  // swingKinds): jab .27, cross .37, hookL .4, hookR .45, upper .37, upperL .35, jabCross .3 and .57.
  fight: "Bouncing_Fight_Idle", fight2: "Fighting_Idle",
  jab: ["Lead_Jab", .1, .9], cross: ["Punching", 0, .87], hookL: ["Punching_4", .2, 1.2], hookR: ["Punching_2", 0, 1],
  upper: ["Boxing_7", .33, 1.15], upperL: ["Boxing_9", .35, 1.3], jabCross: ["Jab_Cross", .1, 1.4],
  // Taking a punch, by where it lands and from which hand (city-injury.ts reactions), and covering up.
  headL: "Head_Hit_7", headR: "Head_Hit_3", headS: "Head_Hit_8", headBig: "Head_Hit_6",
  gut: "Stomach_Hit", gutBig: "Big_Stomach_Hit", body: "Hit_Reaction_6", kidney: "Kidney_Hit",
  blockHigh: ["Center_Block_2", .15, 1.1], blockBody: ["Block", 1.5, 2.35],
  // Put down: knocked out onto its back, a body shot to one knee and up, and up off its back (the lying start cut, sped up).
  ko: "Stunned", liver: "Livershot_Knockdown", getUp: ["Stand_Up_2", 1.4, 6.4, 1.3],
  // Cinematic deaths. Keep the settling motion and stop before the FBX loop seam.
  tomeFall: ["Death", 0, 2.65], neblinaFall: ["Falling_Back_Death", 0, 2.40],
  sideFall: ["Standing_Death_Left_01", 0, 2],
  sidearmIdle: "Pistol_Idle_2",
};
const castFalls = {tomeFall:["tome"], neblinaFall:["davi-19"], sideFall:["serginho","leo","local-flanelinha"]};
const castOnly = {...castFalls, sidearmIdle:["leo","tome"]};
// Metres above the source hip track, fitted to the floor contacts sampled on each shipped skin.
// A smooth curve keeps the hips from bobbing as the supporting limb changes.
const floorFit = {
  tomeFall: [[0,0],[.4,.012],[.65,.035],[1.05,.126],[1.16,.13],[1.3,.075],[2.65,.066]],
  neblinaFall: [[0,0],[.6,0],[1.10,.058],[1.35,.033],[1.75,.004],[2.4,.012]],
  sideFall: [[0,0],[.75,.01],[1,.056],[1.15,.09],[1.3,.07],[1.65,.047],[2,.054]],
};
function lift(keys,t){
  const i=keys.findIndex(([end])=>t<=end);
  if(i<=0)return keys[i===0?0:keys.length-1][1];
  const [a,x]=keys[i-1],[b,y]=keys[i];
  return T.MathUtils.lerp(x,y,(t-a)/(b-a));
}
// mixamorig joint → VRM humanoid bone (three-vrm's mixamo map, fingers left out: the crowd LODs carry few).
const bones = {
  Hips: "hips", Spine: "spine", Spine1: "chest", Spine2: "upperChest", Neck: "neck", Head: "head",
  LeftShoulder: "leftShoulder", LeftArm: "leftUpperArm", LeftForeArm: "leftLowerArm", LeftHand: "leftHand",
  RightShoulder: "rightShoulder", RightArm: "rightUpperArm", RightForeArm: "rightLowerArm", RightHand: "rightHand",
  LeftUpLeg: "leftUpperLeg", LeftLeg: "leftLowerLeg", LeftFoot: "leftFoot", LeftToeBase: "leftToes",
  RightUpLeg: "rightUpperLeg", RightLeg: "rightLowerLeg", RightFoot: "rightFoot", RightToeBase: "rightToes",
};
const fps = 20, library = process.argv[2];
if (!library) throw Error("Pass the Mixamo library folder (with catalog.json).");
const catalog = JSON.parse(readFileSync(join(library, "catalog.json"), "utf8"));
const header = {library: catalog.source, revision: catalog.revision, terms: catalog.terms, fps, bones: Object.values(bones), clips: []}, chunks = [];
const treadUpright = new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-.30);
const up = new T.Vector3(0,1,0), scull = new T.Quaternion();
const qa = new T.Quaternion(), rest = new T.Quaternion(), parent = new T.Quaternion(), world = new T.Quaternion(), at = new T.Vector3();
for (const [name, use] of Object.entries(pick)) {
  const [id, from = 0, to, rate = 1] = [use].flat();
  const entry = catalog.clips.find(c => c.id === id);
  if (!entry) throw Error("Not in catalog: " + id);
  const raw = readFileSync(join(library, entry.file));
  if (createHash("sha256").update(raw).digest("hex") !== entry.sha256) throw Error("Hash differs: " + id);
  const asset = new FBXLoader().parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), "");
  const clip = asset.animations[0];
  const hipsNode = asset.getObjectByName("mixamorigHips");
  asset.updateMatrixWorld(true);
  const hipsHeight = hipsNode.getWorldPosition(new T.Vector3()).y;
  const span = ((to ?? clip.duration) - from) / rate, frames = Math.max(2, Math.round(span * fps) + 1);
  const actors = castOnly[name], rootTravel = Object.hasOwn(castFalls,name);
  const data = new Int16Array(frames * (header.bones.length * 4 + (rootTravel ? 3 : 1)));
  const origin = new T.Vector3();
  const mixer = new T.AnimationMixer(asset); mixer.clipAction(clip).play();
  // Rest rotations come from the file's bind pose, before the mixer moves anything.
  const rests = Object.keys(bones).map(j => {
    const node = asset.getObjectByName("mixamorig" + j);
    return {node, inv: node.getWorldQuaternion(rest).clone().invert(), parent: node.parent.getWorldQuaternion(parent).clone()};
  });
  let o = 0;
  for (let f = 0; f < frames; f++) {
    mixer.setTime(Math.min(from + f / fps * rate, clip.duration));
    asset.updateMatrixWorld(true);
    for (const [k, r] of rests.entries()) {
      // three-vrm's mixamo retarget: normalized = parentRestWorld * local * restWorld⁻¹ (VRM 1 axes). The hips take
      // their parent's pose too: Mixamo's static poses (lying, sitting) turn the armature root, not the hips.
      if (k === 0) {
        qa.copy(r.node.getWorldQuaternion(world)).multiply(r.inv);
        if (name === "tread") qa.premultiply(treadUpright);
      }
      else qa.copy(r.node.quaternion).premultiply(r.parent).multiply(r.inv);
      const bone=header.bones[k];
      if (name==="tread"&&(bone==="leftUpperArm"||bone==="rightUpperArm")) {
        const side=bone==="leftUpperArm"?1:-1;
        qa.premultiply(scull.setFromAxisAngle(up,side*.20*Math.sin(2*Math.PI*f/(frames-1))));
      }
      data[o++] = qa.x * 32767; data[o++] = qa.y * 32767; data[o++] = qa.z * 32767; data[o++] = qa.w * 32767;
    }
    // Walkers move in simulation. A staged fall needs the captured hip travel to keep the feet planted.
    rests[0].node.getWorldPosition(at);
    if (rootTravel) {
      if (f === 0) origin.copy(at);
      data[o++] = Math.round((at.x-origin.x) / hipsHeight * 16384);
      data[o++] = Math.round((at.z-origin.z) / hipsHeight * 16384);
    }
    const height=at.y / hipsHeight + (rootTravel ? lift(floorFit[name], f/fps) : 0);
    data[o++] = Math.max(-32767, Math.min(32767, height * 16384));
  }
  header.clips.push({name, source: id, sha256: entry.sha256, frames, ...(to !== undefined && {from, to, rate}), ...(actors && {actors}), ...(rootTravel && {rootTravel})});
  console.log(name.padEnd(12), span.toFixed(2) + " s");
  chunks.push(Buffer.from(data.buffer));
}
for (const [name,frames] of [["swim",freestyleFrames],["waterDive",waterDiveFrames]]) {
  const data = new Int16Array(frames * (header.bones.length * 4 + 1));
  let at = 0;
  for (let frame = 0; frame < frames; frame++) {
    const {pose,height} = waterMotion(T,name,frame,frames);
    for (const bone of header.bones) {
      qa.copy(pose[bone] ?? rest.identity());
      for (const component of qa.toArray()) data[at++] = Math.round(component * 32767);
    }
    data[at++] = Math.round(height * 16384);
  }
  header.clips.push({name,source:"DegenCity Rio procedural front crawl",frames});
  chunks.push(Buffer.from(data.buffer));
}
const json = Buffer.from(JSON.stringify(header));
const out = gzipSync(Buffer.concat([Buffer.from(new Uint32Array([json.length]).buffer), json, Buffer.alloc((4 - json.length % 4) % 4), ...chunks]), {level: 9});
writeFileSync(new URL("../../src/client/assets/crowd/clips.riomo", import.meta.url), out);
console.log(`${header.clips.length} clips, ${out.length} bytes → src/client/assets/crowd/clips.riomo`);
