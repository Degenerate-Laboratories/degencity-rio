// Room planes and collider layout follow ../wumpus-torture-simulator/src/room.js
// (MIT © 2026 winchxyz). A matte floor gives the reflective liquid a readable edge.
import * as THREE from 'three';

export function createRoom({ game }) {
  const RAPIER = game.physics.RAPIER;
  const world = game.physics.world;
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x57565b, roughness: 0.94 });
  // Room sized for a real-scale (~3.2 m crown) daemon standing on the floor.
  const HALF = 6;
  const H = 7;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ color: 0x747078, roughness: 0.88 }));
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);
  // walls on all four sides so the camera orbit (360°) always sees room
  const wallDefs = [
    [-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2],
    [0, -HALF, 0], [0, HALF, Math.PI],
  ];
  for (const [x, z, ry] of wallDefs) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, H), mat);
    wall.position.set(x, H / 2, z);
    wall.rotation.y = ry;
    root.add(wall);
  }

  const wallColliders = [];
  const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 0));
  const groupsFloor = game.physics.groups(game.physics.G.WORLD, 0x03ff);
  const floorCollider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(HALF, 0.05, HALF)
      .setTranslation(0, -0.05, 0)
      .setFriction(0.9)
      .setCollisionGroups(groupsFloor),
    staticBody,
  );
  game.physics.tag(floorCollider, { kind: 'floor' });
  for (const [x, z, ry] of wallDefs) {
    const c = world.createCollider(
      RAPIER.ColliderDesc.cuboid(HALF, H / 2, 0.05)
        .setTranslation(x, H / 2, z)
        .setRotation(quatFromY(ry))
        .setFriction(0.6)
        .setCollisionGroups(game.physics.groups(game.physics.G.PROP, 0x03ff)),
      staticBody,
    );
    game.physics.tag(c, { kind: 'wall' });
    wallColliders.push(c);
  }
  return { root, HALF, H, floor, floorCollider, wallColliders };
}

function quatFromY(ry) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}
