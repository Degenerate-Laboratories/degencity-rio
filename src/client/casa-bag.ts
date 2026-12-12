// Two inserts at the kitchen table. The chain leaves with Luana, the other pieces only appear after a search.
import * as T from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {picture} from "./casa-kit";

type Point=[number,number,number];
const box=(w:number,h:number,d:number,r=0)=>r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
const ring=(r:number,t:number)=>new T.TorusGeometry(r,t,6,16);
const cord=(points:Point[],r:number,steps=20)=>new T.TubeGeometry(
  new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),steps,r,7);

// Bake a single draw per finish. The individual links, rivets and watch indices never move independently.
function fittings(parent:T.Group,material:T.Material){
  const parts:T.BufferGeometry[]=[];
  function add(g:T.BufferGeometry,colour:number,x=0,y=0,z=0){
    g.translate(x,y,z);
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    const colours=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3),c=new T.Color(colour);
    for(let i=0;i<colours.count;i++)colours.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute("color",colours);g.deleteAttribute("uv");parts.push(g);
  }
  function finish(shadow=false){
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    for(const g of parts)g.dispose();
    mesh.castShadow=shadow;parent.add(mesh);
  }
  return {add,finish};
}

// Loft a soft shell around the base, over the turned rim and down into the lining.
function shell(){
  const pos:number[]=[],idx:number[]=[],n=20;
  for(const [y,w,d,r] of [[0,.149,.06,.02],[.009,.163,.072,.03],[.037,.166,.074,.031],
    [.19,.15,.057,.021],[.243,.143,.049,.019],[.247,.14,.046,.016],[.244,.134,.04,.013],[.12,.135,.041,.014]]){
    for(let i=0;i<n;i++){
      const corner=Math.floor(i/5),a=(corner+(i%5)/4)*Math.PI/2;
      const x=(w-r)*(corner===0||corner===3?1:-1)+r*Math.cos(a);
      const z=(d-r)*(corner<2?1:-1)+r*Math.sin(a);
      const j=pos.length/3,k=j+(i===n-1?1-n:1);
      if(j>=n)idx.push(j-n,j,k,k,k-n,j-n);
      pos.push(x,y,z);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}

export function tableBag(pool:T.Material){
  const bag=new T.Group(),chain=new T.Group(),contents=new T.Group();
  bag.position.set(2.6,.783,2.38);bag.rotation.y=.3;bag.scale.setScalar(.66);bag.add(chain);
  bag.visible=contents.visible=false;
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.28,metalness:.55,emissive:0x88500f});
  const leather=fittings(bag,new T.MeshStandardMaterial({vertexColors:true,roughness:.48,emissive:0x260609}));
  const hardware=fittings(bag,metal),necklace=fittings(chain,metal);
  const gold=0xffc146,light=0xffeb9f,red=0xda4555,wine=0x9e203d,edge=0x5a132a;
  const shadow=(g:T.Group,w:number,d:number,x=0,z=0)=>{
    const s=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),pool);
    s.position.set(x,.0004,z);g.add(s);
  };
  shadow(bag,.49,.268);
  leather.add(shell(),red);
  leather.add(box(.269,.008,.081),0x270f1c,0,.166,0);
  // Reinforced base and inset front pocket, with the piping tucked under the flap.
  leather.add(box(.317,.023,.134,.011),edge,0,.012,0);
  leather.add(box(.235,.115,.026,.013).rotateX(-.115),wine,0,.109,.067);
  leather.add(box(.24,.06,.02,.01).rotateX(-.115),red,0,.166,.075);
  leather.add(cord([[-.114,.177,.088],[-.107,.151,.09],[-.084,.145,.09],[.084,.145,.09],[.107,.151,.09],[.114,.177,.088]],.002),edge);
  for(let i=-8;i<=8;i++)leather.add(box(.006,.0014,.0015),0xf79f7e,i*.011,.151,.087);
  hardware.add(box(.041,.02,.01,.004),gold,0,.144,.093);
  hardware.add(box(.026,.009,.005,.002),light,0,.144,.1);
  for(const s of [-1,1]){
    leather.add(cord([[-.085,.255,s*.061],[-.067,.315,s*.076],[0,.338,s*.08],[.067,.315,s*.076],[.085,.255,s*.061]],.009),wine);
    leather.add(cord([[s*.162,.016,0],[s*.163,.068,0],[s*.15,.2,0],[s*.143,.244,0]],.003,9),wine);
    for(const x of [-.085,.085]){
      leather.add(box(.022,.048,.012,.005).rotateX(-s*.14),wine,x,.221,s*.055);
      hardware.add(ring(.012,.0035),gold,x,.249,s*.061);
      hardware.add(new T.SphereGeometry(.005,8,5),light,x,.21,s*.062);
    }
  }
  leather.finish(true);hardware.finish();

  // Drape both ends into the open mouth. A small bail joins the square initial pendant to the centre link.
  const path:Point[]=[[-.119,.226,.015],[-.121,.257,.053],[-.096,.207,.086],
    [0,.119,.111],[.096,.207,.086],[.121,.257,.053],[.119,.226,.015]];
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  for(let i=0;i<=26;i++){
    const p=curve.getPointAt(i/26),v=curve.getTangentAt(i/26);
    const link=new T.TorusGeometry(.011,.0036,6,12).scale(1.35,.84,1).rotateX(i%2?1.07:-.32);
    link.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),v));
    necklace.add(link,i%2?gold:light,p.x,p.y,p.z);
  }
  necklace.add(ring(.008,.003).rotateY(.58),gold,0,.108,.112);
  necklace.add(box(.062,.062,.011,.005),gold,0,.073,.109);
  necklace.add(box(.052,.052,.003,.0015),light,0,.073,.115);
  necklace.finish();
  const enamel=fittings(chain,new T.MeshStandardMaterial({vertexColors:true,roughness:.28}));
  enamel.add(box(.007,.035,.002),edge,-.009,.073,.117);
  enamel.add(box(.024,.006,.002),edge,.001,.058,.117);
  enamel.finish();
  layOut(contents,metal,shadow);
  return {bag,chain,contents};
}

