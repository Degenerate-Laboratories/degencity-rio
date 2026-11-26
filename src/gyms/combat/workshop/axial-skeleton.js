// Original workshop bone art for the daemon. Landmarks and cut stations are
// measured in the pinned daemon GLTF by daemon-interior.js. Counts and relative
// thicknesses below describe the fantasy design, not a reference dataset.
import * as THREE from 'three';

const v = () => new THREE.Vector3();
const mix = (a, b, t) => a.clone().lerp(b, t);
const TAU = 2 * Math.PI;

// Closed variable-section tube. Flattening circular sections along the
// transported curve frame gives a rib or a blade an edge in silhouette.
function sweep(points, widths, aspect = 1, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const steps = Math.max(6, (points.length - 1) * 3);
  const pos = [], uv = [], indices = [];
  const frames = curve.computeFrenetFrames(steps, false);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const u = curve.getUtoTmapping(t) * (widths.length - 1);
    const k = Math.min(widths.length - 2, Math.floor(u));
    const radius = THREE.MathUtils.lerp(widths[k], widths[k+1], u-k);
    for (let j = 0; j <= sides; j++) {
      const a = TAU*j/sides;
      const b = p.clone().addScaledVector(frames.normals[i], radius*Math.cos(a))
        .addScaledVector(frames.binormals[i], radius*aspect*Math.sin(a));
      pos.push(b.x,b.y,b.z);
      uv.push(j/sides,t);
      if (i && j) {
        const n=i*(sides+1)+j;
        indices.push(n-sides-2,n-sides-1,n, n-sides-2,n,n-1);
      }
    }
  }
  for (let j=1; j<sides-1; j++) {
    const last=steps*(sides+1);
    indices.push(0,j+1,j,last,last+j,last+j+1);
  }
  return geometry(pos, uv, indices);
}

