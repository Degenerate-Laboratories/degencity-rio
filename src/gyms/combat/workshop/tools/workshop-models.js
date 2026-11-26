// Original workshop props. Tool concepts from src/tools/{hands,blunt,sharp,
// explosive,nasty}.js in wumpus-torture-simulator (MIT, © 2026 winchxyz).
import * as THREE from 'three';

const steel = 0xb1bdc9, dark = 0x262936, brass = 0xd69b52, red = 0xae3438;
const mats = new Map();
function material(color) {
  if (!mats.has(color))
    mats.set(color, new THREE.MeshStandardMaterial({
      color,
      roughness: color === steel ? .29 : .65,
      metalness: color === steel ? .55 : .06,
    }));
  return mats.get(color);
}

export function toolModel(id) {
  const g = new THREE.Group();
  g.name = id;
  function part(geo, color, x, y, z) {
    const mesh = new THREE.Mesh(geo, material(color));
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  }
  const box = (w, h, d, c, x = 0, y = 0, z = 0) => part(new THREE.BoxGeometry(w, h, d), c, x, y, z);
  const rod = (r, h, c, x = 0, y = 0, z = 0) => part(new THREE.CylinderGeometry(r, r, h, 12), c, x, y, z);
  const oval = (w, h, d, c, x = 0, y = 0, z = 0) => {
    const m = part(new THREE.SphereGeometry(1, 14, 9), c, x, y, z);
    m.scale.set(w, h, d);
    return m;
  };
  if (['slap', 'poke', 'glove', 'squeeze', 'grip'].includes(id)) {
    const color = id === 'glove' ? red : 0xb48662;
    oval(.097, .12, .062, color);
    oval(.043, .069, .042, color, -.078, -.013, .014).rotation.z = -.48;
    for (let i = 0; i < 4; i++) {
      const tall = id === 'slap' || (id === 'poke' && i === 0);
      oval(.024, tall ? .093 : .043, .033, color, (i - 1.5) * .043, tall ? .139 : .085, .008);
    }
    box(.125, .071, .11, dark, 0, -.102, 0);
  } else if (id === 'tickle') {
    rod(.012, .26, brass, 0, -.07);
    for (let i = 0; i < 7; i++)
      for (const sign of [-1, 1]) {
        oval(.025, .071 * (1 - i * .09), .009, 0xc2a1ce, sign * .022, i * .026 + .03).rotation.z =
          -sign * .53;
      }
  } else if (id === 'pan') {
    rod(.019, .29, brass, 0, -.14);
    rod(.135, .035, steel, 0, .12).rotation.x = Math.PI / 2;
    rod(.123, .024, dark, 0, .12, .015).rotation.x = Math.PI / 2;
  } else if (id === 'mallet') {
    rod(.023, .37, brass, 0, -.13);
    rod(.095, .26, dark, 0, .10).rotation.z = Math.PI / 2;
    for (const x of [-.105, .105])
      rod(.098, .022, steel, x, .10).rotation.z = Math.PI / 2;
  } else if (id === 'chicken') {
    oval(.068, .14, .065, 0xffc34f);
    oval(.032, .09, .033, 0xffcd58, 0, .13);
    oval(.056, .055, .052, 0xffc34f, 0, .219);
    box(.073, .023, .047, 0xdf693c, .044, .215);
    oval(.023, .035, .019, red, 0, .274);
    for (const x of [-.021, .021])
      rod(.012, .1, brass, x, -.14);
  } else if (
    id === 'cutter' || id === 'throwing-knife' || id === 'cleaver' || id === 'saw' || id === 'chainsaw') {
    const motor = id === 'chainsaw', saw = motor || id === 'saw';
    const blade = new THREE.Shape();
    const edge = id === 'cleaver' ? [[-.085, -.02], [.095, -.02], [.093, .23], [-.08, .235]] :
      id === 'cutter'             ? [[-.029, 0], [.036, 0], [.065, .22], [.047, .35], [.018, .22]] :
      saw                         ? [[-.066, 0], [.067, 0], [.050, .31], [-.033, .34], [-.060, .31]] :
                                    [[-.030, .01], [.030, .01], [.024, .12], [0, .215], [-.027, .12]];
    blade.moveTo(...edge[0]);
    for (const p of edge.slice(1))
      blade.lineTo(...p);
    blade.closePath();
    part(new THREE.ExtrudeGeometry(blade, {depth: .012, bevelEnabled: false}), steel, 0, 0, 0);
    if (id === 'cutter') g.userData.cutEdge = new THREE.Vector3(...edge[2], .006);
    if (saw)
      for (let i = 0; i < 10; i++) {
        const tooth = box(.018, .019, .016, dark, .057 - i * .0016, i * .029 + .012);
        tooth.rotation.z = .6;
        if (i === 5) {
          tooth.updateMatrix();
          g.userData.cutEdge = new THREE.Vector3(.009,-.0095,0).applyMatrix4(tooth.matrix);
        }
      }
    if (motor) box(.20, .16, .113, 0xcb692e, 0, -.042);
    rod(.026, .135, brass, 0, -.084);
    box(.10, .018, .035, dark);
  } else if (id === 'ball') {
    oval(.20, .20, .20, 0x64528b);
    for (const [x, y] of [[-.038, .04], [.031, .065], [.014, -.022]])
      oval(.016, .019, .009, dark, x, y, .191);
  } else if (id === 'anvil') {
    box(.46, .105, .18, steel, 0, .091);
    box(.19, .13, .12, dark);
    box(.32, .061, .21, steel, 0, -.092);
    part(new THREE.ConeGeometry(.081, .23, 7), steel, .294, .087, 0).rotation.z = -Math.PI / 2;
  } else if (id === 'piano') {
    box(.74, .34, .235, 0x493036, 0, .07);
    box(.72, .042, .31, 0x39292a, 0, -.111, .023);
    for (let i = 0; i < 18; i++) {
      box(.036, .022, .073, 0xe8decb, (i - 8.5) * .038, -.076, .144);
      if (i % 7 !== 2 && i % 7 !== 6) box(.017, .026, .046, dark, (i - 8.05) * .038, -.056, .132);
    }
    for (const x of [-.30, .30])
      box(.045, .17, .05, dark, x, -.209);
  } else if (id === 'acid') {
    oval(.068, .082, .064, 0x99d741);
    rod(.028, .095, 0x8b9b85, 0, .091);
    rod(.032, .019, brass, 0, .138);
    box(.084, .05, .013, 0xf5e9bc, 0, 0, .059);
  } else if (id === 'mine') {
    rod(.148, .046, dark);
    rod(.084, .027, 0xe99736, 0, .029);
  } else if (id === 'grenade') {
    oval(.065, .082, .064, 0x687a53);
    box(.062, .029, .037, brass, 0, .083);
  } else if (id === 'dynamite') {
    for (const x of [-.035, 0, .035])
      rod(.026, .16, red, x);
    box(.112, .037, .061, dark);
  }
  return g;
}

export function disposeToolModel(mesh) {
  mesh.removeFromParent();
  mesh.traverse(o => o.geometry?.dispose());
}
