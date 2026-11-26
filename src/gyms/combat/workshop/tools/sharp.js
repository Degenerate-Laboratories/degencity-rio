// Workshop knife. The shared contact controller measures local edge travel.
// Tool mesh concept from ../wumpus-torture-simulator/src/tools/sharp.js (MIT © 2026 winchxyz).
import * as THREE from 'three';


export const SHARP = {
  id: 'sharp', name: 'Knife', icon: '🔪',
  _mesh: null, _contact: null,

  mesh(game) {
    if (!this._mesh) {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.006),
        new THREE.MeshLambertMaterial({ color: 0xcfd6e6 }));
      blade.position.y = 0.08;
      blade.geometry.computeBoundingBox();
      g.userData.cutEdge = new THREE.Vector3(0, blade.position.y + blade.geometry.boundingBox.max.y, 0);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.02),
        new THREE.MeshLambertMaterial({ color: 0x2a2e3d }));
      hilt.position.y = -0.05;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.1, 6),
        new THREE.MeshLambertMaterial({ color: 0x4a2f1d }));
      grip.position.y = -0.12;
      g.add(blade, hilt, grip);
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
