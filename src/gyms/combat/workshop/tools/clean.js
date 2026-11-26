// Floor mop: pushes spilled material along the stroke (port
// concept of ../wumpus-torture-simulator/src/tools/clean.js, MIT © 2026
// winchxyz).
import * as THREE from 'three';

export const CLEAN = {
  id: 'clean', name: 'Mop', icon: '🧹',
  _mesh: null,

  mesh(game) {
    if (!this._mesh) {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6),
        new THREE.MeshLambertMaterial({ color: 0x7a5a3a }));
      handle.rotation.z = 0.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.1),
        new THREE.MeshLambertMaterial({ color: 0xd8c9a8 }));
      head.position.set(0.3, -0.55, 0);
      g.add(handle, head);
      game.addToolMesh(g);
      this._mesh = g;
    }
    this._mesh.visible = true;
    return this._mesh;
  },

  onDown(e, game) {
    this._active = true;
    this._last = null;
    this.mesh(game);
    this.onMove(e, game);
  },
  onMove(e, game) {
    if (!this._active) return;
    const point = game.floorPoint(e);
    this._mesh.visible = !!point;
    if (point) {
      this._mesh.position.set(point.x - .3, point.y + .58, point.z);
      if (this._last) game.gore.smear(this._last, point, .21);
    }
    this._last = point;
  },
  onUp() {
    this._active = false;
    this._last = null;
    if (this._mesh) this._mesh.visible = false;
  },
};
