import * as T from "three";
import type {VRM, VRMHumanBoneName} from "@pixiv/three-vrm";

type Baked = {fps:number;bones:VRMHumanBoneName[];clips:{name:string;frames:number}[];data:Int16Array[]};
export function decodeCrowdMotion(buf:ArrayBuffer):Baked {
  const n = new Uint32Array(buf, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let at = 4 + n + (4 - n % 4) % 4;
  const data = head.clips.map((c:{frames:number}) => {
    const len = c.frames * (head.bones.length * 4 + 1), a = new Int16Array(buf, at, len); at += len * 2; return a;
  });
  return {...head, data};
}

const pw = new T.Quaternion(), q = new T.Quaternion(), rest = new T.Vector3(), sceneInv = new T.Matrix4(), m = new T.Matrix4();

export function retargetCrowdMotion(vrm:VRM) {
  vrm.scene.updateMatrixWorld(true);
  // three-vrm keeps each raw bone's rest rotation and its parent's rest world rotation on the normalized rig.
  const rig = (vrm.humanoid as unknown as {_normalizedHumanBones:{_parentWorldRotations:Record<string,T.Quaternion>;_boneRotations:Record<string,T.Quaternion>}})._normalizedHumanBones;
  const flip = vrm.meta?.metaVersion === "0" ? -1 : 1;
  const hips = vrm.humanoid.getRawBoneNode("hips")!;
  sceneInv.copy(vrm.scene.matrixWorld).invert();
  const toHips = m.multiplyMatrices(sceneInv, hips.parent!.matrixWorld).invert().clone();
  const hipsRest = hips.getWorldPosition(rest).applyMatrix4(sceneInv).clone();
  return (b:Baked,c:Baked["clips"][number],k:number)=>{
    const stride = b.bones.length * 4 + 1, src = b.data[k], times = Float32Array.from({length:c.frames}, (_, f) => f / b.fps);
    const tracks:T.KeyframeTrack[] = [];
    b.bones.forEach((bone, j) => {
      const node = vrm.humanoid.getRawBoneNode(bone);
      if (!node || !rig._parentWorldRotations[bone]) return;
      const parent = rig._parentWorldRotations[bone], inv = pw.copy(parent).invert().clone(), boneRest = rig._boneRotations[bone];
      const out = new Float32Array(c.frames * 4);
      for (let f = 0; f < c.frames; f++) {
        const o = f * stride + j * 4;
        q.set(flip * src[o] / 32767, src[o + 1] / 32767, flip * src[o + 2] / 32767, src[o + 3] / 32767).normalize();
        // Same as VRMHumanoidRig.update: raw = parentRest⁻¹ · normalized · parentRest · boneRest.
        q.multiply(parent).premultiply(inv).multiply(boneRest).toArray(out, f * 4);
      }
      tracks.push(new T.QuaternionKeyframeTrack(node.name + ".quaternion", times, out));
    });
    const out = new Float32Array(c.frames * 3);
    for (let f = 0; f < c.frames; f++)
      rest.set(hipsRest.x, hipsRest.y * src[f * stride + stride - 1] / 16384, hipsRest.z).applyMatrix4(toHips).toArray(out, f * 3);
    tracks.push(new T.VectorKeyframeTrack(hips.name + ".position", times, out));
    return new T.AnimationClip(c.name, -1, tracks);
  };
}
