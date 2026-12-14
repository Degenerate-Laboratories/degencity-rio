import {DoubleSide,Matrix4,Mesh,MeshStandardMaterial,Vector3,type BufferGeometry} from "three/webgpu";
import {PropMesh,type XYZ} from "../world/prop-mesh";
import type {CastPerson} from "../client/cast-person";

// All the performers and the wardrobe insert share a single vertex-painted costume.
// Its origin sits between the shoulders, +Z towards the camera in a front portrait.
let geometry:BufferGeometry|undefined;
const fabric=new MeshStandardMaterial({vertexColors:true,roughness:.92,side:DoubleSide});
function sew(){
  const model=new PropMesh(),surfaces=new Map<number,number[]>();
  const seam=0x222e30,olive=0x545e50,light=0x7e8469,shadow=0x38433b,tape=0x66705b,gold=0xe7aa42;
  function quad(tint:number,a:XYZ,b:XYZ,c:XYZ,d:XYZ){
    let vertices=surfaces.get(tint);
    if(!vertices)surfaces.set(tint,vertices=[]);
    vertices.push(...a,...b,...c,...c,...d,...a);
  }
  const point=(side:number,u:number,y:number,offset=0):XYZ=>{
    const a=u*Math.PI/2;
    const x=Math.sign(u)*Math.pow(Math.abs(Math.sin(a)),.82);
    const z=Math.pow(Math.max(0,Math.cos(a)),.71);
    const waist=1-.065*Math.max(0,(-y-.18)/.18);
    const neck=Math.max(0,(y+.13)/.13);
    return [x*(.193*waist+offset),y,side*z*(.17+offset-.043*neck)];
  };
  // Tailored side openings, raised collar binding and a turned-up lower hem.
  const rows=[
    [-.369,.964,-.009,seam],[-.36,1,0,shadow],[-.343,1,0,olive],[-.2,1,0,olive],
    [-.167,.94,0,olive],[-.13,.72,0,olive],[-.09,.6,0,olive],
    [-.04,.535,0,shadow],[-.03,.51,.003,seam],[-.016,.485,0,seam],[-.016,.485,-.019,seam],
  ] as const;
  for(const side of [-1,1]){
    function layer(y:number,width:number,z:number,i:number){
      const t=i/8;
      return point(side,t*width,y-.027*Math.max(0,(y+.09)/.09)*(1-t*t),z);
    }
    for(let j=1;j<rows.length;j++){
      const [y,w,z,color]=rows[j-1],[y1,w1,z1]=rows[j];
      for(let i=-8;i<8;i++){
        const hem=(i===-8||i===7)&&j>4;
        quad(hem?shadow:color,layer(y,w,z,i),layer(y,w,z,i+1),layer(y1,w1,z1,i+1),layer(y1,w1,z1,i));
      }
    }
    function ribbon(color:number,u:number,v:number,y:number,h:number,z:number){
      const n=Math.ceil((v-u)*10);
      for(let i=0;i<n;i++){
        const a=u+(v-u)*i/n,b=u+(v-u)*(i+1)/n;
        quad(color,point(side,a,y,z),point(side,b,y,z),point(side,b,y+h,z),point(side,a,y+h,z));
      }
    }
    for(const y of [-.325,-.276,-.227]){
      ribbon(shadow,-1,1,y-.007,.042,.006);
      ribbon(tape,-1,1,y,.031,.009);
      ribbon(light,-1,1,y+.026,.005,.01);
      for(let k=-.9;k<.95;k+=.15)ribbon(shadow,k-.012,k+.012,y,.031,.012);
    }
    for(const sign of [-1,1]){
      const x=sign*.103;
      // The cloth bends over the shoulder instead of bridging it in a straight line.
      const knots:XYZ[]=[[x,-.121,.154*side],[x,-.032,.147*side],[x,.027,.128*side],
        [x,.078,.084*side],[x,.10,.041*side],[x,.103,0]];
      for(let i=1;i<knots.length;i++){
        const a=knots[i-1],b=knots[i];
        const edge=(p:XYZ,w:number,d=0):XYZ=>[p[0]+w,p[1]-d*.98,p[2]-side*d*.83];
        const w=.039;
        quad(i<2?shadow:tape,edge(a,-w),edge(a,w),edge(b,w),edge(b,-w));
        for(const s of [-1,1]){
          quad(shadow,edge(a,s*w),edge(b,s*w),edge(b,s*w,.027),edge(a,s*w,.027));
          quad(light,edge(a,s*w),edge(b,s*w),edge(b,s*(w-.005)),edge(a,s*(w-.005)));
        }
      }
      model.part("box",seam,[x,-.055,.15*side],[.083,.034,.019],[.12*side,0,0]);
      model.part("box",light,[x,-.055,.16*side],[.058,.011,.006],[.12*side,0,0]);
    }
    // Woven crew patch, two amber wings above a green chevron.
    model.part("box",seam,[0,-.14,.174*side],[.177,.071,.014]);
    for(const s of [-1,1]){
      model.part("box",gold,[s*.027,-.131,.183*side],[.056,.011,.005],[0,0,s*.34]);
      model.part("box",0x60cb86,[s*.016,-.151,.183*side],[.036,.009,.005],[0,0,s*.34]);
    }
    for(const x of [-.076,.076])model.part("box",light,[x,-.14,.183*side],[.005,.046,.004]);
  }
  // Soft folded pockets, seams and contrast pull tabs. Rotate each to the curved front.
  for(const s of [-1,1]){
    const yaw=s*.38;
    const patch=(tint:number,y:number,d:number,w:number,h:number,t:number)=>
      model.part("box",tint,[s*.081+d*Math.sin(yaw),y,.167+d*Math.cos(yaw)],[w,h,t],[0,yaw,0]);
    patch(shadow,-.263,.009,.114,.118,.045);
    patch(olive,-.265,.032,.108,.105,.009);
    patch(tape,-.23,.04,.115,.049,.012);
    patch(light,-.21,.047,.104,.005,.004);
    patch(seam,-.254,.049,.024,.039,.008);
    patch(gold,-.267,.054,.018,.006,.003);
  }
  for(const [color,triangles] of surfaces)model.surface(triangles,color);
  return model.finish("Marimbondos · crew vest");
}

