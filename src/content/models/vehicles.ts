import { Color, Group, MathUtils, type Mesh, type MeshStandardMaterial } from "three";
import { panels, Parts, type Point } from "./parts";

export type VehicleId = "hatchback" | "van" | "response-sedan";

interface VehicleLook {
  width: number;
  length: number;
  wheel: number;
  axle: number;
  shoulder: number;
  roof: number;
  windscreen: readonly [sill: number, roof: number];
  rearGlass: readonly [sill: number, roof: number];
  paint: number;
  side: number;
}

const looks: Record<VehicleId, VehicleLook> = {
  hatchback: {
    width: 1.72, length: 3.9, wheel: 0.29, axle: 1.18, shoulder: 0.83, roof: 1.48,
    windscreen: [0.97, 0.40], rearGlass: [-1.78, -1.32], paint: 0xddd0a9, side: 0xa35c45,
  },
  van: {
    width: 1.96, length: 4.68, wheel: 0.34, axle: 1.44, shoulder: 1.03, roof: 2.10,
    windscreen: [1.47, 0.94], rearGlass: [-2.22, -2.18], paint: 0x7f928e, side: 0x556361,
  },
  "response-sedan": {
    width: 1.86, length: 4.48, wheel: 0.31, axle: 1.38, shoulder: 0.88, roof: 1.47,
    windscreen: [1.00, 0.39], rearGlass: [-1.36, -0.94], paint: 0x4c646c, side: 0x354957,
  },
};

interface DamageParts {
  body: MeshStandardMaterial;
  originalPaint: Color;
  bumper: Group;
  wheel: Group;
  scraped: Group;
  buckled: Group;
  steam: Group;
  hood: Mesh;
  light: MeshStandardMaterial;
}

const damageParts = new WeakMap<Group, DamageParts>();
const fadedPaint = new Color(0x5a4b42);
const warmLamp = new Color(0xf3d7a4);
const brokenLamp = new Color(0x433b38);

export const vehicleDamageThresholds = [0.25, 0.55, 0.85] as const;

export function setVehicleDamage(model: Group, amount: number) {
  const rig = damageParts.get(model);
  if (!rig) return;
  const damage = MathUtils.clamp(Number.isFinite(amount) ? amount : 0, 0, 1);
  const [dented, limping, stalled] = vehicleDamageThresholds;
  rig.body.color.copy(rig.originalPaint).lerp(fadedPaint, damage * 0.21);
  rig.light.color.copy(warmLamp).lerp(brokenLamp, MathUtils.smoothstep(damage, dented, limping));
  rig.scraped.visible = damage >= dented;
  rig.buckled.visible = damage >= limping;
  rig.steam.visible = damage >= stalled;
  rig.bumper.position.y = -0.16 * MathUtils.smoothstep(damage, dented, 1);
  rig.bumper.rotation.z = 0.18 * MathUtils.smoothstep(damage, dented, 1);
  rig.hood.rotation.z = 0.04 * MathUtils.smoothstep(damage, limping, 1);
  rig.wheel.rotation.z = 0.14 * MathUtils.smoothstep(damage, limping, 1);
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return [
    MathUtils.lerp(a[0], b[0], t),
    MathUtils.lerp(a[1], b[1], t),
    MathUtils.lerp(a[2], b[2], t),
  ];
}