function geometry(pos, uv, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// A slightly cupped solid with a thin rim, used for the shoulder blades and
// pelvic wings. Both faces and the beveled edge are visible in an orbit.
function plate(outline, normal, thickness, bow = 0) {
  let center = outline.reduce((sum,p)=>sum.add(p),v()).multiplyScalar(1/outline.length);
  const n = outline.length;
  if (v().crossVectors(outline[1].clone().sub(outline[0]), center.clone().sub(outline[0])).dot(normal)<0)
    outline = outline.slice().reverse();
  const pos=[], uv=[], idx=[];
  const add=(p)=>{pos.push(p.x,p.y,p.z);uv.push(p.x,p.z);};
  add(center.clone().addScaledVector(normal,bow+thickness));
  add(center.clone().addScaledVector(normal,bow-thickness));
  for (const p of outline) {
    add(p.clone().addScaledVector(normal,thickness*.38));
    add(p.clone().addScaledVector(normal,-thickness*.38));
  }
  for(let i=0;i<n;i++) {
    const a=2+2*i,b=2+2*((i+1)%n);
    idx.push(0,a,b,1,b+1,a+1,a,a+1,b+1,a,b+1,b);
  }
  return geometry(pos,uv,idx);
}

const craniumCache = new WeakMap();

// Reduce horn surfaces to a small connectivity graph, then average cross
// sections at increasing path distance from their attachment to the skull.
// A distance along the surface follows the hook even when it doubles back.
function hornCores(mesh, bindToLocal, skull, paired) {
  const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
  const matrix = new THREE.Matrix4().multiplyMatrices(bindToLocal, mesh.bindMatrix);
  const bounds = new THREE.Box3().setFromBufferAttribute(p);
  const pitch = bounds.getSize(v()).length()/(paired ? 95 : 42);
  const cells = new Map(), vertices = [];
  const q=v(), bind=v();
  for(let i=0;i<p.count;i++) {
    bind.fromBufferAttribute(p,i);
    q.copy(bind).applyMatrix4(matrix);
    const key = [Math.round(q.x/pitch),Math.round(q.y/pitch),Math.round(q.z/pitch),paired?Math.sign(bind.x):0].join('/');
    let cell=cells.get(key);
    if(!cell) {
      cell={p:v(),count:0,neighbors:new Set(),side:paired?Math.sign(bind.x):0};
      cells.set(key,cell);
    }
    cell.p.add(q);cell.count++;
    vertices.push(cell);
  }
  const all=[...cells.values()];
  for(const cell of all) cell.p.divideScalar(cell.count);
  for(let i=0;i<index.count;i+=3) {
    const a=vertices[index.getX(i)], b=vertices[index.getX(i+1)], c=vertices[index.getX(i+2)];
    a.neighbors.add(b).add(c);b.neighbors.add(a).add(c);c.neighbors.add(a).add(b);
  }
  const bones=[];
  for(const side of paired ? [-1,1] : [0]) {
    const group=all.filter(c=>c.side===side);
    if(group.length<3) continue;
    const root=group.reduce((a,b)=>a.p.distanceToSquared(skull)<b.p.distanceToSquared(skull)?a:b);
    // Queue relaxation over the deliberately coarse positive-weight graph.
    root.dist=0;
    const queue=[root];
    for(let i=0;i<queue.length;i++){
      const node=queue[i]; node.inQueue=false;
      for(const next of node.neighbors) {
        const d=node.dist+node.p.distanceTo(next.p);
        if(next.side!==side || d>=(next.dist??Infinity))continue;
        next.dist=d;
        if(!next.inQueue){queue.push(next);next.inQueue=true;}
      }
    }
    const connected=group.filter(c=>c.dist!==undefined);
    const end=connected.reduce((a,b)=>a.dist>b.dist?a:b);
    if(end.dist < pitch*3) continue;
    const n=paired?17:8;
    const slices=Array.from({length:n},()=>[]);
    for(const cell of connected) slices[Math.min(n-1,Math.floor(cell.dist/end.dist*n))].push(cell);
    const bins=slices.filter(s=>s.length);
    if(bins.length<3)continue;
    const points=bins.map(s=>s.reduce((a,c)=>a.add(c.p),v()).divideScalar(s.length));
    const widths=bins.map((s,i)=>Math.max(pitch*.24,Math.sqrt(s.reduce((sum,c)=>sum+c.p.distanceToSquared(points[i]),0)/s.length)*.48));
    points[0]=mix(skull,points[1],.72);
    widths[0]=widths[1]*.70;
    points[points.length-1]=end.p.clone();
    widths[widths.length-1]=pitch*.10;
    for(let i=1;i<points.length-1;i++)
      points[i]=points[i].clone().lerp(mix(points[i-1],points[i+1],.5),.38);
    const g=sweep(points,widths,.94,11);
    g.name=paired?'swept horn core':'frontal horn core';
    bones.push(g);
  }
  return bones;
}

function readCranialShell(body, bindToLocal, skullBase, face) {
  if(craniumCache.has(body))return craniumCache.get(body);
  const data={top:-Infinity,horns:[]};
  if (face) {
    const local=v();
    for (const p of face) data.top=Math.max(data.top,local.copy(p).applyMatrix4(bindToLocal).z);
    craniumCache.set(body,data);
    return data;
  }
  body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const name=mesh.material.name;
    if(name==='Demon-Face') {
      const m=new THREE.Matrix4().multiplyMatrices(bindToLocal,mesh.bindMatrix);
      const p=mesh.geometry.getAttribute('position'), a=v();
      for(let i=0;i<p.count;i++) data.top=Math.max(data.top,a.fromBufferAttribute(p,i).applyMatrix4(m).z);
    }
    if(name==='HornB-1'||name==='HornsA-1')data.horns.push(...hornCores(mesh,bindToLocal,skullBase,name==='HornsA-1'));
  });
  craniumCache.set(body,data);
  return data;
}

