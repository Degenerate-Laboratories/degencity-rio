// Workshop-only contact controller. Work, stiffness, and recovery gains are
// fictional interaction coefficients. All travel is relative to the picked
// daemon segment, so a camera zoom or a large capsule doesn't buy more force.
import * as THREE from 'three';

const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const profiles = {
  sharp: { work: 1.25, rate: 1.10, kind: 'cut', mass: .12, cutTravel: 1.55 },
  blunt: { work: 3.60, rate: .83, kind: 'crush', mass: .48 },
  cutter: { work: .94, rate: 1.25, kind: 'slice', mass: .16, blade: true, cutTravel: 1.15 },
  saw: { work: .84, rate: 1.10, kind: 'saw', mass: .14, blade: true, cutTravel: 1.85 },
  chainsaw: { work: 1.40, rate: 1.20, kind: 'chainsaw', mass: .22, motor: 4.15, blade: true, cutTravel: 1.80 },
  squeeze: { work: 2.60, rate: 1.18, kind: 'crush', mass: .09, motor: 3.35 },
  grater: { work: 1.10, rate: 1.05, kind: 'grater', mass: .16 },
  grinder: { work: 2.10, rate: .95, kind: 'grinder', mass: .23, motor: 3.7, cutTravel: 2.85 },
  spin: { work: 2.50, rate: .91, kind: 'spin', mass: .27, motor: 3.9 },
};
const clamp = THREE.MathUtils.clamp;
const maxSites = 24;

