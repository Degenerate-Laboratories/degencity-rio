// Original fantasy skin art. Both the shader aperture and the turned-back lips
// follow this irregular, pointed split in the tangent plane of a donor contact.
import * as THREE from 'three';

const phaseAt = p => p.x * 8.7 + p.y * 13.1 + p.z * 6.3;
const bend = (x, phase) => .12 * Math.sin(x * 6.1 + phase) + .055 * Math.sin(x * 15.3 - phase);
const widthAt = (x, phase) => 1 + .105 * Math.sin(x * 11.3 + phase) + .052 * Math.sin(x * 23.1 - phase);
export function tearEdge(x, y, p) {
  const phase = phaseAt(p);
  return x*x + Math.abs(y - bend(x,phase)) / widthAt(x,phase);
}
export const tearShader = `
  float dqTearEdge(vec2 uv, vec3 p) {
    float x = uv.x, phase = dot(p, vec3(8.7,13.1,6.3));
    float bend = .12*sin(x*6.1+phase) + .055*sin(x*15.3-phase);
    float width = 1.0 + .105*sin(x*11.3+phase) + .052*sin(x*23.1-phase);
    return x*x + abs(uv.y-bend)/width;
  }`;

export const TEAR_EDGE_TINT = 0xb96b63;

const lipMaterials=new WeakMap();
export function tearMaterial(donor) {
  if(lipMaterials.has(donor)) return lipMaterials.get(donor);
  const mat=new THREE.MeshPhysicalMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.36, clearcoat:.28, clearcoatRoughness:.22,
    map:donor.map,
  });
  mat.name='Torn skin lips';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 dqFold; varying vec4 vFold;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFold=dqFold;');
    shader.fragmentShader='varying vec4 vFold;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        vec4 hide=texture2D(map,vMapUv);
        diffuseColor.rgb *= mix(vec3(1.),hide.rgb,vFold.z);
      #endif
    `).replace('#include <color_fragment>',`
      #include <color_fragment>
      if(vFold.w>.01) {
        vec2 p=vFold.xy;
        // Close strands divide, rejoin and darken in the bowed wet centre.
        float warp=p.y*132.+3.8*sin(p.x*6.1+p.y*9.)+1.7*sin(p.x*12.5-p.y*15.);
        float strands=.5+.5*sin(warp+1.8*sin(warp*.41+p.x*4.));
        float grain=.5+.5*sin(p.y*283.+p.x*38.+sin(p.x*23.))*sin(warp*.81);
        float glint=smoothstep(.87,1.,strands)*smoothstep(.47,.88,grain);
        float seam=p.y-.18*sin(p.x*8.4)-.075*sin(p.x*21.+.3);
        float split=1.-smoothstep(.012,.20+.07*sin(p.x*15.),abs(seam));
        float bundle=.5+.5*sin(p.y*39.+2.1*sin(p.x*7.)+p.x*3.);
        diffuseColor.rgb*= (.66+.21*strands+.11*grain+.19*bundle)*(1.-.76*split);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.065,.054),.50*glint*vFold.w);
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.50,vFold.w);
    `);
  };
  lipMaterials.set(donor,mat);
  return mat;
}

// Cache projected triangles only within the opening. Samples carry the exact
// donor skin weights to the new fold, including around moving shoulder joints.
export function fitTear(site, shell, radius, oldSize, size) {
  const {p, t, n} = site, cross = new THREE.Vector3().crossVectors(n,t);
  const geometry = shell.geometry, coords = geometry.attributes.dqBind;
  const {skinIndex,skinWeight}=geometry.attributes, indices=geometry.index;
  const projection = new Float32Array(coords.count*3), v = new THREE.Vector3();
  for (let i=0;i<coords.count;i++) {
    v.fromBufferAttribute(coords,i).sub(p);
    projection[3*i] = v.dot(t);
    projection[3*i+1] = v.dot(cross);
    projection[3*i+2] = v.dot(n);
  }
  const triangles = [];
  const length = Math.max(size.x,oldSize.x)*1.1, width = Math.max(size.y,oldSize.y)*1.65;
  for(let k=0;k<indices.count;k+=3) {
    const a=indices.getX(k), b=indices.getX(k+1), c=indices.getX(k+2);
    const ai=3*a,bi=3*b,ci=3*c;
    const ax=projection[ai],bx=projection[bi],cx=projection[ci];
    if(Math.min(ax,bx,cx)>length || Math.max(ax,bx,cx)<-length) continue;
    const ay=projection[ai+1],by=projection[bi+1],cy=projection[ci+1];
    if(Math.min(ay,by,cy)>width || Math.max(ay,by,cy)<-width) continue;
    const dx=bx-ax, dy=by-ay, ex=cx-ax, ey=cy-ay, det=dx*ey-dy*ex;
    if(det>1e-12) triangles.push({a,b,c,ax,ay,dx,dy,ex,ey,det});
  }
  function sample(x,y) {
    let best, nearest=Infinity;
    for(const tri of triangles) {
      const {a,b,c,ax,ay,dx,dy,ex,ey,det}=tri, px=x-ax,py=y-ay;
      const u=(px*ey-py*ex)/det, w=(dx*py-dy*px)/det, h=1-u-w;
      if(Math.min(u,w,h)<-.00001) continue;
      const z=h*projection[3*a+2]+u*projection[3*b+2]+w*projection[3*c+2];
      if(Math.abs(z)>=nearest || z < -site.reach*.47 || z > site.reach*.40) continue;
      nearest=Math.abs(z);
      best={z,ids:[a,b,c],weights:[h,u,w]};
    }
    return best;
  }
  const target = [], start = [], color = [], uvs=[], folds=[], ids = [], weights = [], index=[];
  const positions=[start,target], inverse=shell.bindMatrix.clone().invert();
  const phase=phaseAt(p), valid=[];
  const shade=new THREE.Color();
  function vertex(x,y,height,hex,light=1,hide=0,bed=0) {
    const pointIds=[], blends=[];
    let endHit;
    for(const [i,extent] of [oldSize,size].entries()) {
      const px=x*extent.x, py=y*extent.y;
      const hit=sample(px,py);
      const lift = height * Math.min(extent.y,.35*radius);
      v.copy(p).addScaledVector(t,px).addScaledVector(cross,py).addScaledVector(n,(hit?.z ?? 0)+lift)
        .applyMatrix4(inverse).toArray(positions[i],positions[i].length);
      if(i===1)endHit=hit;
    }
    valid.push(!!endHit);
    let u=0,vTex=0;
    if(endHit) {
      const texcoords=geometry.attributes.uv;
      for(const [j,i] of endHit.ids.entries()) {
        u+=endHit.weights[j]*texcoords.getX(i);
        vTex+=endHit.weights[j]*texcoords.getY(i);
      }
      const mix=new Map();
      for(const [j,source] of endHit.ids.entries()) for(let k=0;k<4;k++) {
        const id=skinIndex.getComponent(source,k), w=skinWeight.getComponent(source,k)*endHit.weights[j];
        if(w>0)mix.set(id,(mix.get(id)??0)+w);
      }
      const four=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4), sum=four.reduce((s,v)=>s+v[1],0);
      for(const [id,w] of four) {pointIds.push(id); blends.push(w/sum);}
    }
    while(pointIds.length<4) {pointIds.push(0); blends.push(0);}
    ids.push(...pointIds); weights.push(...blends);
    uvs.push(u,vTex);folds.push(x,y,hide,bed);
    shade.setHex(hex).multiplyScalar(light).toArray(color,color.length);
    return valid.length-1;
  }
  function tri(a,b,c) {if(valid[a]&&valid[b]&&valid[c])index.push(a,b,c);}
  const steps=38;
  function strip(prev,row) {
    if(!prev)return;
    for(let j=0;j<row.length-1;j++){
      tri(prev[j],row[j],row[j+1]);
      tri(prev[j],row[j+1],prev[j+1]);
    }
  }
  // A shallow tear retains a bowed bed of fibers just under the shell.
  // Only the deepest grade breaks through to the underlying cavity.
  if(site.stage<3) {
    let prev;
    for(let i=0;i<=steps;i++) {
      const x=i*2/steps-1, span=widthAt(x,phase)*(1-x*x), center=bend(x,phase);
      const row=[];
      for(let j=0;j<=8;j++) {
        const h=j/4-1;
        row.push(vertex(x,center+1.03*h*span,-(.20+.61*(1-h*h))*(1-x*x),
          0x812d33,.73+.24*Math.abs(h),0,1));
      }
      strip(prev,row);prev=row;
    }
  }
  for(const sign of [-1,1]) {
    let prev;
    for(let i=0;i<=steps;i++) {
      const x=i*2/steps-1;
      const shape=Math.max(0,1-x*x), span=widthAt(x,phase)*shape;
      const center=bend(x,phase), edge=center+sign*span;
      // A few isolated folds expose their underside. Between them the thin
      // torn lip lies almost flush with the daemon's textured skin.
      const scallop=.5+.5*Math.sin(phase+sign*1.4+x*(sign<0?12.6:8.3));
      const flap=Math.pow(scallop,5)*(.60+.40*Math.sin(x*19.+phase)**2);
      const tongue=.5+.5*Math.sin(sign+i*2.45);
      const root=.05+.21*flap, inward=.025+flap*.31;
      const stations = [
        [edge+sign*root*shape,.012,0xffffff,1],
        [edge+sign*.024*shape,.022+flap*.38,0xf5dddd,.91],
        [edge-sign*inward*shape,.019+flap*(.43+.11*tongue),TEAR_EDGE_TINT,.46],
        [edge-sign*(inward+.021+.065*tongue)*shape,-.10+.22*flap,0x852c35,0],
      ];
      const row=stations.map(([y,lift,c,hide])=>vertex(x,y,lift*shape,c,1,hide));
      strip(prev,row);prev=row;
    }
  }
  for(const x of (site.stage===3 ? [-.82,.87] : [-.79,-.48,.23,.72])) {
    const w=widthAt(x,phase)*(1-x*x), y=bend(x,phase);
    const a=vertex(x-.017,y-w*.99,.080,0xa75c58);
    const b=vertex(x+.009,y-w*.99,.077,0xc87569);
    const c=vertex(x+.032,y+.04,-.055,0x983e42);
    const d=vertex(x+.043,y+.04,-.050,0xbc6660);
    const e=vertex(x-.02,y+w*.98,.11,0xb75e56);
    tri(a,b,c);tri(b,d,c);tri(c,d,e);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(target,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setAttribute('dqFold',new THREE.Float32BufferAttribute(folds,4));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  g.morphAttributes.position=[new THREE.Float32BufferAttribute(start,3)];
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