export function axialSkeleton({seg,len,measure,landmark,body,bindToLocal,face}) {
  const bones=[];
  const add=(name,g)=>{g.name=name;bones.push(g);};
  const left=landmark('lShldrBend'), right=landmark('rShldrBend');
  const neck=landmark('neckUpper'), hip=landmark('hip');
  const rightward=right.clone().sub(left).normalize();
  const upward=neck.clone().sub(hip).normalize();
  const forward=v().crossVectors(upward,rightward).normalize();
  upward.crossVectors(rightward,forward).normalize();
  const basis=new THREE.Matrix4().makeBasis(rightward,forward,upward);
  const at=(p,x,y,z)=>p.clone().addScaledVector(rightward,x).addScaledVector(forward,y).addScaledVector(upward,z);
  const oval=(name,center,rx,ry,rz)=>{
    const g=new THREE.SphereGeometry(1,12,9);
    g.scale(rx,ry,rz).applyMatrix4(basis).translate(center.x,center.y,center.z);
    add(name,g);
  };
  const tube=(name,pts,rs,aspect=1)=>add(name,sweep(pts,rs,aspect));
  const shoulderWidth=left.distanceTo(right);
  const hips=[landmark('lThighBend'),landmark('rThighBend')];
  const hipWidth=hips[0].distanceTo(hips[1]);
  const sockets=mix(hips[0],hips[1],.5);
  const chest=landmark('chestLower');
  const head=landmark('head');
  const posterior=(p,d)=>at(p,0,-d,0);
  const chestJoint=posterior(chest,shoulderWidth*.070);
  const neckJoint=posterior(neck,shoulderWidth*.018);
  const upperNeck=posterior(head,shoulderWidth*.018);

  // The lumbar, thoracic and cervical runs share endpoints across the ragdoll
  // frames. Each body, neural arch and lateral process rides the same frame.
  function spine(name, controls, count, widthStart, widthEnd) {
    const path=new THREE.CatmullRomCurve3(controls);
    const step=path.getLength()/count;
    for(let i=0;i<count;i++) {
      const t=(i+.5)/count;
      const c=path.getPointAt(t), w=THREE.MathUtils.lerp(widthStart,widthEnd,t);
      const tangent=path.getTangentAt(t).normalize();
      add(name+' body',centrum(c,tangent,rightward,w,step));
      const arch=[at(c,-w*.74,-w*.1,0),at(c,-w*.78,-w*.85,0),at(c,0,-w*1.35,step*.12),
        at(c,w*.78,-w*.85,0),at(c,w*.74,-w*.1,0)];
      tube(name+' arch',arch,[w*.27,w*.21,w*.24,w*.21,w*.27]);
      for(const side of [-1,1])
        tube(name+' lateral process',[at(c,side*w*.56,-w*.55,0),at(c,side*w*1.13,-w*.60,step*.09),
          at(c,side*w*1.75,-w*.82,step*.23)],[w*.31,w*.26,w*.14],.8);
      tube(name+' dorsal process',[arch[2],at(c,0,-w*1.58,0),at(c,0,-w*2.10,-step*.36)],[w*.28,w*.22,w*.10],.72);
    }
  }

  if(seg==='torso') {
    const middle=posterior(landmark('chestUpper'),shoulderWidth*.06);
    const collar=mix(landmark('lCollar'),landmark('rCollar'),.5);
    const lowNeck=posterior(landmark('neckLower'),shoulderWidth*.012);
    const shoulderLine=mix(left,right,.5);
    const thoracicPath=[chestJoint,middle,posterior(collar,shoulderWidth*.035),lowNeck];
    spine('thoracic vertebra',thoracicPath,12,shoulderWidth*.050,shoulderWidth*.033);
    const thoracicCenters=new THREE.CatmullRomCurve3(thoracicPath).getSpacedPoints(36);
    spine('neck vertebra',[lowNeck,mix(lowNeck,neckJoint,.5),neckJoint],3,shoulderWidth*.031,shoulderWidth*.027);

    // Width, depth and asymmetry of each rib level come from the donor shell
    // at that exact height. Lower pairs release progressively from the sternum.
    const chestLen=collar.z-chest.z;
    const ribTop=shoulderLine.z-chestLen*.02, ribBottom=chest.z+chestLen*.10;
    const ribStations=10;
    const anterior=[];
    for(let i=0;i<ribStations;i++){
      const t=i/(ribStations-1), z=THREE.MathUtils.lerp(ribBottom,ribTop,t);
      const sect=measure(z/len);
      const w=sect.width*(.59+.26*Math.sin(Math.PI*t)**.72+.025*t);
      const d=sect.depth;
      const rootPos=thoracicCenters.reduce((best,c)=>Math.abs(c.z-z)<Math.abs(best.z-z)?c:best);
      const p=(x,y,h)=>new THREE.Vector3(sect.x+x*w,sect.y+y*d,z+h*chestLen);
      const thick=Math.min(sect.width,d)*(.051+.012*Math.sin(t*Math.PI));
      for(const side of [-1,1]) {
        const tipX=i===0?.75:i===1?.63:i===2?.41:.09;
        const pts=[at(rootPos,side*thick*.9,0,0),p(side*.45,-.63,.015),p(side*.85,-.41,-.033),
          p(side,-.05,-.09),p(side*.88,.40,-.15),p(side*.58,.62,-.145),p(side*tipX,.72,-.065)];
        if(i<2) pts.splice(5,1);
        tube('rib arch',pts,pts.map((_,k)=>thick*(k===pts.length-1&&i<3?.20:k===0?.82:1)),.70);
      }
      anterior.push(p(0,.72,-.065));
    }
    const midline=anterior.slice(2);
    const sw=shoulderWidth*.033;
    tube('sternum',midline,midline.map((_,i)=>sw*(.37+.82*i/(midline.length-1))),.52);
    for(const [side,shoulder] of [[-1,left],[1,right]]) {
      const half=shoulderWidth*.5;
      const manubrium=midline[midline.length-1];
      const pivot=mix(manubrium,shoulder,.53);
      const clav=[manubrium,at(pivot,-side*half*.22,half*.08,half*.06),
        at(pivot,side*half*.22,half*.06,half*.07),at(shoulder,-side*half*.07,half*.03,half*.05)];
      tube('clavicle',clav,[half*.069,half*.046,half*.043,half*.055],.83);
      const rim=at(shoulder,-side*half*.10,-half*.08,0);
      const blade=[rim,at(shoulder,-side*half*.40,-half*.27,half*.10),
        at(shoulder,-side*half*.70,-half*.35,-half*.05),at(shoulder,-side*half*.53,-half*.37,-half*.52),
        at(shoulder,-side*half*.28,-half*.29,-half*.30)];
      add('scapula',plate(blade,forward.clone().negate(),half*.023,half*.036));
      tube('scapular spine',[blade[2],mix(blade[1],blade[3],.37),rim,clav[3]],
        [half*.03,half*.042,half*.054,half*.042]);
      // Socket rim centred on the limb's actual shoulder pivot, open laterally.
      const arc=[];
      for(let j=0;j<=9;j++) {
        const a=TAU*j/10;
        arc.push(at(shoulder,-side*half*.050,half*.096*Math.cos(a),half*.117*Math.sin(a)));
      }
      tube('shoulder socket',arc,arc.map(()=>half*.027));
    }
  } else if(seg==='pelvis') {
    const half=hipWidth/2;
    const sacrum=posterior(at(sockets,0,0,half*.29),half*.27);
    const lumBase=posterior(landmark('abdomenLower'),half*.27);
    spine('lumbar vertebra',[lumBase,posterior(landmark('abdomenUpper'),half*.36),chestJoint],
      5,half*.29,shoulderWidth*.050);
    tube('sacrum',[at(sacrum,0,half*.10,-half*.59),sacrum,mix(sacrum,lumBase,.6),lumBase],
      [half*.036,half*.16,half*.34,half*.27],.54);
    add('perforated sacral plate',sacralPlate(sacrum,lumBase,at,half));
    const crest=measure(-.25);
    const outer=Math.min(crest.width,half*1.82);
    const pubis=at(sockets,0,half*.78,-half*.27);
    for(const [side,socket] of [[-1,hips[0]],[1,hips[1]]]){
      const bowl=[
        at(sacrum,side*half*.27,-half*.16,half*.30),
        at(sockets,side*outer*.44,-half*.53,half*1.32),
        at(sockets,side*outer*.73,-half*.42,half*1.50),
        at(sockets,side*outer*.96,-half*.07,half*1.43),
        at(sockets,side*outer,half*.24,half*1.21),
        at(sockets,side*outer*.89,half*.46,half*.86),
        at(socket,side*half*.11,half*.38,half*.49),
        at(socket,side*half*.13,half*.26,half*.23),
        at(socket,-side*half*.24,-half*.10,0),
        at(sacrum,side*half*.27,-half*.14,-half*.06),
      ];
      const face=at(v(),side*.38,.86,-.13).normalize();
      add('iliac wing',cuppedWing(bowl,face,half));
      tube('iliac crest',bowl.slice(1,7),[half*.060,half*.093,half*.096,half*.090,half*.078,half*.050]);
      const arc=[];
      for(let j=0;j<=12;j++) {
        const a=TAU*j/12;
        arc.push(at(socket,-side*half*.09,half*.25*Math.cos(a),half*.27*Math.sin(a)));
      }
      tube('hip socket',arc,arc.map(()=>half*.080));
      tube('ischial and pubic rami',[arc[7],at(socket,-side*half*.27,-half*.07,-half*.45),
        at(sockets,side*half*.46,half*.46,-half*.61),pubis,
        at(socket,-side*half*.35,half*.62,half*.10),arc[1]],
        [half*.12,half*.14,half*.085,half*.11,half*.11,half*.13],.87);
    }
  } else if(seg==='head') {
    spine('upper neck vertebra',[neckJoint,mix(neckJoint,upperNeck,.58),upperNeck],4,shoulderWidth*.027,shoulderWidth*.028);
    buildSkull({body,bindToLocal,measure,len,landmark,basis,at,add,tube,oval,forward,upward,rightward,face});
  }
  return bones;
}