export function createMeleeContact(game, rig, bindFrame, donors, segOfBone) {
  const corrosion = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };
  const corrosionLoads = { value: new Float32Array(8) };
  let nextBurn = 0;
  function corrode(seg, point, radius, dose) {
    const p = rig.toBind(seg, point), sites = corrosion.value;
    let slot = sites.findIndex(s => s.w > 0 && Math.hypot(s.x-p.x, s.y-p.y, s.z-p.z) < radius*.60);
    if (slot < 0) {
      slot = nextBurn++ % sites.length;
      sites[slot].set(p.x, p.y, p.z, radius);
      corrosionLoads.value[slot] = 0;
    }
    corrosionLoads.value[slot] = Math.min(1, corrosionLoads.value[slot] + dose);
    return corrosionLoads.value[slot];
  }
  const pressure = { value: new THREE.Vector4() };
  const movement = { value: vec() };
  const patched = new Set();
  donors[0].traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.hasAttribute('dqBind')) return;
    for (const material of [mesh.material, mesh.customDepthMaterial, mesh.customDistanceMaterial]) {
      if (!material || patched.has(material)) continue;
      patched.add(material);
      const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + '/daemon-compression';
      material.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer);
        shader.uniforms.dqPress = pressure;
        shader.uniforms.dqBurnSite = corrosion;
        shader.uniforms.dqBurnLoad = corrosionLoads;
        shader.fragmentShader = 'varying float dqEtch;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          float stain = smoothstep(.015, .68, dqEtch);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085,.044,.009), stain * .85);
          diffuseColor.rgb += vec3(.12,.23,.012) * stain * (1.-stain);
        `);
        shader.uniforms.dqCompression = movement;
        shader.vertexShader = 'uniform vec4 dqPress; uniform vec3 dqCompression; uniform vec4 dqBurnSite[8]; uniform float dqBurnLoad[8]; varying float dqEtch;\n' +
          shader.vertexShader.replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          #ifdef USE_SKINNING
          if (dqPress.w > 0.) {
            vec3 offset = (bindMatrix * vec4(position, 1.)).xyz - dqPress.xyz;
            float dist = max(.00001, length(offset));
            float t = clamp(dist / dqPress.w, 0., 1.);
            float weight = 1. - smoothstep(0., 1., t);
            float slope = -12. * weight * t * (1. - t) / dqPress.w;
            vec3 gradient = transpose(mat3(bindMatrix)) * (slope * offset / dist);
            vec3 delta = inverse(mat3(bindMatrix)) * dqCompression;
            objectNormal -= gradient * dot(objectNormal, delta) / max(.5, 1. + dot(gradient, delta));
          }
          #endif`).replace(
            '#include <skinning_vertex>',
            `
          dqEtch = 0.;
          #ifdef USE_SKINNING
          vec3 skinBind = (bindMatrix * vec4(position,1.)).xyz;
          for (int i=0; i<8; ++i) {
            vec4 site = dqBurnSite[i];
            if (site.w > 0.) dqEtch = max(dqEtch, dqBurnLoad[i] * (1.-smoothstep(0.,site.w,length(skinBind-site.xyz))));
          }
          transformed += (inverse(bindMatrix) * vec4(0.,-.026*dqEtch*dqEtch,0.,0.)).xyz;
          if (dqPress.w > 0.) {
            vec3 bindP = (bindMatrix * vec4(position,1.)).xyz;
            float w = 1. - smoothstep(.0,dqPress.w,length(bindP-dqPress.xyz));
            transformed += (inverse(bindMatrix) * vec4(dqCompression*w*w,0.)).xyz;
          }
          #endif
          #include <skinning_vertex>`,
          );
      };
      material.needsUpdate = true;
    }
  });
  const coverOwners = new Set(), boundsTime = new WeakMap();
  const isCover = (mesh, scene) => mesh.userData.chamberCoverage ?? (scene === donors[1]);
  for (const scene of donors) scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !isCover(mesh, scene)) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const owners = mesh.skeleton.bones.map(segOfBone);
    for (let i = 0; i < skinIndex.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > .015) coverOwners.add(owners[skinIndex.getComponent(i, j)]);
      }
    }
  });
  const cast = new THREE.Raycaster();
  function surface(seg, point, normal, hit) {
    const frame = rig.frames[seg], radius = rig.segs.get(seg).r;
    const n = normal.clone().normalize();
    if (hit?.exactSurface) {
      return { seg, point, normal:n, local:frame.worldToLocal(point.clone()), covered:hit.covered, tear:hit.tear, radius, frame };
    }
    const skin = rig.interior.surface(seg, point, n);
    let outer = skin, covered = false;
    if (coverOwners.has(rig.segs.get(seg).source ?? seg)) {
      // Cast inward at the fitted body from outside the garment. Only a hit in
      // front of this skin patch blocks the tool. Skinning handles its current
      // pose, including the independent coverage geometry on a severed piece.
      const range = radius * 1.2;
      cast.set(skin.clone().addScaledVector(n, range), n.clone().negate());
      cast.near = 0;
      cast.far = range + radius * .008;
      let nearest = Infinity;
      for (const scene of donors) scene.traverse((mesh) => {
        if (!isCover(mesh, scene) || !mesh.isSkinnedMesh || !mesh.visible || !mesh.geometry.index?.count) return;
        if (boundsTime.get(mesh) !== game.time) {
          mesh.computeBoundingSphere();
          boundsTime.set(mesh, game.time);
        }
        const hit = cast.intersectObject(mesh, false)[0];
        if (hit && hit.distance < nearest) {
          nearest = hit.distance;
          outer = hit.point;
          covered = true;
        }
      });
    }
    return { seg, point: outer, normal: n, local: frame.worldToLocal(outer.clone()), covered, radius, frame };
  }

  let drag = null, patch = null, current = null, last = null, lastCut = null, lastTime = 0;
  let pointerFresh = false;
  let target = 0, displacement = 0, springVelocity = 0, forceAge = 0, rebound = 0;
  const direction = vec(), visual = vec(), tangent = vec(1, 0, 0);
  const sites = [], kerfs = [];
  function findSite(contact) {
    const site = sites.find((s) =>
      s.seg === contact.seg && s.local.distanceTo(contact.local) < contact.radius * .85 &&
      s.n.dot(contact.localN) > .52
    );
    if (site) return site;
    if (sites.length >= maxSites) sites.shift();
    const fresh = {
      seg: contact.seg,
      local: contact.local.clone(),
      n: contact.localN.clone(),
      stage: 0,
      hard: false,
      fatigue: 0,
    };
    sites.push(fresh);
    return fresh;
  }
  function bankWork() {
    if (!patch?.site || !drag || patch.covered || patch.samples < 2 || patch.activeTime < .032) return;
    const cost = profiles[drag.tool].work * (1 + .13 * Math.min(3, patch.site.stage));
    // A paid draw leaves local material fatigue between separate mouse presses.
    // Taps stay below the traversal floor and cannot pay it down incrementally.
    if (patch.traversal > .27 && patch.paid > .085) {
      patch.site.fatigue = Math.min(.90, .94 * patch.work / cost);
    }
  }
  function end() {
    bankWork();
    drag = null;
    patch = null;
    current = null;
    target = 0;
    rebound = 0;
  }
  function spring(dt) {
    forceAge += dt;
    if (forceAge > .09) target = 0;
    // Exact critically damped spring. One brief imprint rebounds on release;
    // high solver rates and long rendered frames share the same settle time.
    const omega = 32,
      d = displacement - target,
      c = springVelocity + omega * d,
      decay = Math.exp(-omega * dt);
    displacement = target + (d + c * dt) * decay;
    springVelocity = (springVelocity - omega * c * dt) * decay;
    movement.value.copy(direction).multiplyScalar(-displacement);
    if (target === 0 && Math.abs(displacement) < .00002) pressure.value.w = 0;
    rebound = Math.max(0, rebound - dt * 4.5);
  }

  // A timed strike uses the same local compression spring as a drag.
  function indent(contact, amount) {
    if (contact.covered) return;
    const bind = rig.toBind(contact.seg, contact.point);
    direction.copy(rig.toBind(contact.seg, contact.point.clone().add(contact.normal)).sub(bind).normalize());
    pressure.value.set(bind.x, bind.y, bind.z, contact.radius * .77);
    target = contact.radius * Math.min(.16, amount);
    forceAge = 0;
  }

  function nearestCut(seg, point, surfaceContact = false) {
    let nearest = null, best = Infinity;
    for (const s of rig.segs.values()) {
      if (s.key !== seg && rig.parentOf(s.key) !== seg) continue;
      if (!rig.canSever(s.key)) continue;
      const pivot = rig.frames[s.key].localToWorld(vec(0, 0, -s.len * .5));
      // A tool may reach the same boundary from either segment. For a
      // surface hit use the radius of the actual skin under the tool, since
      // the bone and its pivot can sit well inside the broader parent shell.
      const radius = surfaceContact ? Math.max(s.r, rig.segs.get(seg).r) : s.r;
      const d = pivot.distanceTo(point) / radius;
      if (d < (surfaceContact ? 1.6 : 1.32) && d < best) {
        nearest = s.key;
        best = d;
      }
    }
    return nearest;
  }

  // Track work across the struck cross-section. A stroke can move from the
  // front onto the side of a limb while continuing to deepen the same cut.
  function workSection(contact,profile,travel,stroke) {
    if (!profile.cutTravel || !game.settings.gore || contact.organ || !contact.seg) return null;
    const z=contact.local.z;
    let kerf=kerfs.find(k=>k.seg===contact.seg && Math.abs(k.z-z)<contact.radius*.52);
    if (!kerf) {
      if (kerfs.length>=maxSites) kerfs.shift();
      kerf={seg:contact.seg,z,work:0,stage:0,gesture:drag,axis:null,reworked:false};
      kerfs.push(kerf);
    }
    if (stroke) {
      const axis=stroke.clone().transformDirection(contact.frame.matrixWorld.clone().invert());
      if (!kerf.axis) kerf.axis=axis;
      else if (kerf.axis.dot(axis)<-.45) kerf.reworked=true;
    }
    if (profile.motor || kerf.gesture!==drag) kerf.reworked=true;
    kerf.work+=travel*drag.pressure/profile.cutTravel;
    return kerf;
  }

  function trySeparation(contact,kerf,stroke) {
    if (!kerf?.reworked || kerf.stage<2 || kerf.work<1 || game.time<kerf.openedAt+.12) return false;
    const split = rig.severAtContact(contact.seg, contact.point, contact.normal, stroke, kerf.tearId);
    if (!split) return false;
    lastCut = { tool:drag.tool, key:split.key, kind:split.kind, seg:contact.seg, point:contact.point.clone(), ends:split.ends };
    last.state = 'severed';
    last.sever = split.key;
    drag.finishedCut = true;
    kerfs.splice(kerfs.indexOf(kerf),1);
    game.gore.sfx('slash', .65);
    return true;
  }

  function touch(sample, dt, pointerTravel, motorTick) {
    if (drag.finishedCut) return;
    const profile = profiles[drag.tool];
    if (!sample.hit) {
      bankWork();
      patch = null;
      current = null;
      target = 0;
      visual.copy(sample.point);
      last = { tool: drag.tool, state: 'free', covered: false, work: 0 };
      return;
    }
    const h = sample.hit;
    const contact = h.organ
      ? {
        organ: h.organ,
        point: h.point,
        normal: h.normal,
        radius: h.organ.radius,
        frame: h.organ.mesh,
        local: h.organ.mesh.worldToLocal(h.point.clone()),
        covered: false,
      }
      : surface(h.seg, h.point, h.normal ?? rig.segNormal(h.seg, h.point), h);
    contact.localN = contact.normal.clone().transformDirection(contact.frame.matrixWorld.clone().invert());
    current = contact;
    const first = !patch || patch.seg !== contact.seg || patch.organ !== contact.organ ||
      patch.covered !== contact.covered ||
      patch.center.distanceTo(contact.local) > contact.radius * .98 || patch.n.dot(contact.localN) < .40;
    if (first) {
      bankWork();
      const site = contact.organ || contact.covered ? null : findSite(contact);
      if(site && contact.tear) { site.stage=contact.tear.stage; site.tearId=contact.tear.id; }
      patch = {
        seg: contact.seg,
        organ: contact.organ,
        covered: contact.covered,
        center: contact.local.clone(),
        n: contact.localN,
        prior: contact.local.clone(),
        axis: vec(),
        work: (site?.fatigue ?? 0) * profile.work * (1 + .13 * Math.min(3, site?.stage ?? 0)),
        paid: 0,
        traversal: 0,
        activeTime: 0,
        samples: 0,
        site,
      };
    }
    const shift = contact.local.clone().sub(patch.prior);
    patch.prior.copy(contact.local);
    shift.addScaledVector(contact.localN, -shift.dot(contact.localN));
    const distance = shift.length();
    const rubbing = pointerTravel && !first && distance > contact.radius * .003;
    let travel = rubbing ? Math.min(distance / contact.radius, .80) : 0;
    if (rubbing) {
      shift.normalize();
      patch.axis.copy(shift);
      tangent.copy(shift).transformDirection(contact.frame.matrixWorld);
    }
    if (motorTick && profile.motor) travel += dt * profile.motor;
    const grade = patch.site?.stage ?? 0;
    const rigid = !!patch.site?.hard;
    const stiffness = contact.covered ? 4 : rigid ? 2.8 : grade >= 2 ? .92 : 1.65;
    const speed = travel / Math.max(dt, .002);
    const load = drag.pressure * (.38 + .62 * Math.min(1, speed / 8));
    if (first || travel > 0) {
      forceAge = 0;
      target = contact.covered ? 0 : contact.radius * clamp(.19 * load / stiffness, .012, .17);
      rebound = first || rigid || contact.covered ? Math.max(rebound, rigid ? .90 : .65) : rebound;
      if (!contact.organ && !contact.covered) {
        const bind = rig.toBind(contact.seg, contact.point);
        direction.copy(contact.localN).transformDirection(bindFrame[contact.seg]);
        pressure.value.set(bind.x, bind.y, bind.z, contact.radius * (drag.tool === 'blunt' ? .89 : .75));
      }
    }
    last = {
      tool: drag.tool,
      seg: contact.seg,
      covered: contact.covered,
      state: contact.covered ? 'blocked' : rigid ? 'rigid' : 'resisted',
      work: patch.work,
      load,
      compression: target,
      stage: grade,
    };
    if (contact.covered) return;
    if (first && !contact.organ) {
      game.gore.wound({
        seg: contact.seg,
        p: contact.point,
        n: contact.normal,
        kind: 'bruise',
        advance: 0,
        reach: 0,
        strength: load * .52,
        size: contact.radius * (drag.tool === 'blunt' ? 1.06 : .64),
      });
      game.gore.sfx('thud', .13);
    }
    if (travel <= 0) return;
    const muscleGain = rigid ? .64 : 1;
    const toolGain = drag.tool === 'blunt' ? clamp(speed / 7, 0, 1) : 1;
    const paid = travel * load * profile.rate * muscleGain * toolGain;
    patch.work += paid;
    patch.paid += paid;
    patch.traversal += travel;
    patch.activeTime += dt;
    patch.samples++;
    if (!contact.organ) {
      const worldDir = (rubbing ? tangent : contact.normal).clone().multiplyScalar(rubbing ? .34 : 0)
        .addScaledVector(contact.normal, -.66).normalize();
      // Momentum is paid once per distance worked, not once per pointer event.
      const J = worldDir.multiplyScalar(
        rig.bodies[contact.seg].mass() * Math.min(travel, .5) * load * profile.mass,
      );
      rig.hit(contact.seg, J, contact.point);
    }
    last.work = patch.work;
    const stroke = patch.axis.lengthSq() ? patch.axis.clone().transformDirection(contact.frame.matrixWorld) : undefined;
    const kerf=workSection(contact,profile,travel,stroke);
    const cost = profile.work * (1 + .13 * Math.min(3, grade));
    const fatigued = (patch.site?.fatigue ?? 0) > .30;
    const openingStroke=kerf && !kerf.stage && kerf.work>=.52 && patch.samples>=2;
    if (!openingStroke && (patch.work<cost || patch.samples<(fatigued ? 2 : 3) || patch.activeTime<(fatigued ? .045 : .10))) {
      trySeparation(contact,kerf,stroke);
      return;
    }
    // A single draw can travel the length of a limb while leaving a shallow slit.
    // Only working back over it, pressing again, or sustained teeth deepen it.
    if(kerf && !kerf.reworked && kerf.stage && patch.site?.stage) return;
    if (patch.site) patch.site.fatigue = 0;
    patch.paid = 0;
    patch.traversal = 0;
    patch.work = Math.max(0,patch.work-cost);
    patch.samples = 0;
    patch.activeTime = 0;
    if (contact.organ) {
      game.gore.strikeOrgan(
        contact.organ,
        contact.point,
        contact.normal,
        profile.kind,
        clamp(load, .35, 1.30),
      );
      last.state = 'organ';
      return;
    }
    const deep = grade >= 1;
    const result = game.gore.wound({
      seg: contact.seg,
      p: contact.point,
      n: contact.normal,
      kind: profile.kind,
      stroke,
      tearId: contact.tear?.id ?? patch.site.tearId ?? kerf?.tearId,
      advance: 1,
      deep,
      reach: contact.radius * (grade === 0 ? .13 : grade === 1 ? .77 : 1.75),
      strength: clamp(.42 + load * .59, .4, 1.12),
      size: contact.radius * (drag.tool === 'blunt' ? 1.12 : .91),
    });
    if (!result) return;
    patch.site.stage = result.stage;
    patch.site.tearId=result.tearId;
    if(kerf) {
      if(!kerf.stage) kerf.openedAt=game.time;
      kerf.stage=Math.max(kerf.stage,result.stage);
      kerf.tearId=result.tearId;
    }
    last.stage = result.stage;
    last.state = 'worked';
    last.work = patch.work;
    if (trySeparation(contact,kerf,stroke)) return;
    if (result.contacts.some(c => c.layer === 'bone')) patch.site.hard = true;
    if (drag.tool === 'grinder' && result.stage >= 3) game.gore.squeeze(contact.point, .7);
    game.gore.sfx(drag.tool === 'sharp' ? 'slash' : 'thud', .49);
  }

  function begin(tool, e) {
    end();
    drag = {
      tool,
      pressure: e.pointerType === 'pen' ? clamp(e.pressure, .12, 1) : .84,
      pointer: { clientX: e.clientX, clientY: e.clientY },
    };
    pointerFresh = true;
    lastTime = e.timeStamp ?? game.time * 1000;
    touch(game.toolPoint(e), 1 / 60, false, false);
  }
  function move(e) {
    if (!drag || drag.finishedCut) return;
    const start = drag.pointer;
    const stamp = e.timeStamp ?? game.time * 1000, elapsed = (stamp - lastTime) / 1000;
    const moved = drag.pointer.clientX !== e.clientX || drag.pointer.clientY !== e.clientY;
    drag.pointer = { clientX: e.clientX, clientY: e.clientY };
    if (e.pointerType === 'pen') drag.pressure = clamp(e.pressure, .12, 1);
    if (elapsed > .24) {
      bankWork();
      patch = null;
    }
    pointerFresh = true;
    lastTime = stamp;
    // Recover actual contacts along a continuous fast swipe. Limiting both
    // pixel spacing and maximum traced distance keeps pointer reentry cheap.
    const length = Math.hypot(e.clientX-start.clientX, e.clientY-start.clientY);
    const steps = profiles[drag.tool].cutTravel && !profiles[drag.tool].motor && elapsed < .16 && length <= 160
      ? clamp(Math.ceil(length / 5), 1, 32) : 1;
    const dt = clamp(elapsed || 1 / 60, .003, .12) / steps;
    for (let i=1; i<=steps && !drag.finishedCut; i++) {
      const next = i === steps ? e : {
        clientX:start.clientX + (e.clientX-start.clientX) * i/steps,
        clientY:start.clientY + (e.clientY-start.clientY) * i/steps,
      };
      touch(game.toolPoint(next), dt, moved, false);
    }
  }
  function pose(mesh) {
    if (!current || !drag) {
      mesh.position.copy(visual);
      return;
    }
    const c = current, p = c.frame.localToWorld(c.local.clone());
    const n = c.localN.clone().transformDirection(c.frame.matrixWorld);
    const push = c.covered ? 0 : displacement;
    const tip = p.addScaledVector(n, c.radius * .15 * rebound - push);
    if (drag.tool === 'sharp' || drag.tool === 'blunt' || profiles[drag.tool].blade) {
      const across = tangent.clone().addScaledVector(n, -tangent.dot(n));
      if (across.lengthSq() < .01) {
        if (Math.abs(n.y) < .8) across.set(0, 1, 0);
        else across.set(1, 0, 0);
        across.addScaledVector(n, -across.dot(n));
      }
      across.normalize();
      const y = across.clone().multiplyScalar(.70).addScaledVector(n, -.72).normalize();
      const x = vec().crossVectors(n, across).normalize();
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, vec().crossVectors(x, y)));
      mesh.position.copy(tip);
      if (mesh.userData.cutEdge) mesh.position.sub(mesh.userData.cutEdge.clone().applyQuaternion(mesh.quaternion));
      else mesh.position.addScaledVector(y,-.08);
      if (drag.tool === 'blunt') mesh.position.addScaledVector(n, .083);
    } else if (drag.tool === 'grinder') {
      // The rotor is at the mouth of the funnel on the model's +Y axis.
      mesh.quaternion.setFromUnitVectors(vec(0,-1,0),n);
      const intake=mesh.getObjectByName('rotor').position;
      mesh.position.copy(tip).sub(intake.clone().applyQuaternion(mesh.quaternion));
    } else {
      mesh.quaternion.setFromUnitVectors(vec(0, 0, 1), n);
      mesh.position.copy(tip).addScaledVector(n, drag.tool === 'grater' ? .018 : .15);
    }
  }
  function tick(dt, mesh) {
    if (!drag) return;
    const motor = !!profiles[drag.tool].motor;
    if (motor || !pointerFresh) touch(game.toolPoint(drag.pointer), dt, false, motor);
    pointerFresh = false;
    pose(mesh);
  }
  return {
    nearestCut,
    corrode,
    indent,
    begin,
    move,
    end,
    tick,
    pose,
    spring,
    surface,
    get lastCut() { return lastCut; },
    get last() {
      return last;
    },
    reset() {
      end();
      for (const site of corrosion.value) site.w = 0;
      nextBurn = 0;
      sites.length = 0;
      kerfs.length = 0;
      lastCut = null;
      pressure.value.w = 0;
      displacement = 0;
      springVelocity = 0;
      last = null;
    },
  };
}
