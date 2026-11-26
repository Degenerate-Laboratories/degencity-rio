// Game host: renderer, fixed orbit camera, physics loop, pointer → tools.
// Structure follows ../wumpus-torture-simulator/src/game.js (MIT © 2026
// winchxyz): tools get onDown/onMove/onUp/update, settings emit events.
import * as THREE from 'three';
import { createPhysics, FIXED_DT, velocityAt } from './physics.js';
import { createDaemon } from './daemon.js';
import { createRoom } from './room.js';
import { normalizeBloodSettings } from './blood-settings.js';
import { createAudio } from './audio.js';
import { events } from './events.js';

const V3 = THREE.Vector3;
const KEYMAP = { Digit1: 'hands', Digit2: 'blunt', Digit3: 'sharp', Digit4: 'nasty', Digit5: 'explosive', Digit6: 'clean', Digit7: 'bow', Digit8: 'sidearm' };
const SETTINGS_KEY = 'dq.daemonWorkshop.settings';

function loadSettings() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch { /* unavailable or invalid */ }
  return { gore: saved?.gore !== false, blood: normalizeBloodSettings(saved?.blood) };
}

export function createGame(canvas, donors, player) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11131a);
  scene.fog = new THREE.Fog(0x11131a, 16, 40);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x2a2230, 1.4));
  const sun = new THREE.DirectionalLight(0xfff1e0, 2.2);
  sun.position.set(3, 7, 6);
  scene.add(sun);

  // Stable camera: fixed target at the body's chest height, orbit only when
  // dragging empty space. Never follows the ragdoll.
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
  const home = { y:1.7, distance:5.4 };
  const camTarget = new V3(0, home.y, 0);
  const orbit = { yaw: 0, pitch: 0.1, dist: 5.4 };

  const floorPlane = new THREE.Plane(new V3(0, 1, 0), 0);

  const physics = createPhysics();
  const settings = loadSettings();

  const game = {
    renderer, scene, camera, physics, events, settings, audio: createAudio(),
    room: null, ragdoll: null, gore: null,
    tools: [], tool: null, time: 0, hitstop: 0, blastCount: 0,
    stepCpu: 0, stepCount: 0, stepLoss: 0,
    _drag: null, _camDrag: null, _acc: 0,

    resize() {
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    },
    camApply() {
      const cp = Math.cos(orbit.pitch);
      camera.position.set(
        camTarget.x + orbit.dist * Math.sin(orbit.yaw) * cp,
        camTarget.y + orbit.dist * Math.sin(orbit.pitch),
        camTarget.z + orbit.dist * Math.cos(orbit.yaw) * cp);
      camera.lookAt(camTarget);
    },

    addToolMesh(object) { scene.add(object); },
    floorPoint(e) {
      const p = this.ray(e).ray.intersectPlane(floorPlane, new V3());
      return p && Math.max(Math.abs(p.x), Math.abs(p.z)) <= this.room.HALF ? p : null;
    },

    changeSetting(key, value) {
      if (key === 'blood') {
        settings.blood = normalizeBloodSettings({ ...settings.blood, ...value });
      } else {
        settings[key] = value;
      }
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
      if (key === 'blood') events.emit('blood-settings', settings.blood);
      else events.emit('settings', { ...settings });
    },
    setTool(id) {
      this.onUp({});
      this.tool = this.tools.find((t) => t.id === id) || null;
      events.emit('tool', this.tool);
    },
    registerTools(list) { this.tools.push(...list); },

    // ------------------------------------------------------------ pointer
    ray(e) {
      const r = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, camera);
      return ray;
    },
    // Blades need the frontmost posed triangle. Other interactions use the rigid bodies.
    pickBody(e) {
      const caster = this.ray(e);
      const tool=this.tool?.id;
      const openSurface=this.ragdoll.interior.hasTears && ['hands','blunt','squeeze','acid','mallet','pan','slap','poke','glove'].includes(tool);
      if (openSurface || ['cleaver', 'sharp', 'cutter', 'saw', 'chainsaw', 'nasty'].includes(tool)) {
        const hit = this.ragdoll.sections.pick(caster);
        if (tool !== 'acid' || hit?.organ) return hit && { ...hit, exactSurface: true };
      }
      const { origin, direction } = caster.ray;
      const hit = physics.raycast(origin, direction, 50, (tag) => tag?.kind === 'seg');
      if (!hit) return null;
      const point = new V3(hit.point.x, hit.point.y, hit.point.z);
      return { seg: hit.tag.seg, point, normal: this.ragdoll.segNormal(hit.tag.seg, point) };
    },

    // where a tool under the pointer sits: on the body if hovered, else on
    // the floor, else at the camera's target depth
    toolPoint(e) {
      const hit = this.pickBody(e);
      const caster = this.ray(e);
      const organ = this.gore?.pickOrgan(caster);
      if (organ && (!hit || organ.distance < hit.point.distanceTo(caster.ray.origin))) {
        return { point: organ.point, hit: organ };
      }
      if (hit) return { point: hit.point, hit };
      const ray = caster.ray;
      const floor = ray.intersectPlane(floorPlane, new V3());
      const far = camera.position.distanceTo(camTarget);
      return { point: floor && floor.distanceTo(ray.origin) < far * 1.6 ? floor : ray.at(far, new V3()), hit: null };
    },

    onDown(e) {
      const hit = this.tool?.id === 'hands' ? this.toolPoint(e).hit : this.pickBody(e);
      if (e.button !== 2 && hit && this.tool?.id === 'hands') {
        this._drag = {plane:new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V3()), hit.point),
          p:hit.point.clone(), seg:hit.seg, organ:hit.organ, lip:hit.lip};
        if (hit.organ?.contained) this.gore.pressOrgan(hit.organ,hit.point,hit.normal);
        else if (hit.organ) this._drag.local = hit.organ.mesh.worldToLocal(hit.point.clone());
        else if (hit.lip) this._drag.initial={point:this.ragdoll.toBind(hit.seg,hit.point),width:hit.lip.extent.y};
        else this.ragdoll.grab(hit.seg, hit.point);
        this.audio.play('squeak', { gain: .32 });
      } else if (e.button === 2 || (!hit && this.tool?.id === 'hands')) {
        // orbit: right-drag anywhere, or drag empty space with hands; other tools keep left-drag for strokes
        this._camDrag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch };
      }
      if (!this._camDrag) this.tool?.onDown?.(e, this, hit);
    },
    onMove(e) {
      if (this._camDrag) {
        orbit.yaw = this._camDrag.yaw - (e.clientX - this._camDrag.x) * 0.006;
        orbit.pitch = THREE.MathUtils.clamp(this._camDrag.pitch + (e.clientY - this._camDrag.y) * 0.004, -0.1, 1.1);
        this.camApply();
        return;
      }
      if (this._drag) {
        const target = this.ray(e).ray.intersectPlane(this._drag.plane, new V3());
        if (target) {
          this._drag.p.copy(target);
          if (this._drag.lip) this.ragdoll.interior.pullLip(this._drag.lip,this._drag.seg,this._drag.initial,target);
          else if (!this._drag.organ) this.ragdoll.moveGrab(target);
        }
      }
      this.tool?.onMove?.(e, this);
    },
    onUp(e) {
      if (this._camDrag) { this._camDrag = null; return; }
      if (this._drag) {
        if (this._drag.organ?.contained) this.gore.releaseOrganPress();
        else if (!this._drag.organ && !this._drag.lip) this.ragdoll.release();
        this._drag = null;
      }
      this.tool?.onUp?.(e, this);
    },

    // ------------------------------------------------------------ frame
    update(dt) {
      if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.12; }
      this.time += dt;
      this._acc += dt;
      this.stepCount = 0;
      const begin = performance.now();
      for (; this._acc >= FIXED_DT && this.stepCount < 8; this.stepCount++) {
        physics.step(() => {
          this.ragdoll.drive(this.time);
          const grip = this._drag;
          if (!grip?.organ || grip.organ.contained) return;
          const body = grip.organ.body;
          if (!body?.isValid()) { this._drag = null; return; }
          const point = grip.local.clone().applyQuaternion(body.rotation()).add(body.translation());
          const force = grip.p.clone().sub(point).multiplyScalar(100)
            .addScaledVector(velocityAt(physics.world,body,point), -16).sub(physics.world.gravity);
          body.applyImpulseAtPoint(force.clampLength(0,55).multiplyScalar(body.mass()*physics.world.timestep), point, true);
        });
        this._acc -= FIXED_DT;
      }
      this.stepCpu = performance.now() - begin;
      this.stepLoss = Math.max(0, this._acc - FIXED_DT) * 1000;
      this._acc = Math.min(this._acc, FIXED_DT);
      this.ragdoll.update();
      this.gore?.update(dt);
      this.tool?.update?.(dt, this);
      for (const t of this.tools) t.tick?.(dt, this); // e.g. arrows still in flight
    },

    reset() {
      this.onUp({});
      this.hitstop = 0;
      camTarget.set(0, home.y, 0);
      Object.assign(orbit, { yaw: 0, pitch: 0.1, dist: home.distance });
      this.camApply();
      events.emit('beforereset', {});
      this.ragdoll.reset();
      events.emit('reset', {});
    },
  };

  game.resize();
  game.camApply();
  addEventListener('resize', () => game.resize());
  canvas.addEventListener('pointerdown', (e) => game.onDown(e));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const distance = THREE.MathUtils.clamp(orbit.dist * Math.exp(Math.sign(e.deltaY) * 0.09), home.distance * .12, Math.max(5.65, home.distance));
    // Zoom into the surface under the pointer while retaining the same room and simulation.
    if (distance < orbit.dist) {
      const hit = game.toolPoint(e).hit;
      if (hit) camTarget.lerp(hit.point, 1 - distance / orbit.dist);
    }
    orbit.dist = distance;
    game.camApply();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointermove', (e) => game.onMove(e));
  addEventListener('pointerup', (e) => game.onUp(e));
  addEventListener('pointercancel', (e) => game.onUp(e));
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (KEYMAP[e.code]) events.emit('family', KEYMAP[e.code]);
    if (e.code === 'KeyG') game.changeSetting('gore', !settings.gore);
    if (e.code === 'KeyR') game.reset();
    if (e.code === 'KeyF') game.tools.find((t) => t.volley)?.volley(game);
  });

  game.room = createRoom({ game });
  scene.add(game.room.root);
  game.ragdoll = createDaemon({ game, donors, player });
  scene.add(game.ragdoll.root);
  if (player && player.baseId !== 'daemon-male') {
    const height = game.ragdoll.segs.get('head').b.y - Math.min(...['footL','footR'].map(
      key => game.ragdoll.segs.get(key).b.y - game.ragdoll.segs.get(key).r));
    home.y = height * .53;
    home.distance = height * 1.68;
    camTarget.y = home.y;
    orbit.dist = home.distance;
    game.camApply();
  }
  return game;
}
