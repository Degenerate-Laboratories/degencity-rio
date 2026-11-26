// Nasty tools: cheese grater, spin cycle, meat grinder — port concepts of
// ../wumpus-torture-simulator/src/tools/nasty.js (MIT © 2026 winchxyz) with
// the same event surface (squeeze/burst/chunkBurst/stick/meltAdd/sfx).
import * as THREE from 'three';

const Rigs = {
  grinder: {
    name: 'Meat grinder',
    group() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.36, 12),
        new THREE.MeshLambertMaterial({ color: 0x9aa3b5 }));
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.08, 0.26, 12, 1, true),
        new THREE.MeshLambertMaterial({ color: 0x7d8698, side: THREE.DoubleSide }));
      funnel.position.y = 0.3;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.24),
        new THREE.MeshLambertMaterial({ color: 0x6d7688 }));
      tray.position.set(0.3, -0.14, 0);
      const roller = new THREE.Mesh(new THREE.TorusKnotGeometry(.049,.013,28,5,2,3),
        new THREE.MeshLambertMaterial({color:0x484858}));
      roller.name = 'rotor';
      roller.position.set(0, .34, 0);
      g.add(body, funnel, tray, roller);
      return g;
    },
  },
  grater: {
    name: 'Cheese grater',
    group() {
      const g = new THREE.Group();
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.02),
        new THREE.MeshLambertMaterial({ color: 0xc8ccd6 }));
      const holes = new THREE.InstancedMesh(new THREE.ConeGeometry(.014, .015, 6),
        new THREE.MeshLambertMaterial({color:0x565d65}), 35);
      const tooth = new THREE.Object3D();
      tooth.rotation.x = Math.PI * .68;
      for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) {
        tooth.position.set((col - 2) * .054 + (row % 2 ? .010 : 0), (row - 3) * .054, .016);
        tooth.updateMatrix();
        holes.setMatrixAt(row * 5 + col, tooth.matrix);
      }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.03),
        new THREE.MeshLambertMaterial({ color: 0x8a8f9e }));
      frame.position.z = -0.01;
      g.add(sheet, holes, frame);
      return g;
    },
  },
  spin: {
    name: 'Spin cycle',
    group() {
      const g = new THREE.Group();
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 20, 1, true),
        new THREE.MeshLambertMaterial({ color: 0x9aa3b5, side: THREE.DoubleSide }));
      drum.rotation.x = Math.PI / 2;
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20),
        new THREE.MeshBasicMaterial({ color: 0x14161f }));
      hole.position.z = 0.15;
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(.51,.044,.021),
        new THREE.MeshLambertMaterial({color:0x788997}));
      rotor.name = 'rotor';
      rotor.position.z = .17;
      g.add(drum, hole, rotor);
      return g;
    },
  },
};

export const NASTY = {
  id: 'nasty', get name() { return Rigs[this.rig].name; }, icon: '🧀',
  rig: 'grater', _g: null, _contact: null,

  ensure(game) {
    if (this._g && this._builtRig === this.rig) { this._g.visible = true; return; }
    if (this._g) {
      this._g.removeFromParent();
      this._g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    }
    this._builtRig = this.rig;
    const rig = Rigs[this.rig];
    this._g = rig.group();
    game.addToolMesh(this._g);
  },

  onDown(e, game) {
    this.ensure(game);
    this._contact = game.ragdoll.melee;
    this._contact.begin(this.rig,e);
    this._contact.pose(this._g);
  },
  onUp() {
    this._contact?.end();
    this._contact=null;
    if(this._g) this._g.visible=false;
  },
  onMove(e) {
    if(!this._contact)return;
    this._contact.move(e);
    this._contact.pose(this._g);
  },
  update(dt) {
    if(!this._contact)return;
    this._contact.tick(dt,this._g);
    const rotor=this._g.getObjectByName('rotor');
    if(rotor)rotor.rotation.z+=dt*(this.rig==='spin'?13:8);
  },

  cycleRig() {
    const order = ['grater', 'grinder', 'spin'];
    this.rig = order[(order.indexOf(this.rig) + 1) % order.length];
    return this.rig;
  },
};