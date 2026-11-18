import {
  DataTexture, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace,
} from "three";
import { Parts, type Point } from "./parts";

export type BuildingId = "oficina-sol" | "radio-horizonte" | "posto-azul" | "mare-alta";

const glyphs: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  "7": [31, 1, 2, 4, 8, 8, 8], "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 1, 14], ".": [0, 0, 0, 0, 0, 4, 4],
};

function labelTexture(label: string, background: number, foreground: number) {
  const width = label.length * 6 + 3;
  const height = 11;
  const bytes = new Uint8Array(width * height * 4);
  function pixel(x: number, y: number, color: number) {
    const index = ((height - 1 - y) * width + x) * 4;
    bytes[index] = color >> 16 & 255;
    bytes[index + 1] = color >> 8 & 255;
    bytes[index + 2] = color & 255;
    bytes[index + 3] = 255;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixel(x, y, background);
  }
  for (const [index, letter] of [...label].entries()) {
    const xOrigin = 2 + index * 6;
    const strokes = glyphs[letter.normalize("NFD")[0]];
    strokes?.forEach((row, y) => {
      for (let col = 0; col < 5; col++) {
        if (row & (16 >> col)) pixel(xOrigin + col, 3 + y, foreground);
      }
    });
    if (letter === "Á" || letter === "É") {
      pixel(xOrigin + 2, 2, foreground);
      pixel(xOrigin + 3, 1, foreground);
    }
  }
  const map = new DataTexture(bytes, width, height);
  map.magFilter = NearestFilter;
  map.minFilter = NearestFilter;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function sign(
  building: Group, parts: Parts, label: string, position: Point, width: number,
  height: number, background: number, text: number,
) {
  const [x, y, z] = position;
  parts.box(building, position, [width + 0.09, height + 0.10, 0.102], background);
  const face = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
    map: labelTexture(label, background, text),
  }));
  face.position.set(x, y, z + 0.052);
  building.add(face);
}

function shutter(
  building: Group, parts: Parts, x: number, width: number, height: number,
  z: number, fill: number, trim: number,
) {
  parts.box(building, [x, height * 0.5 + 0.12, z], [width, height, 0.18], 0x43434a);
  parts.box(building, [x, height * 0.5 + 0.12, z + 0.10], [width - 0.13, height - 0.12, 0.06], fill);
  const count = Math.floor(height / 0.142);
  parts.boxes(building, Array.from({ length: count }, (_, index) => [
    [x, 0.24 + index * 0.141, z + 0.138], [width - 0.15, 0.030, 0.025],
  ]), trim);
}

function windowFrame(
  building: Group, parts: Parts, position: Point, width: number, height: number,
  frame: number, glass: number,
) {
  const [x, y, z] = position;
  parts.box(building, position, [width, height, 0.14], frame);
  parts.box(building, [x, y, z + 0.087], [width - 0.13, height - 0.14, 0.04], glass);
  parts.box(building, [x + 0.1, y, z + 0.117], [0.043, height - 0.16, 0.023], frame);
  parts.box(building, [x, y - height * 0.5, z + 0.077], [width + 0.14, 0.065, 0.186], frame);
}

function tiles(building: Group, parts: Parts, z: number, width: number, color: number) {
  parts.box(building, [0, 0.51, z], [width, 0.96, 0.12], color);
  const columns = Math.floor(width / 0.28);
  parts.boxes(building, Array.from({ length: columns }, (_, index) => [
    [-width * 0.5 + (index + 0.5) * width / columns, 0.51, z + 0.063], [0.016, 0.95, 0.01],
  ]), 0xb4ac91);
  parts.boxes(building, Array.from({ length: 3 }, (_, index) => [
    [0, 0.24 + index * 0.245, z + 0.065], [width, 0.013, 0.014],
  ]), 0xb4ac91);
}

