import { Group, TorusGeometry } from "three";
import { Parts, taperedShape, type Point } from "./parts";

export type CharacterId = "lia" | "bia" | "davi" | "renata";

interface Look {
  skin: number;
  top: number;
  trim: number;
  trousers: number;
  shoes: number;
  hair: number;
  shoulders: number;
  height: number;
}

const looks: Record<CharacterId, Look> = {
  lia: {
    skin: 0x9f6349, top: 0xaf4c3f, trim: 0xe8ae95, trousers: 0x443c42,
    shoes: 0xe1d5c0, hair: 0x392420, shoulders: 0.43, height: 1.00,
  },
  bia: {
    skin: 0x88503c, top: 0xd0963f, trim: 0xe4ad55, trousers: 0x9f8258,
    shoes: 0xe9c89b, hair: 0x352524, shoulders: 0.47, height: 1.025,
  },
  davi: {
    skin: 0xa86648, top: 0xe5cfaa, trim: 0xf5e2bc, trousers: 0x4d5339,
    shoes: 0x3f3027, hair: 0x3c322d, shoulders: 0.51, height: 1.065,
  },
  renata: {
    skin: 0xc18456, top: 0x344359, trim: 0x68798a, trousers: 0x584540,
    shoes: 0x392f2f, hair: 0x392827, shoulders: 0.44, height: 1.03,
  },
};

function buildHead(character: Group, parts: Parts, id: CharacterId, look: Look) {
  parts.cylinder(character, [0, 1.48, 0], 0.066, 0.079, 0.15, look.skin);
  parts.mesh(character, taperedShape([
    [1.51, 0.12, 0.14],
    [1.56, 0.207, 0.197],
    [1.68, 0.233, 0.225],
    [1.755, 0.166, 0.17],
  ], 12), look.skin, [0, 0, 0]);
  parts.sphere(character, [0, 1.654, 0.107], [0.026, 0.026, 0.035], look.skin);
  parts.box(character, [0, 1.602, 0.091], [0.056, 0.011, 0.015], 0x754639);
  for (const side of [-1, 1]) {
    parts.sphere(character, [side * 0.112, 1.644, 0], [0.025, 0.038, 0.019], look.skin);
    parts.box(character, [side * 0.044, 1.674, 0.106], [0.028, 0.011, 0.011], 0x332528);
    const brow = parts.box(character, [side * 0.045, 1.695, 0.107], [0.035, 0.009, 0.013], look.hair);
    brow.rotation.z = side * 0.13;
  }

  parts.sphere(character, [0, 1.735, -0.025], [0.123, 0.086, 0.121], look.hair, 10);
  if (id === "lia") {
    for (let cluster = 0; cluster < 8; cluster++) {
      const angle = cluster * Math.PI / 4;
      parts.sphere(character, [Math.cos(angle) * 0.091, 1.771, Math.sin(angle) * 0.074], [0.046, 0.047, 0.043], cluster % 2 ? 0x503129 : look.hair);
    }
  } else if (id === "bia") {
    for (const side of [-1, 1]) {
      for (let section = 0; section < 5; section++) {
        parts.sphere(character, [side * (0.101 + section * 0.008), 1.722 - section * 0.061, 0.018 + section * 0.021],
          [0.043 - section * 0.004, 0.048, 0.035], section % 2 ? 0x513429 : look.hair);
      }
    }
  } else if (id === "davi") {
    parts.sphere(character, [-0.037, 1.754, 0.023], [0.101, 0.042, 0.102], 0x554b42);
    for (const side of [-1, 1]) {
      parts.box(character, [side * 0.098, 1.676, 0.015], [0.031, 0.068, 0.075], 0x918070);
    }
    parts.sphere(character, [0, 1.573, 0.075], [0.058, 0.042, 0.045], 0x6d584b);
  } else {
    parts.sphere(character, [0, 1.695, -0.151], [0.083, 0.065, 0.068], look.hair);
    const lock = parts.sphere(character, [0.081, 1.725, 0.06], [0.041, 0.062, 0.065], 0x4f3329);
    lock.rotation.z = -0.49;
  }

  if (id === "lia" || id === "bia") {
    for (const side of [-1, 1]) {
      const earring = parts.mesh(character, new TorusGeometry(0.017, 0.0045, 5, 10), 0xd4a65e,
        [side * 0.122, 1.612, 0.018]);
      earring.rotation.y = side * 0.42;
    }
  }
}

