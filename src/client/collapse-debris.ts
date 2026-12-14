import * as T from "three/webgpu";
import {random} from "../world/venue-kit";
import {region} from "../world/regional";

type Pulse={at:number;point:T.Vector3;dir:T.Vector3;scale:number};
const {clamp,smoothstep}=T.MathUtils;

// Keep a pale finished face on the concrete, with exposed aggregate and a
// chipped lip. Glass has a thinner, bright polished edge that catches the sky.
function splinter(glass:boolean){
  const edge=glass
    ?[[-.51,-.34],[-.07,-.48],[.56,-.31],[-.22,.53],[-.31,.2]]
    :[[-.47,-.41],[.36,-.41],[.52,-.28],[.41,.06],[.46,.16],[.08,.42],[-.34,.34],[-.52,.05]];
  const shape=new T.Shape(edge.map(([x,y])=>new T.Vector2(x,y)));
  const geo=new T.ExtrudeGeometry(shape,{depth:.84,bevelSize:.035,bevelThickness:.08,bevelSegments:1});
  geo.center().rotateX(-Math.PI/2);
  const normal=geo.attributes.normal,shades=[],rnd=random(12);
  for(let i=0;i<normal.count;i+=3){
    const y=normal.getY(i);
    const light=glass?(Math.abs(y)>.99?.75:2.2)
      :y>.99?1.2:y<-.99?.42:Math.abs(y)>.1?.94:.34+.39*rnd();
    for(let j=0;j<3;j++)shades.push(light,light,light);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(shades,3));
  return geo;
}

function bentFrame(){
  const flange=new T.Shape();
  flange.moveTo(-.5,-.5);flange.lineTo(.5,-.5);flange.lineTo(.5,-.24);
  flange.lineTo(-.24,-.24);flange.lineTo(-.24,.5);flange.lineTo(-.5,.5);
  const geo=new T.ExtrudeGeometry(flange,{depth:1,steps:2,bevelEnabled:false});
  geo.center().rotateY(Math.PI/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+Math.max(0,p.getX(i))*3);
  geo.computeVertexNormals();
  return geo;
}

/** Four batches shared by every burst. Positions follow the cinematic clock
 * directly so a dropped frame cannot change where a fragment lands. */