function shade(building: Group, parts: Parts, x: number, y: number, z: number, width: number, a: number, b: number) {
  const canopy = new Group();
  canopy.position.set(x, y, z);
  canopy.rotation.x = 0.15;
  const stripes = 9;
  for (let stripe = 0; stripe < stripes; stripe++) {
    const localX = ((stripe + 0.5) / stripes - 0.5) * width;
    const tint = stripe % 2 ? a : b;
    parts.box(canopy, [localX, 0, 0.47], [width / stripes, 0.11, 1.08], tint);
    parts.box(canopy, [localX, -0.078, 0.99], [width / stripes, 0.23, 0.07], tint);
  }
  building.add(canopy);
}

function createGarage(parts: Parts, building: Group) {
  parts.box(building, [0, 0.06, 0.19], [8.32, 0.12, 5.9], 0xab9a8a);
  parts.box(building, [0, 1.82, 0], [7.92, 3.52, 5.35], 0xc5b6a1);
  parts.box(building, [0, 3.53, 0.03], [8.02, 0.26, 5.48], 0x8a8271);
  parts.box(building, [0, 3.09, 2.71], [7.88, 0.55, 0.17], 0x586e66);
  tiles(building, parts, 2.73, 7.95, 0x65766c);
  shutter(building, parts, -0.88, 4.37, 2.55, 2.79, 0xb67844, 0x8f644c);
  windowFrame(building, parts, [2.63, 1.67, 2.8], 1.14, 1.61, 0x555f5e, 0x6d7d70);
  parts.box(building, [2.65, 0.47, 2.91], [0.84, 0.55, 0.43], 0x4b6b80);
  parts.box(building, [2.66, 0.78, 2.93], [0.94, 0.12, 0.55], 0x657e84);
  sign(building, parts, "OFICINA SOL", [-0.69, 3.13, 2.83], 3.30, 0.46, 0x4c6663, 0xf0ddaa);
  for (const side of [-1, 1]) {
    parts.box(building, [side * 3.45, 2.88, 2.88], [0.46, 0.12, 0.31], 0x596368);
    parts.box(building, [side * 3.45, 2.80, 2.91], [0.36, 0.055, 0.215], 0xe5b469);
  }
  parts.box(building, [2.98, 3.86, -1.53], [0.68, 0.5, 0.55], 0xd1bc9b);
}

function createRadio(parts: Parts, building: Group) {
  parts.box(building, [0, 0.07, 0.1], [8.34, 0.14, 6.1], 0xb1a293);
  parts.box(building, [0, 3.7, -0.10], [8.05, 7.18, 5.83], 0xcbb7a5);
  parts.box(building, [0, 7.29, -0.07], [8.31, 0.25, 6.03], 0xa29288);
  parts.box(building, [0, 3.0, 2.87], [8.08, 0.34, 0.25], 0xc0a88a);
  tiles(building, parts, 2.88, 8.04, 0x537970);
  shutter(building, parts, -2.08, 2.96, 2.63, 2.94, 0x6e827e, 0x465b57);
  const door = parts.box(building, [2.45, 1.21, 2.96], [1.07, 2.3, 0.16], 0x4b5a56);
  door.name = "side entry";
  parts.box(building, [2.77, 1.12, 3.06], [0.12, 0.067, 0.085], 0xb6a475);
  windowFrame(building, parts, [0.14, 4.86, 2.91], 4.42, 2.18, 0x497169, 0xc6a36e);
  for (const x of [-3.05, 3.22]) {
    windowFrame(building, parts, [x, 5.23, 2.93], 0.93, 1.72, 0x787e72, 0x698180);
    parts.box(building, [x, 6.26, 2.97], [1.12, 0.13, 0.23], 0xa99a85);
    parts.box(building, [x, 4.06, 3.0], [0.63, 0.37, 0.45], 0xa8ac9c);
  }
  sign(building, parts, "RÁDIO HORIZONTE", [0.15, 6.58, 2.93], 5.01, 0.63, 0x376762, 0xf2dfac);
  sign(building, parts, "FM 87.9", [2.43, 2.64, 2.96], 1.33, 0.28, 0x496c64, 0xe8c976);
  parts.box(building, [2.35, 7.63, -1.62], [1.35, 0.54, 1.32], 0xb6b099);
  parts.cylinder(building, [-2.06, 8.23, -0.61], 0.042, 0.058, 1.86, 0x595855, 6);
  parts.box(building, [-2.06, 8.96, -0.62], [1.06, 0.049, 0.15], 0x666a64);
}