function buildSkull({body,bindToLocal,measure,len,landmark,at,add,tube,oval,forward,upward,face}) {
  const eyes=[landmark('lEye'),landmark('rEye')];
  const eyeLine=mix(eyes[0],eyes[1],.5);
  const eyeSpan=eyes[0].distanceTo(eyes[1]);
  const ears=mix(landmark('lEar'),landmark('rEar'),.5);
  const brow=landmark('CenterBrow');
  const chin=landmark('Chin'), jaw=landmark('lowerJaw');
  const shell=readCranialShell(body,bindToLocal,at(ears,0,eyeSpan*.08,eyeSpan*.85),face);
  for(const horn of shell.horns)add(horn.name,horn);
  // Cranium shells stop high over the orbits and slope down behind the jaw.
  // Ring dimensions follow several actual facial sections and exclude the
  // separate horn meshes from the cranial crown height.
  const top=shell.top-eyeSpan*.08;
  const bottom=at(ears,0,0,-eyeSpan*.28);
  const height=top-bottom.z;
  const rings=9, sides=24, pos=[], uv=[], idx=[];
  for(let i=0;i<rings;i++) {
    const t=i/(rings-1);
    const z=bottom.z+t*height;
    const s=measure(z/len);
    const width=s.width*.88, depth=s.depth*.82;
    for(let j=0;j<=sides;j++){
      const a=TAU*j/sides, front=(Math.cos(a)+1)*.5;
      const under=t<.47 ? (1-t/.47) : 0;
      const lowerLift=under*front**2*(brow.z-bottom.z+eyeSpan*.07);
      const topPinch=i===rings-1?.12:1, lowerPinch=1-.34*under;
      const x=s.x+Math.sin(a)*width*topPinch*lowerPinch;
      const y=s.y+Math.cos(a)*depth*topPinch*lowerPinch - eyeSpan*.09*under;
      pos.push(x,y,z+lowerLift);
      uv.push(j/sides,t);
      if(i && j) {
        const n=i*(sides+1)+j;
        idx.push(n-sides-2,n,n-sides-1,n-sides-2,n-1,n);
      }
    }
  }
  const last=(rings-1)*(sides+1);
  for(let j=1;j<sides-1;j++)idx.push(0,j,j+1,last,last+j+1,last+j);
  add('cranial vault',geometry(pos,uv,idx));
  const bridge=landmark('MidNoseBridge');
  const nose=landmark('Nose');
  const upperTeeth=landmark('upperTeeth'), lowerTeeth=landmark('lowerTeeth');
  const lip=landmark('LipUpperMiddle');
  const front=maxilla=>at(maxilla,0,Math.max(eyeSpan*.24,lip.clone().sub(maxilla).dot(forward)*.72),0);
  const upperFront=front(upperTeeth), lowerFront=front(lowerTeeth);
  const jawHalf=landmark('lJawClench').distanceTo(landmark('rJawClench'))*.5;
  const mouthWidth=landmark('lLipCorner').distanceTo(landmark('rLipCorner'));
  const toothHeight=Math.max(eyeSpan*.10,Math.abs(upperTeeth.clone().sub(lowerTeeth).dot(upward))*.56);

  for(const [side,prefix,eye] of [[-1,'l',eyes[0]],[1,'r',eyes[1]]]) {
    const orbitCenter=at(eye,0,eyeSpan*.25,0);
    const browSide=landmark(prefix+'BrowMid'), cheek=landmark(prefix+'CheekUpper');
    const rx=eyeSpan*.34, rz=Math.max(eyeSpan*.18,(browSide.z-cheek.z)*.47);
    const rim=[];
    for(let j=0;j<=14;j++) {
      const a=TAU*j/14;
      // Temple end recedes. Cheek and brow portions meet along the medial wall.
      rim.push(at(orbitCenter,side*rx*Math.cos(a),-eyeSpan*.13*Math.cos(a),rz*Math.sin(a)));
    }
    tube('orbital rim',rim,rim.map((_,i)=>eyeSpan*(.066+.032*Math.max(0,Math.sin(TAU*i/14)))),.77);
    const cheekbone=mix(cheek,eye,.14);
    tube('zygomatic arch',[rim[0],cheekbone,at(landmark(prefix+'Ear'),0,eyeSpan*.17,eyeSpan*.02)],
      [eyeSpan*.115,eyeSpan*.13,eyeSpan*.082],.72);
    tube('supraorbital ridge',[bridge,rim[5],rim[3],at(browSide,0,-eyeSpan*.17,eyeSpan*.04),
      at(landmark(prefix+'Ear'),side*eyeSpan*.05,eyeSpan*.05,eyeSpan*.44)],
      [eyeSpan*.070,eyeSpan*.105,eyeSpan*.13,eyeSpan*.14,eyeSpan*.085]);
    const nostril=at(landmark(prefix+'Nostril'),0,-eyeSpan*.13,-eyeSpan*.20);
    const upperEdge=at(upperFront,side*mouthWidth*.27,0,0);
    tube('lateral nasal edge',[mix(bridge,rim[7],.30),nostril,upperEdge],
      [eyeSpan*.074,eyeSpan*.053,eyeSpan*.105]);
    add('maxilla',plate([rim[9],cheekbone,at(upperTeeth,side*mouthWidth*.37,0,0),upperEdge,nostril],
      forward,eyeSpan*.064,-eyeSpan*.05));
    const hinge=at(jaw,side*jawHalf*.90,-eyeSpan*.05,eyeSpan*.018);
    const angle=at(landmark(prefix+'JawClench'),0,-eyeSpan*.04,-eyeSpan*.08);
    const ramus=at(angle,-side*eyeSpan*.09,eyeSpan*.22,eyeSpan*.29);
    // The gap between the ascending ramus and the temporal arch stays open.
    const chinEdge=at(chin,side*jawHalf*.24,-eyeSpan*.14,eyeSpan*.11);
    tube('mandible',[hinge,angle,at(angle,-side*jawHalf*.14,eyeSpan*.49,-eyeSpan*.13),chinEdge,at(chin,0,-eyeSpan*.14,eyeSpan*.10)],
      [eyeSpan*.10,eyeSpan*.16,eyeSpan*.15,eyeSpan*.16,eyeSpan*.15],.83);
    add('mandibular ramus',plate([hinge,ramus,at(lowerTeeth,side*mouthWidth*.44,0,0),angle],
      at(v(),side,0,0),eyeSpan*.063));
    oval('mandibular condyle',hinge,eyeSpan*.11,eyeSpan*.075,eyeSpan*.074);
    for(const [gum,tip,growth] of [[upperTeeth,upperFront,-1],[lowerTeeth,lowerFront,1]]) {
      const line=[at(gum,side*mouthWidth*.40,-eyeSpan*.07,0),at(gum,side*mouthWidth*.35,eyeSpan*.19,0),
        at(tip,side*mouthWidth*.20,-eyeSpan*.028,0),tip];
      tube('alveolar ridge',line,[eyeSpan*.09,eyeSpan*.10,eyeSpan*.073,eyeSpan*.063]);
      const arc=new THREE.CatmullRomCurve3(line);
      for(let i=0;i<7;i++) {
        const t=(i+.45)/7;
        const root=arc.getPointAt(t);
        const fang=i===3;
        const h=toothHeight*(fang?1.62:.82);
        tube(fang?'canine':'tooth',[root,at(root,0,eyeSpan*.018,growth*h*.35),at(root,-side*eyeSpan*.023,-eyeSpan*.025,growth*h)],
          [eyeSpan*(fang?.077:.063),eyeSpan*(fang?.067:.053),eyeSpan*.009],fang?.89:.61);
      }
    }
    tube('jaw body',[angle,at(lowerTeeth,side*mouthWidth*.42,-eyeSpan*.03,0),
      at(lowerFront,side*mouthWidth*.23,0,0),chinEdge],[eyeSpan*.12,eyeSpan*.14,eyeSpan*.13,eyeSpan*.115],.87);
  }
  tube('nasal bridge',[at(bridge,0,-eyeSpan*.08,eyeSpan*.1),at(bridge,0,-eyeSpan*.035,0),
    at(nose,0,-eyeSpan*.07,-eyeSpan*.04)],[eyeSpan*.1,eyeSpan*.089,eyeSpan*.055]);
}

