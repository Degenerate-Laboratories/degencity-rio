import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const materials = new Map<number, T.MeshStandardMaterial>();
function mesh(parent: T.Group, shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
  let mat = materials.get(color);
  if (!mat) {
    mat = new T.MeshStandardMaterial({ color, roughness: .67 });
    materials.set(color, mat);
  }
  const obj = new T.Mesh(shape, mat);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export function box(
  p: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z);
}
export function oval(
  p: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = mesh(p, new T.SphereGeometry(1, 14, 10), c, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
export function pole(p: T.Group, c: number, x: number, y: number, z: number, r: number, h: number) {
  return mesh(p, new T.CylinderGeometry(r, r, h, 12), c, x, y, z);
}
// Combine rigid pieces by finish so the skyline and fitted decks cost few draw calls.
export function batch(group: T.Group) {
  const pools = new Map<T.Material, T.BufferGeometry[]>();
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue;
    child.updateMatrix();
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geo.applyMatrix4(child.matrix);
    const items = pools.get(child.material) ?? [];
    items.push(geo);
    pools.set(child.material, items);
    child.geometry.dispose();
    group.remove(child);
  }
  for (const [material, geos] of pools) {
    const geometry = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    if (geometry) group.add(new T.Mesh(geometry, material));
  }
}
export function clearFinishes() {
  materials.forEach((m) => m.dispose());
  materials.clear();
}
const enamel = 0xf1e8d4, glass = 0x294652, teak = 0xaf7b50, steel = 0xbfc6bd;
// Bilateral hull loft measured from transom to bow; forward is negative Z.
function hull(g: T.Group, w: number, h: number, l: number, color: number) {
  const verts: number[] = [];
  const sections = [[.48, .81], [.36, .94], [.05, 1], [-.27, .85], [-.44, .51], [-.53, .025]];
  const rings = sections.map((
    [z, r],
  ) => [[-w * r, h, z * l], [w * r, h, z * l], [w * r * .83, h * .25, z * l], [0, -h * .42, z * l], [
    -w * r * .83,
    h * .25,
    z * l,
  ]]);
  function tri(a: number[], b: number[], c: number[]) {
    verts.push(...a, ...b, ...c);
  }
  for (let i = 1; i < rings.length; i++) {
    for (let j = 0; j < 5; j++) {
      const k = (j + 1) % 5;
      tri(rings[i - 1][j], rings[i - 1][k], rings[i][j]);
      tri(rings[i - 1][k], rings[i][k], rings[i][j]);
    }
  }
  for (const ring of [rings[0], rings.at(-1)!]) {
    for (let j = 1; j < 4; j++) tri(ring[0], ring[j], ring[j + 1]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  const obj = mesh(g, geo, color, 0, 0, 0);
  obj.material.side = T.DoubleSide;
}
export function speedboat(color = 0x194b5a) {
  const g = new T.Group();
  hull(g, 1.18, .61, 5.5, color);
  const deck = oval(g, enamel, 0, .63, -.1, 1.08, .13, 2.42);
  deck.position.z = -.15;
  box(g, teak, 0, .73, .57, 1.72, .1, 2.35);
  for (const x of [-.46, .46]) {
    box(g, enamel, x, .84, .47, .53, .22, .55);
    box(g, enamel, x, 1.04, .72, .56, .51, .15);
  }
  const shield = box(g, glass, 0, 1.06, -.65, 1.71, .54, .09);
  shield.rotation.x = -.3;
  box(g, enamel, 0, .81, -.71, 1.77, .23, .32);
  box(g, 0x293336, 0, .55, 2.67, .52, .77, .57);
  batch(g);
  return g;
}
export function yacht() {
  const g = new T.Group();
  hull(g, 3.55, 1.52, 23, 0xe6ded2);
  box(g, teak, 0, 1.56, 1.65, 5.95, .15, 15.7);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      oval(g, glass, side * (i === 5 ? 3.15 : 3.43), 1.02, 5 - i * 2, .065, .19, .39);
    }
    for (let i = 0; i < 8; i++) pole(g, steel, side * 2.94, 2.02, 9.25 - i * 1.75, .04, .86);
    box(g, steel, side * 2.94, 2.43, 3.12, .07, .07, 12.4);
  }
  box(g, enamel, 0, 2.38, -2.9, 5.56, 1.58, 8.9);
  box(g, glass, 0, 3.04, -2.9, 5.63, .75, 8.8);
  box(g, enamel, 0, 3.54, -2.8, 5.99, .25, 9.55);
  box(g, glass, 0, 4.05, -3.45, 4.12, .87, 4.45);
  box(g, enamel, 0, 4.57, -3.2, 4.72, .2, 5.11);
  pole(g, steel, 0, 5.25, -2.45, .075, 1.5);
  box(g, enamel, 0, 5.86, -2.45, 1.5, .19, .23);
  for (const x of [-2.25, 2.25]) {
    box(g, enamel, x, 1.92, 6.2, .73, .51, 3.6);
    box(g, 0xc68b67, x, 2.21, 6.2, .73, .14, 3.64);
  }
  box(g, teak, 0, 1, 10.94, 5.7, .21, 1.2);
  batch(g);
  return g;
}
export function guest(index: number) {
  const g = new T.Group(),
    skin = [0x85583d, 0xb17b56, 0x754932, 0xd79e78][index % 4],
    shirt = [0xf0ddc0, 0xa84739, 0x498a88, 0xf0b36b, 0x344961][index % 5];
  const arms: T.Group[] = [];
  for (const side of [-1, 1]) {
    const x = side * .13;
    oval(g, 0x334149, x, .51, 0, .113, .45, .14);
    oval(g, 0x4b3e34, x, .095, -.065, .12, .084, .19);
    const arm = new T.Group();
    arm.position.set(side * .25, 1.39, 0);
    g.add(arm);
    oval(arm, shirt, 0, -.12, 0, .102, .18, .11);
    oval(arm, skin, 0, -.34, -.08, .084, .17, .095);
    oval(arm, skin, 0, -.44, -.19, .08, .077, .16);
    batch(arm);
    arms.push(arm);
  }
  oval(g, shirt, 0, 1.17, 0, .3, .39, .185);
  oval(g, skin, 0, 1.67, 0, .155, .21, .15);
  oval(g, 0x372a25, 0, 1.8, .016, .161, .105, .152);
  batch(g);
  return { g, arms };
}