function buildCab(car: Group, parts: Parts, id: VehicleId, look: VehicleLook) {
  const lx = look.width * 0.465;
  const ux = look.width * (id === "van" ? 0.438 : 0.38);
  const [front, frontRoof] = look.windscreen;
  const [rear, rearRoof] = look.rearGlass;
  const sill = look.shoulder - 0.02;
  const roof = look.roof;
  const lowerBackLeft: Point = [-lx, sill, rear];
  const lowerBackRight: Point = [lx, sill, rear];
  const lowerFrontLeft: Point = [-lx, sill, front];
  const lowerFrontRight: Point = [lx, sill, front];
  const upperBackLeft: Point = [-ux, roof, rearRoof];
  const upperBackRight: Point = [ux, roof, rearRoof];
  const upperFrontLeft: Point = [-ux, roof, frontRoof];
  const upperFrontRight: Point = [ux, roof, frontRoof];

  parts.mesh(car, panels([
    [lowerFrontLeft, lowerFrontRight, upperFrontRight, upperFrontLeft],
    [lowerBackRight, lowerBackLeft, upperBackLeft, upperBackRight],
    [lowerBackLeft, lowerFrontLeft, upperFrontLeft, upperBackLeft],
    [lowerFrontRight, lowerBackRight, upperBackRight, upperFrontRight],
    [upperBackLeft, upperFrontLeft, upperFrontRight, upperBackRight],
  ]), look.paint, [0, 0, 0]);

  const glass = 0x344b55;
  function endGlass(lowerLeft: Point, lowerRight: Point, upperRight: Point, upperLeft: Point, sign: number) {
    const leftBottom = lerpPoint(lowerLeft, upperLeft, 0.14);
    const rightBottom = lerpPoint(lowerRight, upperRight, 0.14);
    const leftTop = lerpPoint(lowerLeft, upperLeft, 0.9);
    const rightTop = lerpPoint(lowerRight, upperRight, 0.9);
    parts.mesh(car, panels([[
      lerpPoint(leftBottom, rightBottom, 0.055),
      lerpPoint(leftBottom, rightBottom, 0.945),
      lerpPoint(leftTop, rightTop, 0.945),
      lerpPoint(leftTop, rightTop, 0.055),
    ]]), glass, [0, 0, sign * 0.008]);
  }
  endGlass(lowerFrontLeft, lowerFrontRight, upperFrontRight, upperFrontLeft, 1);
  if (id !== "van") endGlass(lowerBackRight, lowerBackLeft, upperBackLeft, upperBackRight, -1);

  for (const side of [-1, 1]) {
    const lowRear = side === -1 ? lowerBackLeft : lowerBackRight;
    const lowFront = side === -1 ? lowerFrontLeft : lowerFrontRight;
    const topRear = side === -1 ? upperBackLeft : upperBackRight;
    const topFront = side === -1 ? upperFrontLeft : upperFrontRight;
    const low = (t: number) => lerpPoint(lerpPoint(lowRear, lowFront, t), lerpPoint(topRear, topFront, t), 0.15);
    const high = (t: number) => lerpPoint(lerpPoint(lowRear, lowFront, t), lerpPoint(topRear, topFront, t), 0.90);
    const ranges = id === "van" ? [[0.66, 0.96]] : [[0.08, 0.42], [0.455, 0.96]];
    for (const [start, end] of ranges) {
      const face = [low(start), low(end), high(end), high(start)];
      if (side > 0) face.reverse();
      parts.mesh(car, panels([face]), glass, [side * 0.008, 0, 0]);
    }
    parts.box(car, [side * (lx + 0.069), sill + 0.12, front - 0.14], [0.167, 0.09, 0.158], 0x364143);
  }
}

function buildWheels(car: Group, parts: Parts, look: VehicleLook) {
  const hubs: Group[] = [];
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const axle = new Group();
      axle.name = `wheel-${front > 0 ? "front" : "rear"}-${side > 0 ? "left" : "right"}`;
      axle.position.set(side * look.width * 0.422, look.wheel, front * look.axle);
      const rolling = new Group();
      rolling.name = "tire-pivot";
      rolling.rotation.z = Math.PI / 2;
      const rimRadius = look.wheel * 0.64;
      parts.cylinder(rolling, [0, 0, 0], look.wheel, look.wheel, 0.22, 0x242728, 12);
      parts.cylinder(rolling, [0, -side * 0.11, 0], rimRadius, rimRadius, 0.027, 0xa1a19b, 10);
      parts.cylinder(rolling, [0, -side * 0.126, 0], rimRadius * 0.59, rimRadius * 0.59, 0.026, 0x5a5d5a, 10);
      parts.cylinder(rolling, [0, -side * 0.147, 0], rimRadius * 0.28, rimRadius * 0.28, 0.025, 0xc9c2ac, 8);
      axle.add(rolling);
      car.add(axle);
      hubs.push(axle);
    }
  }
  return hubs[1];
}

function buildFenders(car: Group, parts: Parts, look: VehicleLook, bodyBottom: number) {
  const end = look.length * 0.4675;
  const archRadius = look.wheel * 1.10;
  const profile: Array<readonly [z: number, height: number]> = [[-end, bodyBottom]];
  for (const center of [-look.axle, look.axle]) {
    profile.push([center - archRadius - 0.026, bodyBottom]);
    for (let sample = 0; sample <= 8; sample++) {
      const angle = Math.PI * sample / 8;
      profile.push([center - archRadius * Math.cos(angle), look.wheel + archRadius * Math.sin(angle)]);
    }
    profile.push([center + archRadius + 0.026, bodyBottom]);
  }
  profile.push([end, bodyBottom]);

  for (const side of [-1, 1]) {
    const x = side * look.width * 0.484;
    const faces: Point[][] = [];
    const stripes: Point[][] = [];
    for (let index = 0; index < profile.length - 1; index++) {
      const [z, y] = profile[index];
      const [nextZ, nextY] = profile[index + 1];
      const panel: Point[] = [[x, y, z], [x, nextY, nextZ], [x, look.shoulder, nextZ], [x, look.shoulder, z]];
      if (side > 0) panel.reverse();
      faces.push(panel);

      const trimHeight = bodyBottom + 0.245;
      const stripe: Point[] = [
        [x, Math.max(y, trimHeight - 0.13), z],
        [x, Math.max(nextY, trimHeight - 0.13), nextZ],
        [x, Math.max(nextY, trimHeight), nextZ],
        [x, Math.max(y, trimHeight), z],
      ];
      if (side > 0) stripe.reverse();
      if (Math.min(y, nextY) < trimHeight) stripes.push(stripe);
    }
    parts.mesh(car, panels(faces), look.paint, [0, 0, 0]);
    parts.mesh(car, panels(stripes), look.side, [side * 0.007, 0, 0]);
    parts.box(car, [side * look.width * 0.441, look.shoulder - 0.033, 0],
      [look.width * 0.093, 0.068, end * 2], look.paint);
  }
}