function createKiosk(parts: Parts, building: Group) {
  parts.box(building, [0, 0.065, 0.24], [5.38, 0.13, 4.14], 0xbaa999);
  parts.box(building, [0, 1.4, -0.21], [4.8, 2.68, 3.24], 0xcaba9c);
  parts.box(building, [0, 2.85, -0.20], [5.18, 0.25, 3.64], 0x4d6d62);
  parts.box(building, [0, 1.57, 1.435], [3.74, 1.36, 0.16], 0x414c44);
  parts.box(building, [0, 1.04, 1.59], [3.92, 0.095, 0.46], 0x969789);
  parts.box(building, [0, 0.53, 1.46], [4.58, 0.9, 0.125], 0x688b79);
  parts.boxes(building, Array.from({ length: 10 }, (_, index) => [
    [-2.07 + index * 0.459, 0.51, 1.534], [0.025, 0.87, 0.012],
  ]), 0x506e61);
  for (const x of [-1.31, -0.96, -0.61, -0.22, 0.18, 0.54, 0.9, 1.28]) {
    const color = x < 0 ? 0xc9945b : 0x8baa7e;
    parts.box(building, [x, 1.38, 1.53], [0.105, 0.28, 0.13], color);
  }
  shade(building, parts, 0, 2.36, 1.47, 4.92, 0x89a98c, 0x5e8774);
  sign(building, parts, "POSTO AZUL", [0, 2.73, 1.67], 2.80, 0.36, 0x446687, 0xf1dca8);
  parts.box(building, [0, 2.94, -0.29], [3.16, 0.07, 2.7], 0x708778);
  parts.box(building, [1.63, 0.69, 1.57], [0.54, 0.45, 0.12], 0x9db9a7);
  sign(building, parts, "GELADO", [1.63, 0.73, 1.66], 0.47, 0.12, 0x60826e, 0xe7d9b6);
}

function createClub(parts: Parts, building: Group) {
  parts.box(building, [0, 0.08, 0.18], [10.04, 0.16, 6.68], 0xa29286);
  parts.box(building, [0, 2.25, -0.06], [9.71, 4.38, 6.03], 0xc6b39d);
  parts.box(building, [0, 4.42, -0.02], [9.92, 0.22, 6.26], 0x948678);
  const doorZ = 3.063;
  for (const x of [-0.49, 0.49]) {
    windowFrame(building, parts, [x, 1.3, doorZ], 0.90, 2.44, 0x514c54, 0x343f49);
    parts.box(building, [x * 0.37, 1.19, doorZ + 0.16], [0.064, 0.45, 0.05], 0x9b8b79);
  }
  for (const x of [-2.69, 2.69]) {
    parts.box(building, [x, 1.8, 3.05], [2.54, 2.33, 0.20], 0xb3a088);
    parts.boxes(building, Array.from({ length: 6 }, (_, index) => [
      [x - 1.0 + index * 0.40, 1.8, 3.175], [0.15, 2.34, 0.115],
    ]), 0x9c8a79);
  }
  parts.box(building, [0, 2.81, 3.33], [4.26, 0.22, 1.11], 0x6b5354);
  parts.box(building, [0, 2.82, 3.897], [4.21, 0.07, 0.035], 0xd47759);
  sign(building, parts, "MARÉ ALTA", [0, 3.66, 3.16], 4.52, 0.64, 0x8a584f, 0xf4c98f);
  parts.box(building, [3.82, 4.76, -1.65], [1.32, 0.49, 1.42], 0x9f9389);
}

const builders: Record<BuildingId, (parts: Parts, building: Group) => void> = {
  "mare-alta": createClub,
  "oficina-sol": createGarage,
  "posto-azul": createKiosk,
  "radio-horizonte": createRadio,
};

export function createBuilding(id: BuildingId): Group {
  const building = new Group();
  builders[id](new Parts(), building);
  return building;
}
