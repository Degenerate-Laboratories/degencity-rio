// What the street's furniture, people and traffic look like. Each prop kind is one instanced mesh built from a
// few coloured boxes; walkers are instanced limbs that follow either a walk cycle or their ragdoll bodies.
import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { moverKinds, pedParts, propKinds, type Ped, type PropKind, type Street } from "../../drive/street";
import { loadTraffic } from "./assets";

type Part = [number, number, number, number, number, number, number];
/** Coloured boxes (x, y, z, width, height, depth, colour) around the prop's centre. */
export const propShapes: Record<PropKind, Part[]> = {
  lamp: [[0, 0, 0, 0.16, 6.2, 0.16, 0x4d5557], [0, 3.0, -0.7, 0.1, 0.1, 1.5, 0x4d5557], [0, 2.92, -1.3, 0.3, 0.1, 0.5, 0xfff1c4]],
  sign: [[0, -0.2, 0, 0.07, 2.1, 0.07, 0x6b7376], [0, 0.85, 0, 0.6, 0.6, 0.05, 0x1f6fc2]],
  bin: [[0, 0, 0, 0.5, 0.86, 0.5, 0xf07a1a], [0, 0.44, 0, 0.56, 0.06, 0.56, 0x2a2c2e]],
  cone: [[0, -0.27, 0, 0.36, 0.06, 0.36, 0x222426], [0, -0.05, 0, 0.22, 0.4, 0.22, 0xf2641c], [0, 0.2, 0, 0.12, 0.2, 0.12, 0xf4f1e8]],
  barrier: [[0, 0, 0, 1.8, 0.84, 0.44, 0xd8301f], [0, 0.1, 0, 1.82, 0.2, 0.46, 0xf4f1e8]],
  crate: [[0, 0, 0, 0.6, 0.44, 0.8, 0xb58a4c], [0, 0.2, 0, 0.52, 0.1, 0.72, 0xe2562e]],
  bench: [[0, 0.02, 0, 1.8, 0.08, 0.5, 0x8c6a45], [0, 0.28, 0.22, 1.8, 0.4, 0.06, 0x8c6a45], [-0.75, -0.2, 0, 0.08, 0.4, 0.5, 0x3c4144], [0.75, -0.2, 0, 0.08, 0.4, 0.5, 0x3c4144]],
  stall: [[0, 0.1, 0, 2, 0.08, 1.1, 0x9a7446], [0, -0.2, 0, 1.9, 0.5, 1, 0x3f7fb5], [0, 0.3, 0, 1.7, 0.3, 0.8, 0xf2b01e]],
  umbrella: [[0, 0, 0, 0.06, 2.2, 0.06, 0xe8e4da], [0, 1.0, 0, 2, 0.12, 2, 0xe0392b], [0, 1.08, 0, 1.2, 0.1, 1.2, 0xf3c623]],
  chair: [[0, 0.02, 0, 0.44, 0.06, 0.44, 0xf4f1e8], [0, 0.24, 0.2, 0.44, 0.4, 0.05, 0xf4f1e8], [0, -0.2, 0, 0.38, 0.38, 0.38, 0xdedad0]],
  table: [[0, 0.34, 0, 0.8, 0.06, 0.8, 0xf4f1e8], [0, 0, 0, 0.1, 0.68, 0.1, 0xcfcac0]],
  hydrant: [[0, 0, 0, 0.26, 0.8, 0.26, 0xd9241c], [0, 0.18, 0, 0.44, 0.14, 0.16, 0xf0c41c]],
  kiosk: [[0, -0.15, 0, 3, 2.4, 3, 0xf4f1e8], [0, 1.2, 0, 3.8, 0.3, 3.8, 0x1f9e8f], [0, -0.3, -1.52, 2.2, 1, 0.06, 0x2c3a40]],
  // A traffic light: a post, a dark head near the top and its three lamps.
  signal: [[0, 0, 0, 0.16, 5.2, 0.16, 0x3f4649], [0, 2.05, -0.2, 0.34, 0.98, 0.3, 0x15181a], [0, 2.38, -0.36, 0.2, 0.2, 0.04, 0xff3b30], [0, 2.05, -0.36, 0.2, 0.2, 0.04, 0xffb020], [0, 1.72, -0.36, 0.2, 0.2, 0.04, 0x2fd15a]],
  // A street vendor's cart: a painted box on two wheels under a striped awning.
  cart: [[0, -0.1, 0, 1.1, 0.7, 1.8, 0x2f8fd0], [0, 0.28, 0, 1.0, 0.1, 1.7, 0xf2c14e], [-0.5, -0.4, 0.5, 0.1, 0.4, 0.4, 0x1c1d21], [0.5, -0.4, 0.5, 0.1, 0.4, 0.4, 0x1c1d21],
    [-0.5, 0.75, -0.8, 0.05, 1.2, 0.05, 0xe8e4da], [0.5, 0.75, -0.8, 0.05, 1.2, 0.05, 0xe8e4da], [0, 1.36, -0.1, 1.3, 0.08, 1.9, 0xe0392b]],
  fruit: [[0, 0, 0, 0.18, 0.18, 0.18, 0xff8a1e]],
};

