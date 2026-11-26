// Original daemon bone geometry. Joint names and coordinates come from the
// pinned workshop daemon-male.gltf. End caps and thicknesses use its own skin.
// Shape profiles and all dimensionless offsets below are art direction.
// Bone taxonomy and articulation: OpenStax, Anatomy and Physiology 2e §§8.2, 8.4.
// https://openstax.org/books/anatomy-and-physiology-2e/pages/8-2-bones-of-the-upper-limb
// https://openstax.org/books/anatomy-and-physiology-2e/pages/8-4-bones-of-the-lower-limb
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const vec = () => new THREE.Vector3();
const mix = (a, b, t) => a.clone().lerp(b, t);
const shift = (p, axis, dist) => p.clone().addScaledVector(axis, dist);
const clamp = THREE.MathUtils.clamp;
const DIGITS = ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky'];
const TOES = ['BigToe', 'SmallToe1', 'SmallToe2', 'SmallToe3', 'SmallToe4'];

// The same section coordinates drive shafts, swollen joint surfaces and ridges.
// A loft pinches just behind each joint so adjacent bones stay visually distinct.
const SHAFT = [
  [.016, .08],
  [.036, .73],
  [.078, 1],
  [.15, .79],
  [.28, .51],
  [.55, .43],
  [.73, .46],
  [.85, .63],
  [.92, .92],
  [.968, 1],
  [.986, .64],
  [.992, .08],
];

function axes(start, end, side) {
  const z = vec().subVectors(end, start).normalize();
  const x = side.clone().addScaledVector(z, -side.dot(z)).normalize();
  const y = vec().crossVectors(z, x);
  return { x, y, z };
}

