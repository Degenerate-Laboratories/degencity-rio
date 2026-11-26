// Fit the workshop's original interior art to a player's bind pose. Humanoid
// roles come from the pinned creator donor. Facial surface targets and toe
// lanes are art guides fitted to this body's own head and foot vertices.
import * as THREE from 'three';

const fingers = ['Thumb', 'Index', 'Mid', 'Ring', 'Pinky'];
const roleDigits = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
const toes = ['BigToe','SmallToe1','SmallToe2','SmallToe3','SmallToe4'];
const mix = (a, b, t) => a.clone().lerp(b, t);
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export function fitPlayerInterior({body, bindLandmarks, player, segOfBone}) {
  const points = new Map(bindLandmarks);
  const clouds = new Map();
  const face = [];
  const feet = {l:[],r:[]};
  const aliases = new Map();
  const set = (name, p) => points.set(name, p.clone());
  // The Rio cast has no facial joints. Measure the head-owned shell to place
  // interior guides; these guides do not add facial animation to the model.
  const headBounds = new THREE.Box3();
  body.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const {position, skinWeight, skinIndex} = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      let k = 0;
      for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i,j) > skinWeight.getComponent(i,k)) k = j;
      if (segOfBone(mesh.skeleton.bones[skinIndex.getComponent(i,k)]) === 'head')
        headBounds.expandByPoint(vec().fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix));
    }
  });
  const center = headBounds.getCenter(vec()), size = headBounds.getSize(vec());
  const faceGuide = role => {
    if (!['jaw','leftEye','rightEye'].includes(role) || headBounds.isEmpty()) return null;
    return vec(center.x + (role === 'jaw' ? 0 : role === 'leftEye' ? 1 : -1) * size.x * .19,
      headBounds.min.y + size.y * (role === 'jaw' ? .22 : .60), center.z + size.z * .30);
  };
  function mapped(alias, role) {
    const raw = player.roles[role];
    const name = typeof raw === 'string' ? raw : raw?.bone;
    const sanitized = name && THREE.PropertyBinding.sanitizeNodeName(name);
    const p = bindLandmarks.get(role) ?? bindLandmarks.get(name) ?? bindLandmarks.get(sanitized) ?? faceGuide(role);
    if (!p) throw new Error(player.baseId + ' missing interior role ' + role);
    set(alias, p);
    if (sanitized) aliases.set(sanitized, alias);
  }
  mapped('hip','hips');
  mapped('chestLower','chest');
  mapped('chestUpper','upperChest');
  mapped('head','head');
  mapped('lowerJaw','jaw');
  mapped('neckLower','neck');
  set('neckUpper', mix(points.get('neckLower'), points.get('head'), .50));
  mapped('abdomenLower','spine');
  set('abdomenUpper', mix(points.get('abdomenLower'),points.get('chestLower'),.5));
  for (const [prefix,side] of [['l','left'],['r','right']]) {
    for (const [alias,role] of Object.entries({Eye:'Eye', Collar:'Shoulder', ShldrBend:'UpperArm',
      ForearmBend:'LowerArm',Hand:'Hand',ThighBend:'UpperLeg',Shin:'LowerLeg',Foot:'Foot',Toe:'Toes'})) {
      mapped(prefix+alias,side+role);
    }
    fingers.forEach((digit, i) => {
      const chain = i ? ['Proximal','Intermediate','Distal'] : ['Metacarpal','Proximal','Distal'];
      chain.forEach((level,k) => mapped(prefix+digit+(k+1),side+roleDigits[i]+level));
      if (i) set(prefix+'Carpal'+i,mix(points.get(prefix+'Hand'),points.get(prefix+digit+'1'),.25));
    });
  }

  // Helper and twist bones can own the largest weight. Walk to the nearest
  // humanoid ancestor so their skin samples stay on the correct digit.
  body.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !(mesh.userData.chamberSkin || mesh.userData.chamberHead)) return;
    const {position,skinWeight,skinIndex} = mesh.geometry.attributes;
    const owners = mesh.skeleton.bones.map(bone => {
      let ancestor = bone;
      while (ancestor && !aliases.has(ancestor.name)) ancestor = ancestor.parent;
      return {segment:segOfBone(bone), alias:aliases.get(ancestor?.name)};
    });
    for (let i=0;i<position.count;i++) {
      let k=0;
      for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,k)) k=j;
      const {segment,alias}=owners[skinIndex.getComponent(i,k)];
      const isFoot=segment==='footL' || segment==='footR';
      const isFinger=alias && /^[lr](Thumb|Index|Mid|Ring|Pinky)[123]$/.test(alias);
      if (segment!=='head' && !isFoot && !isFinger) continue;
      const p=vec().fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix);
      if (segment==='head') face.push(p);
      if (isFoot) feet[segment.slice(-1).toLowerCase()].push(p);
      if (isFinger) {
        if (!clouds.has(alias)) clouds.set(alias,[]);
        clouds.get(alias).push(p);
      }
    }
  });

  if (!face.length) throw new Error(player.baseId+' has no head skin samples');
  const eyeLine=mix(points.get('lEye'),points.get('rEye'),.5);
  const eyeWidth=points.get('lEye').distanceTo(points.get('rEye'));
  // The cutaway projects each guide to this face's actual surface. The
  // authored offsets are expressed in eye spacing, in the common +Z frame.
  function facialPoint(name, x, y, z) {
    if (bindLandmarks.has(name)) return;
    const target=eyeLine.clone().addScaledVector(vec(x,y,z),eyeWidth);
    let best=face[0], distance=Infinity;
    for (const candidate of face) {
      const d=candidate.distanceToSquared(target);
      if(d<distance){best=candidate;distance=d;}
    }
    set(name,best);
  }
  facialPoint('CenterBrow',0,.32,.26);
  facialPoint('Chin',0,-1.5,.28);
  facialPoint('Nose',0,-.52,.82);
  facialPoint('MidNoseBridge',0,.02,.38);
  facialPoint('LipUpperMiddle',0,-.89,.45);
  const mouth=points.get('LipUpperMiddle');
  if(!points.has('upperTeeth')) set('upperTeeth', mix(mouth,points.get('lowerJaw'),.34));
  if(!points.has('lowerTeeth')) set('lowerTeeth', mix(points.get('upperTeeth'),points.get('Chin'),.23));
  for (const [prefix,sign] of [['l',1],['r',-1]]) {
    for(const [name,x,y,z] of [
      ['Ear',1.13,-.15,-.65],['JawClench',.91,-1.03,-.38],['BrowMid',.54,.27,.21],
      ['CheekUpper',.66,-.40,.22],['Nostril',.21,-.59,.54],['LipCorner',.39,-.93,.29],
    ]) facialPoint(prefix+name,sign*x,y,z);
    const foot=feet[prefix];
    if(!foot.length) throw new Error(player.baseId+' has no '+prefix+' foot shell');
    const ball=points.get(prefix+'Toe'), ankle=points.get(prefix+'Foot');
    const forward=ball.clone().sub(ankle).setY(0).normalize();
    const outward=vec(forward.z*sign,0,-forward.x*sign);
    const forefoot=foot.filter(p=>p.clone().sub(ball).dot(forward)>=0);
    // Some source rigs put the toe role at the physical tip. Select the
    // anterior half of that foot for its toe fan in this case.
    const mid=mix(ankle,ball,.5);
    const samples=forefoot.length>=toes.length ? forefoot : foot.filter(p=>p.clone().sub(mid).dot(forward)>=0);
    if (samples.length<toes.length) throw new Error(player.baseId+' has insufficient forefoot skin');
    const sorted=samples.slice().sort((a,b)=>a.dot(outward)-b.dot(outward));
    clouds.set(prefix+'Foot',foot);
    toes.forEach((toe,i)=>{
      const lane=sorted.slice(Math.floor(i*sorted.length/5),Math.floor((i+1)*sorted.length/5));
      lane.sort((a,b)=>a.dot(forward)-b.dot(forward));
      const average = points => points.reduce((sum,p)=>sum.add(p),vec()).divideScalar(points.length);
      const tip=average(lane.slice(Math.floor(lane.length*.86)));
      const root=mix(ankle,tip,.68);
      if(!points.has(prefix+toe)) set(prefix+toe,root);
      if(!points.has(prefix+toe+'_2')) set(prefix+toe+'_2',mix(points.get(prefix+toe),tip,.56));
      clouds.set(prefix+toe,lane);
      clouds.set(prefix+toe+'_2',lane);
    });
  }
  return {points, clouds, face};
}