// Leave room below the watch and hoops for two lines of dialogue in the search shot.
function layOut(contents:T.Group,metal:T.Material,shadow:(g:T.Group,w:number,d:number,x?:number,z?:number)=>void){
  contents.position.set(2.412,.783,2.298);contents.rotation.y=-.36;
  const velvet=0x462541,cream=0xf5dcb9,gold=0xf5ae28,light=0xffe2a0;
  const boxParts=fittings(contents,new T.MeshStandardMaterial({vertexColors:true,roughness:.82}));
  const jewels=fittings(contents,metal);
  shadow(contents,.139,.118);
  boxParts.add(box(.102,.022,.082,.008),velvet,0,.011,0);
  boxParts.add(box(.092,.009,.072,.004),cream,0,.021,0);
  boxParts.add(box(.036,.001,.002),0x845941,0,.0255,-.013);
  jewels.add(box(.016,.008,.004,.002),gold,0,.017,.042);
  const tilt=-.25;
  boxParts.add(box(.102,.078,.015,.007).rotateX(tilt),velvet,0,.057,-.047);
  boxParts.add(box(.092,.067,.007,.003).rotateX(tilt),cream,0,.059,-.039);
  const name=new T.Mesh(new T.PlaneGeometry(.084,.042),new T.MeshStandardMaterial({map:picture(256,128,c=>{
    c.fillStyle="#63371e";c.textAlign="center";
    c.font="700 16px serif";c.fillText("J O A L H E R I A",128,56);
    c.font="700 33px serif";c.fillText("ATLÂNTICA",128,92);
  }),transparent:true,depthWrite:false}));
  name.rotation.x=tilt;name.position.set(0,.06,-.034);contents.add(name);
  const x=.033,z=.103;
  shadow(contents,.17,.062,x,z);
  // Articulated bracelet, fluted bezel and a dark dial. Lay it flat, hands facing the viewer.
  for(let i=-7;i<=7;i++){
    jewels.add(box(.0085,.005,.021,.0015),gold,x+i*.009,.003,z);
    jewels.add(box(.008,.002,.01),light,x+i*.009,.0057,z);
  }
  jewels.add(new T.CylinderGeometry(.02,.02,.009,28),gold,x,.009,z);
  jewels.add(ring(.0185,.0018).rotateX(-Math.PI/2),light,x,.014,z);
  boxParts.add(new T.CylinderGeometry(.0168,.0168,.002,28),0x172a37,x,.014,z);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    jewels.add(box(.0012,.001,.003).translate(0,0,.013).rotateY(a),light,x,.0154,z);
  }
  for(const a of [-.94,.9])jewels.add(box(.0015,.001,.012).translate(0,0,-.004).rotateY(a),light,x,.016,z);
  for(const ex of [.054,.082]){
    shadow(contents,.038,.038,ex,.064);
    jewels.add(ring(.01,.0018).rotateX(Math.PI/2),gold,ex,.002,.064);
    jewels.add(new T.SphereGeometry(.0033,8,5),light,ex-.007,.003,.057);
  }
  jewels.finish();boxParts.finish();
}
