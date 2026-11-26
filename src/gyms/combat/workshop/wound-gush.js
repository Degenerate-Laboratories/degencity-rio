// A finite workshop discharge has a folding sheet and intermittent edge drops.
// Each moving ring belongs to a parcel that already paid the circulation ledger.
import * as THREE from 'three';
import { velocityAt } from './physics.js';
import { ANATOMY_LAYER } from './skeleton-study.js';

const MAX_MOUTHS = 48;
const RING = 12;
const TAU = Math.PI * 2;
const V = () => new THREE.Vector3();
const {clamp, smoothstep} = THREE.MathUtils;

function wetMaterial() {
  const mat = new THREE.MeshStandardMaterial({side:THREE.DoubleSide, roughness:.24});
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 flowSample; varying vec3 dqFlow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n dqFlow=flowSample;');
    shader.fragmentShader = 'varying vec3 dqFlow;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        // Across-sheet thickness and parcel birth phase travel with the liquid.
        float fold = .5+.5*sin(8.*dqFlow.y + dqFlow.z*2. + 1.4*sin(3.*dqFlow.y-dqFlow.z));
        float dense = smoothstep(.02,1.07,dqFlow.x*(.73+.36*fold));
        diffuseColor.rgb *= mix(vec3(.59,.018,.044),vec3(.039,.001,.009),dense);
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.15,.37,fold*.77 + .21*dense);
      `);
  };
  return mat;
}

export function createWoundGush(game, circulation, withdraw, place, maxDrops) {
  const sources = [];
  const capacity = maxDrops + MAX_MOUTHS;
  const geometry = new THREE.BufferGeometry();
  function attribute(name) {
    const attr = new THREE.BufferAttribute(new Float32Array(capacity * RING * 3),3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name,attr);
    return attr;
  }
  const positions = attribute('position'), normals = attribute('normal'), optics = attribute('flowSample');
  const indices = new THREE.BufferAttribute(new Uint16Array(capacity * RING * 6),1);
  indices.setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(indices);
  geometry.setDrawRange(0,0);
  const mesh = new THREE.Mesh(geometry,wetMaterial());
  mesh.name = 'Flowing wound mouths';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.layers.enable(ANATOMY_LAYER);
  game.scene.add(mesh);

  let spans=0, rings=0, widest=0, total=0, cursor=0;
  const mouth=V(), outward=V(), side=V(), binormal=V(), origin=V(), speed=V();
  const tangent=V(), across=V(), thick=V(), perp=V();
  const angles=Array.from({length:RING},(_,i)=>[Math.cos(i*TAU/RING),Math.sin(i*TAU/RING)]);

  function source(frame, local, normal, options={}) {
    if (!game.settings.gore || !game.ragdoll.bodies[options.seg] || !options.radius) return null;
    const {seg, id, radius, sever=false, kind='return'} = options;
    const prev = sources.find(m=>m.frame===frame && m.id===id);
    if (prev) {
      prev.age=0;
      prev.radius=Math.max(radius,prev.radius);
      if (options.follow) {
        if (prev.local.distanceTo(local)>radius*.45) prev.last=null;
        prev.local.copy(local); prev.normal.copy(normal).normalize();
        prev.follow=options.follow;
      }
      return prev;
    }
    if (sources.length>=MAX_MOUTHS) {
      if (!sever) return null;
      const replace=sources.findIndex(m=>!m.sever);
      sources.splice(replace<0?0:replace,1);
    }
    const direction=normal.clone().normalize();
    const lateral=Math.abs(direction.y)<.86 ? new THREE.Vector3(0,1,0) : new THREE.Vector3(1,0,0);
    lateral.cross(direction).normalize();
    const m={frame,local:local.clone(),normal:direction,lateral,seg,kind,sever,id,radius,follow:options.follow,
      age:0,credit:1/30,sample:0,last:null,world:V(),phase:(total++*.618%1)*TAU};
    sources.push(m);
    return m;
  }

  function sample(m,dt,tuning) {
    m.credit+=dt;
    if (m.credit<1/30-1e-8) return;
    m.credit=0;
    const head=Math.sqrt(circulation.pressure(m.seg,m.kind));
    if (head<.009) return;
    const phase=m.phase+m.sample*.52;
    const beat=circulation.connected(m.seg) ? circulation.pulse : .18+.13*Math.sin(phase*.66);
    const taper=Math.max(.05,1-m.age/(m.sever ? 5.2 : 3.4));
    const amount=clamp(m.radius*m.radius*.042,.000001,.000092)*head*taper*(.62+.94*beat);
    const shed=m.sample%7===2 || (beat>.38 && m.sample%2===0);
    const heavy=shed && m.sample%7===2;
    const available=withdraw(amount,m.seg,m.kind,shed ? 2 : 1);
    if (!available) return;
    m.sample++;
    m.frame.updateWorldMatrix(true,false);
    m.follow?.(m.local);
    mouth.copy(m.local).applyMatrix4(m.frame.matrixWorld);
    outward.copy(m.normal).transformDirection(m.frame.matrixWorld);
    side.copy(m.lateral).transformDirection(m.frame.matrixWorld);
    side.applyAxisAngle(outward,.48*Math.sin(.66*phase)+.33*Math.sin(1.17*phase)+m.phase);
    binormal.crossVectors(outward,side);
    const carried=velocityAt(game.physics.world,game.ragdoll.bodies[m.seg],mouth);
    const spread=Math.sqrt(tuning.dispersion);
    const surge=.77+.62*beat;
    const outletSpeed=m.sever ? 3.6 : m.follow ? 2.5 : 3.15;
    speed.copy(outward).multiplyScalar(outletSpeed*surge*head)
      .addScaledVector(side,spread*head*(.89*Math.sin(.71*phase)+.29*Math.cos(phase*1.77)))
      .addScaledVector(binormal,.23*head*Math.cos(phase)).add(carried);
    const fraction = shed ? (heavy ? .36 : .14) : 0;
    const d=place(mouth,speed,available*(1-fraction));
    const requestedWidth=m.radius*Math.cbrt(available/amount)*Math.sqrt(taper)*Math.pow(tuning.dispersion,.17)*
      (.43+1.45*beat+.53*(.5+.5*Math.sin(phase*1.35)));
    // A broad cavity still has a finite discharge. Its rendered cross section
    // cannot grow with body radius after the parcel volume has hit its limit.
    const stride=Math.max(.018,outletSpeed*surge*head/30);
    const fundedWidth=(m.follow ? 1.3 : 2.25)*Math.sqrt(d.volume/stride);
    const width=m.sever ? requestedWidth : Math.min(requestedWidth,fundedWidth);
    const coherence=clamp((.29+.13*beat+.045*Math.cos(phase))*(m.follow ? .48 : 1)*
      Math.pow(tuning.viscosity,.25)/Math.pow(tuning.dispersion,.16),m.follow ? .085 : .13,.66);
    d.gush={width,phase,lateral:side.clone(),coherence,prev:m.last?.alive && m.last.age<.09 ? m.last : null};
    m.last=d;
    if (shed) {
      const sign=Math.sin(phase*.73)>0 ? 1 : -1;
      origin.copy(mouth).addScaledVector(side,sign*Math.min(.64*width,m.radius*.80));
      speed.copy(outward).multiplyScalar((heavy?2.05:2.87)*surge*head)
        .addScaledVector(side,sign*(.72+.5*beat)*spread*head)
        .addScaledVector(binormal,.36*Math.cos(phase*.83)*head).add(carried);
      place(origin,speed,available*fraction);
    }
  }
  function step(dt,tuning) {
    for (let i=sources.length-1;i>=0;i--) {
      const m=sources[i];
      m.age+=dt;
      if (m.age>=(m.sever?5.2:3.4) || !game.ragdoll.bodies[m.seg]) sources.splice(i,1);
    }
    for (let i=0;i<sources.length;i++) sample(sources[(cursor+i)%sources.length],dt,tuning);
    cursor=(cursor+1)%Math.max(1,sources.length);
  }

  // Shared rings keep the folded margins continuous around a turn. One end of
  // each ring fans out while the other curls under; the fold rides the parcel.
  function ring(point, axis, d, width, phase) {
    const ringID = rings++;
    const g=d.gush;
    tangent.copy(axis).normalize();
    across.copy(g.lateral).addScaledVector(tangent,-g.lateral.dot(tangent));
    if (across.lengthSq()<.01) {
      across.set(Math.abs(tangent.x)<.8?1:0,Math.abs(tangent.x)<.8?0:1,0);
      across.addScaledVector(tangent,-across.dot(tangent));
    }
    across.normalize();
    thick.crossVectors(tangent,across).normalize();
    const skew=.30*Math.sin(phase*.84)+.15*Math.cos(phase*1.49);
    const folded=.89*Math.sin(phase*.75)+.32*Math.sin(phase*1.33);
    const depth=clamp(d.radius/Math.max(.0001,g.width),.17,.43);
    for (let j=0;j<RING;j++) {
      const [u,v]=angles[j], i=ringID*RING+j;
      const x=u*(1+skew*u);
      const fold=folded*(u*u-.30)+.18*Math.cos(phase+3.1*u);
      const slope=2*folded*u-.558*Math.sin(phase+3.1*u);
      perp.copy(across).multiplyScalar(width*x).addScaledVector(thick,width*(fold+depth*v));
      positions.setXYZ(i,point.x+perp.x,point.y+perp.y,point.z+perp.z);
      perp.copy(across).multiplyScalar(depth*u-v*slope).addScaledVector(thick,v*(1+2*skew*u)).normalize();
      normals.setXYZ(i,perp.x,perp.y,perp.z);
      optics.setXYZ(i,Math.min(1.8, width*depth/.017)*Math.abs(v),u,phase);
    }
    widest=Math.max(widest,width*2);
    return ringID;
  }
  function joinRings(inner,outer) {
    let index=spans++*RING*6;
    for (let j=0;j<RING;j++) {
      const next=(j+1)%RING, a=inner*RING+j, b=inner*RING+next, c=outer*RING+j, d=outer*RING+next;
      indices.array[index++]=a; indices.array[index++]=b; indices.array[index++]=d;
      indices.array[index++]=a; indices.array[index++]=d; indices.array[index++]=c;
    }
  }
  function draw(drops) {
    spans=rings=widest=0;
    for (const d of drops) {
      d.sheetVisible=false;
      if (d.gush) {d.gush.newer=null;d.gush.ring=-1;}
    }
    for (const d of drops) {
      const g=d.gush, old=g?.prev;
      if (!old) continue;
      if (!old.alive || old.trail || d.trail || old.age>=g.coherence || old.p.distanceToSquared(d.p)>.78**2) {
        g.prev=null;
      } else {
        old.gush.newer=d.p;
      }
    }
    for (const m of sources) {
      const d=m.last;
      if (!d?.alive || d.trail || d.age>.065) continue;
      m.frame.updateWorldMatrix(true,false);
      m.world.copy(m.local).applyMatrix4(m.frame.matrixWorld);
      if (d.p.distanceToSquared(m.world)<.78**2) d.gush.newer=m.world;
    }
    for (const d of drops) {
      const g=d.gush;
      if (!g || d.trail || (!g.newer && !g.prev)) continue;
      tangent.subVectors(g.prev?.p ?? d.p,g.newer ?? d.p);
      if (tangent.lengthSq()<1e-9) tangent.copy(d.v);
      const age=d.age/g.coherence;
      const billow=1+.64*Math.sin(Math.PI*Math.min(1,age/.83));
      let width=g.width*billow*(1-.14*Math.min(1,age)-.78*smoothstep(age,.43,1));
      if (!g.prev) width=Math.min(width,d.radius*.54);
      g.ring=ring(d.p,tangent,d,width,g.phase);
      d.sheetVisible=!!g.prev;
    }
    for (const m of sources) {
      const d=m.last;
      if (d?.gush.ring>=0 && d.gush.newer===m.world && d.alive) {
        tangent.subVectors(d.p,m.world);
        if (tangent.lengthSq()<1e-9) tangent.copy(d.v);
        joinRings(ring(m.world,tangent,d,d.gush.width,d.gush.phase+.48),d.gush.ring);
      }
    }
    for (const d of drops) {
      const g=d.gush;
      if (g?.ring>=0 && g.prev?.gush.ring>=0) joinRings(g.ring,g.prev.gush.ring);
    }
    mesh.visible=!!spans;
    geometry.setDrawRange(0,spans*RING*6);
    if (spans) {
      for (const attr of [positions,normals,optics,indices]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,attr===indices ? spans*RING*6 : rings*RING*3);
        attr.needsUpdate=true;
      }
    }
  }
  return {
    source,step,draw,
    splitMount(seg, newSeg, station, newFrame) {
      for (const m of sources) {
        if (m.seg!==seg || m.local.z<=station) continue;
        m.seg=newSeg; m.frame=newFrame; m.last=null;
      }
    },
    clear() { sources.length=cursor=total=0; draw([]); },
    stats() {return {gushSources:sources.length,gushSpans:spans,gushWidth:widest};}
  };
}