export function shapeGeometry(parts: Part[]) {
  const color = new THREE.Color();
  return mergeGeometries(parts.map(([x, y, z, w, h, d, c]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    color.set(c);
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => color.toArray()[i % 3]), 3));
    return g;
  }));
}

const shirts = [0xe8433a, 0xf2c14e, 0x2f7fd0, 0xf4f1e8, 0x2fa56b, 0xf07a1a, 0x8d4fc2, 0x1c1d21];
const skins = [0x8d5a3a, 0xb98562, 0x6b4128, 0xd8a67c];
const trousers = [0x2b3140, 0x3d4a5c, 0xcbbf9e, 0x1c1d21];

/** Geometry for one ragdoll segment, and the colour a walker's look gives it. */
export function limbGeometry(n: number) {
  const part = pedParts[n], [a, b, c] = part.size;
  return part.shape === "box" ? new THREE.BoxGeometry(a * 2, b * 2, c * 2) : part.shape === "ball" ? new THREE.SphereGeometry(a, 12, 10) : new THREE.CapsuleGeometry(a, b * 2, 3, 8);
}
export function limbColor(n: number, look: number) {
  // A negative look is an officer: a dark uniform with bare head and hands left to the torso colour.
  if (look < 0) return pedParts[n].name === "head" ? skins[1] : 0x1c2a44;
  const name = pedParts[n].name, palette = name === "torso" ? shirts : name.startsWith("thigh") || name.startsWith("shin") ? trousers : skins;
  return palette[(look + (palette === skins ? look >> 3 : 0)) % palette.length];
}

const root = new THREE.Matrix4(), local = new THREE.Matrix4(), swing = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0), at = new THREE.Vector3(), joint = new THREE.Vector3();
const unit = new THREE.Vector3(1, 1, 1), spot = new THREE.Vector3(), turn = new THREE.Quaternion();
/** Where one segment of a walker is this frame: its ragdoll body if it has gone down, else a walk or riding pose. */
export function limbMatrix(street: Street, ped: Ped, n: number, out: THREE.Matrix4) {
  const part = pedParts[n];
  if (ped.state === "ragdoll" || ped.state === "down") {
    const pose = street.partPose(ped, n);
    return out.compose(spot.set(pose.p.x, pose.p.y, pose.p.z), turn.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w), unit);
  }
  // Walking: limbs swing from their joints. Riding: thighs forward, hands on the bars.
  const riding = ped.state === "ride", limb = part.name.slice(0, -1), left = part.name.endsWith("L") ? 1 : -1, stride = Math.sin(ped.phase) * 0.55 * left;
  let angle = 0, lift = 0, lean = 0;
  if (riding) { angle = limb === "thigh" ? 1.25 : limb === "shin" ? -0.2 : limb === "arm" ? 1.15 : 0; lift = -0.42; lean = 0.25; }
  else angle = limb === "thigh" ? stride : limb === "shin" ? stride * 0.5 - Math.abs(stride) * 0.6 : limb === "arm" ? -stride * 0.8 : 0;
  root.compose(spot.set(ped.x, ped.y + lift, ped.z), turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -ped.heading), unit);
  const pivot = part.knee ? pedParts[part.parent].joint : part.joint;
  joint.set(pivot[0], pivot[1], pivot[2]);
  at.set(part.at[0], part.at[1], part.at[2]).sub(joint).applyQuaternion(swing.setFromAxisAngle(xAxis, part.parent < 0 ? lean : angle + lean)).add(joint);
  if (riding && part.knee) at.z -= 0.28;
  return out.multiplyMatrices(root, local.compose(at, swing, unit));
}

