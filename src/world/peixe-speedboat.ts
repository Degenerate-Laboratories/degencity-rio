import * as T from "three/webgpu";
import {attribute} from "three/tsl";
import type {BoatPose} from "./boat-motion";
import {PropMesh,type XYZ} from "./prop-mesh";

// Peixe's 9.5 m offshore runabout. Metres in the hull frame, +Z forward, -X starboard.
// Both the upholstery and the fitted actors use the same floor and hip stations.
const floor=.55,seatZ=-1.1,bowDeck=.99,aftDeck=.78,helmX=-.57;
export const boatChairs={helm:{clip:"dining"},guest:{clip:"booth"}} as const;
const stations={
  helm:[helmX,floor,seatZ],guest:[-helmX,floor,seatZ],
  bow:[0,bowDeck,1.61],afterdeck:[.62,aftDeck,-2.4],
} satisfies Record<string,XYZ>;
export function aboard(root:T.Object3D,pose:BoatPose,station:keyof typeof stations){
  root.rotation.set(-pose.pitch,Math.PI-pose.yaw,pose.roll,"YXZ");
  root.position.set(...stations[station]).applyQuaternion(root.quaternion);
  root.position.x+=pose.x;root.position.y+=pose.y;root.position.z+=pose.z;
  if(station==="bow")root.rotateY(Math.PI);
}
const ink=0x101e30,carbon=0x111c22,pearl=0xf8f0d8,teal=0x028f98,foam=0x65e4d2,red=0xf45336,
  chrome=0xcad8d9,leather=0x264058,vinyl=0xefe3c4,shadow=0x322521,teak=0xad7149;

