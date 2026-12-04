import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { armorySurface, coatTint, finishUV, type Finish } from "./weapon-finishes";

type Prop = "knife" | "cleaver" | "launcher";
const prototypes = new Map<Prop, T.Group>();

/** Rings run from the butt toward the tip. The blade section has a spine,
 * two flats and two grind faces that catch the light independently. */
function loft(sections: number[][][], smooth: boolean) {
  const ring = sections[0].length, last = (sections.length - 1) * ring, indices: number[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j, b = i * ring + (j + 1) % ring;
      indices.push(a, a + ring, b, b, a + ring, b + ring);
    }
  }
  for (let j = 1; j < ring - 1; j++) indices.push(0, j, j + 1, last, last + j + 1, last + j);
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(sections.flat(2), 3));
  shape.setIndex(indices);
  const g = smooth ? shape : shape.toNonIndexed();
  g.computeVertexNormals();
  return g;
}
function blade(stations: number[][]) {
  return loft(stations.map(([z, spine, edge, half]) => {
    const shoulder = edge + (spine - edge) * 0.27;
    return [[-half, spine, z], [-half, shoulder, z], [0, edge, z], [half, shoulder, z], [half, spine, z]];
  }), false);
}
function handle(stations: number[][]) {
  return loft(stations.map(([z, y, w, h]) => Array.from({ length: 12 }, (_, j) => {
    const angle = (j + 0.5) * Math.PI / 6;
    return [w * Math.cos(angle), y + h * Math.sin(angle), z];
  })), true);
}
export function workshopProp(id: Prop) {
  const cached = prototypes.get(id);
  if (cached) return cached.clone();
  const group = new T.Group(), parts: T.BufferGeometry[] = [];
  const coat = coatTint(id);
  const add = (source: T.BufferGeometry, role: Finish, color = 0xffffff) => {
    const g = source.index ? source.toNonIndexed() : source;
    const pos = g.getAttribute("position"), normal = g.getAttribute("normal");
    g.computeBoundingBox();
    const bounds = g.boundingBox!, span = bounds.getSize(new T.Vector3());
    const uv = new Float32Array(pos.count * 2), colors = new Float32Array(pos.count * 3);
    const tint = new T.Color(color);
    if (role === "p") tint.multiply(coat);
    for (let i = 0; i < pos.count; i++) {
      const end = Math.abs(normal.getZ(i)) > 0.7;
      const u = end ? (pos.getX(i) - bounds.min.x) / (span.x || 1) : (bounds.max.z - pos.getZ(i)) / (span.z || 1);
      const v = Math.abs(normal.getY(i)) > 0.7 ? (pos.getX(i) - bounds.min.x) / (span.x || 1) : (pos.getY(i) - bounds.min.y) / (span.y || 1);
      finishUV(role, u, v, uv, i * 2);
      tint.toArray(colors, i * 3);
    }
    g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const pin = (r: number, h: number, x: number, y: number, z: number, role: Finish, axis: "x" | "z", color?: number) => {
    const g = new T.CylinderGeometry(r, r, h, 16);
    if (axis === "x") g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    add(g.translate(x, y, z), role, color);
  };
  if (id === "launcher") {
    const profile = [
      [0.090, 0.054], [0.102, 0.053], [0.110, 0.061], [0.108, 0.073], [0.100, 0.077], [0.085, 0.077],
      [0.078, 0.068], [-0.018, 0.065], [-0.035, 0.061], [-0.315, 0.057], [-0.336, 0.064],
      [-0.350, 0.064], [-0.358, 0.057], [-0.470, 0.054], [-0.480, 0.061], [-0.496, 0.061],
      [-0.50, 0.052], [-0.50, 0.043], [-0.465, 0.042], [0.065, 0.043], [0.090, 0.054],
    ];
    const shell = new T.LatheGeometry(profile.reverse().map(([z, r]) => new T.Vector2(r, z)), 36);
    add(shell.rotateX(Math.PI / 2).translate(0, 0.08, 0), "p");
    for (const [z, radius, tube] of [[0.100, 0.066, 0.008], [-0.084, 0.063, 0.005], [-0.29, 0.059, 0.006], [-0.492, 0.056, 0.005]]) {
      add(new T.TorusGeometry(radius, tube, 8, 36).translate(0, 0.08, z), "r");
    }
    pin(0.044, 0.006, 0, 0.08, 0.05, "b", "z");
    const grip = handle([[0.09, 0, 0.013, 0.02], [0.075, 0, 0.019, 0.025], [0.016, 0, 0.018, 0.024], [0, 0, 0.016, 0.026]]);
    add(grip.rotateX(1.34).translate(0, 0.027, -0.006), "g");
    add(new T.BoxGeometry(0.046, 0.028, 0.108).translate(0, 0.017, -0.036), "b");
    add(new T.BoxGeometry(0.028, 0.043, 0.078).translate(-0.047, 0.14, -0.103), "b");
    add(new T.TorusGeometry(0.014, 0.0045, 6, 20).translate(-0.046, 0.165, -0.124), "s");
    for (const z of [-0.054, -0.232]) pin(0.0036, 0.125, 0, 0.079, z, "s", "x");
  } else {
    const kitchen = id === "knife";
    add(handle([[0.082, 0, 0.008, 0.014], [0.077, 0, 0.014, 0.019], [0.061, 0.002, 0.017, 0.018],
      [0.013, 0.005, 0.016, 0.015], [-0.014, 0.005, 0.014, 0.014], [-0.031, 0.002, 0.015, 0.019]]), kitchen ? "w" : "g");
    add(handle([[-0.029, 0.002, 0.015, 0.019], [-0.034, 0.002, 0.015, 0.019], [-0.039, 0.002, 0.011, 0.017]]), "s");
    for (const z of [0.053, -0.005]) pin(0.0034, 0.033, 0, 0.004, z, "s", "x", 0xe4d8be);
    add(blade(kitchen ? [
      [-0.035, 0.017, -0.014, 0.0026], [-0.049, 0.022, -0.028, 0.0028], [-0.114, 0.022, -0.024, 0.0023],
      [-0.163, 0.021, -0.012, 0.0018], [-0.191, 0.019, 0.002, 0.0011], [-0.213, 0.014, 0.013, 0.0003],
    ] : [
      [-0.035, 0.020, -0.016, 0.0036], [-0.049, 0.035, -0.020, 0.0037], [-0.074, 0.041, -0.049, 0.0036],
      [-0.153, 0.045, -0.053, 0.0034], [-0.237, 0.051, -0.049, 0.0031], [-0.271, 0.045, -0.040, 0.0023],
      [-0.284, 0.038, 0.015, 0.0018],
    ]), "s", kitchen ? 0xfffaf0 : 0xe3e5df);
  }
  const mesh = new T.Mesh(mergeGeometries(parts)!, armorySurface());
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  const socket = new T.Object3D();
  socket.name = "court-muzzle";
  socket.position.set(0, id === "launcher" ? 0.08 : 0.02, id === "launcher" ? -0.5 : id === "cleaver" ? -0.284 : -0.213);
  group.add(socket);
  prototypes.set(id, group);
  return group.clone();
}
