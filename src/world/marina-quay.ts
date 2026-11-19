import * as T from "three/webgpu";
import { type District } from "./geography";
import { quayBollards, marinaShore, quayHeight } from "./marina-shore";
import { pbrSurface } from "./surfaces";
import { streetTexture } from "./street-detail-materials";

type Point=[number,number,number];
type Part={x:number; y:number; z:number; w:number; h:number; d:number; yaw:number; color:number};

export function createMarinaQuay(district:District) {
  const group=new T.Group();
  group.name="Marina · quay, park and basin";
  const {vertices,indices,banks}=marinaShore;
  const pos:number[]=[],uv:number[]=[],colors:number[]=[];
  for(const [qx,qz] of vertices) {
    const x=qx/100,z=qz/100;
    pos.push(x,district.groundHeight(x,z)-.035,z);
    uv.push(x/3.2,z/3.2);
    const variation=.88+.055*Math.sin(x*.077+z*.033)+.045*Math.cos(z*.085-x*.018);
    colors.push(variation,variation,variation);
  }
  const layout=new T.BufferGeometry();
  layout.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  layout.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  layout.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const mats=[
    pbrSurface("terrazzo_tiles",0xece7d4,.45),
    pbrSurface("coast_sand_01",0xe4d2ad,.43),
    pbrSurface("leafy_grass",0xc5d6a2,.58),
    new T.MeshStandardMaterial({map:streetTexture("concrete"),color:0xb6b4a7,roughness:.85})
  ];
  const all:number[]=[];
  for(const [i,faces] of [indices.apron,indices.sand,indices.lawn,indices.ground].entries()) {
    const start=all.length;
    for(let k=0;k<faces.length;k+=3) {
      const [a,b,c]=faces.slice(k,k+3);
      const [x,z]=vertices[a],[ux,uz]=vertices[b],[vx,vz]=vertices[c];
      if((ux-x)*(vz-z)>(uz-z)*(vx-x))all.push(c,b,a);else all.push(a,b,c);
    }
    layout.addGroup(start,all.length-start,i);
  }
  for(const m of mats)m.vertexColors=true;
  layout.setIndex(all);layout.computeVertexNormals();
  const ground=new T.Mesh(layout,mats);ground.name="Land ending at surveyed bank";ground.receiveShadow=true;group.add(ground);

  const faces:number[]=[],tints:number[]=[],wallUV:number[]=[];
  const parts:Part[]=[];
  const face=(a:Point,b:Point,c:Point,d:Point,tint:number,length:number,height:number)=>{
    const color=new T.Color(tint);
    for(const v of [a,b,c,a,c,d]){faces.push(...v);tints.push(color.r,color.g,color.b);}
    wallUV.push(0,0,length,0,length,height,0,0,length,height,0,height);
  };
  // The land triangulation ends exactly on each bank line. Face that same line
  // down below the lowest waves. The narrow cap overlaps landward through each joint.
  for(const [ax,az,bx,bz,nx,nz,quay] of banks) {
    const length=Math.hypot(bx-ax,bz-az);
    const bottom=-3.5,top=quayHeight-.034;
    const a:Point=[ax,top,az],b:Point=[bx,top,bz];
    const c:Point=[bx,bottom,bz],d:Point=[ax,bottom,az];
    face(a,b,c,d,quay?0x817e72:0x927f6b,length/3,(top-bottom)/3);
    if(!quay)continue;
    const cap=quayHeight+.055,inner=.44;
    const f:Point=[ax,cap,az],g:Point=[bx,cap,bz];
    face(f,g,[bx-inner*nx,cap,bz-inner*nz],[ax-inner*nx,cap,az-inner*nz],0xe5d8bd,length/3,inner/3);
    face(a,b,g,f,0xb6aa94,length/3,.1);
  }
  for(const {x,z,yaw} of quayBollards){
    parts.push({x,y:quayHeight+.05,z,w:.42,h:.105,d:.54,yaw,color:0x65625a},
      {x,y:quayHeight+.24,z,w:.20,h:.38,d:.24,yaw,color:0x414845},
      {x,y:quayHeight+.44,z,w:.28,h:.10,d:.44,yaw,color:0x505552});
  }
  for(const [i,[x,z,nx,nz]] of marinaShore.furniture.entries()){
    const y=district.groundHeight(x,z),yaw=Math.atan2(nx,nz);
    const slat=(u:number,forward:number,up:number,w:number,h:number,d:number,color:number)=>{
      parts.push({x:x+nz*u+nx*forward,y:y+up,z:z-nx*u+nz*forward,w,h,d,yaw,color});
    };
    for(const side of [-.69,.69]){
      slat(side,0,.20,.13,.40,.50,0x46605a);
      slat(side,-.22,.57,.09,.68,.07,0x455951);
    }
    for(let f=0;f<3;f++)slat(0,-.16+f*.18,.43,1.98,.085,.146,0x956544);
    for(let j=0;j<3;j++)slat(0,-.25,.61+j*.115,1.98,.08,.076,0xa7774c);
    if(i%2===0){
      // Pier lights share the bench's protected footprint. The cantilever faces the promenade.
      slat(-.86,-.26,2.60,.12,5.20,.12,0x465b59);
      slat(-.86,.18,5.16,.11,.10,.98,0x516562);
      slat(-.86,.71,5.12,.30,.13,.63,0x4b5b5b);
      slat(-.86,.71,5.055,.23,.035,.51,0xe5dcc5);
    }
  }
  const wall=new T.BufferGeometry();
  wall.setAttribute("position",new T.Float32BufferAttribute(faces,3));wall.setAttribute("uv",new T.Float32BufferAttribute(wallUV,2));
  wall.setAttribute("color",new T.Float32BufferAttribute(tints,3));wall.computeVertexNormals();
  const mineral=pbrSurface("plaster_stone_wall_02",0xd4c9b8,.65);
  mineral.vertexColors=true;mineral.side=T.DoubleSide;
  const waterfront=new T.Mesh(wall,mineral);waterfront.name="Continuous faced bank and coping";waterfront.receiveShadow=true;group.add(waterfront);
  const fittings=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.68,metalness:.25}),parts.length);
  const pose=new T.Object3D();
  parts.forEach((p,i)=>{
    pose.position.set(p.x,p.y,p.z);pose.scale.set(p.w,p.h,p.d);pose.rotation.y=p.yaw;pose.updateMatrix();
    fittings.setMatrixAt(i,pose.matrix);fittings.setColorAt(i,new T.Color(p.color));
  });
  fittings.name="Quayside bollards, seating and promenade lamps";fittings.castShadow=true;fittings.receiveShadow=true;group.add(fittings);
  return group;
}