function buildClothing(character: Group, parts: Parts, id: CharacterId, look: Look) {
  const waist = id === "bia" || id === "davi" ? 0.31 : 0.28;
  parts.mesh(character, taperedShape([
    [0.87, waist + 0.02, 0.23],
    [1.00, waist, 0.23],
    [1.27, look.shoulders - 0.05, 0.265],
    [1.44, look.shoulders, 0.252],
    [1.49, 0.20, 0.182],
  ]), look.top, [0, 0, 0]);
  parts.box(character, [0, 0.897, 0.117], [waist * 0.87, 0.035, 0.026], 0x4a3832);
  parts.box(character, [0, 0.897, 0.132], [0.043, 0.022, 0.014], 0xc3a47b);
  const closure = parts.box(character, [0, 1.23, 0.128], [0.025, 0.39, 0.023], look.trim);
  closure.rotation.x = 0.025;

  for (const side of [-1, 1]) {
    const legX = side * 0.095;
    const leg = parts.mesh(character, taperedShape([
      [0.1, 0.133, 0.143],
      [0.42, 0.151, 0.174],
      [0.73, 0.172, 0.217],
      [0.90, 0.18, 0.219],
    ]), look.trousers, [legX, 0, 0]);
    leg.rotation.z = side * -0.04;
    parts.box(character, [side * 0.105, 0.022, 0.036], [0.15, 0.044, 0.268], 0x413b3c);
    parts.mesh(character, taperedShape([
      [0.034, 0.151, 0.264],
      [0.083, 0.143, 0.244],
      [0.131, 0.108, 0.159],
    ]), look.shoes, [side * 0.105, 0, 0.035]);

    const arm = new Group();
    arm.name = side > 0 ? "left-arm" : "right-arm";
    arm.position.set(side * look.shoulders * 0.45, 1.422, 0.006);
    arm.rotation.z = side * 0.18;
    const cuff = id === "lia" || id === "renata" ? -0.41 : -0.20;
    parts.mesh(arm, taperedShape([
      [cuff, 0.103, 0.11],
      [-0.11, 0.144, 0.156],
      [0.008, 0.14, 0.149],
      [0.036, 0.084, 0.112],
    ]), look.top, [0, 0, 0]);
    parts.cylinder(arm, [0, cuff, 0], 0.055, 0.052, 0.036, look.trim);
    const forearmLength = cuff + 0.45;
    parts.cylinder(arm, [0, cuff - forearmLength * 0.5 - 0.012, 0.008], 0.05, 0.038, forearmLength, look.skin);
    parts.sphere(arm, [0, -0.486, 0.014], [0.047, 0.062, 0.042], look.skin);
    character.add(arm);
  }
}

function addAccessories(character: Group, parts: Parts, id: CharacterId) {
  if (id === "lia") {
    for (const z of [-0.129, 0.146]) {
      const strap = parts.box(character, [0.016, 1.245, z], [0.048, 0.55, 0.026], 0x526553);
      strap.rotation.z = -0.55;
    }
    const bag = new Group();
    bag.name = "courier bag";
    bag.position.set(-0.184, 0.982, 0.114);
    bag.rotation.z = -0.21;
    parts.box(bag, [0, 0, 0], [0.22, 0.24, 0.103], 0x557a5b);
    parts.box(bag, [0, 0.051, 0.06], [0.235, 0.13, 0.029], 0x819378);
    parts.box(bag, [0.037, 0.015, 0.081], [0.035, 0.042, 0.016], 0xc7b394);
    character.add(bag);
  } else if (id === "bia") {
    const headset = parts.mesh(character, new TorusGeometry(0.105, 0.015, 6, 14, Math.PI * 1.4), 0x3c3c3e, [0, 1.441, 0.008]);
    headset.rotation.set(Math.PI / 2, 0, 0.77);
    for (const side of [-1, 1]) {
      parts.sphere(character, [side * 0.103, 1.407, 0.082], [0.045, 0.055, 0.036], 0x323438);
    }
  } else if (id === "davi") {
    const chain = parts.mesh(character, new TorusGeometry(0.075, 0.004, 6, 14, Math.PI), 0xdca953, [0, 1.43, 0.103]);
    chain.rotation.z = Math.PI;
  } else {
    const notebook = new Group();
    notebook.position.set(-0.116, 1.035, 0.159);
    notebook.rotation.z = -0.16;
    parts.box(notebook, [0, 0, 0], [0.175, 0.255, 0.034], 0x566572);
    parts.box(notebook, [0.002, -0.001, 0.022], [0.149, 0.233, 0.012], 0x9e9180);
    parts.boxes(notebook, Array.from({ length: 6 }, (_, index) => [
      [-0.066 + index * 0.026, 0.119, 0.029] as Point, [0.013, 0.029, 0.012] as Point,
    ]), 0x2a3645);
    character.add(notebook);
  }
}

export function createCharacter(id: CharacterId): Group {
  const character = new Group();
  const parts = new Parts();
  const look = looks[id];
  buildClothing(character, parts, id, look);
  buildHead(character, parts, id, look);
  addAccessories(character, parts, id);
  character.scale.setScalar(look.height);
  return character;
}
