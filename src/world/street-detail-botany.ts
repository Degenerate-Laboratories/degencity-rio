import * as T from "three/webgpu";
import { buildPalmFar, buildTreeNear } from "../../vendor/coast/world/vegetation/PlantGeometry.js";
import { random } from "./venue-kit";

export interface StreetTree { x:number; y:number; z:number; height:number; seed:number; palm:boolean }

function foliageAtlas() {
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=512;
  const c=canvas.getContext("2d")!,rng=random(27015);
  // The small opaque bark tile sits below the palm leaflet tile, to the right of the broadleaf card.
  c.fillStyle="#817c65";c.fillRect(512,256,512,256);
  for(let j=0;j<1000;j++){
    c.fillStyle=j%3?"rgba(26,35,26,.18)":"rgba(194,185,145,.28)";
    c.fillRect(515+rng()*506,259+rng()*250,.6+rng()*2,2+rng()*14);
  }
  // Draw two-sided sprays of narrow coconut leaflets. U runs along the native rachis.
  for(let i=0;i<68;i++){
    const x=514+i*7.4,tip=247-rng()*19;
    c.fillStyle=["#62844c","#729455","#577c48","#82995b"][i%4];
    c.beginPath();c.moveTo(x,3);c.quadraticCurveTo(x+1,90,x+3,tip);
    c.quadraticCurveTo(x+7,130,x+6.6,2);c.fill();
  }
  c.fillStyle="#8c9465";c.fillRect(513,1,507,6);
  // Original compound leaf-cluster card for the twig and clump geometry.
  function twig(ax:number,ay:number,bx:number,by:number,r:number) {
    c.beginPath();c.moveTo(ax,ay);c.quadraticCurveTo((ax+bx)/2+6,(ay+by)/2,bx,by);
    c.strokeStyle="#646745";c.lineWidth=r;c.stroke();
  }
  for(let j=0;j<19;j++){
    const a=j*2.4,rad=100+Math.sqrt(rng())*134;
    const bx=256+Math.sin(a)*rad,by=256+Math.cos(a)*rad;
    twig(256,258,bx,by,2.2);
    for(let i=0;i<15;i++){
      const t=.17+i*.054,side=i%2?1:-1,len=12+rng()*29,ang=a+side*(.48+rng()*.6);
      const x=256+(bx-256)*t,y=258+(by-258)*t;
      c.save();c.translate(x,y);c.rotate(-ang);
      c.fillStyle=["#7e9352","#526d42","#6d8b50","#799455","#596f41"][Math.floor(rng()*5)];
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-len*.31,len*.46,0,len);
      c.quadraticCurveTo(len*.25,len*.45,0,0);c.fill();
      c.strokeStyle="#7f8a59";c.lineWidth=.72;c.beginPath();c.moveTo(0,1);c.lineTo(.5,len*.81);c.stroke();c.restore();
    }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;return tex;
}

function streetPlant(palm:boolean) {
  const { geometry }=palm?buildPalmFar(37):buildTreeNear(21);
  const pos=geometry.getAttribute("position"),uv=geometry.getAttribute("uv"),part=geometry.getAttribute("aMat");
  const colors:number[]=[];
  for(let i=0;i<pos.count;i++){
    const isLeaf=part.getX(i)===1, u=uv.getX(i),v=uv.getY(i);
    if(palm && isLeaf)pos.setY(i,pos.getY(i)+10);
    if(!isLeaf)uv.setXY(i,.507+.487*(u-Math.floor(u)),.012+.47*(v-Math.floor(v)));
    else if(palm)uv.setXY(i,.502+u*.493,.992-.485*v);
    else uv.setXY(i,.003+u*.49,.009+v*.984);
    const shade=isLeaf&&!palm?.68+.32*part.getY(i):1;
    colors.push(shade,shade,shade);
  }
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return geometry;
}

export function createStreetTrees(group:T.Group,trees:StreetTree[]) {
  const material=new T.MeshStandardMaterial({map:foliageAtlas(),roughness:.92,alphaTest:.36,side:T.DoubleSide,vertexColors:true});
  const geometries=new Map<boolean,T.BufferGeometry>();
  const cells=new Map<string,StreetTree[]>();
  for(const tree of trees){
    const key=Math.floor(tree.x/75)+","+Math.floor(tree.z/75)+","+tree.palm;
    const batch=cells.get(key)??[];batch.push(tree);cells.set(key,batch);
  }
  if(!cells.size){material.map?.dispose();material.dispose();return;}
  const o=new T.Object3D(),shade=new T.Color();
  for(const records of cells.values()){
    const palm=records[0].palm;
    let geo=geometries.get(palm);
    if(!geo) {geo=streetPlant(palm);geometries.set(palm,geo);}
    const mesh=new T.InstancedMesh(geo,material,records.length);
    mesh.name=palm?"Coconut palms":"Broadleaf trees";
    records.forEach((t,i)=>{
      o.position.set(t.x,t.y,t.z);o.rotation.y=t.seed*.036;
      const h=t.height/(palm?10:11.4),w=h*(.86+(t.seed%36)*.009);
      o.scale.set(w,h,w);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
      mesh.setColorAt(i,shade.setRGB(.82+(t.seed%15)*.009,.89+(t.seed%11)*.009,.78+(t.seed%15)*.009));
    });
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
  }
}