// The broad end plates and concave sides distinguish a vertebral body from
// a ball joint. Sections follow the tangent through the local spine curve.
function centrum(c,axis,lateral,w,step) {
  const x=lateral.clone().addScaledVector(axis,-lateral.dot(axis)).normalize();
  const y=v().crossVectors(axis,x).normalize();
  const rings=[[-.485,.84],[-.425,1],[-.24,.92],[.15,.87],[.40,.99],[.485,.87]];
  const pos=[],uv=[],idx=[], sides=12;
  for(let i=0;i<rings.length;i++){
    const [z,r]=rings[i];
    for(let j=0;j<=sides;j++){
      const a=TAU*j/sides;
      const p=c.clone().addScaledVector(axis,z*step)
        .addScaledVector(x,w*r*Math.cos(a)).addScaledVector(y,w*r*.80*Math.sin(a));
      pos.push(p.x,p.y,p.z);uv.push(j/sides,i/(rings.length-1));
      if(i&&j){const n=i*(sides+1)+j;idx.push(n-sides-2,n-sides-1,n,n-sides-2,n,n-1);}
    }
  }
  const last=(rings.length-1)*(sides+1);
  for(let j=1;j<sides-1;j++) idx.push(0,j+1,j,last,last+j,last+j+1);
  return geometry(pos,uv,idx);
}