export function crewVest(){
  const mesh=new Mesh(geometry??=sew(),fabric);
  mesh.name="Marimbondos · crew vest";
  return mesh;
}

// Fit each animated torso from its own shoulder line and pelvis. The waist stays
// below the sternum when a performer turns or lifts a shoulder to deliver a line.
export function fitVest(person:CastPerson,width=.37){
  const vest=crewVest(),previous=person.perform;
  const origin=new Vector3(),across=new Vector3(),up=new Vector3(),ahead=new Vector3(),inverse=new Matrix4();
  const slim=person.id==="carol"||person.id==="passista-gold";
  // Biel and Neblina have loose outer shirts above the shoulder pivots.
  const shirt=person.id==="gilvan-30"||person.id==="davi-19";
  const size=new Vector3(slim ? .79 : width/.37,1,slim ? .88 : person.id==="davi-19" ? 1.13 : 1.06);
  vest.matrixAutoUpdate=false;
  person.perform=(actor,dt)=>{
    previous?.(actor,dt);
    const l=actor.bone("leftUpperArm"),r=actor.bone("rightUpperArm"),hips=actor.bone("hips"),chest=actor.bone("chest");
    if(!l||!r||!hips||!chest)return;
    if(vest.parent!==chest)chest.add(vest);
    origin.setFromMatrixPosition(l.matrixWorld);
    across.setFromMatrixPosition(r.matrixWorld).sub(origin);
    origin.addScaledVector(across,.5);
    up.setFromMatrixPosition(hips.matrixWorld).sub(origin).negate();
    size.y=up.length()/.39;
    up.normalize();
    ahead.crossVectors(up,across).normalize();
    across.crossVectors(up,ahead);
    if(slim)origin.addScaledVector(ahead,.027).addScaledVector(up,-.018);
    else if(shirt)origin.addScaledVector(ahead,.009).addScaledVector(up,.026);
    vest.matrix.makeBasis(across,up,ahead).scale(size).setPosition(origin);
    vest.matrix.premultiply(inverse.copy(chest.matrixWorld).invert());
    vest.matrixWorldNeedsUpdate=true;
  };
  return ()=>{vest.removeFromParent();person.perform=previous;};
}