function shaft(name, start, end, side, radius, {
  proximal = 1,
  distal = 1,
  bow = 0,
  ridge = .11,
  condyles = false,
  flat = .84,
  tip = false,
} = {}) {
  const { x, y } = axes(start, end, side);
  const positions = [], uvs = [], indices = [];
  const slices = 12;
  for (let row = 0; row < SHAFT.length; row++) {
    const [t, profile] = SHAFT[row];
    const base = mix(start, end, t);
    const arch = Math.sin(t * Math.PI);
    base.addScaledVector(x, radius * arch * bow);
    const joint = radius * profile * THREE.MathUtils.lerp(proximal, distal, t);
    for (let i = 0; i <= slices; i++) {
      const theta = Math.PI * 2 * i / slices, c = Math.cos(theta), s = Math.sin(theta);
      const ridges = 1 + ridge * Math.cos(3 * theta + t * 2) * arch;
      const notch = condyles ? 1 - .38 * (1 - Math.abs(c)) ** 2 * t ** 4 : 1;
      const p = base.clone().addScaledVector(x, joint * c * ridges);
      p.addScaledVector(y, joint * s * flat * ridges * notch * (tip ? 1 - .50 * t : 1));
      positions.push(p.x, p.y, p.z);
      uvs.push(i / slices, t);
      if (row && i) {
        const d = row * (slices + 1) + i, c0 = d - 1, b = d - slices - 1, a = b - 1;
        indices.push(a, b, d, a, d, c0);
      }
    }
  }
  // Close both small pole rings, including the visible tuft on a terminal phalanx.
  const last = (SHAFT.length - 1) * (slices + 1);
  for (let i = 1; i < slices - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.name = name;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function block(name, center, basis, rx, ry, rz, taper = 0, bevelPower = .73) {
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  geometry.name = name;
  const position = geometry.attributes.position;
  const bevel = (v) => Math.sign(v) * Math.abs(v) ** bevelPower;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i), v = position.getY(i), w = position.getZ(i);
    const point = center.clone().addScaledVector(basis.x, rx * bevel(u) * (1 + taper * w));
    point.addScaledVector(basis.y, ry * bevel(v) * (1 - .14 * u)).addScaledVector(basis.z, rz * bevel(w));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createAppendicularSkeleton({ body, segs, bindFrame, landmark, fittedClouds }) {
  // Record only the donor skin owned by the hands and feet, while the input
  // shell is intact. Later builds can follow any sequence of sever operations.
  const clouds = new Map();
  const inverse = Object.fromEntries(Object.entries(bindFrame).map(([seg, m]) => [seg, m.clone().invert()]));
  if (fittedClouds) {
    for (const [name, cloud] of fittedClouds) {
      const owner = /Toe|Foot/.test(name) ? 'foot' : 'fore';
      const transform = inverse[owner + name[0].toUpperCase()];
      clouds.set(name, cloud.map(p => p.clone().applyMatrix4(transform)));
    }
  } else body.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !['Demon-Arms', 'Demon-Legs'].includes(mesh.material.name)) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      let dominant = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, dominant)) dominant = j;
      }
      const name = mesh.skeleton.bones[skinIndex.getComponent(i, dominant)].name;
      const hand = /^[lr](?:Thumb|Index|Mid|Ring|Pinky)[123]$/.test(name);
      if (!hand && !/^[lr](?:Foot|BigToe|SmallToe[1-4])(?:_2)?$/.test(name)) continue;
      if (!clouds.has(name)) clouds.set(name, []);
      const seg = (hand ? 'fore' : 'foot') + name[0].toUpperCase();
      clouds.get(name).push(
        vec().fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse[seg]),
      );
    }
  });

  // Average the distal patch on a digit to avoid letting one skin vertex steer
  // its tip. The inset leaves clearance between the terminal bone and skin.
  function distalPoint(name, prev, root) {
    const axis = vec().subVectors(root, prev).normalize();
    const cloud = clouds.get(name);
    if (!cloud?.length) {
      // A few humanoid distal controls have no dominant skin weights.
      // Search the adjacent joint's own skin before estimating a tip.
      const proximal = clouds.get(name.replace(/3$/, '2'));
      if (!proximal?.length) return root.clone().addScaledVector(axis, root.distanceTo(prev) * .6);
      return proximal.reduce((best,p) => p.clone().sub(root).dot(axis) > best.clone().sub(root).dot(axis) ? p : best, root).clone();
    }
    const ordered = cloud.map((point) => ({
      point,
      projection: vec().subVectors(point, root).dot(axis),
    }))
      .sort((a, b) => b.projection - a.projection);
    const n = Math.max(1, Math.ceil(ordered.length * .12));
    const tip = vec();
    for (let i = 0; i < n; i++) tip.add(ordered[i].point);
    return mix(root, tip.divideScalar(n), .83);
  }

  function digitWidth(name, a, b) {
    const delta = vec().subVectors(b, a), span = delta.length(), axis = delta.clone().normalize();
    const radii = [];
    for (const point of clouds.get(name) ?? []) {
      const offset = vec().subVectors(point, a);
      const t = offset.dot(axis);
      if (t >= -span * .15 && t <= span * 1.15) radii.push(offset.addScaledVector(axis, -t).length());
    }
    radii.sort((x, y) => x - y);
    return clamp((radii[Math.floor(radii.length / 2)] ?? span * .25) * .62, span * .10, span * .34);
  }

  return function buildLimbBones(seg) {
    if (!/^(arm|fore|leg|shin|foot)[LR]$/.test(seg)) return [];
    const side = seg.slice(-1), prefix = side.toLowerCase(), bones = [];
    const joint = (key) => landmark(seg, prefix + key);
    const size = segs.get(seg).r;
    const worldAxis = (x, y, z) => new THREE.Vector3(x, y, z).transformDirection(inverse[seg]);
    const lateral = worldAxis(side === 'L' ? 1 : -1, 0, 0);
    const forward = worldAxis(0, 0, 1);
    function addShaft(name, a, b, axis, radius, options) {
      bones.push(shaft(name + ' ' + side, a, b, axis, radius, options));
    }
    function addBlock(name, center, basis, width, depth, length, taper) {
      bones.push(block(name + ' ' + side, center, basis, width, depth, length, taper));
    }
    function phalanx(digit, label, a, b, guide, weightedJoint, last = false) {
      const width = digitWidth(prefix + weightedJoint, a, b);
      addShaft(digit + ' ' + label + ' phalanx', a, b, guide, width, {
        proximal: 1.05,
        distal: last ? .68 : .90,
        flat: .79,
        tip: last,
        condyles: !last,
      });
    }

    // Articular surfaces overlap the end of the shaft and bridge the measured
    // pivot as it flexes. Each finished bone remains a single named geometry.
    function jointForm(center, basis, width, depth, length) {
      return block('', center, basis, size * width, size * depth, size * length, 0, 1);
    }
    function assembled(name, components) {
      const geo = mergeGeometries(components);
      for (const component of components) component.dispose();
      geo.name = name + ' ' + side;
      bones.push(geo);
    }

    if (seg.startsWith('arm')) {
      const shoulder = joint('ShldrBend'), elbow = joint('ForearmBend');
      const hinge = worldAxis(0, 1, 0);
      const basis = axes(shoulder, elbow, hinge);
      const shoulderHead = mix(shoulder, elbow, .035);
      const elbowJoint = mix(shoulder, elbow, .987);
      assembled('humerus', [
        shaft('', mix(shoulder, elbow, .04), mix(shoulder, elbow, .975), hinge, size * .40, {
          proximal: 1.02,
          distal: .90,
          bow: .21,
          ridge: .17,
          condyles: true,
        }),
        jointForm(shoulderHead, basis, .42, .40, .38),
        jointForm(shift(elbowJoint, hinge, size * .135), basis, .18, .22, .20),
        jointForm(shift(elbowJoint, hinge, -size * .135), basis, .17, .20, .17),
      ]);
    } else if (seg.startsWith('fore')) {
      const elbow = joint('ForearmBend'), wrist = joint('Hand'), mid = joint('Mid1');
      const basis = axes(wrist, mid, vec().subVectors(joint('Index1'), joint('Pinky1')));
      const spread = joint('Index1').distanceTo(joint('Pinky1'));
      const palm = wrist.distanceTo(mid);
      const radial = basis.x;
      const hinge = worldAxis(0, 1, 0);
      const basisElbow = axes(elbow, wrist, hinge);
      const radialHead = shift(elbow, hinge, size * .20).addScaledVector(radial, size * .08);
      const ulnaHead = shift(elbow, hinge, -size * .17).addScaledVector(radial, -size * .11);
      assembled('radius', [
        shaft('', radialHead, shift(wrist, radial, spread * .17), radial, size * .28, {
          proximal: .79,
          distal: 1.22,
          bow: .57,
        }),
        jointForm(mix(radialHead, wrist, .028), basisElbow, .19, .20, .13),
      ]);
      assembled('ulna', [
        shaft('', ulnaHead, shift(wrist, radial, -spread * .16), radial, size * .29, {
          proximal: 1.04,
          distal: .74,
          bow: -.45,
        }),
        jointForm(shift(ulnaHead, radial, -size * .08), basisElbow, .20, .24, .28),
      ]);

      const rows = [['scaphoid', 'lunate', 'triquetrum', 'pisiform'], [
        'trapezium',
        'trapezoid',
        'capitate',
        'hamate',
      ]];
      for (const [row, names] of rows.entries()) {
        names.forEach((name, i) => {
          const center = shift(mix(wrist, mid, row ? .245 : .075), radial, (.30 - .2 * i) * spread);
          center.addScaledVector(basis.y, name === 'pisiform' ? -.12 * spread : 0);
          addBlock(name, center, basis, spread * .10, spread * .115, palm * .082, i % 2 ? -.18 : .16);
        });
      }
      DIGITS.forEach((digit, i) => {
        const j1 = joint(digit + '1'), j2 = joint(digit + '2'), j3 = joint(digit + '3');
        const tip = distalPoint(prefix + digit + '3', j2, j3);
        if (i === 0) {
          addShaft('thumb metacarpal', j1, j2, radial, digitWidth(prefix + 'Thumb1', j1, j2), { bow: .09 });
          phalanx('thumb', 'proximal', j2, j3, radial, 'Thumb2');
        } else {
          const carpal = mix(joint('Carpal' + i), j1, .24);
          addShaft(digit.toLowerCase() + ' metacarpal', carpal, j1, radial, spread * .095, {
            distal: 1.12,
            bow: .18,
          });
          phalanx(digit.toLowerCase(), 'proximal', j1, j2, radial, digit + '1');
          phalanx(digit.toLowerCase(), 'middle', j2, j3, radial, digit + '2');
        }
        phalanx(digit.toLowerCase(), 'distal', j3, tip, radial, digit + '3', true);
      });
    } else if (seg.startsWith('leg')) {
      const hip = joint('ThighBend'), knee = joint('Shin');
      const basis = axes(hip, knee, lateral);
      const outerHip = shift(mix(hip, knee, .122), lateral, size * .57);
      const kneeJoint = mix(hip, knee, .971);
      assembled('femur', [
        jointForm(hip, basis, .34, .33, .34),
        shaft('', hip, outerHip, forward, size * .295, { proximal: .96, distal: 1.20, flat: .93 }),
        jointForm(outerHip, basis, .29, .31, .38),
        shaft('', outerHip, kneeJoint, lateral, size * .43, { proximal: .84, distal: 1.02, bow: .36, ridge: .17 }),
        jointForm(shift(kneeJoint, lateral, size * .205), basis, .23, .31, .28),
        jointForm(shift(kneeJoint, lateral, -size * .205), basis, .24, .33, .30),
      ]);
    } else if (seg.startsWith('shin')) {
      const knee = joint('Shin'), ankle = joint('Foot');
      const basis = axes(knee, ankle, lateral);
      addShaft(
        'tibia',
        shift(knee, lateral, -size * .06),
        shift(ankle, lateral, -size * .15),
        lateral,
        size * .40,
        { proximal: 1.27, distal: .91, bow: -.20, condyles: true },
      );
      addShaft(
        'fibula',
        mix(shift(knee, lateral, size * .44), ankle, .065),
        shift(ankle, lateral, size * .20),
        lateral,
        size * .18,
        { proximal: 1.10, distal: 1.04, bow: .37 },
      );
      addBlock('patella', shift(knee, forward, size * .53), basis, size * .32, size * .16, size * .37, -.35);
    } else {
      const ankle = joint('Foot'), ball = joint('Toe');
      const basis = axes(ankle, ball, vec().subVectors(joint('SmallToe4'), joint('BigToe')));
      const width = joint('SmallToe4').distanceTo(joint('BigToe'));
      const instep = ankle.distanceTo(ball);
      // Follow the daemon's raised heel rather than a human plantigrade footprint.
      const heelCloud = clouds.get(prefix + 'Foot');
      const back = forward.clone().negate();
      const heelEdge = heelCloud.reduce((best, p) => p.dot(back) > best.dot(back) ? p : best);
      const heel = shift(mix(ankle, heelEdge, .44), basis.z, instep * .065);
      addBlock('talus', mix(ankle, ball, .075), basis, width * .21, width * .15, instep * .145, -.12);
      addBlock('calcaneus', heel, basis, width * .20, width * .18, instep * .144, .22);
      addBlock(
        'navicular',
        shift(mix(ankle, ball, .28), basis.x, -width * .09),
        basis,
        width * .22,
        width * .13,
        instep * .092,
        .17,
      );
      addBlock(
        'cuboid',
        shift(mix(ankle, ball, .37), basis.x, width * .16),
        basis,
        width * .16,
        width * .16,
        instep * .13,
        -.13,
      );
      const wedges = ['medial cuneiform', 'intermediate cuneiform', 'lateral cuneiform'];
      wedges.forEach((name, i) =>
        addBlock(
          name,
          shift(mix(ankle, ball, .425), basis.x, (i - 1.3) * width * .15),
          basis,
          width * .09,
          width * .135,
          instep * .09,
          (1 - i) * .21,
        )
      );

      TOES.forEach((toe, i) => {
        const first = joint(toe), second = joint(toe + '_2');
        const tip = distalPoint(prefix + toe + '_2', first, second);
        const name = i ? 'toe ' + (i + 1) : 'hallux';
        const base = mix(ankle, first, .49);
        addShaft(name + ' metatarsal', base, first, basis.x, width * (i === 0 ? .091 : .076), {
          proximal: 1.05,
          distal: .92,
          bow: .18,
        });
        phalanx(name, 'proximal', first, second, basis.x, toe);
        // The donor has two controls per toe; split the last measured span for
        // the workshop's lesser-toe middle and distal articulations.
        const terminal = i ? mix(second, tip, .51) : second;
        if (i) phalanx(name, 'middle', second, terminal, basis.x, toe + '_2');
        phalanx(name, 'distal', terminal, tip, basis.x, toe + '_2', true);
      });
    }
    return bones;
  };
}
