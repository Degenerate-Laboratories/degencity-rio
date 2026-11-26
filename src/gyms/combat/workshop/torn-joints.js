// Workshop fantasy tissue. Each band starts at matching points on the measured
// section rims, or at the two rendered mouths of the same vessel. A band uses
// two short chains: their tips meet until the opening stretches it to failure.
import * as THREE from 'three';
import { includeInAnatomy } from './skeleton-study.js';

const vec = () => new THREE.Vector3();
const LINKS = 5, SIDES = 7, STEP = 1 / 120;
const HALF_VERTICES = (LINKS + 1) * SIDES + 1;
const tissue = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .35, side: THREE.DoubleSide,
});

function half(end, local, port, handle) {
  const root = end.frame.localToWorld(local.clone());
  const normal = end.normal.clone().transformDirection(end.frame.matrixWorld);
  return {
    end, local, root, normal, port, handle, faceCenter:vec(),
    points: Array.from({ length: LINKS + 1 }, () => root.clone()),
    previous: Array.from({ length: LINKS + 1 }, () => root.clone()),
  };
}

function createBundle(ends, ports, outlets) {
  const [parent, child] = ends;
  const r = Math.min(parent.radius, child.radius);
  const bands = [];
  function band(a, b, kind, width, length, hue) {
    const initialGap = a.root.distanceTo(b.root);
    const span = length + initialGap;
    const rest = span / (2 * LINKS);
    // Seed a small fold outside each stump so a newly opened seam has slack.
    const mid = a.root.clone().lerp(b.root, .5);
    const edge = a.root.clone().sub(parent.frame.localToWorld(parent.local.clone()));
    edge.addScaledVector(a.normal, -edge.dot(a.normal)).normalize();
    mid.addScaledVector(edge, length * .24);
    for (const h of [a,b]) {
      for (let j = 1; j <= LINKS; j++) {
        h.points[j].copy(h.root).lerp(mid, j / LINKS)
          .addScaledVector(h.normal, Math.sin(Math.PI*j/LINKS) * length * .11);
        h.previous[j].copy(h.points[j]);
      }
    }
    bands.push({ halves:[a,b], kind, rest, span, width, color:new THREE.Color(hue), torn:false,
      fray:0, load:0, ordinal:bands.length });
  }
  // Sample the same donor loop in each owner's frame. Choose stations by arc
  // length so a dense triangle cluster cannot collect all the loose folds.
  const lengths = [0], rim = parent.rim;
  for (let i = 0; i < rim.length; i++) lengths.push(lengths[i] + rim[i].distanceTo(rim[(i+1)%rim.length]));
  for (let k = 0; k < 5; k++) {
    const target = lengths.at(-1) * ((k+.37)/5);
    const i = lengths.findIndex(value => value >= target) - 1;
    const j = (i+1)%rim.length, t = (target-lengths[i]) / (lengths[i+1]-lengths[i]);
    const anchors = ends.map(end => half(end, end.rim[i].clone().lerp(end.rim[j],t).lerp(end.local,k%2 ? .32 : .06)));
    band(...anchors,k%2 ? 'fiber':'skin',r*(k%2 ? .075 : .16),r*(.76 + k*.24),
      k%2 ? 0xa74c49 : 0x813e3d);
  }
  for (const kind of ['supply','return']) {
    const matched = ends.map(end => ports.find(port => port.frame === end.frame && port.kind === kind));
    if (matched.some(p => !p)) continue;
    const anchors = ends.map((end,i) => half(end, matched[i].local.clone(), matched[i], outlets.get(matched[i])));
    band(...anchors,kind,Math.min(...matched.map(p=>p.radius)),r*(kind === 'supply' ? 1.64 : 1.92),
      kind === 'supply' ? 0x9e3440 : 0x634158);
  }

  const count = bands.length * 2 * HALF_VERTICES;
  const attributes = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normals = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = [], indices = [];
  const color = new THREE.Color();
  for (const band of bands) for (const h of band.halves) {
    h.start = colors.length / 3;
    for (let j = 0; j <= LINKS; j++) for (let k = 0; k < SIDES; k++) {
      const a = h.start + j * SIDES + k, b = h.start + j*SIDES + (k+1)%SIDES;
      if (j < LINKS) indices.push(a,b,a+SIDES,b,b+SIDES,a+SIDES);
      color.copy(band.color).multiplyScalar(.63+.34*(.5+.5*Math.sin(k*2.7+j*.9)));
      if (band.kind === 'skin' && k < 2) color.setHex(0x744d3b);
      colors.push(color.r,color.g,color.b);
    }
    const center = h.start + HALF_VERTICES - 1;
    color.setHex(h.port ? 0x270711 : 0x78212c);
    colors.push(color.r,color.g,color.b);
    for (let k = 0; k < SIDES; k++) indices.push(center,h.start+LINKS*SIDES+k,h.start+LINKS*SIDES+(k+1)%SIDES);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',attributes);
  geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const mesh = includeInAnatomy(new THREE.Mesh(geometry,tissue));
  mesh.name = 'Torn joint tissue';
  mesh.frustumCulled = false;
  return { mesh,bands,attributes,normals };
}

export function createTornJoints(game, blood, releaseFragment) {
  const bundles = [];
  const delta = vec(), axis = vec(), u = vec(), v = vec(), tipDir = vec(), point = vec(), midpoint = vec();
  const inverse = new THREE.Matrix4();
  let carry = 0;

  function snap(band) {
    band.torn = true;
    if (band.sheds) {
      const [a,b] = band.halves;
      const tip = a.points[LINKS], otherTip = b.points[LINKS];
      midpoint.copy(tip).lerp(otherTip,.5);
      // Both ends shared this point immediately before release. Carry the
      // velocity of that moving connection and the recoil of its shorter end.
      const velocity = tip.clone().sub(a.previous[LINKS])
        .add(otherTip).sub(b.previous[LINKS]).multiplyScalar(.5/STEP);
      tipDir.subVectors(tip,a.points[LINKS-1]).normalize();
      velocity.addScaledVector(tipDir,Math.min(1.4,band.rest/STEP*.32));
      const seg = Object.keys(game.ragdoll.frames).find(key=>game.ragdoll.frames[key]===a.end.frame);
      band.shed = releaseFragment({
        seg, point:midpoint, velocity, tangent:tipDir, source:band.kind, color:band.color,
        length:Math.max(band.width*3.9,band.rest*3.0), width:band.width*1.96,
      });
    }
    for (const h of band.halves) {
      // Recoil from the failed connection. The root stays pinned to its own cap.
      const tip = h.points[LINKS];
      delta.subVectors(tip,h.root).multiplyScalar(.22);
      h.previous[LINKS].copy(tip).add(delta);
      if (!h.port) continue;
      tipDir.subVectors(tip,h.points[LINKS-1]).normalize();
      blood.spray(tip,tipDir,{seg:h.handle?.seg ?? h.port.seg,kind:h.port.kind,count:5,size:.57,speed:1.6});
    }
  }

  function advance(bundle) {
    for (const band of bundle.bands) {
      const [a,b] = band.halves;
      for (const h of band.halves) {
        h.end.frame.localToWorld(h.root.copy(h.local));
        h.normal.copy(h.end.normal).transformDirection(h.end.frame.matrixWorld);
        h.end.frame.localToWorld(h.faceCenter.copy(h.end.local));
        h.points[0].copy(h.root);
        for (let j = 1; j <= LINKS; j++) {
          const p = h.points[j], old = h.previous[j];
          delta.subVectors(p,old).multiplyScalar(.964);
          old.copy(p);
          p.add(delta);
          p.y += game.physics.world.gravity.y * STEP * STEP;
          p.y = Math.max(band.width*.35,p.y);
        }
      }
      if (!band.torn) {
        // Opening beyond slack first narrows the bridge, then tears it. A cut
        // held nearly closed frays over time under its own load.
        band.load = Math.min(1, a.root.distanceTo(b.root) / band.span);
        band.fray += STEP * (.34 + .80*band.load**3);
        if (band.load >= 1 || band.fray >= .55 + band.ordinal*.095) snap(band);
      }
      for (let pass=0; pass<5; pass++) {
        for (const h of band.halves) {
          for (let j=1; j<=LINKS; j++) {
            const tail=h.points[j], head=h.points[j-1];
            delta.subVectors(tail,head);
            const length=delta.length();
            if (length<1e-8) continue;
            const rest=band.shed && j>=LINKS-1 ? band.rest*.43 : band.rest;
            delta.multiplyScalar((length-rest)/length*(j===1 ? 1 : .5));
            tail.sub(delta);
            if (j>1) head.add(delta);
            if (j>1 && band.torn) {
              // Resist folding through a sharp corner as the free tip swings.
              const base=h.points[j-2];
              delta.subVectors(tail,base);
              const diagonal=delta.length(), minBend=1.57*band.rest;
              if(diagonal>1e-8 && diagonal<minBend) tail.addScaledVector(delta,.55*(minBend-diagonal)/diagonal);
            }
            if (band.torn) {
              // Ribbons can slide over the exposed section and hang beyond its
              // edge. Keep inner tissue from sinking straight back into the cap.
              delta.subVectors(tail,h.faceCenter);
              const depth=delta.dot(h.normal);
              delta.addScaledVector(h.normal,-depth);
              if (depth<0 && delta.lengthSq()<(h.end.radius*.96)**2)
                tail.addScaledVector(h.normal,-depth);
            }
            tail.y=Math.max(band.width*.32,tail.y);
          }
          // Keep the first link on the exposed side of the cut face.
          delta.subVectors(h.points[1],h.root);
          const below=delta.dot(h.normal)-band.rest*.32;
          if(below<0) h.points[1].addScaledVector(h.normal,-below);
        }
        if (!band.torn) {
          midpoint.copy(a.points[LINKS]).lerp(b.points[LINKS],.5);
          a.points[LINKS].copy(midpoint); b.points[LINKS].copy(midpoint);
        }
      }
    }
  }

  function draw(bundle) {
    const {attributes,normals} = bundle;
    for (const band of bundle.bands) for (const h of band.halves) {
      u.copy(h.normal);
      for (let j=0; j<=LINKS; j++) {
        const p = h.points[j], t = j/LINKS;
        axis.subVectors(h.points[Math.min(LINKS,j+1)],h.points[Math.max(0,j-1)]);
        if(axis.lengthSq()<1e-10) axis.copy(h.normal);
        axis.normalize();
        // Transport the previous ring normal to keep flattened strips from
        // flipping when an arm rotates or a free end swings through vertical.
        u.addScaledVector(axis,-u.dot(axis));
        if (u.lengthSq()<.001) {
          u.set(Math.abs(axis.x)<.8 ? 1 : 0,Math.abs(axis.x)<.8 ? 0 : 1,0);
          u.addScaledVector(axis,-u.dot(axis));
        }
        u.normalize(); v.crossVectors(axis,u);
        const taper = h.port ? 1-.12*t : 1-t*(band.torn ? .88 : .30+.5*band.load);
        const width=band.width*taper;
        const flat=h.port ? 1 : .22;
        for (let k=0; k<SIDES; k++) {
          const angle=k*Math.PI*2/SIDES;
          const cs=Math.cos(angle), sn=Math.sin(angle);
          point.copy(p).addScaledVector(u,width*cs*flat).addScaledVector(v,width*sn);
          const i=h.start+j*SIDES+k;
          attributes.setXYZ(i,point.x,point.y,point.z);
          point.copy(u).multiplyScalar(cs/flat).addScaledVector(v,sn).normalize();
          normals.setXYZ(i,point.x,point.y,point.z);
        }
      }
      const i=h.start+HALF_VERTICES-1, tip=h.points[LINKS];
      attributes.setXYZ(i,tip.x,tip.y,tip.z);
      normals.setXYZ(i,axis.x,axis.y,axis.z);
      if (band.torn && h.handle?.active) {
        inverse.copy(h.end.frame.matrixWorld).invert();
        h.handle.local.copy(tip).applyMatrix4(inverse);
        h.handle.normal.copy(axis).transformDirection(inverse);
      }
    }
    attributes.needsUpdate=normals.needsUpdate=true;
  }

  return {
    add(ends, ports, outlets) {
      if (ends.length!==2) return;
      const bundle=createBundle(ends,ports,outlets);
      // One skin flap and one deeper strip can leave this seam. The other
      // bridges fray into hanging ends attached to their original faces.
      bundle.bands[2*(bundles.length%3)].sheds = true;
      const deeper = [1,3,5,1,3,6][bundles.length%6];
      if (bundle.bands[deeper]) bundle.bands[deeper].sheds = true;
      bundles.push(bundle);
      draw(bundle);
      game.scene.add(bundle.mesh);
    },
    update(dt) {
      if (!bundles.length) return;
      carry+=Math.min(dt,.1);
      while(carry >= STEP-1e-10) {
        for(const bundle of bundles) advance(bundle);
        carry-=STEP;
      }
      for(const bundle of bundles) draw(bundle);
    },
    stats() {
      let bridges=0, looseEnds=0, movingOutlets=0;
      for (const b of bundles) for (const band of b.bands) {
        if (band.torn) {
          looseEnds+=2;
          if(band.halves[0].port) movingOutlets+=2;
        } else bridges++;
      }
      return { joints:bundles.length, bridges, looseEnds, movingOutlets };
    },
    clear() {
      for (const {mesh} of bundles) { mesh.removeFromParent(); mesh.geometry.dispose(); }
      carry=0; bundles.length=0;
    },
  };
}
