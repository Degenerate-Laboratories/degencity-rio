// Original daemon interior art. The anatomical silhouettes, counts, colours and
// damage grades are workshop design choices. Each envelope is fitted to the
// mounted daemon's own bind-pose triangles and rig in daemon.js.
import * as THREE from 'three';
import { installOrganPress } from './organ-press.js';
import { REGULAR_OUTLET_LIMIT } from './circulation.js';
import { createContactModel, enableContactColor } from './interior-contact.js';
import { createInteriorSections } from './limb-interior-sections.js';
import { createDaemonVessels } from './daemon-vessels.js';
import { ANATOMY_LAYER, SKELETON_LAYER, studyBoneMaterial } from './skeleton-study.js';
import { fitPlayerInterior, playerSectionFit } from './player-interior-fit.js';
import { axialSkeleton } from './axial-skeleton.js';
import { createAppendicularSkeleton } from './appendicular-skeleton.js';
import { tearEdge, tearShader, fitTear, tearMaterial } from './skin-tears.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const shellName = (seg) => seg === 'head' ? 'Demon-Face' : /^(fore|arm)/.test(seg)
  ? 'Demon-Arms' : /^(leg|foot|shin)/.test(seg) ? 'Demon-Legs' : 'Demon-Torso';

// All copies of a body primitive, including newly split triangles, sample the
// same bind-space scar. A second material pass uses that same aperture to keep
// the frame-mounted internals inside the damaged region during large poses.
function makeMask() {
  // Four RGBA texels per tear. Storage grows on demand so further strikes
  // cannot seal an earlier opening, including a surface-only one.
  function table(capacity) {
    const tex=new THREE.DataTexture(new Float32Array(capacity*16),4,capacity,THREE.RGBAFormat,THREE.FloatType);
    tex.needsUpdate=true;
    return tex;
  }
  const uniforms={dqSiteCount:{value:0},dqTable:{value:table(16)},dqTearTime:{value:0}};
  function upload(sites) {
    let tex=uniforms.dqTable.value;
    if(tex.image.height<sites.length) {
      tex.dispose();
      tex=uniforms.dqTable.value=table(2**Math.ceil(Math.log2(sites.length)));
    }
    const data=tex.image.data;
    for(const [i,s] of sites.entries()) {
      const offset=16*i;
      data.set([s.p.x,s.p.y,s.p.z,s.extent.x,s.n.x,s.n.y,s.n.z,s.stage===3?-s.reach:s.reach,
        s.t.x,s.t.y,s.t.z,s.extent.y,s.previous.x,s.previous.y,s.started,0],offset);
    }
    uniforms.dqSiteCount.value=sites.length;
    tex.needsUpdate=true;
  }
  const patched = new WeakSet();
  function patch(material, mode, poseOffset) {
    const interior = mode === 'interior';
    if (patched.has(material)) return;
    patched.add(material);
    const before = material.onBeforeCompile.bind(material);
    const originalKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => originalKey + '/daemon-tear-v2/' + mode + (poseOffset ? '-posed' : '');
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      if (poseOffset) shader.uniforms.dqPoseOffset={value:poseOffset};
      const poseUniform=poseOffset ? 'uniform vec3 dqPoseOffset;' : '';
      shader.vertexShader = poseUniform+'attribute vec3 dqBind; varying vec3 dqPos;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n dqPos = dqBind'+(poseOffset?' + dqPoseOffset;':';'));
      shader.fragmentShader = `
        varying vec3 dqPos;
        uniform int dqSiteCount;
        uniform highp sampler2D dqTable;
        uniform float dqTearTime;
        ${tearShader}
        float dqEdge() {
          float best = 8.0;
          for (int i = 0; i < dqSiteCount; i++) {
            vec4 site = texelFetch(dqTable,ivec2(0,i),0);
            vec4 axis = texelFetch(dqTable,ivec2(1,i),0);
            ${interior ? 'if (axis.w > 0.0) continue;' : ''}
            vec3 delta = dqPos - site.xyz;
            float reach = abs(axis.w);
            if (dot(delta,delta) > reach*reach*2.5) continue;
            float depth = dot(delta, axis.xyz);
            if (depth < -reach * ${interior ? '1.0' : '0.47'} || depth > reach * .40) continue;
            vec4 tangent = texelFetch(dqTable,ivec2(2,i),0);
            vec4 initial = texelFetch(dqTable,ivec2(3,i),0);
            float age = smoothstep(0.,.18,dqTearTime-initial.z);
            vec2 extent = mix(initial.xy,vec2(site.w,tangent.w),age);
            vec2 uv = vec2(dot(delta,tangent.xyz),dot(delta,cross(axis.xyz,tangent.xyz))) / extent;
            if (max(abs(uv.x),abs(uv.y)) > 1.6) continue;
            float edge = dqTearEdge(uv,site.xyz);
            best = min(best, edge);
          }
          return best;
        }\n` + shader.fragmentShader;
      const clip = interior ? 'if (dqD > 1.08) discard;' : 'if (dqD < 1.0) discard;';
      shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n float dqD = dqEdge(); ' + clip);
      if (mode === 'skin') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          float dqRim = 1.0 - smoothstep(1.01, 1.19, dqD);
          float dqFiber = .5 + .5*sin(dot(dqPos,vec3(80., 120., 53.)) + 2.0*sin(dqPos.y*60.));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.072,.004,.008),vec3(.255,.032,.028),dqFiber),dqRim*.95);`);
      }
    };
    material.needsUpdate = true;
  }
  return { uniforms, patch, upload };
}

function bindAttribute(geometry, matrix) {
  const attr = geometry.getAttribute('position').clone().applyMatrix4(matrix);
  geometry.setAttribute('dqBind', attr);
}

function solid(color, roughness) {
  return new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0, clearcoat: 0.28, clearcoatRoughness: 0.24 });
}

function ellipsoid(center, radii, taper = 0, tilt = 0) {
  const geo = new THREE.SphereGeometry(1, 22, 16);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Axial taper and slight asymmetric bend distinguish the organ silhouette.
    const section = 1 + taper * z;
    p.setXYZ(i, x * section * radii.x + tilt * z * z * radii.x,
      y * section * radii.y, z * radii.z);
  }
  geo.computeVertexNormals();
  return geo.translate(center.x, center.y, center.z);
}

function cord(points, radius, divisions = 16) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), divisions, radius, 8, false);
}

// Give each fork the phase at its attachment on the preceding route. The
// opposed highlights then travel continuously outward and back along both
// rendered channels, with strength and speed supplied by the live solver.
function installFlowShader(geometry,seg,kind,allRoutes,materials) {
  const uv=geometry.getAttribute('uv');
  const coords=new Float32Array(uv.count);
  const known=[];
  for(const route of allRoutes.filter(r=>r.kind===kind)) {
    const ps=route.points, d=[0];
    for(let i=1;i<ps.length;i++) d.push(d[i-1]+ps[i].distanceTo(ps[i-1]));
    const length=d[d.length-1];
    let nearest=Infinity, offset=0;
    for(const prior of known) {
      const dist=ps[0].distanceToSquared(prior.p);
      if(dist<nearest) {nearest=dist;offset=prior.value;}
    }
    const along=v=>seg==='pelvis' && route.name==='trunk' ? length-v : offset+v;
    for(let i=0;i<ps.length;i++) known.push({p:ps[i],value:along(d[i])});
    for(let k=route.firstFace*3;k<route.endFace*3;k++){
      const j=geometry.index.getX(k);coords[j]=along(uv.getX(j)*length);
    }
  }
  geometry.setAttribute('dqFlowLength',new THREE.BufferAttribute(coords,1));
  const phase={value:0},gain={value:0};
  for(const m of materials) {
    m.customProgramCacheKey=()=> 'daemon-channel-wave-v1';
    m.onBeforeCompile=shader=>{
      shader.uniforms.dqFlowPhase=phase;shader.uniforms.dqFlowGain=gain;
      shader.vertexShader='attribute float dqFlowLength; varying float dqChannel;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n dqChannel=dqFlowLength;');
      shader.fragmentShader='varying float dqChannel; uniform float dqFlowPhase,dqFlowGain;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          float wave=0.5+0.5*cos(6.283185*(dqChannel*3.2-dqFlowPhase));
          diffuseColor.rgb *= 1.0+dqFlowGain*(0.93*pow(wave,5.0)-0.19);`);
    };
  }
  return {phase,gain,fullColor:new THREE.Color(kind==='supply'?0xc9494c:0x7776ae)};
}