// Register original internal artwork to the donor's measured, asymmetric
// transverse contours. Interior vertices retain their shape near the centre.
// Towards the skin a smooth radial compression leaves clearance and preserves
// the ordering of layers. The correction fades at the attachment pivots.
export function playerSectionFit(profile, scale) {
  const spans=new Map();
  const category={UpperArm:'arm',Forearm:'fore',Thigh:'leg',Shin:'shin'};
  for (const section of profile.sections) {
    if (section.witnesses.some(hit => !hit)) continue;
    const {region,startRole,endRole,fraction}=section;
    const key=region.replace(/^(left|right)(UpperArm|Forearm|Thigh|Shin)$/,
      (_,side,part)=> category[part]+(side==='left'?'L':'R'));
    const center=vec().fromArray(section.rayOriginM).multiplyScalar(scale);
    let span=spans.get(key);
    if (!span) {
      const from=vec().fromArray(profile.roles[startRole].bindPositionM).multiplyScalar(scale);
      const to=vec().fromArray(profile.roles[endRole].bindPositionM).multiplyScalar(scale);
      const axis=to.clone().sub(from).normalize();
      const first=vec().fromArray(section.witnesses[0].positionM).multiplyScalar(scale);
      const u=first.sub(center).normalize();
      span={from,axis,u,v:vec().crossVectors(axis,u).normalize(),len:from.distanceTo(to),rings:[]};
      spans.set(key,span);
    }
    const offset=center.sub(span.from).addScaledVector(span.axis,-span.len*fraction);
    // Sample rays have equal angular spacing in the plane. Keep each radius
    // and intersect the polygon edge between rays, including at oblique hits.
    const radii=section.witnesses.map(hit=>hit.radiusM*scale);
    span.rings.push({fraction,offset,radii});
  }
  const position=vec(), delta=vec();
  const smooth = THREE.MathUtils.smoothstep;
  return function fitGeometry(segment, geometry, frame) {
    const span=spans.get(segment==='pelvis'?'torso':segment);
    if (!span) return;
    const back=frame.clone().invert();
    const pos=geometry.attributes.position;
    for(let i=0;i<pos.count;i++) {
      position.fromBufferAttribute(pos,i).applyMatrix4(frame);
      const axial=delta.copy(position).sub(span.from).dot(span.axis);
      const t=axial/span.len;
      if(t<=0 || t>=1)continue;
      const rings=span.rings;
      const hi=rings.findIndex(r=>r.fraction>=t);
      const a=hi<0?rings.at(-1):rings[Math.max(0,hi-1)];
      const b=hi<0?a:rings[hi];
      const alpha=a===b?0:(t-a.fraction)/(b.fraction-a.fraction);
      delta.addScaledVector(span.axis,-axial).addScaledVector(a.offset,alpha-1).addScaledVector(b.offset,-alpha);
      const radius=delta.length();
      if(radius<1e-8)continue;
      const angle=(Math.atan2(delta.dot(span.v),delta.dot(span.u))+Math.PI*2)%(Math.PI*2);
      const count=a.radii.length, step=2*Math.PI/count;
      const start=Math.min(count-1,Math.floor(angle/step)), end=(start+1)%count;
      const phi=angle-start*step;
      const r0=THREE.MathUtils.lerp(a.radii[start],b.radii[start],alpha);
      const r1=THREE.MathUtils.lerp(a.radii[end],b.radii[end],alpha);
      const bound=r0*r1*Math.sin(step)/(r1*Math.sin(step-phi)+r0*Math.sin(phi));
      const core=bound*.78, margin=bound*.17;
      if(radius<=core)continue;
      const target=core+margin*(1-Math.exp(-(radius-core)/margin));
      const weight=smooth(t,0,rings[0].fraction)*(1-smooth(t,rings.at(-1).fraction,1));
      position.addScaledVector(delta,weight*(target/radius-1)).applyMatrix4(back);
      pos.setXYZ(i,position.x,position.y,position.z);
    }
    geometry.computeVertexNormals();
  };
}