export function createVehicle(id: VehicleId, damage: number): Group {
  const car = new Group();
  const parts = new Parts();
  const look = looks[id];
  const front = look.length / 2;
  const w = look.width;
  const bodyBottom = look.wheel * 0.68;
  const sill = look.shoulder;
  const body = parts.box(car, [0, (bodyBottom + sill) * 0.5, 0], [w * 0.79, sill - bodyBottom, look.length * 0.935], look.paint);
  body.name = "main shell";
  buildFenders(car, parts, look, bodyBottom);
  for (const side of [-1, 1]) {
    parts.box(car, [side * w * 0.489, sill - 0.139, 0.21], [0.033, 0.029, 0.144], 0x3b4542);
    if (id === "van") parts.box(car, [side * w * 0.461, sill + 0.49, -1.05], [0.02, 0.61, 1.51], 0x718784);
  }

  buildCab(car, parts, id, look);
  const hoodSpan = front - look.windscreen[0];
  const hood = parts.box(car, [0, sill - 0.038, front - hoodSpan / 2], [w * 0.94, 0.11, hoodSpan], look.paint);
  hood.name = "hood";
  parts.box(car, [0, sill - 0.12, front - 0.033], [w * 0.94, 0.24, 0.115], look.paint);
  parts.box(car, [0, sill - 0.16, front + 0.027], [w * 0.33, 0.113, 0.024], 0x383c3a);
  parts.box(car, [0, sill - 0.105, front + 0.04], [w * 0.32, 0.013, 0.015], 0x858279);
  parts.box(car, [0, sill - 0.19, front + 0.04], [w * 0.32, 0.013, 0.015], 0x858279);

  const bumper = new Group();
  bumper.name = "front bumper";
  parts.box(bumper, [0, sill - 0.317, front + 0.016], [w, 0.125, 0.18], look.side);
  parts.box(bumper, [0, sill - 0.308, front + 0.114], [0.37, 0.081, 0.022], 0xe2d6ad);
  car.add(bumper);
  for (const side of [-1, 1]) {
    parts.box(car, [side * w * 0.326, sill - 0.12, front + 0.025], [w * 0.246, 0.163, 0.03], 0x454746);
    parts.box(car, [side * w * 0.305, sill - 0.117, front + 0.044], [w * 0.165, 0.105, 0.029], side > 0 ? 0xf3d7a4 : 0xf0d5a3);
    parts.box(car, [side * w * 0.427, sill - 0.124, front + 0.045], [0.07, 0.1, 0.03], 0xbd7236);
    parts.box(car, [side * w * 0.317, sill - 0.122, -front + 0.01], [w * 0.233, 0.114, 0.033], 0xb64d40);
  }
  parts.box(car, [0, sill - 0.21, -front + 0.038], [w * 0.91, 0.20, 0.1], look.paint);
  parts.box(car, [0, sill - 0.33, -front + 0.007], [w * 0.97, 0.115, 0.148], look.side);
  parts.box(car, [0, sill - 0.16, -front - 0.019], [0.33, 0.084, 0.026], 0xe1d7bd);
  const wheel = buildWheels(car, parts, look);

  if (id === "response-sedan") {
    parts.box(car, [0, look.roof + 0.037, -0.12], [1.10, 0.084, 0.28], 0x363d40);
    parts.box(car, [-0.349, look.roof + 0.063, -0.12], [0.35, 0.106, 0.286], 0xb95143);
    parts.box(car, [0.349, look.roof + 0.063, -0.12], [0.35, 0.106, 0.286], 0x65a9ae);
  }

  const scraped = new Group();
  const buckled = new Group();
  const steam = new Group();
  scraped.name = "scrapes";
  buckled.name = "exposed front panel";
  steam.name = "steam";
  for (let line = 0; line < 3; line++) {
    const scratch = parts.box(scraped, [w * 0.489, bodyBottom + 0.29 + line * 0.061, front - 0.58 - line * 0.071],
      [0.018, 0.018, look.length * 0.13 - line * 0.09], 0x7a6151);
    scratch.rotation.x = 0.09 + line * 0.065;
  }
  const exposed = parts.box(buckled, [w * 0.26, sill - 0.24, front + 0.029], [0.37, 0.047, 0.041], 0x41443d);
  exposed.rotation.z = 0.32;
  for (let puff = 0; puff < 3; puff++) {
    const radius = 0.107 + puff * 0.038;
    parts.sphere(steam, [w * 0.17 - puff * 0.06, sill + 0.15 + puff * 0.147, front - 0.35 - puff * 0.068],
      [radius, radius * 0.72, radius], puff > 0 ? 0x788b87 : 0x9fafa1);
  }
  car.add(scraped, buckled, steam);

  damageParts.set(car, {
    body: body.material, originalPaint: body.material.color.clone(), bumper, wheel,
    scraped, buckled, steam, hood, light: parts.material(0xf3d7a4),
  });
  setVehicleDamage(car, damage);
  return car;
}