export function createDaemonInterior({ body, segs, frames, bindFrame, bindLandmarks, scene, player, segOfBone }) {
  const roster = player && player.baseId !== 'daemon-male';
  const { uniforms, patch, upload } = makeMask();
  let nextTearId=1;
  let onTearFitted=null;
  const sites = [];
  const impactSites = new WeakMap();
  const outletSites = new Map();
  function pruneOutlets() {
    let changed = false;
    for (const [handle,site] of outletSites) {
      if (handle.active) continue;
      outletSites.delete(handle);
      site.outlets.delete(handle);
      changed = true;
    }
    return changed;
  }
  function bindOutlet(impact,handle) {
    const site = impactSites.get(impact);
    if (!handle?.active || !site || !sites.includes(site)) return false;
    pruneOutlets();
    // The circuit reuses the first handle when an existing tear widens.
    if (outletSites.has(handle)) return true;
    if (outletSites.size >= REGULAR_OUTLET_LIMIT) return false;
    outletSites.set(handle,site);
    site.outlets.add(handle);
    sync();
    return true;
  }
  const builds = new Map();
  const shells = new Map();
  const ray = new THREE.Raycaster();
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const distance = new THREE.MeshDistanceMaterial();
  patch(depth, 'depth');
  patch(distance, 'depth');
  const shellTest = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const domains = new Map();
  for (const [seg,m] of Object.entries(bindFrame)) domains.set(seg, m.clone().invert());

  // Isolate triangles by their owning segments. Unified body meshes and split
  // material islands use the same query, including either side of a joint.
  function registerShell(key, mesh, geometry) {
    const test = new THREE.Mesh(geometry, shellTest);
    test.matrixAutoUpdate = false;
    test.matrixWorld.copy(mesh.bindMatrix);
    test.userData.donor = mesh;
    if (!shells.has(key)) shells.set(key, []);
    shells.get(key).push(test);
  }
  function registerPlayerShell(mesh) {
    const source = mesh.geometry;
    const {skinIndex,skinWeight} = source.attributes;
    const owners = mesh.skeleton.bones.map(segOfBone);
    const vertices = new Array(skinIndex.count);
    for(let i=0;i<vertices.length;i++) {
      let slot=0;
      for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,slot)) slot=j;
      vertices[i]=owners[skinIndex.getComponent(i,slot)];
    }
    const bySegment = new Map();
    const triangles = source.index;
    for(let i=0;i<triangles.count;i+=3) {
      const a=triangles.getX(i), b=triangles.getX(i+1), c=triangles.getX(i+2);
      const keys=[vertices[a],vertices[b],vertices[c]];
      for(let j=0;j<3;j++){
        const key=keys[j];
        if(keys.indexOf(key)!==j)continue;
        if(!bySegment.has(key))bySegment.set(key,[]);
        bySegment.get(key).push(a,b,c);
      }
    }
    for (const [key,indices] of bySegment) {
      const proxy = new THREE.BufferGeometry();
      proxy.attributes = {...source.attributes};
      proxy.setIndex(indices);
      registerShell(key,mesh,proxy);
    }
  }
  function installSkin(sc, original = false) {
    sc.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const skin = roster ? mesh.userData.chamberSkin || mesh.userData.chamberHead
        : ['Demon-Face','Demon-Arms','Demon-Torso','Demon-Legs'].includes(mesh.material.name);
      if (!skin) return;
      if (!mesh.geometry.hasAttribute('dqBind')) bindAttribute(mesh.geometry, mesh.bindMatrix);
      patch(mesh.material, 'skin');
      mesh.customDepthMaterial = depth;
      mesh.customDistanceMaterial = distance;
      if (!original) return;
      if (roster) registerPlayerShell(mesh);
      else registerShell(mesh.material.name,mesh,mesh.geometry);
    });
  }
  installSkin(body, true);
  const materials = {
    bone: solid(0xc9a883, .47), fiber: solid(0x843337, .31), fascia: solid(0xa87160, .38),
    lining: solid(0x451a21, .65), heart: solid(0x833746,.24), lung: solid(0xaa5c61,.36),
    liver: solid(0x723337,.23), gut: solid(0xc17c70,.32),
  };
  materials.lining.side = THREE.BackSide;
  for (const material of Object.values(materials)) patch(material, 'interior');

  // Cast in the unmodified donor domain. A capsule contact supplies the side;
  // the nearest intersection with that side's actual skin supplies the surface.
  function shellHit(seg, localPoint, localNormal) {
    const bind = bindFrame[seg];
    const p = localPoint.clone().applyMatrix4(bind);
    const n = localNormal.clone().transformDirection(bind);
    const reach = segs.get(seg).r * 4 + segs.get(seg).len;
    ray.set(p.clone().addScaledVector(n, reach), n.clone().negate());
    ray.far = reach * 2;
    const native = segs.get(seg).source ?? seg;
    const hits = ray.intersectObjects(shells.get(roster ? native : shellName(native)) ?? [], false);
    let nearest = null;
    for (const hit of hits) {
      if (hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(n) <= 0) continue;
      if (!nearest || hit.point.distanceToSquared(p) < nearest.point.distanceToSquared(p)) nearest = hit;
    }
    return nearest;
  }
  function localSurface(seg, localPoint, localNormal) {
    const hit = shellHit(seg, localPoint, localNormal);
    return hit ? hit.point.applyMatrix4(domains.get(seg)) : localPoint.clone();
  }
  function surface(seg, p, n) {
    if (!segs.has(seg) || n.lengthSq() < 1e-8) return p.clone();
    const frame = frames[seg];
    const localN = n.clone().transformDirection(frame.matrixWorld.clone().invert());
    return frame.localToWorld(localSurface(seg, frame.worldToLocal(p.clone()), localN));
  }

  // Measure the shell extent at the centre station along each transverse axis.
  // Keep the silhouette asymmetric by retaining the centre of the two hits.
  function measure(seg, station = 0) {
    const s = segs.get(seg);
    const at = vec(0, 0, station * s.len);
    const axisAt = (x,y) => {
      const n = vec(x,y,0);
      return localSurface(seg, at.clone().addScaledVector(n,s.r), n);
    };
    const right = axisAt(1,0).x, left = axisAt(-1,0).x;
    const front = axisAt(0,1).y, back = axisAt(0,-1).y;
    return { x:(right+left)*.5, y:(front+back)*.5,
      width: Math.max(s.r*.1,(right-left)*.5), depth: Math.max(s.r*.1,(front-back)*.5) };
  }

  const fitted = roster ? fitPlayerInterior({body, player, bindLandmarks, segOfBone}) : null;
  const conform = roster && player.profile ? playerSectionFit(player.profile,player.sourceScale) : null;
  const points = fitted?.points ?? bindLandmarks;
  const landmark = (seg, name) => points.get(name)?.clone().applyMatrix4(domains.get(seg)) ?? null;
  const buildLimbBones = createAppendicularSkeleton({ body, segs, bindFrame, landmark, fittedClouds:fitted?.clouds });
  const vessels = createDaemonVessels({segs, bindFrame, landmark, measure});
  const contactModel = createContactModel();
  const vesselMaterials = [];
  let vesselHits = 0;
  const studyMaterial = studyBoneMaterial();
  studyMaterial.vertexColors = true;
  for (const key of ['bone','heart','lung','liver','gut']) materials[key].vertexColors = true;
  const studyBones = new Map();
  const shaftArt = createInteriorSections({build,builds,studyBones,domains,frames,sites,sync});

  function skeletonFor(seg) {
    if (studyBones.has(seg)) return studyBones.get(seg);
    const axial = seg === 'head' || seg === 'torso' || seg === 'pelvis';
    const parts = axial ? axialSkeleton({
      seg, len: segs.get(seg).len, body, bindToLocal: domains.get(seg), face:fitted?.face,
      measure: (station) => measure(seg, station), landmark: (name) => landmark(seg, name),
    }) : buildLimbBones(seg);
    if (conform) for (const geometry of parts) conform(seg,geometry,bindFrame[seg]);
    const apply = geometry => {
      if (!geometry.hasAttribute('dqBind')) bindAttribute(geometry, bindFrame[seg]);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      studyBones.get(seg).geometry = geometry;
      const masked = builds.get(seg)?.parts.find(p => p.key === 'bone');
      if (masked) masked.mesh.geometry = geometry;
      shaftArt.updateBone(seg,geometry);
    };
    contactModel.registerBone(seg, parts, apply);
    const geometry = mergeGeometries(parts);
    contactModel.installOriginal(seg, geometry);
    geometry.computeBoundingBox();
    bindAttribute(geometry, bindFrame[seg]);
    const mesh = new THREE.Mesh(geometry, studyMaterial);
    mesh.name = 'daemon skeleton';
    mesh.layers.set(SKELETON_LAYER);
    mesh.layers.enable(ANATOMY_LAYER);
    frames[seg].add(mesh);
    studyBones.set(seg, mesh);
    return mesh;
  }

  function skeletonBounds() {
    const bounds = new THREE.Box3();
    for (const seg of segs.keys()) {
      const mesh = skeletonFor(seg);
      mesh.updateWorldMatrix(true, false);
      bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    }
    return bounds;
  }

  function build(seg) {
    if (builds.has(seg)) return builds.get(seg);
    const group = new THREE.Group();
    group.name = seg + ' daemon interior';
    frames[seg].add(group);
    const {len} = segs.get(seg);
    const {x,y,width:w,depth:d} = measure(seg);
    const h = len / 2;
    const point = (px,py,pz) => vec(x+px*w, y+py*d, pz*h);
    const fibers = [], fascia = [], parts = [];
    const part = (name, key, geo, organ = false) => {
      if (conform && key!=='bone') conform(seg,geo,bindFrame[seg]);
      if (!geo.hasAttribute('dqBind')) bindAttribute(geo, bindFrame[seg]);
      if (organ) enableContactColor(geo);
      const poseOffset=organ ? vec() : null;
      const material=organ ? materials[key].clone() : materials[key];
      if(organ)patch(material,'interior',poseOffset);
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = 'daemon ' + name;
      group.add(mesh);
      let study;
      if (organ) {
        // The aperture and integrated views share mutable vertex geometry.
        study = new THREE.Mesh(geo, materials[key].clone());
        study.name = mesh.name;
        study.layers.set(ANATOMY_LAYER);
        frames[seg].add(study);
      }
      if (organ) geo.computeBoundingSphere();
      const record={ mesh, study, key, name, organ, poseOffset, seg,
        contained:organ, radius:organ ? geo.boundingSphere.radius : 0 };
      if (organ) record.press=installOrganPress(record);
      parts.push(record);
    };
    const orb = (px,py,pz,rx,ry,rz,taper=0,tilt=0) => ellipsoid(point(px,py,pz), vec(rx*w,ry*d,rz*h),taper,tilt);
    // Recessed body cavity. A lit far wall keeps a fully opened aperture opaque.
    part('cavity', 'lining', orb(0,0,0,.88,.84,1.04));
    if (seg === 'torso' || seg === 'pelvis') {
      const core = seg === 'torso';
      if (core) {
        for (const side of [-1,1]) {
          const lower = orb(side*.45,.04,-.02,.33,.49,.48,-.22,side*.16);
          const upper = orb(side*.41,-.02,.38,.26,.40,.42,-.40,side*.2);
          part('lung ' + (side<0?'L':'R'), 'lung', mergeGeometries([lower,upper]), true);
        }
        const heart = [
          orb(-.11,.37,.03,.24,.31,.33,.48,-.52),
          cord([point(-.12,.34,.22),point(-.16,.36,.41),point(-.07,.34,.48),point(.02,.26,.40)],d*.093),
          cord([point(-.07,.38,.25),point(.04,.43,.32),point(.10,.37,.37)],d*.076),
          cord([point(-.11,.61,.16),point(-.08,.65,.02),point(-.12,.56,-.17)],d*.028),
        ];
        part('heart','heart',mergeGeometries(heart),true);
        part('liver','liver',orb(.18,.15,-.50,.56,.50,.24,.28,.55),true);
      }
      // One continuous coiled organ across the lower aperture.
      const coil = [];
      for (let i=0; i<=56; i++) {
        const t=i/56, a=t*Math.PI*8;
        coil.push(point(.50*Math.sin(a),.25+.16*Math.cos(a),core?-.93+.40*t+.055*Math.sin(2*a):-.65+1.2*t));
      }
      part('intestinal coil','gut',cord(coil,Math.min(w,d)*.115,96),true);
    } else if (seg !== 'head') {
      const scale = Math.min(w,d);
      // Split longitudinal muscle bellies leave a view between the fibres.
      for (let i=0;i<5;i++) {
        const a = 2*Math.PI*i/5 + .27;
        const cx=Math.cos(a)*.52, cy=Math.sin(a)*.52;
        fibers.push(orb(cx,cy,0,.18,.19,.81,-.15,cx*.30));
        fascia.push(cord([point(cx*.69,cy*.69,-.92),point(cx,cy,-.50),point(cx,cy,.50),point(cx*.7,cy*.7,.90)],scale*.045));
      }
    }
    part('skeleton', 'bone', skeletonFor(seg).geometry);
    if (fibers.length) part('muscle bundles','fiber',mergeGeometries(fibers));
    if (fascia.length) part('fascia','fascia',mergeGeometries(fascia));
    const vesselGeometry = vessels.geometry(seg);
    for (const kind of ['supply', 'return']) {
      const geometry = vesselGeometry[kind];
      if (!geometry) continue;
      bindAttribute(geometry, bindFrame[seg]);
      const base = solid(kind === 'supply' ? 0xbd353b : 0x54518e, .30);
      const masked = base.clone();
      const wave=installFlowShader(geometry, seg, kind, vessels.routes(seg), [base,masked]);
      patch(masked, 'interior');
      vessels.patchWall?.(seg,kind,base);
      vessels.patchWall?.(seg,kind,masked);
      const mesh = new THREE.Mesh(geometry, masked);
      mesh.name = 'daemon ' + kind + ' vessels';
      group.add(mesh);
      const study = new THREE.Mesh(geometry, base);
      study.name = mesh.name;
      study.layers.set(ANATOMY_LAYER);
      frames[seg].add(study);
      vesselMaterials.push({seg, kind, base, masked, wave});
      parts.push({mesh, study, key:'vessel', name:kind, organ:false});
    }
    const record = {group,parts};
    builds.set(seg,record);
    return record;
  }

  function sync() {
    upload(sites);
    for (const [seg, b] of builds) b.group.visible = sites.some(s=>(s.stage===3 || s.outlets.size) && shaftArt.opens(seg,s));
  }

  function animatedExtent(site) {
    const alpha=THREE.MathUtils.smoothstep(uniforms.dqTearTime.value-site.started,0,.18);
    return site.previous.clone().lerp(site.extent,alpha);
  }

  // CPU pointer hits follow the same bind-space openings as the skin and
  // cavity shaders. This keeps a blade on the exposed solid it actually hits.
  const apertureDelta=vec(), apertureCross=vec();
  function inAperture(p,deep) {
    for(const site of sites) {
      if(deep && site.stage!==3)continue;
      const delta=apertureDelta.subVectors(p,site.p);
      if(delta.lengthSq()>site.reach*site.reach*2.5)continue;
      const depth=delta.dot(site.n);
      if(depth < -site.reach*(deep?1:.47) || depth>site.reach*.40)continue;
      const extent=animatedExtent(site);
      const x=delta.dot(site.t)/extent.x, y=delta.dot(apertureCross.crossVectors(site.n,site.t))/extent.y;
      if(Math.abs(x)<=1.6 && Math.abs(y)<=1.6 && tearEdge(x,y,site.p)<(deep?1.08:1))return true;
    }
    return false;
  }
  function pickInterior(caster,closest) {
    if(!sites.some(s=>s.stage===3))return null;
    let result=null;
    for(const [seg,b] of builds) {
      if(!b.group.visible)continue;
      for(const part of b.parts) {
        const {mesh}=part;
        if(!mesh.visible || !mesh.geometry.index.count)continue;
        for(const hit of caster.intersectObject(mesh,false)) {
          if(hit.distance>=closest)break;
          const p=frames[seg].worldToLocal(hit.point.clone()).applyMatrix4(bindFrame[seg]);
          if(!inAperture(p,true))continue;
          const normal=hit.face.normal.clone().transformDirection(mesh.matrixWorld);
          if(normal.dot(caster.ray.direction)>0)normal.negate();
          result={seg,point:hit.point,normal,distance:hit.distance,covered:false,
            organ:part.organ ? part : null, layer:part.key};
          closest=hit.distance;
          break;
        }
      }
    }
    return result;
  }
  function damage(seg, worldPoint, worldN, amount, stroke, instant=false, tearId, drawn=false, triangle) {
    if (!segs.has(seg) || worldN.lengthSq() < .00001) return null;
    const frame = frames[seg], bind = bindFrame[seg];
    const local = frame.worldToLocal(worldPoint.clone());
    const inverse=frame.matrixWorld.clone().invert();
    const normal = worldN.clone().transformDirection(inverse);
    let hit = shellHit(seg,local,normal);
    if (triangle) {
      // An interpolated joint surface is not rigidly owned by a single frame.
      // Use the picked triangle's barycentric bind point instead of projecting
      // a capsule contact through one bone's inverse transform.
      const {mesh,geometry,indices,barycentric} = triangle;
      const vertices=indices.map(i=>vec().fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(mesh.bindMatrix));
      const point=vertices[0].clone().multiplyScalar(barycentric.x)
        .addScaledVector(vertices[1],barycentric.y).addScaledVector(vertices[2],barycentric.z);
      const faceN=new THREE.Triangle(...vertices).getNormal(vec());
      if(faceN.dot(normal.clone().transformDirection(bind))<0)faceN.negate();
      normal.copy(faceN).transformDirection(domains.get(seg));
      hit={point,object:{geometry,userData:{donor:mesh}}};
    }
    const snapped = hit ? hit.point.applyMatrix4(domains.get(seg)) : local;
    const p = snapped.clone().applyMatrix4(bind);
    const n = normal.transformDirection(bind);
    const r = segs.get(seg).r;
    const along = stroke?.lengthSq() ? stroke.clone().transformDirection(inverse).transformDirection(bind) : null;
    if(along) along.addScaledVector(n,-along.dot(n));
    const directed=along && along.lengthSq()>.04;
    if(directed)along.normalize();
    let site = sites.find(s => s.id === tearId && s.seg === seg && s.p.distanceTo(p) < r*1.95)
      ?? sites.find(s=>s.seg===seg && s.n.dot(n)>.35 && s.p.distanceTo(p)<r*.9 &&
      (!directed || !s.directed || Math.abs(s.t.dot(along))>.60));
    if (!amount) return site ?? null;
    if (!site) {
      const originalShell = hit?.object ?? (roster ? null : shells.get(shellName(segs.get(seg).source ?? seg))?.[0]);
      if (!originalShell) return null;
      const t = directed ? along : vec(0,0,1).transformDirection(bind);
      if (Math.abs(t.dot(n))>.92) t.set(1,0,0).transformDirection(bind);
      t.addScaledVector(n,-t.dot(n)).normalize();
      site = {id:nextTearId++,originalShell,seg,p,n,t,directed,stage:0,depth:snapped.length()*1.5,outlets:new Set()};
      site.reach=Math.max(r*1.83,site.depth);
      sites.push(site);
    }
    const grade = Math.min(3,site.stage+amount);
    if(site.stage===grade) return site;
    // A drawn incision parts around the tool's path. The wide inspection
    // opening and large ruptures can expose a much larger cavity.
    const opening=drawn ? [1.28,.50] : [seg==='torso' ? 1.70 : 1.50,1.25];
    const sizes=[[0,0],[directed ? .88 : .57,.055],[1.03,.17],opening];
    const size=new THREE.Vector2(...sizes[grade]).multiplyScalar(r);
    if (site.extent) size.max(site.extent);
    const oldSize=site.stage ? animatedExtent(site) : size.clone().multiply(new THREE.Vector2(.56,.30));
    site.stage=grade;
    if(grade>=2)build(seg);
    fitSite(site,size,oldSize,instant);
    return site;
  }

  function fitSite(site,size,oldSize,instant=false) {
    const seg=site.seg, r=segs.get(seg).r;
    site.extent=size;
    site.previous=instant?size:oldSize;
    site.started=uniforms.dqTearTime.value;
    const originalShell=site.originalShell;
    const donor=originalShell.userData.donor;
    const fit=fitTear(site,{geometry:originalShell.geometry,bindMatrix:donor.bindMatrix},r,site.previous,size);
    if (!site.lips) {
      site.lips=donor.clone(false);
      site.lips.name='Torn skin '+site.id;
      site.lips.frustumCulled=false;
      site.lips.material=tearMaterial(donor.material);
      site.lips.customDepthMaterial=undefined;
      site.lips.customDistanceMaterial=undefined;
      site.lips.layers.enable(ANATOMY_LAYER);
      donor.parent.add(site.lips);
    } else site.lips.geometry.dispose();
    site.lips.geometry=fit;
    onTearFitted?.(site.lips);
    site.lips.updateMorphTargets();
    site.lips.morphTargetInfluences[0]=instant?0:1;
    sync();
    return site;
  }

  // The final stroke can arrive a little to one side of a narrow existing
  // slit as the limb recoils. Broaden that slit up to the actual crossing.
  // Its center and long axis stay attached to the original skin.
  function finishCut(seg,id,worldPoint) {
    const site=sites.find(s=>s.id===id);
    if(!site || !frames[seg]) return;
    const r=segs.get(seg).r;
    const delta=frames[seg].worldToLocal(worldPoint.clone()).applyMatrix4(bindFrame[seg]).sub(site.p);
    if(delta.length()>2.3*r) return;
    const across=vec().crossVectors(site.n,site.t), axis=vec(0,0,1).transformDirection(bindFrame[seg]);
    const length=site.extent.clone();
    length.x=Math.max(length.x, Math.min(2*r,Math.abs(delta.dot(site.t))*1.35+.20*r));
    length.y=Math.max(length.y, Math.min(1.5*r,Math.abs(delta.dot(across))*1.35+.24*r));
    const xSlope=Math.abs(axis.dot(site.t)), ySlope=Math.abs(axis.dot(across));
    const clearance=Math.abs(delta.dot(axis))+.27*r;
    if(xSlope>ySlope)length.x=Math.max(length.x,Math.min(2*r,clearance/Math.max(.12,xSlope)));
    else length.y=Math.max(length.y,Math.min(1.5*r,clearance/Math.max(.12,ySlope)));
    fitSite(site,length,length,true);
  }

  function pullLip(site, seg, initial, target) {
    if (!sites.includes(site) || !frames[seg]) return;
    const current=frames[seg].worldToLocal(target.clone()).applyMatrix4(bindFrame[seg]);
    const across=vec().crossVectors(site.n,site.t);
    const sign=Math.sign(initial.point.clone().sub(site.p).dot(across)) || 1;
    const travel=current.sub(initial.point).dot(across)*sign;
    const r=segs.get(seg).r;
    const width=Math.min(initial.width + r*.65, initial.width + Math.max(0,travel)*.55);
    if(width <= site.extent.y + r*.065)return;
    fitSite(site,new THREE.Vector2(site.extent.x,width),animatedExtent(site));
  }

  function openTorso() {
    const f = frames.torso, s = segs.get('torso');
    const local = localSurface('torso',vec(0,s.r,-.04*s.len),vec(0,1,0));
    const p = f.localToWorld(local);
    damage('torso',p,vec(0,1,0).transformDirection(f.matrixWorld),3,null,true);
    return p;
  }
  function findOrgan(worldPoint,onlySite,exclude) {
    let closest, frame, site, localContact, radius, seg, best = Infinity;
    const triangle=new THREE.Triangle(), nearest=vec(), query=vec();
    for (const opening of sites) {
      if ((onlySite && onlySite!==opening) || opening.stage!==3 || !['torso','pelvis'].includes(opening.seg)) continue;
      const key=opening.seg, candidateFrame=frames[key], r=segs.get(key).r;
      const {x:width,y:height}=animatedExtent(opening);
      const inverse=domains.get(key);
      const origin=opening.p.clone().applyMatrix4(inverse);
      const axis=opening.n.clone().transformDirection(inverse), tangent=opening.t.clone().transformDirection(inverse);
      const cross=vec().crossVectors(axis,tangent);
      const local=candidateFrame.worldToLocal(worldPoint.clone());
      const delta=vec();
      // Match the irregular rim in dqEdge; a closed or remote site cannot
      // release a prop through an intact part of the shell.
      const inside=(p,frontSlop)=>{
        delta.copy(p).sub(origin);
        const depth=delta.dot(axis);
        if(depth < -Math.max(r*1.83,opening.depth) || depth>frontSlop)return false;
        return tearEdge(delta.dot(tangent)/width,delta.dot(cross)/height,opening.p)<=1.02;
      };
      if (!inside(local,r*.66)) continue;
      for (const part of builds.get(key).parts) {
        if (!part.organ || !part.mesh.visible || exclude?.has(part)) continue;
        const g=part.mesh.geometry, indices=g.index, vertices=g.getAttribute('position');
        for(let i=0;i<indices.count;i+=3) {
          triangle.a.fromBufferAttribute(vertices,indices.getX(i));
          triangle.b.fromBufferAttribute(vertices,indices.getX(i+1));
          triangle.c.fromBufferAttribute(vertices,indices.getX(i+2));
          triangle.closestPointToPoint(query.copy(local).sub(part.mesh.position),nearest);
          nearest.add(part.mesh.position);
          const distance=nearest.distanceToSquared(local);
          if(distance>=best || !inside(nearest,r*.38))continue;
          closest=part; best=distance; frame=candidateFrame; site=opening;
          radius=r; seg=key; localContact=nearest.clone();
        }
      }
    }
    if (!closest) return null;
    const tangential = localContact.applyMatrix4(bindFrame[seg]).sub(site.p);
    tangential.addScaledVector(site.n,-tangential.dot(site.n)).clampLength(0,radius*.8);
    const target=tangential.add(site.p).applyMatrix4(domains.get(seg));
    const localN=site.n.clone().transformDirection(domains.get(seg));
    return {site,part:closest,frame,seg,localN,localExit:localSurface(seg,target,localN)};
  }

  function detachOrgan(candidate) {
    if (!candidate || !sites.includes(candidate.site) || !candidate.part.mesh.visible) return null;
    const {part,frame,seg,localExit,localN}=candidate;
    const attached=part.mesh;
    const geo=attached.geometry.clone();
    geo.deleteAttribute('dqBind');
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const center=geo.boundingSphere.center.clone();
    geo.translate(-center.x,-center.y,-center.z);
    contactModel.inheritOrgan(attached.geometry,geo);
    const freed=new THREE.Mesh(geo,materials[part.key].clone());
    freed.name=attached.name;
    freed.position.copy(frame.localToWorld(center.add(attached.position)));
    frame.getWorldQuaternion(freed.quaternion);
    attached.visible=false;
    part.study.visible=false;
    freed.layers.enable(ANATOMY_LAYER);
    freed.addEventListener('removed',()=>contactModel.forgetOrgan(geo));
    scene.add(freed);
    return {name:part.name,seg,mesh:freed,p:freed.position.clone(),torn:!!part.torn,
      exit:frame.localToWorld(localExit.clone()),normal:localN.clone().transformDirection(frame.matrixWorld)};
  }
  function releaseOrgan(p) { return detachOrgan(findOrgan(p)); }

  // The escape corridor has to fit the organ's measured profile across the
  // local cut. The lower lip supplies a downhill route for a side opening.
  // Ribs still blocking the middle of that corridor retain the organ.
  const clearanceRay=new THREE.Raycaster();
  clearanceRay.layers.enableAll();
  function planSpill(site,gravity,heldPart=null) {
    if (!sites.includes(site) || site.stage!==3) return null;
    const seg=site.seg, frame=frames[seg], inverse=domains.get(seg), r=segs.get(seg).r;
    const origin=site.p.clone().applyMatrix4(inverse), n=site.n.clone().transformDirection(inverse);
    const across=site.t.clone().transformDirection(inverse), high=vec().crossVectors(n,across);
    const down=gravity.clone().transformDirection(frame.matrixWorld.clone().invert());
    const tangentDown=down.clone().addScaledVector(n,-n.dot(down));
    const excluded=new Set(heldPart ? [heldPart] : []), pt=vec();
    const skeleton=skeletonFor(seg);
    skeleton.updateWorldMatrix(true,false);
    const {x:width,y:height}=animatedExtent(site);
    while(true) {
      const choice=findOrgan(frame.localToWorld(origin.clone()),site,excluded);
      if (!choice) return null;
      const part=choice.part, g=part.mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const rest=g.boundingSphere.center.clone();
      let rx=0,ry=0,thickness=0;
      const positions=g.getAttribute('position');
      for(let i=0;i<positions.count;i++){
        pt.fromBufferAttribute(positions,i).sub(rest);
        rx=Math.max(rx,Math.abs(pt.dot(across)));
        ry=Math.max(ry,Math.abs(pt.dot(high)));
        thickness=Math.max(thickness,Math.abs(pt.dot(n)));
      }
      excluded.add(part);
      if (rx>=width*.94 || ry>=height*.94) continue;
      const radial=choice.localExit.clone().sub(origin);
      const roomX=width*.93-rx,roomY=height*.93-ry;
      const bound=(q,range)=>THREE.MathUtils.clamp(q,-range,range);
      const target=origin.clone()
        .addScaledVector(across,bound(radial.dot(across)+tangentDown.dot(across)*roomX*.80,roomX))
        .addScaledVector(high,bound(radial.dot(high)+tangentDown.dot(high)*roomY*.80,roomY));
      choice.localExit=localSurface(seg,target,n).addScaledVector(n,thickness*.65);
      const startOffset=part.mesh.position.clone();
      rest.add(startOffset);
      const path=choice.localExit.clone().sub(rest);
      if(path.lengthSq()<1e-8)continue;
      const length=path.length(), direction=path.divideScalar(length);
      const start=frame.localToWorld(rest.clone());
      const worldDir=direction.clone().transformDirection(frame.matrixWorld);
      clearanceRay.set(start,worldDir);
      clearanceRay.near=0;clearanceRay.far=length;
      if(clearanceRay.intersectObject(skeleton,false).length) continue;
      return {...choice,rest,startOffset,length,direction};
    }
  }
  const frameBases=Object.fromEntries(Object.entries(bindFrame).map(([k,m])=>[k,new THREE.Matrix3().setFromMatrix4(m)]));
  const offsets=new Map();
  function poseContained(seg,part,offset) {
    if (!part.mesh.visible) return;
    part.mesh.position.copy(offset);part.study.position.copy(offset);
    part.poseOffset.copy(offset).applyMatrix3(frameBases[seg]);
  }
  function moveContained(plan,distance) {
    poseContained(plan.seg,plan.part,plan.direction.clone().multiplyScalar(distance).add(plan.startOffset));
  }
  function supportedOrgans(seg) {
    if (offsets.has(seg))return offsets.get(seg);
    const b=build(seg);
    b.group.visible=sites.some(s=>s.seg===seg && (s.stage===3 || s.outlets.size));
    const records=[];
    for (const part of b.parts.filter(p=>p.organ)) {
      const g=part.mesh.geometry;
      g.computeBoundingBox();g.computeBoundingSphere();
      const box=g.boundingBox,center=g.boundingSphere.center.clone(), size=box.getSize(vec());
      // Probe the donor skin from the outermost supporting vertex in each
      // transverse direction. Along the long axis also respect the seam plane.
      const limit=Math.min(g.boundingSphere.radius*.105,segs.get(seg).r*.060);
      const lower=vec(),upper=vec(),q=vec(),positions=g.getAttribute('position');
      for(let axis=0;axis<3;axis++)for(const sign of [-1,1]) {
        const n=vec().setComponent(axis,sign);
        let tip=0,best=-Infinity;
        for(let i=0;i<positions.count;i++){
          const value=q.fromBufferAttribute(positions,i).dot(n);
          if(value>best){best=value;tip=i;}
        }
        q.fromBufferAttribute(positions,tip);
        let slack;
        if(axis===2)slack=segs.get(seg).len*.5-best;
        else slack=localSurface(seg,q,n).sub(q).dot(n);
        const allow=THREE.MathUtils.clamp(slack*.45,0,limit);
        (sign===1?upper:lower).setComponent(axis,allow*sign);
      }
      records.push({part,center,lower,upper,size,limit});
    }
    offsets.set(seg,records);return records;
  }
  function cavitySites() {
    return sites.filter(s=>s.stage===3 && (s.seg==='torso'||s.seg==='pelvis'));
  }
  function clear() {
    for (const site of sites) {
      site.lips?.removeFromParent();
      site.lips?.geometry.dispose();
      site.outlets.clear();
    }
    outletSites.clear();
    sites.length = 0;
    vesselHits = 0;
    for (const {wave} of vesselMaterials) { wave.phase.value=0; wave.gain.value=0; }
    vessels.clear?.();
    contactModel.clear();
    for (const b of builds.values()) for (const part of b.parts) {
      part.mesh.visible = true;
      if (part.study) part.study.visible = true;
      if (part.organ) { part.torn=false; part.mesh.position.set(0,0,0); part.study.position.set(0,0,0); part.poseOffset.set(0,0,0); }
    }
    sync();
  }
  function stats() {
    const visible = [...builds.values()].filter(b=>b.group.visible).flatMap(b=>b.parts);
    return { ...contactModel.stats(), vesselHits, sites:sites.length, tearFaces:sites.reduce((count,s)=>count+s.lips.geometry.index.count/3,0), retainedOpenings:new Set(outletSites.values()).size, maxStage:Math.max(0,...sites.map(s=>s.stage)),
      boneMeshes:visible.filter(p=>p.key==='bone').length,
      organMeshes:visible.filter(p=>p.organ && p.mesh.visible).length };
  }
  function studyAnatomy() {
    for (const seg of segs.keys()) {
      build(seg);
      skeletonFor(seg);
    }
    sync();
    return skeletonBounds();
  }

  // Pulse brightness and wet highlights follow the live fantasy circulation
  // state in either presentation. Both stops fade when a segment disconnects.
  function updateCirculation(circulation,dt=0) {
    pruneOutlets();
    uniforms.dqTearTime.value += dt;
    for(const site of sites) {
      const influence=site.lips?.morphTargetInfluences;
      if(influence?.[0]>0) influence[0]=1-THREE.MathUtils.smoothstep(uniforms.dqTearTime.value-site.started,0,.18);
    }
    for (const {seg,kind,base,masked,wave} of vesselMaterials) {
      const pressure = Math.min(1, circulation.pressure(seg,kind));
      if (!Number.isFinite(pressure)) continue;
      const fill=circulation.fill(seg,kind), flow=circulation.flow(seg,kind);
      const connected=circulation.connected?.(seg) ?? true;
      const pulse=kind==='supply' ? circulation.pulse : circulation.pulse*.25;
      const activity=THREE.MathUtils.clamp(Math.sqrt(flow)*fill,0,1);
      const light=THREE.MathUtils.clamp(fill*(connected?.50:.08)+pressure*(.64+pulse*.13),0,1);
      base.color.setHex(kind==='supply'?0x371e26:0x272332).lerp(wave.fullColor,light);
      masked.color.copy(base.color);
      base.roughness=masked.roughness=.64-fill*.20-pressure*.16;
      wave.phase.value=(wave.phase.value + dt*(kind==='supply'?1:-1)*activity*2.4) % 1;
      wave.gain.value=activity*(connected?1:.26);
    }
  }

  // Every solid candidate is a ray/triangle intersection. A solid contact
  // absorbs this event so an occluded object cannot receive the same strike.
  const probe = new THREE.Raycaster();
  probe.layers.enableAll();
  function impact(seg,p,n,{kind='cut', deep=false, direction, strength=1, reach, radius, advance, stroke, tearId, triangle} = {}) {
    const result = {stage:0,contacts:[],origin:p.clone(),direction:vec(),reach:0,exit:p.clone()};
    if (!segs.has(seg) || n.lengthSq() < 1e-8) return result;
    const outward = n.clone().normalize(), frame = frames[seg];
    const s = segs.get(seg);
    result.exit = triangle ? p.clone() : surface(seg,p,outward);
    const dir = direction?.lengthSq() ? direction.clone().normalize() : outward.clone().negate();
    result.direction.copy(dir);
    const drawn=stroke?.lengthSq() && ['cut','slice','saw','chainsaw'].includes(kind);
    const site = damage(seg,result.exit,outward,advance ?? (deep && kind !== 'puncture' ? 2 : 1),stroke ?? direction,false,tearId,drawn,triangle);
    if (!site) return result;
    impactSites.set(result,site);
    result.stage = site.stage;
    result.tearId = site.id;
    result.aperture = site.extent.clone();
    // Distances and strength are sandbox affordances relative to the measured segment.
    const isBlunt = kind==='blunt' || kind==='crush' || kind==='blast';
    const fraction = deep || isBlunt || kind==='puncture' ? 1.70 : result.stage>=2 ? 1.30 : .38;
    result.reach = THREE.MathUtils.clamp(reach ?? s.r*fraction,0,s.len+s.r*2);
    if (!result.reach) return result;
    result.origin.copy(result.exit).addScaledVector(dir,-s.r*.005);
    const localStart = frame.worldToLocal(result.origin.clone());
    const localEnd = frame.worldToLocal(result.origin.clone().addScaledVector(dir,result.reach));
    const localDir = localEnd.clone().sub(localStart).normalize();
    const swath = THREE.MathUtils.clamp(radius ?? s.r*(isBlunt?.105:.033), 0, s.r*.30);
    const native=s.source ?? seg;
    const vascular = vessels.contact(native,localStart,localEnd,swath);
    const b = build(seg);
    // A hidden parent still has current physical coordinates. The Three ray
    // tests geometry directly; released organs are excluded explicitly.
    b.group.updateWorldMatrix(true,true);
    probe.set(result.origin,dir);
    probe.far=result.reach;
    const solidMeshes = b.parts.filter(part=>part.key==='bone' || (part.organ && part.mesh.visible)).map(part=>part.mesh);
    const first = probe.intersectObjects(solidMeshes,false)[0];
    const vesselPoint = vascular?.local ?? vascular?.point;
    if (vesselPoint && shaftArt.contains(seg,vesselPoint.z) && (!first || vesselPoint.distanceTo(localStart) <= first.distance)) {
      result.contacts.push({layer:'vessel',seg,kind:vascular.kind,id:vascular.id, name:vascular.name ?? vascular.id,
        local:vesselPoint.clone(), normal:vascular.normal.clone(), radius:vascular.radius, point:frame.localToWorld(vesselPoint.clone())});
      vesselHits++;
    }
    if (!first) { sync(); return result; }
    const local = frame.worldToLocal(first.point.clone());
    const scale = s.r*(isBlunt?.60:.37);
    const force = THREE.MathUtils.clamp(strength,.25,3);
    const report = first.object.name === 'daemon skeleton'
      ? contactModel.strikeBone(native,{...first,faceIndex:shaftArt.originalFace(seg,first.faceIndex)},local,localDir,scale,force)
      : contactModel.strikeOrgan(first.object,first,local.clone().sub(first.object.position),localDir,scale,force);
    if (report) result.contacts.push({...report,seg,point:first.point.clone(),local,
      normal:first.face.normal.clone().transformDirection(frame.matrixWorld)});
    sync();
    return result;
  }

  // Released organs use their posed, previously deformed mesh and local
  // space. A press outside the prop has no effect.
  function impactOrgan(mesh,worldPoint,worldDirection,strength=1) {
    if (!mesh?.geometry || !worldDirection?.lengthSq()) return null;
    mesh.updateWorldMatrix(true,false);
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const radius = g.boundingSphere.radius;
    const dir = worldDirection.clone().normalize();
    probe.set(worldPoint.clone().addScaledVector(dir,-radius*2.2),dir);
    probe.far=radius*4.4;
    const hit=probe.intersectObject(mesh,false).sort((a,b) =>
      a.point.distanceToSquared(worldPoint) - b.point.distanceToSquared(worldPoint))[0];
    if (!hit) return null;
    const local=mesh.worldToLocal(hit.point.clone());
    const d=dir.transformDirection(mesh.matrixWorld.clone().invert());
    return {...contactModel.strikeOrgan(mesh,hit,local,d,radius*.67,THREE.MathUtils.clamp(strength,.25,3)),
      point:hit.point.clone(),normal:hit.face.normal.clone().transformDirection(mesh.matrixWorld)};
  }
  // The frequently inspected torso takes longer than a frame to construct on
  // first use. Fit it while the workshop loads and keep it hidden until hit.
  skeletonFor('head'); // measure the intact horn cores before the first mesh split
  build('torso').group.visible = false;
  return {installSkin,bindOutlet,shaftArt,inAperture,pickInterior,onTearFitted(fn){onTearFitted=fn;},forEachTear(fn){for(const s of sites)fn(s.lips,s);},patchStudySkin: material => patch(material,'skin'), surface,skeletonBounds,studyAnatomy,updateCirculation,vessels,impact,impactOrgan,
    finishCut, pullLip, get hasTears() { return sites.length>0; },
    get pumpDrive() {
      const heart = builds.get('torso')?.parts.find(part=>part.key==='heart');
      if (!heart) return 1;
      return heart.mesh.visible ? 1 - .24*contactModel.organGrade(heart.mesh.geometry) : 0;
    },
    hit:(seg,p,n,deep=false)=>damage(seg,p,n,deep?2:1,null,true)?.stage ?? 0,openTorso,releaseOrgan,planSpill,detachOrgan,moveContained,cavitySites,supportedOrgans,poseContained,clear,stats};
}
