import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const materials = new Map<number, T.MeshStandardMaterial>();
function mesh(parent: T.Group, shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
  let mat = materials.get(color);
  if (!mat) {
    const marineMetal = color === 0xc7ced0;
    mat = new T.MeshStandardMaterial({
      color,
      roughness: marineMetal ? .24 : color === 0xe4e2d6 ? .31 : .67,
      metalness: marineMetal ? .52 : 0,
    });
    if (color === 0xffdfa6) {
      mat.emissive.setHex(0xffb264);
      mat.emissiveIntensity = 1.5;
    }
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
  plankTexture?.dispose();
  plankTexture = undefined;
}
const enamel = 0xe4e2d6, glass = 0x203a43, teak = 0x917054, steel = 0xc7ced0;
const vinyl = 0xc6bcac, welt = 0x9c9181, rubber = 0x282c2b, dark = 0x19232a;
type Point = [number, number, number];

function tube(g: T.Group, c: number, a: Point, b: Point, radius: number) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b);
  const axis = end.clone().sub(start);
  const part = pole(g, c, 0, 0, 0, radius, axis.length());
  part.position.copy(start).lerp(end, .5);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
}

// Rings run from bottom to top, clockwise when viewed from above in X/Z.
function shell(g: T.Group, c: number, rings: Point[][]) {
  const xyz: number[] = [], uv: number[] = [];
  function triangle(a: Point, b: Point, d: Point) {
    xyz.push(...a, ...b, ...d);
    for (const v of [a, b, d]) uv.push(v[0], v[2]);
  }
  for (let k = 1; k < rings.length; k++) {
    const lo = rings[k - 1], hi = rings[k];
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length;
      triangle(lo[i], hi[i], lo[j]);
      triangle(lo[j], hi[i], hi[j]);
    }
  }
  const top = rings[rings.length - 1], base = rings[0];
  for (let i = 1; i < top.length - 1; i++) {
    triangle(top[0], top[i + 1], top[i]);
    triangle(base[0], base[i], base[i + 1]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const part = mesh(g, geo, c, 0, 0, 0);
  part.material.side = T.DoubleSide;
  return part;
}

// Elliptical rounded corners allow a raked windshield or wheelhouse to narrow at its crown.
type Level = [height: number, width: number, aft: number, fore: number];
function cabin(g: T.Group, c: number, levels: Level[], fraction = .18) {
  return shell(
    g,
    c,
    levels.map(([y, w, aft, fore]) => {
      const ring: Point[] = [];
      const rx = w * fraction, rz = Math.min(rx * 1.5, (aft - fore) * .35);
      for (let k = 0; k < 4; k++) {
        const sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? 1 : -1;
        for (let i = 0; i <= 5; i++) {
          const angle = (k + i / 5) * Math.PI / 2;
          ring.push([
            sx * (w - rx) + rx * Math.cos(angle),
            y,
            (sz > 0 ? aft - rz : fore + rz) + rz * Math.sin(angle),
          ]);
        }
      }
      return ring;
    }),
  );
}

const stations = [
  [-.53, .009],
  [-.505, .21],
  [-.46, .39],
  [-.39, .57],
  [-.3, .75],
  [-.18, .91],
  [-.04, .988],
  [.13, 1],
  [.29, .969],
  [.42, .91],
  [.48, .855],
];
function hull(g: T.Group, w: number, h: number, l: number, c: number) {
  const ring = (beam: number, y: number, bowLift: number): Point[] => {
    const sides = (s: number) =>
      stations.map((
        [z, r],
      ): Point => [s * w * r * beam, h * (y + Math.max(0, -z - .20) ** 2 * bowLift), z * l]);
    return [...sides(1), ...sides(-1).reverse()];
  };
  shell(g, c, [ring(.38, -.46, 4), ring(.84, .13, 3), ring(.96, .58, 2), ring(1, .9, 1.8)]);
  shell(g, rubber, [ring(1.005, .90, 1.8), ring(1.005, .938, 1.8)]);
  shell(g, enamel, [ring(1, .938, 1.8), ring(.986, 1, 1.8)]);
  return shell(g, teak, [ring(.938, 1.008, 1.8), ring(.938, 1.012, 1.8)]);
}
let plankTexture: T.CanvasTexture | undefined;
function planks(part: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
  if (!plankTexture) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d")!;
    let seed = 93;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i = 0; i < 16; i++) {
      const x = i * 32;
      ctx.fillStyle = "hsl(31, " + (29 + random() * 6) + "%, " + (44 + random() * 11) + "%)";
      ctx.fillRect(x, 0, 32, 1024);
      for (let j = 0; j < 115; j++) {
        ctx.fillStyle = random() > .5 ? "rgba(66,39,25,.14)" : "rgba(245,224,181,.16)";
        ctx.fillRect(x + 2 + random() * 29, random() * 1024, .6 + random(), 15 + random() * 240);
      }
      ctx.fillStyle = "#50453a";
      ctx.fillRect(x, 0, 1.6, 1024);
      ctx.fillRect(x, Math.floor(random() * 1010), 32, 1.2);
    }
    plankTexture = new T.CanvasTexture(canvas);
    plankTexture.wrapS = plankTexture.wrapT = T.RepeatWrapping;
    plankTexture.colorSpace = T.SRGBColorSpace;
    plankTexture.repeat.set(1 / 1.65, 1 / 3.9);
    plankTexture.anisotropy = 4;
  }
  part.material.map = plankTexture;
  part.material.color.set(0xffffff);
}