export class LifeView {
  readonly group = new THREE.Group();
  private readonly props = new Map<PropKind, { mesh: THREE.InstancedMesh; ids: number[] }>();
  private readonly limbs: THREE.InstancedMesh[];
  private readonly movers: THREE.Object3D[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(private readonly street: Street) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    for (const kind of Object.keys(propShapes) as PropKind[]) {
      const ids = street.props.flatMap((p, i) => p.kind === kind ? [i] : []);
      if (!ids.length) continue;
      const mesh = new THREE.InstancedMesh(shapeGeometry(propShapes[kind]), material, ids.length);
      mesh.castShadow = kind !== "cone" && kind !== "crate";
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.props.set(kind, { mesh, ids });
      this.group.add(mesh);
    }
    // One instanced mesh per ragdoll segment shape, with room for every walker and rider.
    const people = street.peds.length;
    this.limbs = pedParts.map((_, n) => {
      const mesh = new THREE.InstancedMesh(limbGeometry(n), new THREE.MeshStandardMaterial({ roughness: 0.85 }), people);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const color = new THREE.Color();
      street.peds.forEach((ped, i) => mesh.setColorAt(i, color.set(limbColor(n, ped.spawn.look))));
      this.group.add(mesh);
      return mesh;
    });
    this.refresh();
  }

  /** Traffic bodies load after the first frame. */
  async load() {
    const [hatch, sedan, van, bike] = await Promise.all(["hatch", "sedan", "van", "bike"].map(loadTraffic));
    const paints = [0xc9ccd1, 0x2d3b55, 0xb8322a, 0xe9e4d6, 0x44484d, 0xd9a521, 0x2f6d4a, 0x8a8f96];
    this.street.movers.forEach((mover, i) => {
      const source = mover.spawn.kind === "bike" ? bike : [hatch, sedan, van][mover.spawn.look % 3], holder = new THREE.Group(), model = source.clone(true);
      const box = new THREE.Box3().setFromObject(model), centre = box.getCenter(new THREE.Vector3());
      // The city's traffic models face +Z with their wheels near y = 0. Here forward is -Z and the origin is the body centre.
      model.position.set(-centre.x, -box.min.y - moverKinds[mover.spawn.kind].half[1], -centre.z);
      const turn = new THREE.Group();
      turn.rotation.y = Math.PI;
      turn.add(model);
      holder.add(turn);
      model.traverse(node => {
        const mesh = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        if (/paint|body|coach/i.test(mesh.material.name)) { mesh.material = mesh.material.clone(); mesh.material.color.set(paints[(mover.spawn.look + i) % paints.length]); }
      });
      this.movers[i] = holder;
      this.group.add(holder);
    });
  }

  /** Rebuild every instance after the street resets. */
  refresh() {
    for (const { mesh, ids } of this.props.values()) {
      ids.forEach((id, n) => {
        const p = this.street.props[id];
        mesh.setMatrixAt(n, this.m.compose(this.p.set(p.x, p.y + propKinds[p.kind].half[1], p.z), this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -p.yaw), this.one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  update() {
    const { street } = this;
    // Only props that have been knocked loose move.
    for (const { mesh, ids } of this.props.values()) {
      let moved = false;
      ids.forEach((id, n) => {
        const p = street.props[id];
        if (!p.broken) return;
        moved = true;
        if (p.gone) { mesh.setMatrixAt(n, this.zero); return; }
        const t = p.body.translation(), r = p.body.rotation();
        mesh.setMatrixAt(n, this.m.compose(this.p.set(t.x, t.y, t.z), this.q.set(r.x, r.y, r.z, r.w), this.one));
      });
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    }

    street.peds.forEach((ped, i) => { for (let n = 0; n < pedParts.length; n++) this.limbs[n].setMatrixAt(i, limbMatrix(street, ped, n, this.m)); });
    for (const limb of this.limbs) limb.instanceMatrix.needsUpdate = true;

    street.movers.forEach((mover, i) => {
      const view = this.movers[i];
      if (!view) return;
      if (mover.body) { const t = mover.body.translation(), r = mover.body.rotation(); view.position.set(t.x, t.y, t.z); view.quaternion.set(r.x, r.y, r.z, r.w); }
      else { view.position.set(mover.pos.x, mover.pos.y, mover.pos.z); view.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -mover.pose.yaw); }
    });
  }
}
