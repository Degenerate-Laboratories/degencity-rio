// A procedural Fly Baby: a small low-wing monoplane, about 6 m long with a 9 m span. Built nose toward -Z so that
// the pilot scene's half turn (as with the helicopter) leaves it flying nose first.
import * as THREE from "three/webgpu";

export function buildFlybaby(): { g: THREE.Group; prop: THREE.Object3D } {
  const g = new THREE.Group();
  const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra });
  const white = mat(0xe6e6eb), red = mat(0xc82828), dark = mat(0x1e1e1e, { roughness: 0.8 });
  const glass = mat(0x3278b4, { transparent: true, opacity: 0.72, roughness: 0.15 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  // Fuselage: a lathe profile (radius, along-axis), laid on its side with the nose toward -Z.
  const profile = [[0, 2.5], [0.2, 2.4], [0.42, 2.0], [0.55, 1.2], [0.55, 0.2], [0.48, -0.9], [0.3, -2.2], [0.14, -3.2], [0, -3.5]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const body = add(new THREE.LatheGeometry(profile, 20), white);
  body.rotation.x = -Math.PI / 2;
  body.scale.x = 0.9;

  // Bubble canopy.
  const canopy = add(new THREE.SphereGeometry(0.5, 16, 12), glass, 0, 0.45, 0.2);
  canopy.scale.set(0.85, 0.7, 1.6);

  // Low wings, a few degrees of dihedral.
  for (const side of [-1, 1]) {
    const wing = add(new THREE.BoxGeometry(4.4, 0.1, 1.4), red, side * 2.2, -0.28, -0.2);
    wing.rotation.z = side * 0.07;
    wing.position.x = side * 2.2;
    wing.position.y = -0.28 + 2.2 * 0.07;
  }

  // Tail: horizontal stabilizer and a swept fin.
  add(new THREE.BoxGeometry(2.6, 0.07, 0.9), red, 0, 0.05, 3.0);
  const fin = add(new THREE.BoxGeometry(0.08, 1.0, 0.9), red, 0, 0.6, 3.05);
  fin.rotation.x = -0.35;

  // Nose spinner and the propeller on its own group, spinning about Z.
  const spinner = add(new THREE.ConeGeometry(0.2, 0.45, 14), dark, 0, 0, -2.7);
  spinner.rotation.x = -Math.PI / 2;
  const prop = new THREE.Group();
  prop.position.set(0, 0, -2.9);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.03), dark);
    blade.position.y = 0.52;
    blade.rotation.y = 0.35;
    arm.add(blade);
    prop.add(arm);
  }
  g.add(prop);

  // Fixed tricycle gear: two main legs under the wings, a nose leg, three small wheels.
  const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 14);
  const wheel = (x: number, z: number) => {
    const w = add(wheelGeo, dark, x, -1.08, z);
    w.rotation.z = Math.PI / 2;
  };
  for (const side of [-1, 1]) {
    const leg = add(new THREE.BoxGeometry(0.07, 0.9, 0.07), dark, side * 0.6, -0.72, -0.5);
    leg.rotation.z = side * -0.25;
    wheel(side * 0.78, -0.5);
  }
  add(new THREE.BoxGeometry(0.06, 0.7, 0.06), dark, 0, -0.78, -1.7);
  wheel(0, -1.7);
  return { g, prop };
}

export function loadPilotPlane() {
  const { g, prop } = buildFlybaby();
  const scene = new THREE.Group();
  g.position.y = 1.3;
  g.rotation.y = Math.PI;
  scene.add(g);
  const frame = {
    g, prop,
    rotorBlur(_n: number) {},
    dispose() {
      const mats = new Set<THREE.Material>();
      g.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => mats.add(x));
      });
      mats.forEach(m => m.dispose());
      g.removeFromParent();
    },
  };
  return { scene, frame };
}