function cuppedWing(boundary,normal,half) {
  const center=boundary.reduce((s,p)=>s.add(p),v()).divideScalar(boundary.length);
  if(v().crossVectors(boundary[1].clone().sub(boundary[0]),center.clone().sub(boundary[0])).dot(normal)<0)
    boundary=boundary.slice().reverse();
  const pos=[],uv=[],idx=[];
  // Each concentric band carries a convex back, hollow inner face and thick
  // attachment over the leg socket. The outer band turns into the crest.
  const n=boundary.length;
  for(const face of [1,-1]) {
    const start=pos.length/3;
    const tip=center.clone().addScaledVector(normal,half*(-.25+face*.17));
    pos.push(tip.x,tip.y,tip.z);uv.push(.5,.5);
    for(let ring=0;ring<4;ring++){
      const t=[.30,.59,.84,1][ring];
      for(let k=0;k<n;k++) {
        const angle=TAU*k/n;
        const fullness=(1-t*t)*-.25+face*(.17*(1-t*t)+.034);
        const p=mix(center,boundary[k],t).addScaledVector(normal,half*fullness);
        pos.push(p.x,p.y,p.z);uv.push(.5+.5*t*Math.cos(angle),.5+.5*t*Math.sin(angle));
        const j=start+1+ring*n+k, next=start+1+ring*n+(k+1)%n;
        const tri=(a,b,c)=>face===1?idx.push(a,b,c):idx.push(a,c,b);
        if(!ring)tri(start,j,next);
        else{tri(j-n,j,next);tri(j-n,next,next-n);}
      }
    }
  }
  const count=1+4*n;
  for(let k=0;k<n;k++) {
    const a=1+3*n+k,b=1+3*n+(k+1)%n;
    idx.push(a,a+count,b+count,a,b+count,b);
  }
  return geometry(pos,uv,idx);
}

