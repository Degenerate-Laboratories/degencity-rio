// node scripts/check-foot-locomotion.mjs
// Exercise the shipping controller with synthetic key events and a deterministic frame clock.
import assert from "node:assert/strict";
import {PerspectiveCamera, Scene} from "three";
import {createServer} from "vite";

const server = await createServer({server:{middlewareMode:true, ws:false, hmr:false, watch:null}, appType:"custom", logLevel:"error"});
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
globalThis.HTMLElement = class {};
let walker;
try {
  const {createWorldController} = await server.ssrLoadModule("/src/world/controller.ts");
  const camera = new PerspectiveCamera(52, 1, .1, 200);
  const start = {x:0, z:0, yaw:Math.PI / 2}, parked = {x:30, z:30, yaw:0};
  const surface = {groundHeight:()=>0, canMove:()=>true};
  walker = createWorldController(new Scene(), camera, new EventTarget(), surface, start, parked);
  const key = code => window.dispatchEvent(Object.assign(new Event("keydown", {cancelable:true}), {code}));
  const run = (seconds, hz=90) => {
    for (let i=0; i<seconds*hz; i++) walker.update(1/hz);
  };

  // Sampling a 90 Hz simulation directly at 60 Hz used to alternate short and long strides.
  for (const hz of [30,60,90,120,144]) {
    walker.reset(start, parked);
    key("KeyW");
    run(1,hz);
    const speed = [];
    for (let i=0; i<hz; i++) {
      const prev = camera.position.x;
      walker.update(1/hz);
      speed.push((camera.position.x-prev)*hz);
    }
    const min = Math.min(...speed), max = Math.max(...speed);
    console.log(hz+" Hz camera speed", min.toFixed(3), "to", max.toFixed(3), "m/s");
    assert.ok(min>3.84 && max<3.86, "uneven forward motion at "+hz+" Hz");
  }

  // Walk at both sides of the same facade rotated through twelve street headings.
  const slides = [];
  for (let rotation=0; rotation<180; rotation+=15) {
    const angle = rotation*Math.PI/180, nx = Math.cos(angle), nz = Math.sin(angle);
    surface.canMove = (x,z,r) => x*nx+z*nz+r <= .29+1e-8;
    for (const incidence of [-80,-45,-10,0,10,45,80]) {
      const rad = incidence*Math.PI/180;
      walker.reset({...start, yaw:start.yaw+angle+rad}, parked);
      key("KeyW");
      for (let i=0; i<180; i++) {
        walker.update(1/90);
        const {x,z} = walker.state;
        assert.ok(surface.canMove(x,z,.29), "walked through a wall");
      }
      const {x,z} = walker.state, along = -x*nz + z*nx;
      assert.ok(Math.abs(along-7.425*Math.sin(rad))<.07, "slide stalled or drifted at "+rotation+"° / "+incidence+"°");
      if (incidence===45) slides.push(along);
    }
  }
  console.log("45° slide across", slides.length, "headings", Math.min(...slides).toFixed(2), "to", Math.max(...slides).toFixed(2), "m");

  // Two perpendicular walls stop both components. Turning away should free the player.
  surface.canMove = (x,z,r) => x+r<=1 && z+r<=2;
  walker.reset({...start,yaw:Math.PI*.75}, parked);
  key("KeyW");
  run(2);
  assert.ok(Math.abs(walker.state.x-.71)<.01 && Math.abs(walker.state.z-1.71)<.01, "missed corner");
  assert.ok(surface.canMove(walker.state.x,walker.state.z,.29), "crossed corner");
  window.dispatchEvent(Object.assign(new Event("keyup"), {code:"KeyW"}));
  key("KeyS");
  run(1);
  assert.ok(walker.state.x<0 && walker.state.z<0, "stuck in corner");

  // The same parked car blocks its own deck, but never a path above or underneath.
  surface.canMove = ()=>true;
  for (const level of [0,5,-5]) {
    surface.groundHeight = (x,z,from) => from ?? (x===2 ? level : 0);
    walker.reset(start, {x:2,z:0,yaw:0});
    key("KeyW");
    run(2);
    if (!level) assert.ok(walker.state.x>.8 && walker.state.x<.87, "lost parked vehicle collision");
    else assert.ok(walker.state.x>7.4, "vehicle blocked a different deck");
    console.log("Car offset", level, "m, walked", walker.state.x.toFixed(2), "m");
  }

  // Climbing into a car mid-hop must not carry a stale jump over to the exit.
  surface.groundHeight = ()=>5;
  walker.reset(start, {x:2,z:0,yaw:0});
  key("Space");
  run(.2);
  assert.ok(camera.position.y>7);
  key("KeyE");
  assert.equal(walker.state.mode, "drive");
  assert.ok(walker.dismount());
  assert.equal(camera.position.y, 6.65);
  assert.equal(camera.position.x, walker.state.x);

  // A curb is walkable. A solid ledge beyond the existing step limit stays solid, even during a jump.
  surface.groundHeight = x => x<1 ? 5 : x<3 ? 5.17 : 5.77;
  walker.reset(start, parked);
  key("KeyC");
  run(1);
  assert.equal(walker.footHeight, 5);
  assert.ok(Math.abs(camera.position.y-6.12)<.001);
  key("KeyC");
  key("KeyW");
  run(.7);
  assert.equal(walker.footHeight, 5.17);
  key("Space");
  run(.3);
  assert.ok(camera.position.y>7.5 && walker.state.x<3);
  walker.reset(start, parked);
  assert.equal(camera.position.x, 0);
  assert.equal(camera.position.y, 6.65);

  // Stair treads and hillside grades use the same profiles as the city.
  const {stationStair:stair, baseStationHeight} = await server.ssrLoadModule("/src/world/bondinho.ts");
  surface.groundHeight = (x,z) => baseStationHeight(x,z) ?? stair.lower;
  const at = distance => ({x:stair.startX+distance*stair.ux, z:stair.startZ+distance*stair.uz});
  for (const sign of [1,-1]) {
    walker.reset({...at(sign===1 ? .1 : stair.length-.1), yaw:Math.atan2(sign*stair.ux,-sign*stair.uz)}, parked);
    key("KeyW");
    const heights = new Set();
    for (let i=0; i<4.5*60; i++) {
      walker.update(1/60);
      const {x,z} = walker.state;
      assert.equal(walker.footHeight, baseStationHeight(x,z));
      heights.add(walker.footHeight);
    }
    assert.equal(heights.size, stair.count, "missed a Praia Vermelha step");
  }
  const {parcelHeight, poolLanding} = await server.ssrLoadModule("/src/world/coruja-site.ts");
  surface.groundHeight = parcelHeight;
  walker.reset({x:-12,z:20,yaw:0}, parked);
  key("KeyW");
  key("ShiftLeft");
  run(4,30);
  assert.equal(walker.footHeight, poolLanding);
  console.log("Praia Vermelha", stair.count, "steps in both directions, Coruja rise", poolLanding, "m");

  surface.groundHeight = ()=>-5;
  surface.waterLevel = ()=>.1;
  walker.reset(start, parked);
  assert.equal(walker.footHeight, -5);
  assert.ok(Math.abs(camera.position.y-.26)<1e-6, "swimmer inherited dry-land eye height");
  key("KeyC");
  run(1);
  assert.ok(camera.position.y<-.5, "dive");
  key("KeyC");
  key("Space");
  run(2);
  assert.ok(Math.abs(camera.position.y-.26)<.001, "resurface");
} finally {
  walker?.dispose();
  await server.close();
}