export function collapseDebris(parent:T.Object3D,base:T.Vector3,size:T.Vector3,hit:T.Vector3,pulses:readonly Pulse[]){
  const root=new T.Group();root.name="Falling masonry";root.position.copy(base);parent.add(root);
  const rnd=random(37+Math.round(hit.x*11+hit.z*17));
  const dir=hit.clone().sub(base);dir.y=0;
  if(dir.lengthSq()<.01)dir.set(0,0,1);
  const events=[{at:0,point:hit,dir:dir.normalize(),scale:8},...pulses];
  const kinds=[
    {name:"Concrete",geometry:splinter(false),roughness:.97,metalness:0,per:5,
      colors:[0xc5b6a5,0x696361,0x9f9184,0x4e4a47,0xc1bdab,0x88634b]},
    {name:"Gravel",geometry:new T.IcosahedronGeometry(.55),roughness:.96,metalness:0,per:21,
      colors:[0x4c4642,0x252329,0xdbcec1,0x887664,0x884932,0xa5aca9]},
    {name:"Glass",geometry:splinter(true),roughness:.09,metalness:.72,per:10,
      colors:[0xc8f2ff,0x81b3c4,0xe9f6ff,0x7899ad]},
    {name:"Twisted frames",geometry:bentFrame(),roughness:.37,metalness:.64,per:2,
      colors:[0x4c555b,0x332e2a,0x878783,0xb1ab98]},
  ];
  const pose=new T.Object3D(),color=new T.Color();
  const batches=kinds.map(({name,geometry,roughness,metalness,per,colors},kind)=>{
    const slab=kind===0,chip=kind===1,glass=kind===2;
    const pieces=events.flatMap(({at,point,dir,scale},burst)=>{
      const power=clamp(scale/7,.68,1.35),count=burst===0?per*3:per;
      return Array.from({length:count},(_,i)=>{
        const spread=(rnd()-.5)*scale*.84;
        const yaw=Math.atan2(dir.x,dir.z)+(rnd()-.5)*2.78;
        const reach=power*(slab?3+11*rnd():6+19*rnd());
        const extent=slab?.95+2.1*rnd():chip?.13+.47*rnd():glass?.22+.95*rnd():1.6+2.7*rnd();
        const sx=extent*power,sy=slab?.22+.37*rnd():chip?sx*.63:glass?.038:.13;
        const sz=slab?sx*(.55+.32*rnd()):chip?sx*.78:glass?sx*(.43+.55*rnd()):.14;
        const x=point.x-base.x+dir.x*.3+dir.z*spread,z=point.z-base.z+dir.z*.3-dir.x*spread;
        const y=Math.max(.55,point.y-base.y+(rnd()-.5)*Math.min(scale*.64,size.y*.3));
        const dx=Math.sin(yaw)*reach,dz=Math.cos(yaw)*reach;
        const spin=(rnd()<.5?-1:1)*(2+5*rnd())*(slab?.7:glass?1.48:1);
        return {at:at+(i===0?0:rnd()*.28),x,y,z,sx,sy,sz,dx,dz,yaw,spin,roll:rnd()*6.28,
          lift:(rnd()-.33)*(slab?10:17),drag:.72+rnd()*.56,bounce:.12+rnd()*.23,
          tint:new T.Color(colors[Math.floor(rnd()*colors.length)]),floor:NaN};
      });
    });
    const material=new T.MeshStandardMaterial({roughness,metalness,vertexColors:slab||glass});
    const mesh=new T.InstancedMesh(geometry,material,pieces.length);
    mesh.name=name;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,color);mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return {pieces,mesh};
  });
  function update(t:number){
    const fade=1-smoothstep(t,5.42,6.54);
    for(const {mesh,pieces} of batches){
      let n=0;
      if(fade>0)for(const p of pieces){
        const age=t-p.at;
        if(age<0)continue;
        // Only sample the grade once per trajectory, spread over the flight.
        if(!Number.isFinite(p.floor)){
          const landing=(p.lift+Math.sqrt(p.lift*p.lift+19.62*p.y))/9.81;
          const step=1-Math.exp(-landing*p.drag);
          const ground=region.terrainHeight(base.x+p.x+p.dx*step,base.z+p.z+p.dz*step);
          p.floor=Math.min(p.y,ground-base.y+p.sy*.44);
        }
        const speed=Math.sqrt(p.lift*p.lift+19.62*(p.y-p.floor));
        const contact=(p.lift+speed)/9.81,elapsed=Math.max(0,age-contact);
        const rebound=speed*p.bounce,span=2*rebound/9.81;
        const air=Math.min(age,contact),bounce=Math.min(elapsed,span);
        const travel=1-Math.exp(-(air+bounce*.4)*p.drag);
        const rise=elapsed>0?p.floor+bounce*(rebound-4.905*bounce):p.y+age*(p.lift-4.905*age);
        const settle=smoothstep(elapsed,0,span+.18);
        const spin=(air+bounce*.47)*p.spin;
        const rx=p.roll+spin,rz=spin*.79;
        const flat=(u:number)=>u+(Math.round(u/Math.PI)*Math.PI-u)*settle;
        pose.position.set(p.x+p.dx*travel,rise,p.z+p.dz*travel);
        pose.rotation.set(flat(rx),p.yaw+spin*.57,flat(rz),"YXZ");
        pose.scale.set(p.sx,p.sy,p.sz).multiplyScalar(fade);
        pose.updateMatrix();mesh.setMatrixAt(n,pose.matrix);
        const light=1-smoothstep(age,.08,.72);
        color.copy(p.tint);color.r+=light*1.7;color.g+=light*.38;color.b+=light*.04;
        mesh.setColorAt(n++,color);
      }
      mesh.visible=n>0;mesh.count=n;
      if(n)mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true;
    }
  }
  return {update,dispose(){
    root.removeFromParent();
    for(const {mesh} of batches){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