export function createPeixeBoat(){
  const g=new PropMesh(),glass=new PropMesh(),group=new T.Group();
  group.name="Peixe · Maré Alta";
  const quad=(a:XYZ,b:XYZ,c:XYZ,d:XYZ,color:number,mesh=g)=>mesh.surface([...a,...b,...d,...b,...c,...d],color,.34,.11);
  const box=(color:number,at:XYZ,size:XYZ,rot:XYZ=[0,0,0])=>g.part("box",color,at,size,rot);
  const pad=(color:number,at:XYZ,size:XYZ,rot:XYZ=[0,0,0])=>g.part("roundBox",color,at,size,rot,.53);
  const rail=(a:XYZ,b:XYZ,r=.02,color=chrome)=>g.beam(a,b,r,color,.2,.55);
  const arc=(path:XYZ[],r=.02,color=chrome)=>{for(let i=1;i<path.length;i++)rail(path[i-1],path[i],r,color);};
  const sides=[-1,1];
  // Chine, planing strakes, swept paint flashes and cap rail share each transverse station.
  // The sheer rises forward, while the keel pulls back sharply under the stem.
  const spans=[
    [-4.1,1.06,.82],[-3.7,1.15,.87],[-2.6,1.29,.90],[-1.8,1.36,.92],
    [-.65,1.36,.95],[0,1.33,.99],[.55,1.28,1.02],[1.2,1.19,1.04],[1.9,1.05,1.05],
    [2.6,.92,1.07],[3.2,.76,1.10],[3.8,.55,1.14],[4.2,.36,1.17],[4.5,.18,1.20],[4.74,.016,1.21],
  ];
  function frame(i:number,side:number):XYZ[]{
    const [z,w,h]=spans[i],x=w*side,bow=Math.max(0,z-1.2)/3.54,sweep=bow**2;
    const stem=z-sweep*.78,flash=.16+.14*Math.max(0,1-Math.abs(z+2)/3.4)+sweep*.37;
    return [
      [0,-.46+sweep*.84,stem],[x*.62,-.20+sweep*.66,stem+sweep*.15],
      [x*.90,-.04+sweep*.55,stem+sweep*.28],[x*.93,.03+sweep*.56,stem+sweep*.32],
      [x*.95,flash-.04,z-sweep*.33],[x*.96,flash,z-sweep*.31],
      [x*.984,flash+.13+.10*Math.max(0,1-Math.abs(z+3)/2),z-sweep*.23],
      [x,flash+.20+.12*Math.max(0,1-Math.abs(z+3)/2),z-sweep*.18],
      [x*1.006,h-.16,z-.05*sweep],[x*1.008,h-.115,z],[x*1.015,h-.09,z],
      [x*1.015,h-.055,z],[x,h-.035,z],[x*.98,h,z],[x*.86,h-.01,z],
    ];
  }
  const paint=[0x172735,ink,0x254855,ink,red,teal,foam,pearl,red,ink,chrome,ink,pearl,pearl];
  for(const s of sides){
    for(let i=1;i<spans.length;i++){
      const a=frame(i-1,s),b=frame(i,s);
      paint.forEach((tone,j)=>quad(a[j],a[j+1],b[j+1],b[j],tone));
      // The open cockpit has a real footwell and lined coamings. No deck through the seats.
      const z=spans[i][0],h=z<=-1.8?aftDeck:z<=.55?floor:bowDeck;
      const l=a[14],r=b[14],u:XYZ=[l[0],h,l[2]],v:XYZ=[r[0],h,r[2]];
      quad(l,r,v,u,leather);
      quad(u,v,[0,h,v[2]],[0,h,u[2]],z<=.55?shadow:pearl);
      if(z>.55){
        const near:XYZ=[u[0]*.87,h+.012,u[2]],far:XYZ=[v[0]*.87,h+.012,v[2]];
        quad(near,far,[0,h+.012,v[2]],[0,h+.012,u[2]],teak);
        rail(near,far,.012,shadow);
      }
    }
    for(const i of [0,spans.length-1]){
      const a=frame(i,s);
      for(let j=0;j<14;j++){
        const lo=a[j],hi=a[j+1];
        quad(lo,hi,[0,hi[1],hi[2]],[0,lo[1],lo[2]],i?paint[j]:ink);
      }
    }
    // A low pair of curved bow rails. Chrome feet follow the sheer of the gunwale.
    const posts:XYZ[]=[];
    for(const i of [7,8,9,10,11,12]){
      const [z,w,h]=spans[i],top:XYZ=[s*w*.92,h+([7,12].includes(i)?.04:.15),z];
      posts.push(top);
      if(i!==9&&i!==11)rail([s*w*.92,h-.015,z],top,.017);
    }
    arc(posts,.019);
    pad(ink,[s*.70,1.101,3.15],[.1,.064,.24]);
    pad(s<0?0x38d889:red,[s*.706,1.13,3.15],[.088,.036,.16]);
    // Side pads, running boards and grab handles.
    pad(vinyl,[s*1.11,.84,-.87],[.12,.17,1.54]);
    pad(leather,[s*1.07,.77,-.87],[.11,.07,1.52]);
    arc([[s*.986,1,-.23],[s*.986,1.08,-.25],[s*.986,1.08,-.78],[s*.986,.95,-.83]],.022);
    for(const z of [-3.2,-2.1,2.4]){
      const x=s*(z>0?.909:z<-3?1.12:1.22),y=z>0?1.08:z<-3?.896:.934;
      box(ink,[x,y,z],[.092,.025,.23]);rail([x,y,z],[x,y+.056,z],.022);rail([x,y+.06,z-.135],[x,y+.06,z+.135],.021);
    }
  }
  box(ink,[0,.68,-1.8],[2.36,.23,.07]);
  for(let i=-8;i<=8;i++){
    const x=i*.122,c=[0x97603e,0xc58c5c,0xad7149,0xbc8153][Math.abs(i)%4];
    box(c,[x,floor,-.635],[.117,.015,2.29]);
    box(c,[x*.86,aftDeck-.004,-2.94],[.10,.018,2.27]);
    const z=4.62-Math.abs(x)*2.92;
    if(z>.62)box(shadow,[x,bowDeck+.014,(z+.57)/2],[.009,.003,z-.57]);
  }
  // Glazed forehatch set into the timber, edged in brushed alloy.
  pad(ink,[0,1.018,2.7],[.94,.037,.85]);pad(chrome,[0,1.038,2.7],[.88,.028,.79]);
  pad(0x1c394b,[0,1.051,2.7],[.811,.025,.73]);
  for(const s of sides)box(chrome,[s*.24,1.078,2.36],[.13,.038,.055]);
  pad(ink,[0,1.014,3.63],[.32,.034,.49]);
  rail([0,1.038,3.46],[0,1.038,3.79],.026);
  // Wraparound laminated windscreen, raked aft, including the two fixed side panes.
  const sill:XYZ[]=[[-1.19,.972,-1.23],[-1.15,1.016,.16],[-.88,1.045,.54],[0,1.06,.65],[.88,1.045,.54],[1.15,1.016,.16],[1.19,.972,-1.23]];
  const rim:XYZ[]=[[-1.19,1.006,-1.23],[-1.09,1.35,-.31],[-.84,1.475,.033],[0,1.51,.12],[.84,1.475,.033],[1.09,1.35,-.31],[1.19,1.006,-1.23]];
  for(let i=1;i<rim.length;i++){
    quad(sill[i-1],sill[i],rim[i],rim[i-1],0x649baa,glass);
    if(i===2||i===4)rail(sill[i],rim[i],.014);
  }
  arc(sill,.034,ink);arc(rim,.025,chrome);
  pad(pearl,[0,.889,.293],[2.255,.659,.514]);
  pad(ink,[0,1.226,.185],[2.174,.117,.397]);
  pad(teal,[0,1.135,.047],[2.148,.048,.056]);
  pad(ink,[.52,1.055,.03],[.714,.221,.047]);
  box(chrome,[.52,1.127,.001],[.13,.031,.03]);
  // Helm instruments and a three-spoke wheel. Hand targets from the dining clip
  // meet a 36 cm wheel at 9 and 3 o'clock, 85 cm above the footwell.
  const wheel:XYZ=[helmX,floor+.85,seatZ+.425],q=new T.Quaternion().setFromEuler(new T.Euler(.48,0,0));
  const ring=new T.TorusGeometry(.176,.022,7,28);
  g.append(ring,carbon,.56,.06,new T.Matrix4().makeRotationFromQuaternion(q).setPosition(...wheel));ring.dispose();
  rail([helmX,1.115,.08],wheel,.056,leather);
  for(const angle of [0,Math.PI,Math.PI*1.5]){
    const end=new T.Vector3(.172*Math.cos(angle),.172*Math.sin(angle),0).applyQuaternion(q);
    rail(wheel,[wheel[0]+end.x,wheel[1]+end.y,wheel[2]+end.z],.016);
  }
  g.part("pole",chrome,wheel,[.11,.071,.11],[Math.PI/2+.48,0,0],.23,.38);
  pad(ink,[helmX,1.292,.143],[.666,.216,.314]);
  for(const dx of [-.19,0,.19]){
    const x=helmX+dx;
    g.part("pole",chrome,[x,1.304,-.018],[.155,.055,.155],[1.855,0,0],.18,.49);
    g.part("pole",carbon,[x,1.31,-.048],[.128,.021,.128],[1.855,0,0]);
    rail([x,1.313,-.06],[x-.035,1.352,-.053],.005,red);
  }
  pad(leather,[0,.777,-.576],[.235,.407,1.155]);pad(chrome,[0,.99,-.55],[.164,.035,.315]);
  rail([0,.99,-.54],[0,1.184,-.61],.024);pad(ink,[0,1.19,-.61],[.137,.075,.069]);
  for(const s of sides){
    const x=s*.57;
    box(0x4c3429,[x,.561,seatZ],[.704,.009,.695]);
    // Bucket shells with separate bolsters, stitched edge piping and slotted headrests.
    g.part("pole",chrome,[x,.747,seatZ],[.243,.362,.243],[0,0,0],.26,.58);
    pad(leather,[x,.92,seatZ],[.74,.18,.632]);pad(vinyl,[x,1,seatZ+.056],[.601,.091,.566]);
    pad(leather,[x,1.31,seatZ-.265],[.705,.765,.179],[-.11,0,0]);
    pad(vinyl,[x,1.311,seatZ-.18],[.529,.685,.107],[-.11,0,0]);
    pad(ink,[x,1.579,seatZ-.39],[.329,.076,.03],[-.11,0,0]);
    // Rear upholstery pockets and a stitched V on the leather back.
    pad(0x34516a,[x,1.185,seatZ-.348],[.52,.263,.051],[-.11,0,0]);
    rail([x-.24,1.317,seatZ-.38],[x+.24,1.317,seatZ-.38],.009,teal);
    for(const d of sides){
      rail([x+d*.118,1.472,seatZ-.378],[x,1.432,seatZ-.378],.01,vinyl);
      rail([x+d*.094,1.433,seatZ-.377],[x,1.392,seatZ-.374],.009,teal);
    }
    for(const d of sides){
      pad(vinyl,[x+d*.311,1.061,seatZ+.016],[.126,.176,.569]);
      pad(vinyl,[x+d*.285,1.331,seatZ-.152],[.127,.59,.19],[-.11,0,0]);
      rail([x+d*.34,1.066,seatZ-.284],[x+d*.319,1.636,seatZ-.347],.015,teal);
    }
    for(const y of [1.191,1.297,1.407,1.515])rail([x-.24,y,seatZ-.129-(y-1.32)*.11],[x+.24,y,seatZ-.129-(y-1.32)*.11],.005,0xbcad92);
    // Aft sun pads, stainless rails, flush hinges, ladder and dry stowage.
    pad(leather,[s*.48,.858,-3.56],[.906,.145,.819]);pad(vinyl,[s*.48,.947,-3.56],[.893,.09,.8]);
    box(teal,[s*.48,.995,-3.56],[.08,.012,.76]);
    arc([[s*.98,.861,-3.1],[s*.98,1.071,-3.15],[s*.954,1.071,-3.76],[s*.945,.84,-3.82]],.024);
    box(ink,[s*.48,.794,-2.12],[.331,.017,.091]);box(chrome,[s*.48,.804,-2.12],[.279,.017,.034]);
    // Twin outboards. Shadowed air intakes, fairing waist, mounting bracket and skeg.
    const m=s*.528;
    pad(carbon,[m,.39,-4.166],[.423,.81,.226]);
    pad(ink,[m,.24,-4.526],[.264,1.176,.421],[-.139,0,0]);
    pad(carbon,[m,.01,-4.596],[.496,.059,.614]);
    pad(ink,[m,.899,-4.498],[.655,.937,.825],[-.11,0,0]);
    pad(0x274252,[m,1.224,-4.489],[.688,.42,.831],[-.11,0,0]);
    pad(ink,[m,1.364,-4.52],[.686,.173,.812],[-.11,0,0]);
    pad(carbon,[m,.98,-4.51],[.664,.108,.862],[-.11,0,0]);
    pad(teal,[m,1.077,-4.51],[.699,.122,.855],[-.11,0,0]);
    pad(foam,[m,1.155,-4.52],[.704,.032,.853],[-.11,0,0]);
    for(let i=0;i<3;i++)box(carbon,[m,1.229+i*.048,-4.942],[.434,.029,.035],[-.11,0,0]);
    // Raised intake on the sloped engine cowl. It fills the foreground in chase view.
    pad(0x24455a,[m,1.466,-4.48],[.338,.092,.594],[-.11,0,0]);
    for(let i=0;i<4;i++)box(carbon,[m,1.533-i*.012,-4.312-i*.103],[.239,.02,.051],[-.11,0,0]);
    box(foam,[m+s*.237,1.459,-4.49],[.026,.012,.667],[-.11,0,0]);
    box(teal,[m+s*.197,1.459,-4.49],[.042,.012,.667],[-.11,0,0]);
    arc([[m,.517,-4.095],[m,.444,-4.26],[m,.653,-4.386]],.049,carbon);
    box(chrome,[m,.613,-4.916],[.317,.031,.048]);
    for(const x of [m-.117,m+.117])rail([x,.399,-4.193],[x,.265,-4.451],.031);
  }
  const material=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide});
  const finish=attribute("pbr","vec2");material.roughnessNode=finish.x;material.metalnessNode=finish.y;
  const body=new T.Mesh(g.finish("Maré Alta · hull"),material);
  const windowMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.12,metalness:.23,transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide});
  windowMaterial.forceSinglePass=true;
  const screen=new T.Mesh(glass.finish("Maré Alta · windscreen"),windowMaterial);
  group.add(body,screen);

  // One original sign sheet shared by both motor covers and both sides of the hull.
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=256;
  const pen=canvas.getContext("2d")!;
  pen.textAlign="center";pen.fillStyle="#132638";pen.font="italic 900 108px sans-serif";
  pen.fillText("MARÉ  ALTA",512,108,880);
  pen.fillStyle="#fff5da";pen.font="italic 900 109px sans-serif";pen.fillText("250",512,244);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const positions:number[]=[],uv:number[]=[];
  function decal(a:XYZ,b:XYZ,c:XYZ,d:XYZ,top:number,u0:number,u1:number){
    positions.push(...a,...b,...d,...b,...c,...d);
    uv.push(u0,top-.49,u1,top-.49,u0,top,u1,top-.49,u1,top,u0,top);
  }
  for(const s of sides){
    // From the outside, +X faces aft and -X faces forward.
    const left=s<0?-1.624:-.205,right=s<0?-.205:-1.624;
    const flank=(z:number,y:number):XYZ=>[s*(1.378-.045*Math.max(0,z+.65)),y+.026*z,z];
    const seam=-.65,split=(seam-left)/(right-left);
    for(const [a,b,u,v] of [[left,seam,0,split],[seam,right,split,1]])
      decal(flank(a,.588),flank(b,.588),flank(b,.795),flank(a,.795),1,u,v);
    const m=s*.528;
    decal([m+.243,.724,-4.933],[m-.243,.724,-4.933],[m-.243,.922,-4.955],[m+.243,.922,-4.955],.5,.35,.65);
  }
  const print=new T.BufferGeometry();
  print.setAttribute("position",new T.Float32BufferAttribute(positions,3));print.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  const sign=new T.Mesh(print,new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.37}));
  group.add(sign);
  return {group,dispose(){
    body.geometry.dispose();material.dispose();screen.geometry.dispose();windowMaterial.dispose();
    print.dispose();map.dispose();sign.material.dispose();
  }};
}
