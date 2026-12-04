import * as T from "three/webgpu";
import type { WeaponId } from "./weapons";

// Small inlaid plates follow the rear casting of each pistol. Positions are in the
// artist mesh's grip-relative space. Moving details are children of the slide.
const plates = {
  sidearm: [0.060, -0.052, 0.033], heavy: [0.046, -0.050, 0.041], m1911: [0.056, -0.058, 0.044],
  usp: [0.028, -0.022, 0.027], revolver: [0.024, -0.060, 0.015], luger: [0.046, -0.042, 0.035],
};
const accent = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.36, roughness: 0.50 });
export function fitPistolInlay(model: T.Group, id: WeaponId, length: number) {
  const dimensions = plates[id as keyof typeof plates];
  if (!dimensions) return;
  const [w, lo, hi] = dimensions;
  const host = model.getObjectByName("slide") ?? model.children[0];
  const ray = new T.Raycaster(), dir = new T.Vector3(0, 0, -1), origin = new T.Vector3();
  const positions: number[] = [], colors: number[] = [];
  const sample = (x: number, y: number, offset: number) => {
    ray.set(origin.set(x * length, 0.075 + y * length, length), dir);
    const hit = ray.intersectObject(host, false)[0];
    return hit ? [hit.point.x, hit.point.y, hit.point.z + offset * length] : undefined;
  };
  const patch = (corners: number[][], color: number, offset: number) => {
    const points = corners.map(([x, y]) => sample(x, y, offset));
    if (points.some(p => !p)) return;
    const c = new T.Color(color);
    for (let i = 1; i < points.length - 1; i++) {
      positions.push(...points[0]!, ...points[i]!, ...points[i + 1]!);
      for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b);
    }
  };
  const plate = (x: number, y: number, w: number, h: number, bevel: number, color: number, depth: number) => {
    patch([[x - w + bevel, y - h], [x + w - bevel, y - h], [x + w, y - h + bevel],
      [x + w, y + h - bevel], [x + w - bevel, y + h], [x - w + bevel, y + h], [x - w, y + h - bevel],
      [x - w, y - h + bevel]], color, depth);
  };
  for (const side of [-1, 1]) {
    const x = side * w * 0.58, mid = (lo + hi) * 0.5, height = (hi - lo) * 0.47;
    plate(x, mid, w * 0.32, height, w * 0.10, 0x4e5559, 0.0015);
    plate(x, mid, w * 0.27, height * 0.91, w * 0.09, 0x303638, 0.0021);
    for (let row = 0; row < 3; row++) {
      const y = lo + (hi - lo) * (0.22 + row * 0.21);
      plate(x, y, w * 0.18, height * 0.05, 0.0008, 0x677175, 0.0028);
    }
    plate(x, hi - height * 0.26, w * 0.13, height * 0.07, 0.001, 0xd1bd8f, 0.003);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  host.add(new T.Mesh(g, accent));
}