function sacralPlate(base,top,at,half) {
  const rows=18, cols=18, pos=[],uv=[],idx=[],sideCount=(rows+1)*(cols+1);
  const bottom=at(base,0,-half*.12,-half*.4);
  const keep=(x,y)=>{
    if(x<0||x>=cols||y<0||y>=rows)return false;
    const u=2*(x+.5)/cols-1, t=(y+.5)/rows;
    return ![.32,.56,.79].some(h=>((Math.abs(u)-.49)/.18)**2+((t-h)/.071)**2<1);
  };
  for(const face of [1,-1]){
    for(let y=0;y<=rows;y++){
      const t=y/rows;
      const p=mix(bottom,top,t);
      const width=half*(.12+.56*Math.sin(t*Math.PI*.47));
      for(let x=0;x<=cols;x++){
        const u=2*x/cols-1;
        const q=at(p,u*width,half*(-.18*Math.sin(t*Math.PI)-.22*u*u+face*.085),0);
        pos.push(q.x,q.y,q.z);uv.push(x/cols,t);
      }
    }
  }
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    if(!keep(x,y))continue;
    const a=y*(cols+1)+x,b=a+1,d=a+cols+1,c=d+1,o=sideCount;
    idx.push(a,d,c,a,c,b,a+o,c+o,d+o,a+o,b+o,c+o);
    const edge=(i,j)=>idx.push(i,i+o,j+o,i,j+o,j);
    if(!keep(x-1,y))edge(a,d);
    if(!keep(x,y+1))edge(d,c);
    if(!keep(x+1,y))edge(c,b);
    if(!keep(x,y-1))edge(b,a);
  }
  return geometry(pos,uv,idx);
}