function cushion(g: T.Group, x: number, y: number, z: number, w: number, d: number, h: number) {
  const part = cabin(g, vinyl, [[0, w * .46, d * .46, -d * .46], [.038, w * .5, d * .5, -d * .5], [
    h - .034,
    w * .5,
    d * .5,
    -d * .5,
  ], [h, w * .46, d * .46, -d * .46]], .29);
  part.position.set(x, y, z);
  const seam = cabin(
    g,
    welt,
    [[.038, w * .502, d * .502, -d * .502], [.046, w * .502, d * .502, -d * .502]],
    .29,
  );
  seam.position.copy(part.position);
}
export function speedboat(color = 0x253c4b) {
  const g = new T.Group();
  planks(hull(g, 1.18, .61, 5.5, color));
  for (const side of [-1, 1]) {
    const rail: Point[] = [
      [side * .93, .77, 2.44],
      [side * 1.04, .79, 1.53],
      [side * 1.09, .8, .25],
      [side * .99, .83, -.87],
      [side * .79, .88, -1.59],
      [side * .43, .87, -2.25],
      [side * .05, .82, -2.75],
    ];
    rail.slice(1).forEach((v, i) => tube(g, enamel, rail[i], v, .072));
    for (const z of [-1.45, 1.72]) {
      tube(g, steel, [side * .89, .86, z - .09], [side * .89, .86, z + .09], .021);
    }
    cushion(g, side * .44, .73, .33, .63, .66, .16);
    const back = cabin(g, vinyl, [[.82, .31, .72, .54], [1.12, .32, .77, .57], [1.25, .25, .76, .59]], .46);
    back.position.x = side * .44;
    for (const z of [-.3, .3]) pole(g, steel, side * .44, .67, z, .07, .13);
  }
  cushion(g, 0, .7, 1.75, 1.65, .46, .17);
  cushion(g, 0, .86, 2.06, 1.68, .19, .27);
  cabin(g, enamel, [[.65, .87, -.47, -1.22], [.98, .82, -.52, -1.09]], .3);
  const windshield: T.BufferGeometry = new T.BufferGeometry();
  const windPoints: number[] = [];
  const pane = (a: Point, b: Point, c: Point, d: Point) =>
    windPoints.push(...a, ...b, ...c, ...c, ...d, ...a);
  pane([-.62, .98, -1.11], [.62, .98, -1.11], [.55, 1.34, -.9], [-.55, 1.34, -.9]);
  for (const side of [-1, 1]) {
    pane([side * .62, .98, -1.11], [side * .84, .98, -.9], [side * .77, 1.34, -.72], [side * .55, 1.34, -.9]);
    pane([side * .84, .98, -.9], [side * .84, .98, -.3], [side * .77, 1.34, -.21], [side * .77, 1.34, -.72]);
  }
  windshield.setAttribute("position", new T.Float32BufferAttribute(windPoints, 3));
  windshield.computeVertexNormals();
  const wind = mesh(g, windshield, 0x70909a, 0, 0, 0);
  wind.material.side = T.DoubleSide;
  wind.material.transparent = true;
  wind.material.opacity = .48;
  wind.material.roughness = .16;
  for (const side of [-1, 1]) {
    tube(g, steel, [side * .78, .99, -.96], [side * .72, 1.34, -.78], .015);
    tube(g, steel, [side * .84, .98, -.38], [side * .77, 1.34, -.21], .016);
    tube(g, steel, [side * .77, 1.34, -.21], [side * .77, 1.34, -.72], .016);
  }
  tube(g, steel, [-.56, 1.34, -.9], [.56, 1.34, -.9], .016);
  const wheel = mesh(g, new T.TorusGeometry(.134, .019, 8, 28), rubber, .43, 1.02, -.38);
  wheel.rotation.x = -.45;
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3;
    tube(g, steel, [.43, 1.02, -.38], [
      .43 + .12 * Math.cos(a),
      1.02 + .11 * Math.sin(a),
      -.38 - .05 * Math.sin(a),
    ], .009);
  }
  // Sculpted four-stroke cowling, lower unit, anti-ventilation plate and mounting bracket.
  cabin(g, dark, [[.39, .18, 2.93, 2.51], [.59, .28, 3.05, 2.47], [.91, .28, 3.04, 2.46], [
    1.09,
    .22,
    2.98,
    2.53,
  ], [1.13, .14, 2.94, 2.56]], .72);
  cabin(g, rubber, [[.77, .282, 3.055, 2.46], [.795, .282, 3.055, 2.46]], .72);
  box(g, dark, 0, .25, 2.73, .19, .57, .32);
  box(g, dark, 0, .08, 2.84, .38, .045, .45);
  for (let i = 0; i < 4; i++) box(g, rubber, 0, .85 + i * .035, 3.035, .24, .013, .022);
  batch(g);
  return g;
}
export function yacht() {
  const g = new T.Group();
  planks(hull(g, 3.55, 1.625, 23, 0xcfd3d1));
  // Separate saloon, continuous mullioned glazing and cantilevered aft shade.
  cabin(g, enamel, [[1.54, 2.64, 2.65, -7.8], [2.08, 2.72, 2.63, -7.6]], .18);
  cabin(g, glass, [[2.07, 2.71, 2.60, -7.58], [3.54, 2.47, 2.30, -6.18]], .19);
  for (const side of [-1, 1]) {
    for (const z of [-5.7, -3.3, -.9, 1.39]) {
      tube(g, dark, [side * 2.70, 2.08, z], [side * 2.47, 3.52, z + .36], .052);
    }
    for (const z of [3.9, 6.9]) tube(g, steel, [side * 2.62, 1.59, z + .55], [side * 2.45, 3.62, z], .049);
  }
  const doorFrame = cabin(g, dark, [[1.61, .94, 2.71, 2.55], [3.40, .94, 2.42, 2.26]], .08);
  doorFrame.material.roughness = .36;
  for (const x of [-.44, .44]) {
    const slider = box(g, 0x384b4d, x, 2.52, 2.58, .82, 1.63, .035);
    slider.rotation.x = -.16;
    tube(g, steel, [x * .26, 2.27, 2.66], [x * .26, 2.65, 2.60], .016);
  }
  for (const x of [-1.84, -.68, .68, 1.84]) tube(g, steel, [x, 2.08, 2.615], [x, 3.53, 2.315], .034);
  cabin(g, teak, [[3.54, 2.83, 7.34, -6.95], [3.57, 2.85, 7.37, -6.97]], .18);
  cabin(g, enamel, [[3.57, 2.85, 7.37, -6.97], [3.74, 2.89, 7.38, -6.96], [3.80, 2.82, 7.3, -6.88]], .18);
  cabin(g, enamel, [[3.81, 1.85, .85, -5.49], [4.05, 1.89, .83, -5.36]], .28);
  cabin(g, glass, [[4.05, 1.89, .83, -5.36], [4.74, 1.63, .50, -4.78]], .29);
  cabin(g, enamel, [[4.74, 2.05, 1.46, -5.20], [4.86, 2.06, 1.46, -5.20], [4.91, 1.94, 1.37, -5.1]], .32);
  pole(g, enamel, 0, 5.11, -2.22, .1, .4);
  cabin(g, enamel, [[5.23, .79, -2.06, -2.37], [5.40, .73, -2.08, -2.35]], .2);
  tube(g, steel, [.55, 4.9, -1.52], [.55, 6.12, -1.4], .015);
  const practical = 0xffdfa6;
  for (const x of [-1.73, 1.73]) {
    for (const z of [3.2, 5.5, 6.8]) pole(g, practical, x, 3.535, z, .087, .018);
    for (const z of [5.1, 6.2, 7.3]) {
      box(g, enamel, x * 1.39, 1.76, z, .8, .43, 1.08);
      cushion(g, x * 1.39, 1.98, z, .83, 1.06, .16);
      cushion(g, x * 1.56, 2.03, z, .22, 1.07, .42);
    }
  }
  for (const side of [-1, 1]) {
    const path = stations.slice(1).map((
      [z, r],
    ): Point => [side * 3.55 * r * .95, 2.39 + Math.max(0, -z - .2) ** 2 * 2.74, z * 23]);
    for (let i = 0; i < path.length; i++) {
      const [x, y, z] = path[i];
      if (side === 1 && z > 8) continue;
      tube(g, steel, [x, y - .85, z], [x, y, z], .024);
      if (i && !(side === 1 && z > 8)) {
        tube(g, steel, path[i - 1], path[i], .032);
        const a = path[i - 1];
        tube(g, steel, [a[0], a[1] - .37, a[2]], [x, y - .37, z], .014);
      }
    }
    for (const z of [-3.8, -2.4, -1, .4, 1.8]) {
      const width = z < 0 ? 3.35 : 3.41;
      const pane = oval(g, glass, side * width, .98, z, .055, .16, .49);
      pane.rotation.y = side * (z < 0 ? -.075 : .01);
    }
  }
  const platform = cabin(g, teak, [[.93, 2.68, 11.87, 10.05], [1.05, 2.72, 11.87, 10.05]], .2);
  planks(platform);
  for (let i = 0; i < 3; i++) {
    const step = cabin(g, teak, [[1.02 + i * .17, 1.14, 11.60 - i * .31, 10.14], [
      1.15 + i * .17,
      1.14,
      11.60 - i * .31,
      10.14,
    ]], .07);
    planks(step);
  }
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
