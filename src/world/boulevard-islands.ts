import * as T from "three/webgpu";
import {boulevardBeds,type BoulevardBed} from "./boulevard-plan";
import {createStreetTrees,type StreetTree} from "./street-detail-botany";
import {random} from "./venue-kit";

type V=[number,number,number];
type Surface=(x:number,z:number)=>number;
type Batch={xyz:number[];colors:number[]};
const tint=new T.Color();
function triangle(batch:Batch,a:V,b:V,c:V,color:number){
  batch.xyz.push(...a,...b,...c);
  tint.setHex(color);
  for(let j=0;j<3;j++)batch.colors.push(tint.r,tint.g,tint.b);
}
function plantBed(b:BoulevardBed,ground:Surface,batch:Batch){
  const rng=random(b.seed);
  const point=(u:number,v:number,height:number):V=>{
    const x=b.x+b.dx*u-b.dz*v,z=b.z+b.dz*u+b.dx*v;
    return [x,ground(x,z)+height,z];
  };
  const rim=(radius:number,height:number):V[]=>{
    const row:V[]=[];
    for(const end of [1,-1]){
      for(let j=0;j<=8;j++){
        const angle=(end===1?-.5:.5)*Math.PI+j*Math.PI/8;
        row.push(point(end*b.half+radius*Math.cos(angle),radius*Math.sin(angle),height));
      }
      // Shorter paving stones along the straight flanks also follow changes in grade.
      for(let j=1;j<6;j++)row.push(point(end*b.half*(1-2*j/6),end*radius,height));
    }
    return row;
  };
  const foot=rim(b.radius,-.09),lip=rim(b.radius,.24),inner=rim(b.radius-.22,.25);
  const soil=rim(b.radius-.23,.17),center=point(0,0,.17);
  const granite=[0xa99e88,0xc6bbaa,0xb3a997,0xa69786],mulch=[0x62553a,0x675a3a,0x60553c];
  for(let i=0;i<foot.length;i++){
    const j=(i+1)%lip.length,c=granite[Math.floor(rng()*granite.length)];
    triangle(batch,foot[i],lip[i],foot[j],c);triangle(batch,lip[i],lip[j],foot[j],c);
    triangle(batch,lip[i],inner[i],lip[j],c);triangle(batch,lip[j],inner[i],inner[j],c);
    triangle(batch,inner[i],soil[i],inner[j],c);triangle(batch,inner[j],soil[i],soil[j],c);
    triangle(batch,center,soil[j],soil[i],mulch[i%3]);
  }
  // Low fan rosettes keep the trunk visible from both lanes. Each folded blade has
  // a central vein, a rising base and a falling tip so the clumps read at eye level.
  const palette=b.seed%4===0?[0x73813d,0x8b9252,0x556c3a]:[0x51763c,0x73934b,0x436534];
  for(let side=-1;side<=1;side+=2){
    const count=Math.ceil(b.half*1.45);
    for(let k=0;k<count;k++){
      const u=-b.half+(k+.3+rng()*.4)*2*b.half/count;
      const v=side*(b.radius*.48+rng()*.12),base=point(u,v,.17),size=.54+rng()*.32;
      for(let leaf=0;leaf<9;leaf++){
        const a=leaf*2.4+rng()*.5,dx=Math.cos(a),dz=Math.sin(a),w=.07+rng()*.065,h=size*(.56+rng()*.52);
        const l=point(u+dx*size*.49-dz*w,v+dz*size*.49+dx*w,.17+h*.8);
        const r=point(u+dx*size*.49+dz*w,v+dz*size*.49-dx*w,.17+h*.8);
        const spine=point(u+dx*size*.42,v+dz*size*.42,.17+h);
        const tip=point(u+dx*size,v+dz*size,.17+h*.57);
        triangle(batch,base,spine,l,palette[0]);triangle(batch,base,r,spine,palette[2]);
        triangle(batch,spine,tip,l,palette[1]);triangle(batch,spine,r,tip,palette[0]);
      }
    }
  }
}

/** A single shared pair of tree meshes serves the entire avenue, with cell-level culling. */
export function createBoulevard(parent:T.Group,ground:Surface){
  const root=new T.Group(),trees:StreetTree[]=[],cells=new Map<string,{x:number;z:number;batch:Batch}>();
  root.name="Avenida Atlântica · planted median";parent.add(root);
  for(const b of boulevardBeds){
    const i=Math.floor(b.x/150),j=Math.floor(b.z/150),key=i+","+j;
    let c=cells.get(key);
    if(!c){c={x:(i+.5)*150,z:(j+.5)*150,batch:{xyz:[],colors:[]}};cells.set(key,c);}
    plantBed(b,ground,c.batch);
    const palm=b.radius<1.8 || b.seed%5===0;
    trees.push({x:b.x,z:b.z,y:ground(b.x,b.z)+.18,height:5.9+b.seed%29/10,seed:b.seed,palm});
  }
  createStreetTrees(root,trees);
  const plants=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
  for(const {batch} of cells.values()){
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(batch.xyz,3));
    g.setAttribute("color",new T.Float32BufferAttribute(batch.colors,3));g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,plants);mesh.name="Granite beds and folded rosettes";mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  }
  const renderCells=root.children.map(child=>{
    const mesh=child as T.Mesh, sphere=mesh instanceof T.InstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere;
    return {mesh,center:sphere!.center,reach:700+sphere!.radius};
  });
  return {
    focus(x:number,z:number){for(const {mesh,center,reach} of renderCells)mesh.visible=(x-center.x)**2+(z-center.z)**2<reach**2;},
    dispose(){
      const materials=new Set<T.MeshStandardMaterial>(),geometries=new Set<T.BufferGeometry>();
      root.removeFromParent();
      for(const {mesh} of renderCells){
        materials.add(mesh.material as T.MeshStandardMaterial);geometries.add(mesh.geometry);
        if(mesh instanceof T.InstancedMesh)mesh.dispose();
      }
      for(const m of materials){m.map?.dispose();m.dispose();}
      for(const g of geometries)g.dispose();
      root.clear();
    }
  };
}
