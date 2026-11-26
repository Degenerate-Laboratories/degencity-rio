// Fantasy daemon circulation for the workshop. Both flow channels follow the
// pinned donor's joints, segment sizes and digit controls. Branching patterns,
// colours and relative diameters are visual design, independent of human vessels.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_CHANNEL_TEARS } from './circulation.js';

const kinds = ['supply', 'return'];
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const nearestPoint = new THREE.Line3();
const radialSides = 9;

const mainChild = { pelvis: 'torso', torso: 'head' };
for (const side of ['L', 'R']) {
  mainChild['arm' + side] = 'fore' + side;
  mainChild['leg' + side] = 'shin' + side;
  mainChild['shin' + side] = 'foot' + side;
}

export function createDaemonVessels({ segs, bindFrame, landmark, measure }) {
  const inverse = Object.fromEntries(Object.entries(bindFrame).map(([seg, m]) => [seg, m.clone().invert()]));
  const segments = new Map();
  const borders = new Map();
  const walls = new Map();
  const caps = new WeakMap();
  const probeMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const portMats = {
    supply: new THREE.MeshStandardMaterial({ color: 0x942c33, roughness: .33, side: THREE.DoubleSide }),
    return: new THREE.MeshStandardMaterial({ color: 0x594469, roughness: .36, side: THREE.DoubleSide }),
    lumen: new THREE.MeshStandardMaterial({ color: 0x340b21, roughness: .23, side: THREE.DoubleSide }),
  };

  // Ball-joint routes pass through the actual pivot. Hinges can keep the two
  // ports apart along their invariant rotation axis at every flexion angle.
  function anchor(owner, child, kind) {
    const s = segs.get(child);
    const p = s.a.clone();
    if (/^(fore|shin|foot)/.test(child)) {
      const x = vec(1, 0, 0).transformDirection(bindFrame[child]);
      p.addScaledVector(x, (kind === 'supply' ? 1 : -1) * s.r * .19);
    }
    return p.applyMatrix4(inverse[owner]);
  }

  function build(seg) {
    if (segments.has(seg)) return segments.get(seg);
    const s = segs.get(seg);
    const routes = [], geometry = {}, surfaces = {};
    const start = s.a.clone().applyMatrix4(inverse[seg]);
    const end = s.b.clone().applyMatrix4(inverse[seg]);
    const station = (t, x, y) => start.clone().lerp(end, t).add(vec(x * s.r, y * s.r, 0));
    const isCore = seg === 'torso' || seg === 'pelvis';
    // Sample the current daemon shell in transverse planes. The ankle and
    // neck taper much faster than the enclosing physics capsule.
    const cranialWidth = seg === 'head' ? landmark(seg, 'lEar').distanceTo(landmark(seg, 'rEar')) * .5 : 0;
    const slices = Array.from({ length: 9 }, (_, i) => measure(seg, (i - 4) * .11));
    const envelope = (p) => {
      const z = THREE.MathUtils.clamp(p.z / (s.len * .11) + 4, 0, 8);
      const lo = Math.floor(z), a = slices[lo], b = slices[Math.min(lo + 1, 8)];
      const mix = (key) => THREE.MathUtils.lerp(a[key], b[key], z - lo);
      // Proximal thigh slices may intersect both sides of the pelvis.
      // Their donor leg joint is the centre of this individual channel.
      if (seg === 'head') {
        return {
          x: 0,
          y: 0,
          w: Math.min(cranialWidth, mix('width')),
          h: Math.min(cranialWidth * .82, mix('depth')),
        };
      }
      if (seg.startsWith('leg')) {
        return { x: 0, y: 0, w: Math.min(s.r, mix('width')), h: Math.min(s.r, mix('depth')) };
      }
      return { x: mix('x'), y: mix('y'), w: mix('width'), h: mix('depth') };
    };
    const nest = (p) => {
      const { x, y, w, h } = envelope(p);
      const dx = p.x - x, dy = p.y - y;
      const radial = Math.hypot(dx / w, dy / h);
      if (radial > .66) {
        p.x = x + .66 * dx / radial;
        p.y = y + .66 * dy / radial;
      }
      return p;
    };
    const add = (kind, name, knots, radius) => {
      const curve = new THREE.CatmullRomCurve3(knots);
      const steps = (knots.length - 1) * 5;
      const geo = new THREE.TubeGeometry(curve, steps, radius, radialSides, false);
      const id = seg + '/' + kind + '/' + name;
      const route = { id, kind, name, seg, radius, points: curve.getSpacedPoints(steps), geo };
      routes.push(route);
      return route;
    };
    const from = (route, fraction) => route.points[Math.round((route.points.length - 1) * fraction)].clone();
    const joint = (name) => landmark(seg, seg.slice(-1).toLowerCase() + name);
    const fingers = ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky'];
    const toes = ['BigToe', 'SmallToe1', 'SmallToe2', 'SmallToe3', 'SmallToe4'];
    for (const [index, kind] of kinds.entries()) {
      const sign = index === 0 ? 1 : -1;
      const thickness = (cranialWidth || s.r) * (isCore ? .077 : .071) * (index === 0 ? 1 : .86);
      const next = mainChild[seg];
      let finish = next ? anchor(seg, next, kind) : station(.83, sign * .11, .12);
      const hand = seg.startsWith('fore'), foot = seg.startsWith('foot');
      if (hand || foot) {
        const mount = joint(hand ? 'Hand' : 'Toe');
        finish = mount.clone().add(vec(sign * .09 * s.r, .03 * s.r, 0));
      }
      // A twist through the daemon's core carries both channels underneath its
      // forward-facing inspection window. Terminal channels fan into the hand
      // or foot from its rig mount instead of following the long proxy capsule.
      const entry = s.parent ? anchor(seg, seg, kind) : station(.04, sign * .22, .12);
      const controls = [entry];
      for (const [i, t] of [.16, .37, .58, .79].entries()) {
        const p = entry.clone().lerp(finish, t);
        const flare = Math.sin(t * Math.PI);
        const fit = envelope(p);
        p.x += (fit.x + sign * (.21 + .07 * Math.sin(i * 2.3)) * fit.w) * flare;
        // The cranial fan follows the rear of the daemon's skull clear of
        // its eye sockets and open mouth.
        p.y += (fit.y + (seg === 'head' ? -.27 : isCore ? .52 : .30) * fit.h) * flare;
        controls.push(nest(p));
      }
      controls.push(finish);
      const trunk = add(kind, 'trunk', controls, thickness);
      if (s.parent) borders.set([seg, 'child', kind].join('/'), { route: trunk, atStart: true });
      if (next) borders.set([next, 'parent', kind].join('/'), { route: trunk, atStart: false });

      // Lateral arms and legs connect to actual trunk samples on the parent.
      for (const branch of segs.values()) {
        if (branch.parent !== seg || branch.key === next) continue;
        const attach = anchor(seg, branch.key, kind);
        const root = from(trunk, seg === 'pelvis' ? .27 : .69);
        const bend = root.clone().lerp(attach, .56);
        bend.y += .08 * s.r;
        const route = add(
          kind,
          branch.key + ' junction',
          [root, bend, attach],
          Math.min(thickness, branch.r * .078),
        );
        borders.set([branch.key, 'parent', kind].join('/'), { route, atStart: false });
      }

      // Branch from each primary channel into a second tier of finer tubes.
      for (let i = 0; i < (isCore ? 4 : 3); i++) {
        const t = .22 + i * (isCore ? .16 : .22);
        const root = from(trunk, t);
        const branchEnd = root.clone().lerp(finish, .20);
        const fit = envelope(branchEnd);
        branchEnd.x += sign * (.25 + .06 * (i % 2)) * fit.w;
        branchEnd.y += (.10 - .18 * (i % 2)) * fit.h;
        nest(branchEnd);
        const elbow = nest(root.clone().lerp(branchEnd, .58).add(vec(0, .07 * fit.h, 0)));
        const branch = add(kind, 'arc ' + i, [root, elbow, branchEnd], thickness * .52);
        const fork = from(branch, .59);
        const tip = fork.clone().lerp(branchEnd, .70).add(vec(sign * .12 * fit.w, -.10 * fit.h, -.034 * s.len));
        add(kind, 'fork ' + i, [fork, nest(tip)], thickness * .30);
      }
      // Each digit has its own offshoot. Both channels follow small offsets
      // from the actual rig joints to preserve the hand/foot silhouette.
      if (hand || foot) {
        for (const digit of (hand ? fingers : toes)) {
          const j1 = joint(digit + (hand ? '1' : '')), j2 = joint(digit + (hand ? '2' : '_2'));
          const j3 = hand ? joint(digit + '3') : j2.clone().lerp(j1, -.31);
          const span = j1.distanceTo(j2);
          const axis = vec(0, sign * span * .11, 0);
          add(
            kind,
            digit,
            [finish.clone(), j1.clone().add(axis), j2.clone().add(axis), j3.clone().add(axis)],
            span * .068,
          );
        }
      }
    }
    // Casting against the same indexed tube faces gives a contact on the
    // rendered wall, including on oblique or grazing hits on a branch.
    for (const kind of kinds) {
      const paths = routes.filter((route) => route.kind === kind);
      let face = 0;
      for (const route of paths) {
        route.firstFace = face;
        face += route.geo.index.count / 3;
        route.endFace = face;
      }
      const mesh = new THREE.Mesh(mergeGeometries(paths.map((route) => route.geo)), probeMaterial);
      mesh.geometry.name = seg + ' ' + kind + ' vessels';
      geometry[kind] = mesh.geometry;
      surfaces[kind] = mesh;
      for (const route of paths) {
        route.geo.dispose();
        delete route.geo;
      }
    }
    const data = { routes, geometry, surfaces };
    segments.set(seg, data);
    return data;
  }

  const ray = new THREE.Raycaster();
  function contact(seg, startLocal, endLocal, sweepRadius = 0) {
    if (!segs.has(seg)) return null;
    const { surfaces, routes } = build(seg);
    const direction = vec().subVectors(endLocal, startLocal), reach = direction.length();
    if (reach <= 1e-8) return null;
    direction.divideScalar(reach);
    ray.set(startLocal, direction);
    ray.near = 0;
    ray.far = reach;
    let best = null, time = Infinity;
    function remember(route, point, normal, along) {
      if (along >= time) return;
      time = along;
      best = {
        seg,
        kind: route.kind,
        id: route.id,
        name: route.id,
        radius: route.radius,
        point,
        local: point,
        normal,
      };
    }
    for (const kind of kinds) {
      const hit = ray.intersectObject(surfaces[kind], false)[0];
      if (!hit) continue;
      const route = routes.find((r) =>
        r.kind === kind && hit.faceIndex < r.endFace && hit.faceIndex >= r.firstFace
      );
      remember(route, hit.point, hit.face.normal.clone(), hit.distance);
    }
    if (!(sweepRadius > 0)) return best;

    // For a broad stroke, first reject distant tube segments analytically.
    // Then project each candidate back onto its rendered wall so even a glancing
    // contact leaves a mount on geometry, never on an enlarged invisible tube.
    const sweep = new THREE.Ray(startLocal, direction);
    const onRay = vec(), onTube = vec();
    for (const route of routes) {
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1], b = route.points[i];
        sweep.distanceSqToSegment(a, b, onRay, onTube);
        let along = onRay.distanceTo(startLocal);
        if (along > reach) {
          onRay.copy(endLocal);
          nearestPoint.set(a, b).closestPointToPoint(endLocal, true, onTube);
          along = reach;
        }
        if (along - route.radius - sweepRadius >= time || onRay.distanceTo(onTube) > route.radius + sweepRadius) {
          continue;
        }
        const n = vec().subVectors(onRay, onTube);
        if (n.lengthSq() < 1e-12) continue;
        n.normalize();
        ray.set(onTube.clone().addScaledVector(n, route.radius * 1.6), n.clone().negate());
        ray.far = route.radius * 2;
        const hit = ray.intersectObject(surfaces[route.kind], false)
          .find((h) => h.faceIndex >= route.firstFace && h.faceIndex < route.endFace);
        if (hit && hit.point.distanceTo(onRay) <= sweepRadius) {
          const delta = vec().subVectors(hit.point, startLocal);
          const projected = delta.dot(direction);
          const perpendicular = delta.addScaledVector(direction, -projected).lengthSq();
          const entry = projected - Math.sqrt(Math.max(0, sweepRadius * sweepRadius - perpendicular));
          remember(route, hit.point, hit.face.normal.clone(), Math.max(0, entry));
        }
      }
    }
    return best;
  }

  // Both render layers use the same local tear record. Discarding its front
  // wall exposes the dark inner surface through an irregular raised-colour rim.
  function wallState(seg, kind) {
    const id = seg + '/' + kind;
    if (!walls.has(id)) {
      walls.set(id, {
        marks: [],
        count: { value: 0 },
        positions: { value: Array.from({ length: MAX_CHANNEL_TEARS }, () => new THREE.Vector4()) },
        normals: { value: Array.from({ length: MAX_CHANNEL_TEARS }, () => vec()) },
        tangents: { value: Array.from({ length: MAX_CHANNEL_TEARS }, () => vec()) },
      });
    }
    return walls.get(id);
  }

  function patchWall(seg, kind, material) {
    const state = wallState(seg, kind);
    const before = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.side = THREE.DoubleSide;
    material.customProgramCacheKey = () => key + '/torn-daemon-channel-1';
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      shader.uniforms.dqTearCount = state.count;
      shader.uniforms.dqTear = state.positions;
      shader.uniforms.dqTearNormal = state.normals;
      shader.uniforms.dqTearTangent = state.tangents;
      shader.vertexShader = 'varying vec3 dqVesselPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n dqVesselPosition = position;',
      );
      shader.fragmentShader = `
        varying vec3 dqVesselPosition;
        uniform int dqTearCount;
        uniform vec4 dqTear[${MAX_CHANNEL_TEARS}];
        uniform vec3 dqTearNormal[${MAX_CHANNEL_TEARS}], dqTearTangent[${MAX_CHANNEL_TEARS}];
      ` + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        for (int tear = 0; tear < ${MAX_CHANNEL_TEARS}; tear++) {
          if (tear >= dqTearCount) break;
          vec3 delta = (dqVesselPosition-dqTear[tear].xyz)/dqTear[tear].w;
          vec3 n = dqTearNormal[tear], t = dqTearTangent[tear];
          vec2 uv = vec2(dot(delta,t)/1.12, dot(delta,cross(n,t))/.70);
          float angle = atan(uv.y,uv.x+.00001);
          float edge = length(uv) + .075*sin(3.*angle + .7) + .047*sin(7.*angle);
          float depth = dot(delta,n);
          if (depth > -.44 && depth < .28) {
            if (edge < .77) discard;
            float rim = 1. - smoothstep(.80,1.18,edge);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.31,.047,.063),rim*.94);
          } else if (!gl_FrontFacing && depth > -2.6 && depth <= -.44 && edge < 1.4) {
            diffuseColor.rgb *= vec3(.17,.08,.13);
          }
        }`,
      );
    };
    material.needsUpdate = true;
  }

  function rupture(port, handle) {
    if (!port || !segs.has(port.seg) || !kinds.includes(port.kind)) return false;
    const source = segs.get(port.seg).source ?? port.seg;
    const route = build(source).routes.find((r) => r.id === port.id && r.kind === port.kind);
    if (!route) return false;
    const state = wallState(source, port.kind);
    const p = handle?.local ?? port.local, n = (handle?.normal ?? port.normal).clone().normalize();
    // A short-lived fluid emitter may expire before its wall mark. Repeated
    // hits at its existing opening keep that same tear in both render layers.
    const existing = state.marks.findIndex((mark, i) =>
      (handle && mark === handle) || p.distanceToSquared(state.positions.value[i]) < (route.radius * .55) ** 2
    );
    if (existing >= 0) {
      if (state.marks[existing].active === false && handle) state.marks[existing] = handle;
      return false;
    }
    let nearest = Infinity, tangent = null;
    const point = vec();
    for (let i = 1; i < route.points.length; i++) {
      nearestPoint.set(route.points[i - 1], route.points[i]).closestPointToPoint(p, true, point);
      const distance = p.distanceToSquared(point);
      if (distance >= nearest) continue;
      nearest = distance;
      tangent = route.points[i].clone().sub(route.points[i - 1]).normalize();
    }
    if (!tangent) return false;
    tangent.addScaledVector(n, -tangent.dot(n)).normalize();
    const index = state.marks.length < MAX_CHANNEL_TEARS
      ? state.marks.length
      : state.marks.findIndex((mark) => mark.active === false);
    if (index < 0) return false;
    state.marks[index] = handle ?? port;
    state.positions.value[index].set(p.x, p.y, p.z, route.radius);
    state.normals.value[index].copy(n);
    state.tangents.value[index].copy(tangent);
    state.count.value = state.marks.length;
    return true;
  }

  // Mount the channels on the actual nonplanar skin-weight cut, including the
  // exposed lumen and the little length of tube connecting it to the torn end.
  // The section owns these short meshes along with its tissue and bone relief.
  function mouthSurface(shell, destination, end) {
    ray.set(destination.clone().addScaledVector(end.normal, end.radius), end.normal.clone().negate());
    ray.near = 0;
    ray.far = end.radius * 2.5;
    const hit = ray.intersectObject(shell, false)[0];
    if (hit) return { point: hit.point, normal: hit.face.normal.clone() };
    // Concave cap outlines can put a lateral offset outside the seam. Seat
    // that port on the nearest measured triangle of this face.
    const geometry = shell.geometry, positions = geometry.getAttribute('position');
    const triangle = new THREE.Triangle(), sample = vec(), point = vec(), normal = vec();
    let nearest = Infinity;
    for (let i = 0; i < geometry.index.count; i += 3) {
      triangle.a.fromBufferAttribute(positions, geometry.index.getX(i));
      triangle.b.fromBufferAttribute(positions, geometry.index.getX(i + 1));
      triangle.c.fromBufferAttribute(positions, geometry.index.getX(i + 2));
      if (triangle.getArea() === 0) continue;
      triangle.closestPointToPoint(destination, sample);
      const distance = sample.distanceToSquared(destination);
      if (distance >= nearest) continue;
      nearest = distance;
      point.copy(sample);
      triangle.getNormal(normal);
    }
    return Number.isFinite(nearest) ? { point, normal } : null;
  }

  function shaftOutlet(routes, kind, end) {
    let nearest = Infinity, best;
    for (const route of routes) {
      if (route.kind !== kind) continue;
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1], b = route.points[i];
        const t = b.z === a.z ? 0 : THREE.MathUtils.clamp((end.local.z - a.z) / (b.z - a.z), 0, 1);
        const anchor = a.clone().lerp(b, t);
        const distance = Math.abs(anchor.z - end.local.z) + anchor.distanceTo(end.local) * .01;
        if (distance >= nearest) continue;
        nearest = distance;
        const base = anchor.clone().addScaledVector(end.normal, -Math.min(route.radius * 3, end.radius * .24));
        best = { route, anchor, base };
      }
    }
    return best;
  }

  function ports(cutSeg, ends, owners = [segs.get(cutSeg)?.parent, cutSeg]) {
    if (!ends?.length || !owners[0]) return [];
    const shaft = segs.get(cutSeg).source;
    const records = [];
    for (const [index, end] of ends.entries()) {
      if (caps.get(end.cap)) {
        records.push(...caps.get(end.cap));
        continue;
      }
      const seg = owners[index], source = segs.get(seg).source ?? seg;
      const { routes } = build(source);
      const label = index ? 'child' : 'parent';
      const tangent = vec(1, 0, 0).transformDirection(bindFrame[cutSeg]).transformDirection(inverse[source]);
      tangent.addScaledVector(end.normal, -tangent.dot(end.normal));
      if (tangent.lengthSq() < .01) tangent.copy(vec(0, 1, 0)).cross(end.normal);
      if (tangent.lengthSq() < .01) tangent.copy(vec(0, 0, 1)).cross(end.normal);
      tangent.normalize();
      const sectionMesh = end.surface;
      const shell = new THREE.Mesh(sectionMesh.geometry, probeMaterial);
      const mounted = [];
      for (const [k, kind] of kinds.entries()) {
        const border = shaft ? shaftOutlet(routes, kind, end) : borders.get([cutSeg, label, kind].join('/'));
        if (!border) continue;
        const { route, atStart } = border;
        const anchor = border.anchor ?? route.points[atStart ? 0 : route.points.length - 1];
        const base = border.base ?? route.points[atStart ? 1 : route.points.length - 2];
        const destination = shaft ? anchor : end.local.clone().addScaledVector(tangent, (k ? -.52 : .52) * end.radius);
        const surface = mouthSurface(shell, destination, end);
        if (!surface) continue;
        const { point: local, normal } = surface;
        if (normal.dot(end.normal) < 0) normal.negate();
        const radius = Math.min(route.radius, end.radius * .09);
        const mouth = local.clone().addScaledVector(normal, radius * .12);
        const bend = anchor.clone().lerp(mouth, .54).addScaledVector(normal, -radius * 1.1);
        const curve = new THREE.CatmullRomCurve3([base, bend, mouth]);
        const connector = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 8, radius, radialSides, false),
          portMats[kind],
        );
        connector.name = kind + ' torn channel';
        end.cap.add(connector);
        const bore = new THREE.Mesh(new THREE.CircleGeometry(radius * .73, radialSides), portMats.lumen);
        bore.name = kind + ' lumen';
        bore.position.copy(mouth);
        bore.quaternion.setFromUnitVectors(vec(0, 0, 1), normal);
        end.cap.add(bore);
        mounted.push({
          seg,
          kind,
          side: label,
          bore,
          connector,
          id: route.id,
          name: route.id,
          outletId: [cutSeg, label, kind].join('/'),
          frame: end.frame,
          point: mouth,
          local: mouth,
          normal,
          radius,
        });
      }
      caps.set(end.cap, mounted);
      records.push(...mounted);
    }
    return records;
  }

  return {
    geometry: (seg) => build(seg).geometry,
    routes: (seg) => build(seg).routes,
    contact,
    ports,
    patchWall,
    rupture,
    stats() {
      return { ruptures: [...walls.values()].reduce((sum, s) => sum + s.count.value, 0) };
    },
    clear() {
      for (const state of walls.values()) {
        state.marks.length = state.count.value = 0;
      }
    },
  };
}
