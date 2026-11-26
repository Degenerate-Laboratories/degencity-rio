// The clothed Rio exports keep their native weights. Drive each with the gym's
// authored locomotion and reaction poses through the shared humanoid roles.
import * as THREE from "three/webgpu";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { loadModel } from "./assets";
import { addBindAttribute } from "./wounds/field";
import { loadInterior } from "./wounds/interior";

export type CostumeId = "davi" | "lia";

const rigNames: Record<string, string> = {
  hips: "Hips", spine: "Spine", chest: "Spine1", upperChest: "Spine2", neck: "Neck", head: "Head",
};
for (const side of ["Left", "Right"]) {
  const prefix = side.toLowerCase();
  for (const [role, name] of Object.entries({
    Shoulder: "Shoulder", UpperArm: "Arm", LowerArm: "ForeArm", Hand: "Hand",
    UpperLeg: "UpLeg", LowerLeg: "Leg", Foot: "Foot", Toes: "ToeBase",
  })) rigNames[prefix + role] = side + name;
  for (const finger of ["Index", "Middle", "Ring", "Little", "Thumb"]) {
    const name = finger === "Little" ? "Pinky" : finger;
    const roles = finger === "Thumb" ? ["Metacarpal", "Proximal", "Distal"] : ["Proximal", "Intermediate", "Distal"];
    roles.forEach((role, index) => { rigNames[prefix + finger + role] = `${side}Hand${name}${index + 1}`; });
  }
}

interface CostumeTemplate {
  id: CostumeId;
  organs: THREE.Object3D;
  body: THREE.Object3D;
  names: Record<string, string>;
}

const safeName = (name: string) => THREE.PropertyBinding.sanitizeNodeName(name);
const skin = (node: THREE.Object3D): node is THREE.SkinnedMesh => (node as THREE.SkinnedMesh).isSkinnedMesh === true;

// Cut pieces resample every attribute to float (skin indices to uint16). Whole bodies use the same types, so a
// cut reuses the pipelines the bodies already hold instead of compiling new ones mid-fight (and losing them
// again when Enter puts the quantized body back). Costs about 1.5 MB per body.
function unpack(geometry: THREE.BufferGeometry) {
  for (const [name, source] of Object.entries(geometry.attributes)) {
    if (name === "skinIndex") {
      if (source.array instanceof Uint16Array) continue;
      geometry.setAttribute(name, new THREE.Uint16BufferAttribute(Uint16Array.from({ length: source.count * source.itemSize },
        (_, k) => source.getComponent(Math.floor(k / source.itemSize), k % source.itemSize)), source.itemSize));
    } else if (!(source.array instanceof Float32Array) || source.normalized) {
      const values = new Float32Array(source.count * source.itemSize);
      for (let i = 0; i < source.count; i++) for (let c = 0; c < source.itemSize; c++) values[i * source.itemSize + c] = source.getComponent(i, c);
      geometry.setAttribute(name, new THREE.BufferAttribute(values, source.itemSize));
    }
  }
}

export async function loadCostume(id: CostumeId): Promise<CostumeTemplate> {
  // The baked anatomy shown inside deep wounds is decoded alongside (DestructibleBody mounts it per opponent).
  const [body, organs] = await Promise.all([loadModel(id), loadModel(`${id}-organs`), loadInterior(id)]);
  const names = body.parser.json.extras?.humanoid as Record<string, string> | undefined;
  if (!names?.hips || !names?.head) throw new Error(`Missing humanoid roles for ${id}`);
  const model = body.scene;
  model.traverse(node => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    if (skin(mesh)) {
      mesh.frustumCulled = false;
      // Wounds live in bind space. Every opponent's geometry clone carries this, and sever pieces resample it.
      addBindAttribute(mesh);
      unpack(mesh.geometry);
    }
    mesh.userData.chamberSkin = true;
  });
  return { id, body: model, names, organs: organs.scene };
}

const from = new THREE.Quaternion(), parent = new THREE.Quaternion();
const swing = new THREE.Quaternion(), movement = new THREE.Vector3();
const direction = new THREE.Vector3(), sourcePosition = new THREE.Vector3(), projected = new THREE.Vector3();
const children: Record<string, string> = {
  spine: "chest", chest: "upperChest", upperChest: "neck", neck: "head",
};
for (const side of ["left", "right"]) {
  for (const [bone, child] of Object.entries({
    Shoulder: "UpperArm", UpperArm: "LowerArm", LowerArm: "Hand",
    UpperLeg: "LowerLeg", LowerLeg: "Foot", Foot: "Toes",
    Hand: "MiddleProximal",
  })) children[side + bone] = side + child;
}

export function attachCostume(template: CostumeTemplate, proxy: THREE.Object3D, actor: THREE.Object3D) {
  const root = clone(template.body);
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root, true);
  if (!Number.isFinite(bounds.min.y) || bounds.max.y - bounds.min.y < 0.8) throw new Error("Invalid Rio actor bounds");
  root.position.y -= bounds.min.y;
  actor.add(root);
  actor.updateMatrixWorld(true);
  const sourceBone = (role: string) => proxy.getObjectByName("mixamorig" + rigNames[role]);
  const targetBone = (role: string) => template.names[role] && root.getObjectByName(safeName(template.names[role]));

  const pairs = Object.entries(rigNames).flatMap(([role, mixamo]) => {
    const source = proxy.getObjectByName("mixamorig" + mixamo);
    const target = template.names[role] && root.getObjectByName(safeName(template.names[role]));
    if (!source || !target) return [];
    const rest = target.getWorldQuaternion(new THREE.Quaternion());
    const rotation = source.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rest);
    const childRole = children[role], sourceChild = sourceBone(childRole), targetChild = targetBone(childRole);
    const axis = targetChild ? targetChild.getWorldPosition(new THREE.Vector3())
      .sub(target.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(rest.invert()) : undefined;
    return [{ role, source, target, rotation, sourceChild, axis }];
  });
  const hips = pairs.find(pair => pair.role === "hips");
  if (!hips || pairs.length < 22) throw new Error("Incomplete Rio retargeting rig");
  const sourcePelvis = actor.worldToLocal(hips.source.getWorldPosition(new THREE.Vector3()));
  const targetPelvis = actor.worldToLocal(hips.target.getWorldPosition(new THREE.Vector3()));
  return {
    root, names: template.names, id: template.id, organs: template.organs, targetBone, sourceBone, rightHand: targetBone("rightHand") || undefined,
    update() {
      movement.copy(hips.source.getWorldPosition(movement));
      actor.worldToLocal(movement).sub(sourcePelvis).add(targetPelvis);
      hips.target.parent!.worldToLocal(actor.localToWorld(movement));
      hips.target.position.copy(movement);
      for (const { source, target, rotation, sourceChild, axis } of pairs) {
        source.getWorldQuaternion(from).multiply(rotation);
        if (sourceChild && axis) {
          sourceChild.getWorldPosition(direction).sub(source.getWorldPosition(sourcePosition)).normalize();
          projected.copy(axis).applyQuaternion(from);
          from.premultiply(swing.setFromUnitVectors(projected, direction));
        }
        target.parent!.getWorldQuaternion(parent).invert();
        target.quaternion.copy(parent.multiply(from));
      }
    },
  };
}
