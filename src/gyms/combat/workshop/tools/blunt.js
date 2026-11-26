// Workshop mace. The shared contact controller accumulates blunt load.
// Tool mesh concept from ../wumpus-torture-simulator/src/tools/blunt.js (MIT © 2026 winchxyz).
import * as THREE from 'three';


export const BLUNT = {
  id: 'blunt', name: 'Blunt', icon: '🔨',
  _mesh: null, _contact: null,

  mesh(game) {
    if (!this._mesh) {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.5, 8),
        new THREE.MeshLambertMaterial({ color: 0x6b4a2a }));
      handle.position.y = -0.25;
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1),
        new THREE.MeshLambertMaterial({ color: 0x8a8f9e }));
      head.position.y = 0.08;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6),
        new THREE.MeshLambertMaterial({ color: 0xb8bcc9 }));
      spike.position.y = 0.2;
      g.add(handle, head, spike);
      game.addToolMesh(g);
      this._mesh = g;
    }
    this._mesh.visible = true;
    return this._mesh;
  },

  onDown(e, game) {
    this._contact = game.ragdoll.melee;
    this._contact.begin(this.id, e);
    this._contact.pose(this.mesh(game));
  },
  onMove(e) {
    if (!this._contact) return;
    this._contact.move(e);
    this._contact.pose(this._mesh);
  },
  onUp() {
    this._contact?.end();
    this._contact = null;
    if (this._mesh) this._mesh.visible = false;
  },
  update(dt) { this._contact?.tick(dt, this._mesh); },
};
