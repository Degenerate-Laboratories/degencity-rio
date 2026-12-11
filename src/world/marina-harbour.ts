import * as T from "three/webgpu";
import {attribute} from "three/tsl";
import study from "./data/waterfront.json";
import {berthLocal,dockHeight,quayHeight,gangwayHalfWidth,marinaShore,publicRampHeight} from "./marina-shore";
import {region} from "./regional";
import {pbrSurface} from "./surfaces";
import {boatGeometry} from "./marina-boats";
import {PropMesh,type XYZ} from "./prop-mesh";
import {random} from "./venue-kit";

type Point=[number,number];
type Berth={x:number;z:number;yaw:number;size:number;phase:number};
const marinaOrigin=region.offset("marina");
const datum=dockHeight+marinaOrigin.y;

function inside(x:number,z:number,ring:Point[]){
  let yes=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j];
    if((a[1]>z)!==(b[1]>z) && x<a[0]+(z-a[1])*(b[0]-a[0])/(b[1]-a[1]))yes=!yes;
  }
  return yes;
}
const piers=study.piers.map(p=>{
  const ring=p.ring as Point[],xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  return {id:p.id,ring,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...zs),b:Math.max(...zs)};
});
export function harbourDeck(x:number,z:number) {
  if(x<620||x>1130||z<120||z>570)return;
  const h=publicRampHeight(x-marinaOrigin.x,z-marinaOrigin.z);
  if(h!==undefined)return h+marinaOrigin.y;
  for(const p of piers)if(x>=p.l&&x<=p.r&&z>=p.t&&z<=p.b&&inside(x,z,p.ring))return datum;
}
function dockFittings(){
  const p=new PropMesh();
  // A capped piling, two-horn mooring cleat and an insulated dock services pedestal.
  p.part("pole",0x79766b,[0,.02,0],[.25,1.92,.25]);
  p.part("cone",0xdad5c7,[0,1.051,0],[.29,.20,.29]);
  p.part("roundBox",0xa4ada8,[.33,datum+.043,.04],[.11,.08,.43],[0,0,0],.33,.57);
  p.beam([.33,datum+.09,-.14],[.33,datum+.18,-.27],.035,0xb8beb7);
  p.beam([.33,datum+.09,.14],[.33,datum+.18,.27],.035,0xb8beb7);
  return p.finish("Piling and horn cleat");
}
function bollard(){
  const g=new PropMesh();
  g.part("roundBox",0xd2d1c3,[0,.97,0],[.37,.91,.29]);
  g.part("roundBox",0x7296a1,[0,1.39,0],[.4,.08,.34]);
  for(const z of [-.153,.153])for(const x of [-.084,.084])g.part("sphere",0x535b55,[x,1.12,z],[.07,.07,.027]);
  return g.finish("Pontoon service pedestal");
}
export function createHarbour() {
  const group=new T.Group();group.name="Marina da Glória · surveyed piers";group.visible=false;
  const deckPos:number[]=[],deckUV:number[]=[],sidePos:number[]=[],sideUV:number[]=[];
  const boats=new Map<string,Berth[]>(),occupied:{x:number;z:number;r:number}[]=[];
  const posts:Berth[]=[],utilities:Berth[]=[];
  const material=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide});
  const pbr=attribute("pbr","vec2");material.roughnessNode=pbr.x;material.metalnessNode=pbr.y;
  // Sloping gangways join the fixed coping and floating deck. Both render and
  // walking queries interpolate between exactly the same two floor elevations.
  for(const [ax,az,bx,bz] of marinaShore.gangways){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),sx=dz/len*gangwayHalfWidth,sz=-dx/len*gangwayHalfWidth;
    const gx=marinaOrigin.x,gz=marinaOrigin.z,top=quayHeight+marinaOrigin.y;
    const a:XYZ=[gx+ax-sx,top,gz+az-sz],b:XYZ=[gx+ax+sx,top,gz+az+sz];
    const c:XYZ=[gx+bx+sx,datum,gz+bz+sz],d:XYZ=[gx+bx-sx,datum,gz+bz-sz];
    const ramp=new PropMesh();
    for(const [u,v] of [[a,d],[b,c]]){
      for(const t of [0,.5,1]){
        const foot:XYZ=[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t,u[2]+(v[2]-u[2])*t];
        ramp.beam(foot,[foot[0],foot[1]+.88,foot[2]],.036,0x797d78);
      }
      ramp.beam([u[0],u[1]+.88,u[2]],[v[0],v[1]+.88,v[2]],.046,0xacaca2);
    }
    const rails=new T.Mesh(ramp.finish("Galvanised gangway handrails"),material);
    rails.receiveShadow=true;rails.castShadow=true;group.add(rails);
    deckPos.push(...a,...d,...c,...a,...c,...b);
    deckUV.push(0,0,0,len,1.5,len,0,0,1.5,len,1.5,0);
  }
  for(const {ring,id} of piers){
    const edges=ring.map((a,i)=>{const b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1];
      const len=Math.hypot(dx,dz)||1;return {a,b,ux:dx/len,uz:dz/len,len};});
    const axis=edges.reduce((a,b)=>a.len>b.len?a:b);
    const uv=(x:number,z:number):Point=>[(x*axis.uz-z*axis.ux)*1.25,(x*axis.ux+z*axis.uz)*.42];
    const tris=T.ShapeUtils.triangulateShape(ring.map(([x,z])=>new T.Vector2(x,z)),[]);
    for(const tri of tris){
      for(const i of tri.slice().reverse()){const [x,z]=ring[i];deckPos.push(x,datum,z);deckUV.push(...uv(x,z));}
    }
    const rng=random(id);
    for(const edge of edges){
      const {a,b,ux,uz,len}=edge,xm=(a[0]+b[0])/2,zm=(a[1]+b[1])/2;
      const verts:XYZ[]=[[a[0],datum,a[1]],[a[0],-.16,a[1]],[b[0],-.16,b[1]],[a[0],datum,a[1]],[b[0],-.16,b[1]],[b[0],datum,b[1]]];
      for(const v of verts){sidePos.push(...v);sideUV.push(...uv(v[0],v[2]));}
      if(len<9)continue;
      let nx=uz,nz=-ux;
      if(inside(xm+.25*nx,zm+.25*nz,ring)){nx=-nx;nz=-nz;}
      const yaw=Math.atan2(nx,nz);
      for(let distance=3;distance<len-2;distance+=10.7){
        const x=a[0]+ux*distance,z=a[1]+uz*distance;
        posts.push({x:x+nx*.025,z:z+nz*.025,yaw,size:1,phase:0});
        if(rng()<.24)utilities.push({x:x-.8*nx,z:z-.8*nz,yaw,size:1,phase:0});
      }
      if(len<28)continue;
      for(let d=7;d<len-5;d+=7.2+rng()*5.2) {
        const q=rng(),type=q<.56?"sloop":q<.84?"launch":"catamaran",size=.85+rng()*.35;
        if(rng()<.21)continue;
        const long=(type==="sloop"?10.6:type==="launch"?11.3:12.9)*size;
        const px=a[0]+ux*d,pz=a[1]+uz*d,space=.90+long*.52;
        const x=px+nx*space,z=pz+nz*space,r=type==="catamaran"?3.6:2.8;
        const hull=berthLocal(x-marinaOrigin.x,z-marinaOrigin.z);
        if(Math.abs(hull.x)<11 && hull.z<4 && hull.z> -45)continue;
        const free=(f:number)=>{const x1=px+nx*f,z1=pz+nz*f;return region.isOcean(x1,z1)&&harbourDeck(x1,z1)===undefined;};
        if(!free(1.7)||!free(space)||!free(long+.5)||occupied.some(v=>(v.x-x)**2+(v.z-z)**2<(r+v.r+.9)**2))continue;
        occupied.push({x,z,r});
        const key=type+"-"+Math.floor(rng()*3),row={x,z,yaw:yaw+(rng()-.5)*.065,size,phase:rng()*Math.PI*2};
        const set=boats.get(key);if(set)set.push(row);else boats.set(key,[row]);
      }
    }
  }
  const geometry=(xyz:number[],uvs:number[])=>{const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));g.computeVertexNormals();g.computeBoundingSphere();return g;};
  const deck=pbrSurface("teak_veneer",0xc8c6ba,.53);deck.side=T.DoubleSide;
  const deckMesh=new T.Mesh(geometry(deckPos,deckUV),deck);deckMesh.receiveShadow=true;group.add(deckMesh);
  const side=new T.MeshStandardMaterial({color:0x667770,roughness:.8,side:T.DoubleSide});
  group.add(new T.Mesh(geometry(sidePos,sideUV),side));
  const pose=new T.Object3D(),animated:{mesh:T.InstancedMesh;data:Berth[]}[]=[];
  const batch=(g:T.BufferGeometry,rows:Berth[])=>{
    const mesh=new T.InstancedMesh(g,material,rows.length);mesh.castShadow=true;mesh.receiveShadow=true;
    for(const [i,r] of rows.entries()){pose.position.set(r.x,0,r.z);pose.rotation.set(0,r.yaw,0);pose.scale.setScalar(r.size);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);}
    mesh.computeBoundingSphere();group.add(mesh);return mesh;
  };
  batch(dockFittings(),posts);batch(bollard(),utilities);
  for(const [key,rows] of boats){const [type,index]=key.split("-"),g=boatGeometry(type as "sloop"|"launch"|"catamaran",+index);
    const mesh=batch(g,rows);animated.push({mesh,data:rows});}
  group.userData.boats=occupied.length;
  let last=-Infinity;
  return {group,obstacles:occupied.map(p=>({x:p.x,z:p.z,radius:p.r})),update(t:number,x:number,z:number){
    const distance=Math.hypot(x-855,z-352);group.visible=distance<1400;
    if(distance>730||t-last<.095)return;last=t;
    for(const {mesh,data} of animated){
      data.forEach((b,i)=>{const wave=t*.78+b.phase;pose.position.set(b.x,.035+Math.sin(wave)*.046,b.z);
        pose.rotation.set(.007*Math.sin(wave*.83),b.yaw,.012*Math.sin(wave+b.phase));pose.scale.setScalar(b.size);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);});
      mesh.instanceMatrix.needsUpdate=true;
    }
  },dispose(){
    group.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.dispose();m.geometry.dispose();}});
    for(const v of new Set([deck.map,deck.normalMap,deck.roughnessMap]))v?.dispose();
    material.dispose();deck.dispose();side.dispose();group.removeFromParent();
  }};
}
