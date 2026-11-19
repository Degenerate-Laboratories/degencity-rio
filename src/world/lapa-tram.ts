import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// A bidirectional open-sided streetcar. Local +X follows the track.
export function createTram() {
  const pieces:T.BufferGeometry[]=[];
  const paint=(geometry:T.BufferGeometry,tint:number,x:number,y:number,z:number)=>{
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(g!==geometry)geometry.dispose();
    g.translate(x,y,z);
    const c=new T.Color(tint),v=new Float32Array(g.getAttribute("position").count*3);
    for(let i=0;i<v.length;i+=3){v[i]=c.r;v[i+1]=c.g;v[i+2]=c.b;}
    g.setAttribute("color",new T.BufferAttribute(v,3));pieces.push(g);
  };
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>paint(new T.BoxGeometry(w,h,d),c,x,y,z);
  const yellow=0xffb728,wood=0x724b33,iron=0x383e3b;
  box(0,.63,0,8.5,.38,2.08,iron);box(0,.94,0,8.7,.32,2.18,yellow);
  box(0,3.22,0,8.95,.19,2.39,0xd6c5a0);box(0,3.36,0,7.8,.13,1.94,0x827665);
  for(const side of [-1,1]){
    box(0,.63,side*1.14,7.2,.15,.29,wood);
    box(0,2.99,side*1.08,8.7,.26,.12,yellow);
    for(let row=0;row<7;row++)box(-3.85+row*1.27,2.09,side*1.03,.09,1.84,.11,yellow);
    for(const x of [-2.9,2.9])paint(new T.CylinderGeometry(.42,.42,.18,16).rotateX(Math.PI/2),iron,x,.43,side*.59);
    box(side*4.13,1.44,0,.24,.8,1.88,yellow);
    box(side*4.15,2.42,0,.1,.64,1.74,0x76939b);
    for(const z of [-.88,0,.88])box(side*4.16,2.32,z,.09,1.58,.075,yellow);
    paint(new T.SphereGeometry(.14,10,6),0xffedbf,side*4.29,1.60,0);
  }
  for(let row=0;row<6;row++){
    const x=-3.2+row*1.24;
    box(x,1.51,0,.49,.10,1.74,wood);box(x-.22,1.76,0,.12,.54,1.77,wood);
    for(const z of [-.63,.63])box(x,1.3,z,.08,.37,.08,iron);
    if(row%3!==1){
      const z=row%2?.53:-.46;
      box(x,1.92,z,.31,.55,.42,[0x736241,0x9c7074,0x5f7776][row%3]);
      paint(new T.SphereGeometry(.14,10,8),row%2?0xb78364:0x8e664e,x,2.32,z);
    }
  }
  const pole=new T.CylinderGeometry(.032,.04,2.35,8);
  paint(pole.rotateZ(-1.04),iron,.98,3.96,0);
  const mesh=new T.Mesh(mergeGeometries(pieces)!,new T.MeshStandardMaterial({vertexColors:true,roughness:.67}));
  pieces.forEach(g=>g.dispose());mesh.castShadow=true;mesh.name="Santa Teresa · bonde";return mesh;
}
