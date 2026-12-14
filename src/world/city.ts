import {buildingBatch} from "./building-damage";
import {isSurfaceStreet} from "./street-plan";
import * as THREE from "three/webgpu";
import { createStreetDetails, hillsideFittings, type StreetFrontage } from "./street-detail";
import { shopSignAtlas, streetTexture } from "./street-detail-materials";
import {buildingShell, frontagePlan} from "./building-frontages";
import { inOpenPlaza } from "./street-detail-plaza";
import { addPlazaVisitors } from "./street-detail-visitors";
import { createStreetTrees, type StreetTree } from "./street-detail-botany";
import {hillsideBuilding} from "./hillside-buildings";
import {pbrSurface} from "./surfaces";
import {airlineStand} from "./venue-airport";
import {createMarinaQuay} from "./marina-quay";
import hillsideMesh from "./data/santa-marta-ground.json";
import waterfront from "./data/waterfront.json";
import copaTrees from "./data/copa-trees.json";
import hillsideTrees from "./data/hillside-trees.json";
import copaRoofs from "./data/copa-roofs.json";
import hillsideRoofs from "./data/hillside-roofs.json";
import {broadleafCrown,mixers,sparse} from "./forest-crown";
import { District, hash, insideShape, opened, pedestrianRoads, type Point, type Road } from "./geography";
import { glazingTexture, facadeMaterial, facadeTexture, roadTexture, sidewalkTexture, waveTexture } from "./city-materials";

type Vertex = [number,number,number];
type Box = [number,number,number,number,number,number,number,number]; // centre, dimensions, yaw, tint
const white=0xffffff, color=new THREE.Color();

class Batch {
  pos:number[]=[]; uv:number[]=[]; rgb:number[]=[];
  tri(a:Vertex,b:Vertex,c:Vertex,tint:number,uv?:number[]) {
    this.pos.push(...a,...b,...c); color.setHex(tint);
    for (let i=0;i<3;i++) this.rgb.push(color.r,color.g,color.b);
    this.uv.push(...(uv ?? [a[0]/4,a[2]/4,b[0]/4,b[2]/4,c[0]/4,c[2]/4]));
  }
  quad(a:Vertex,b:Vertex,c:Vertex,d:Vertex,tint:number,w=1,h=1) {
    this.tri(a,b,c,tint,[0,0,w,0,w,h]); this.tri(a,c,d,tint,[0,0,w,h,0,h]);
  }
  addTo(group:THREE.Group,mat:THREE.Material,name:string) {
    if(!this.pos.length) { mat.dispose(); return; }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(this.pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(this.rgb,3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(this.uv,2));
    geo.computeVertexNormals(); geo.computeBoundingSphere();
    // A district's batches never move inside it: their matrices stay the identity.
    const mesh=new THREE.Mesh(geo,mat); mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;group.add(mesh);
    return mesh;
  }
}

function standard(options:THREE.MeshStandardMaterialParameters={}) {
  return new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84,side:THREE.DoubleSide,...options});
}

function instanced(group:THREE.Group,items:Box[],geo:THREE.BufferGeometry,label:string) {
  if(!items.length) {geo.dispose(); return;}
  const mesh=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({roughness:.8}),items.length);
  mesh.name=label;
  const pose=new THREE.Object3D(), tint=new THREE.Color();
  for(const [i,[x,y,z,w,h,d,angle,hex]] of items.entries()){
    pose.position.set(x,y,z);pose.rotation.y=angle;pose.scale.set(w,h,d);pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,tint.setHex(hex));
  }
  mesh.receiveShadow=true;mesh.castShadow=true;mesh.matrixAutoUpdate=false;mesh.computeBoundingSphere();group.add(mesh);
}

function fillPolygon(batch:Batch,rings:Point[][],top:(x:number,z:number)=>number,tint:number) {
  const vectors=rings.map(ring=>ring.map(p=>new THREE.Vector2(...p)));
  const faces=THREE.ShapeUtils.triangulateShape(vectors[0],vectors.slice(1));
  const pts=rings.flat().map(([x,z]):Vertex=>[x,top(x,z),z]);
  for(const [i,j,k] of faces) batch.tri(pts[k],pts[j],pts[i],tint);
}

// Ten-metre cells under the favela's surrounding forest, so the ground there is leaf litter and not bare earth.
const forestFloor=new Set(hillsideTrees.map(([x,z])=>Math.floor(x/10)+","+Math.floor(z/10)));

function terrain(district:District,ground:Batch,sea:Batch,quay:Batch,group:THREE.Group) {
  const {extent,water,greens}=district.map;
  if(district.id==="marina"){
    group.add(createMarinaQuay(district));
    for(const rings of water)fillPolygon(sea,rings,()=>-.05,0x548f94);
    return;
  }
  if(district.hillside){
    const from64=(text:string)=>Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer;
    const coords=new Int16Array(from64(hillsideMesh.xy)),indices=new Uint16Array(from64(hillsideMesh.tri));
    const vertices:Vertex[]=[];
    for(let i=0;i<coords.length;i+=2){
      const x=coords[i]/100,z=coords[i+1]/100;
      vertices.push([x,district.terrainHeight(x,z)-.12,z]);
    }
    for(let i=0;i<indices.length;i+=3){
      const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
      const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
      const near=district.hillside.project(x,z),green=greens.some(r=>insideShape(x,z,r));
      const wooded=forestFloor.has(Math.floor(x/10)+","+Math.floor(z/10));
      ground.tri(a,b,c,wooded?0x5f7d3e:green?0x9b977a:near && near.distance<near.section.half+2.4?0xb3a993:0xb5a285);
    }
    return;
  }
  if(district.id==="copa"){
    const {vertices,indices}=waterfront.copaGround;
    const points:Vertex[]=vertices.map(([qx,qz])=>{
      const x=qx*.25,z=qz*.25;
      return [x,district.groundHeight(x,z)-.09,z];
    });
    for(let i=0;i<indices.length;i+=3) {
      const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
      const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
      const natural=greens.some(r=>insideShape(x,z,r));
      const layer=natural?ground:quay;
      if((b[2]-a[2])*(c[0]-a[0])>(b[0]-a[0])*(c[2]-a[2]))layer.tri(a,b,c,natural?0x8a9564:0xe8e4d9);
      else layer.tri(a,c,b,natural?0x8a9564:0xe8e4d9);
    }
    return;
  }
  // The 4 m of the open ground outside the district: close enough to follow the cut or bank beside a graded road.
  const n=Math.ceil(2*extent/4),step=2*extent/n;
  const lines=Array.from({length:n+1},(_,i)=>i*step-extent);
  const xs=lines,zs=lines;
  const groundY=(x:number,z:number)=>district.groundHeight(x,z)-.10;
  for(let j=1;j<zs.length;j++)for(let i=1;i<xs.length;i++){
    const x=xs[i-1],z=zs[j-1],x1=xs[i],z1=zs[j],cx=(x+x1)/2,cz=(z+z1)/2;
    const natural=greens.some(r=>insideShape(cx,cz,r));
    const cityPaved=!natural && district.id==="lapa";
    const base=cityPaved?0xe8e4d9:natural?0x8a9564:district.id==="hillside"?0x9e8870:0xc3bdb0;
    const target=cityPaved?quay:ground;
    const corners:Point[]=[[x,z],[x,z1],[x1,z1],[x1,z]];
    // Only continental cells need the shoreline test. Clip crossed edges to the mapped
    // water boundary so a grid square cannot protrude above the water in a marina or bay.
    const flags=corners.map(p=>water.some(r=>insideShape(...p,r)));
    if(flags.every(Boolean))continue;
    const polygon:Point[]=[];
    for(let k=0;k<4;k++){
      const a=corners[k],b=corners[(k+1)%4];
      if(!flags[k])polygon.push(a);
      if(flags[k]!==flags[(k+1)%4]){
        let lo=0,hi=1;
        for(let q=0;q<7;q++){
          const t=(lo+hi)/2;
          if(water.some(r=>insideShape(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),r))===flags[k])lo=t;
          else hi=t;
        }
        const t=(lo+hi)/2;polygon.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
    }
    const verts=polygon.map(([px,pz]):Vertex=>[px,groundY(px,pz),pz]);
    for(let k=1;k<verts.length-1;k++)target.tri(verts[0],verts[k],verts[k+1],base);
  }
  // A subdivided water surface shares the same relief as the terrain along the edge.
  for(const rings of water)fillPolygon(sea,rings,()=>-.25,0x548f94);
}


function roadSurface(d:District,road:Road,sidewalk:Batch,paving:Batch,waves:Batch,paint:Batch,props:Box[],sharedDeck:boolean) {
  if(d.hillside && ["steps","footway","path","pedestrian"].includes(road.kind))return;
  const pedestrian=pedestrianRoads.has(road.kind),walk=road.kind==="steps", beach=d.id==="copa" && /Calçadão|Orla/i.test(road.name);
  const width=beach?6:road.width;
  const pts = road.points;
  if(pts.length<2)return;
  const curb = !pedestrian && road.kind!=="service" ? 1.1 : 0;

  let station=0;
  for(let index=1;index<pts.length;index++){
    const a=pts[index-1],b=pts[index], dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz);
    if(len<.1)continue;
    const ux=dx/len,uz=dz/len, nx=-uz,nz=ux;
    // Shared miter vectors close the angular gaps where consecutive street ribbons meet.
    const join=(i:number):Point=>{
      if(i===0 || i===pts.length-1)return [nx,nz];
      const prev=pts[i-1], here=pts[i], next=pts[i+1];
      const lx=here[0]-prev[0], lz=here[1]-prev[1], rx=next[0]-here[0],rz=next[1]-here[1];
      const ll=Math.hypot(lx,lz)||1,rl=Math.hypot(rx,rz)||1;
      const mx=-lz/ll-rz/rl,mz=lx/ll+rx/rl,mag=Math.hypot(mx,mz);
      if(mag<.1)return [nx,nz];
      const scale=Math.min(1.75,1/Math.max(.15,(mx*nx+mz*nz)/mag));
      return [mx/mag*scale,mz/mag*scale];
    };
    const start=join(index-1),end=join(index);
    function edge(t:number,w:number,h:number):Vertex{
      const f=t/len;
      const x=a[0]+ux*t+(start[0]+(end[0]-start[0])*f)*w;
      const z=a[1]+uz*t+(start[1]+(end[1]-start[1])*f)*w;
      return [x,d.groundHeight(x,z)+h,z];
    }
    const cuts=Math.ceil(len/(walk?1.3:5.0));
    const type=beach?waves:pedestrian?sidewalk:paving;
    const paved=beach?0xf1e8cd:walk?0xcec3ae:pedestrian?0xd1c9b8:0xb9b8b6;
    // All at-grade carriageways and their curb islands come from one continuous regional mesh.
    if(!sharedDeck || !isSurfaceStreet(road)) for(let j=0;j<cuts;j++){
      const t0=len*j/cuts,t1=len*(j+1)/cuts,mid=(t0+t1)*.5;
      const x=a[0]+ux*mid,z=a[1]+uz*mid;
      if(d.isReserved(x,z))continue;
      const y=beach?.12:pedestrian?.105:.072;
      if(curb) for(const side of [-1,1]) {
        const inner=side*width/2, outer=side*(width/2+curb);
        const neighbor=d.nearestRoad(x+nx*outer,z+nz*outer,true);
        if(neighbor.road && neighbor.road.id!==road.id && neighbor.distance<neighbor.road.width/2) continue;
        sidewalk.quad(edge(t0,inner,.11),edge(t1,inner,.11),edge(t1,outer,.11),edge(t0,outer,.11),0xadac9f);
        sidewalk.quad(edge(t0,inner,.052),edge(t1,inner,.052),edge(t1,inner,.11),edge(t0,inner,.11),0x92958b);
      }
      const p=edge(t0,-width/2,y),q=edge(t1,-width/2,y),r=edge(t1,width/2,y),s=edge(t0,width/2,y);
      const texW=beach?4:pedestrian?2.4:3;
      type.tri(p,q,r,paved,[(station+t0)/texW,0,(station+t1)/texW,0,(station+t1)/texW,width/texW]);
      type.tri(p,r,s,paved,[(station+t0)/texW,0,(station+t1)/texW,width/texW,(station+t0)/texW,width/texW]);
      if(walk && j%2===0) paint.quad(edge(t0,-width*.49,.129),edge(t0+.11,-width*.49,.129),edge(t0+.11,width*.49,.129),edge(t0,width*.49,.129),0xa5947e);
      if(!pedestrian && width>=6.1 && Math.floor((station+mid)/6)%2===0)
        paint.quad(edge(t0,-.057,.116),edge(t1,-.057,.116),edge(t1,.057,.116),edge(t0,.057,.116),0xd5bf84);
    }
    // Posts follow the measured carriageway. Position and orientation persist across revisits.
    if(!pedestrian && width>=6 && len>18) {
      for(let t=12+(hash(road.id)%9);t<len-4;t+=42){
        const p=edge(t,width/2+.7,0);
        if(d.isReserved(p[0],p[2]) || (d.id==="lapa" && inOpenPlaza(p[0],p[2],1.5)) || !d.canMove(p[0],p[2],.12)) continue;
        const h=5.6,rot=-Math.atan2(uz,ux);
        props.push([p[0],p[1]+h/2,p[2],.13,h,.13,0,0x707872]);
        props.push([p[0]-.43*nx,p[1]+h,p[2]-.43*nz,.13,.13,1.0,rot,0x6e7471]);
        props.push([p[0]-.88*nx,p[1]+h-.05,p[2]-.88*nz,.61,.12,.31,rot,0xe2d9b2]);
      }
    }
    station+=len;
  }
}

function greenery(d:District,trees:StreetTree[]) {
  const makeTree=(x:number,z:number,seed:number,palm:boolean,height?:number)=>{
    if(!d.canMove(x,z,.24)||d.isReserved(x,z)||d.isWater(x,z) || (d.id==="lapa" && inOpenPlaza(x,z,6)))return;
    if(d.id==="airport"){
      const {apron}=airlineStand;
      if(Math.abs(x-airlineStand.x-apron.x)<apron.w/2+3&&Math.abs(z-airlineStand.z-apron.z)<apron.d/2+3)return;
    }
    const h=height??(palm?6.4+seed%4:5.2+seed%4);
    trees.push({x,y:d.groundHeight(x,z),z,seed,height:h,palm});
  };
  for(const [i,green] of d.map.greens.entries()){
    const ring=green[0]; if(!ring.length)continue;
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    for(let x=Math.min(...xs)+4;x<Math.max(...xs);x+=17)for(let z=Math.min(...zs)+4;z<Math.max(...zs);z+=15){
      const seed=hash(i+"/"+x+"/"+z);
      const a=x+seed%7,b=z+(seed%13)*.4;
      if(insideShape(a,b,green) && d.nearestRoad(a,b).distance>4)makeTree(a,b,seed,d.id==="marina"&&seed%4===0);
    }
  }
  // Street trees read from the 2024 municipal aerial photo (cityscan/trees.py): x, z, crown radius.
  if(d.id==="copa")for(const [tx,tz,r] of copaTrees){
    // A crown that overhangs the street has its centre above the asphalt. Stand the trunk on the nearest kerb.
    const spot=[0,2.5,4.5].flatMap(k=>k?[0,1,2,3,4,5,6,7].map(i=>[tx+k*Math.cos(i*Math.PI/4),tz+k*Math.sin(i*Math.PI/4)]):[[tx,tz]])
      .find(([x,z])=>{const n=d.nearestRoad(x,z,true);return !n.road || n.distance>n.road.width/2+.5;});
    if(spot && !d.map.greens.some(g=>insideShape(spot[0],spot[1],g)))makeTree(spot[0],spot[1],hash("tree/"+tx+"/"+tz),false,Math.min(13,4.5+r*1.5));
  }

}

// The regional woodland stops at a district's edge. Inside, the forest stands where the aerial photo shows canopy
// and uses the same crown, so the join does not show.
function forest(d:District,group:THREE.Group,rows:number[][]) {
  const spots=rows.filter(([x,z],i)=>i%sparse.every===0 && !d.isReserved(x,z) && d.nearestRoad(x,z).distance>Math.max(3,sparse.clear));
  const crowns=new THREE.InstancedMesh(broadleafCrown(),new THREE.MeshLambertMaterial({vertexColors:true}),spots.length);
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.27,.49,1,5),new THREE.MeshLambertMaterial({color:0x685c46}),spots.length);
  const o=new THREE.Object3D(),tint=new THREE.Color();
  spots.forEach(([x,z,r],n)=>{
    const seed=hash(x+"/"+z),y=d.terrainHeight(x,z),height=3.5+r*.6+seed%3,radius=Math.max(4.6,r*1.3)*(.9+seed%7*.04);
    o.position.set(x,y+height+radius*.4,z);o.rotation.set(0,seed*.16,0);o.scale.set(radius,radius*1.05,radius);o.updateMatrix();
    crowns.setMatrixAt(n,o.matrix);crowns.setColorAt(n,tint.setHex(mixers[seed%mixers.length]));
    o.position.y=y+height*.5;o.scale.set(.9,height+1,.9);o.updateMatrix();trunks.setMatrixAt(n,o.matrix);
  });
  crowns.name="District forest canopy";trunks.name="District forest trunks";
  crowns.computeBoundingSphere();trunks.computeBoundingSphere();group.add(crowns,trunks);
}

function backdrop(d:District,group:THREE.Group) {
  const batch=new Batch(), profile=d.map.skyline,r=d.map.extent*1.8;
  for(let i=0;i<profile.length;i++){
    const j=(i+1)%profile.length,a=Math.PI*2*i/profile.length,b=Math.PI*2*j/profile.length;
    const x=r*Math.sin(a),z=-r*Math.cos(a),x2=r*Math.sin(b),z2=-r*Math.cos(b);
    batch.quad([x,-650,z],[x2,-650,z2],[x2,r*profile[j]-1,z2],[x,r*profile[i]-1,z],0x78918a);
  }
  batch.addTo(group,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),"Measured distant relief");
}

/** `handTrees` receives the street trees for a shared botanical renderer; without it the district draws its own. */
export function createCity(district:District, standalone=true, handTrees?:(trees:StreetTree[])=>void, hillsideForest=true,offset?:{x:number;y:number;z:number}):THREE.Group {
  const group=new THREE.Group();group.name=district.name;
  const ground=new Batch(),water=new Batch(),paving=new Batch(),sidewalk=new Batch(),waves=new Batch(),paint=new Batch();
  const walls=Array.from({length:district.hillside?8:4},()=>new Batch()),roofs=new Batch(),leaves=new Batch();
  const props:Box[]=[],trees:StreetTree[]=[],fronts:StreetFrontage[]=[];
  const quay=new Batch();
  terrain(district,ground,water,quay,group);
  for(const road of district.roads)roadSurface(district,road,sidewalk,paving,waves,paint,props,!standalone);
  const iron=new Batch(),bases=new Batch(),display=new Batch(),glass=new Batch(),sign=new Batch();
  const damage=buildingBatch("@"+district.id,[...walls,roofs,iron,bases,display,sign,glass].map(b=>b.pos),offset);
  const extras:(THREE.Mesh|undefined)[]=[];
  let onRetire:((index:number)=>void)|undefined;
  if(district.hillside){
    const byRow=new Map<number,StreetFrontage>();
    for(const [i,b] of district.map.buildings.entries()){
      if(damage.gone(i))continue;
      hillsideBuilding(district,b,walls,roofs,iron,bases,fronts,hillsideRoofs[i]);
      byRow.set(i,fronts.at(-1)!);
      damage.record(i,b.rings);
    }
    let fittings=hillsideFittings(fronts);group.add(fittings.group);
    onRetire=index=>{
      byRow.delete(index);fittings.dispose();
      fittings=hillsideFittings([...byRow.values()]);group.add(fittings.group);
    };
    if(!handTrees&&hillsideForest)forest(district,group,hillsideTrees);
    const sheet=pbrSurface("worn_corrugated_iron",0xe4e2d4,.68);
    sheet.vertexColors=true;sheet.side=THREE.DoubleSide;sheet.metalness=.44;
    const sheetRoof=iron.addTo(group,sheet,"Folded zinc roofs");if(sheetRoof)sheetRoof.castShadow=true;
    const stone=pbrSurface("plaster_stone_wall_02",0xeee7d8,.64);stone.vertexColors=true;stone.side=THREE.DoubleSide;
    extras.push(sheetRoof,bases.addTo(group,stone,"Terraced masonry foundations"));
  }else {
    const surfaces={walls,masonry:roofs,display,glass,sign};
    const grade=(x:number,z:number)=>district.groundHeight(x,z);
    for(const [index,building] of district.map.buildings.entries()){
      if(opened.has(building.id)||damage.gone(index))continue;
      const id=Number(building.id.split("/")[1]),plan=frontagePlan("@"+district.id,index,id,building.edges);
      const seed=hash(building.id);
      const roof=buildingShell(surfaces,building.rings,district.id,seed,building.height,plan,grade,true,building.type);
      fillPolygon(roofs,building.rings,()=>roof,district.id==="copa"?copaRoofs[index]:[0xa69d8d,0xb8aa98,0x969790][seed%3]);
      damage.record(index,building.rings);
    }
    extras.push(undefined,undefined);
    extras.push(display.pos.length?display.addTo(group,standard({map:streetTexture("storefront"),roughness:.68}),"Recessed display windows"):undefined);
    extras.push(sign.pos.length?sign.addTo(group,standard({map:shopSignAtlas()}),"Shop fascias"):undefined);
    extras.push(glass.pos.length?glass.addTo(group,standard({map:glazingTexture(),roughness:.29,metalness:.24}),"Glazed balconies and window bands"):undefined);
  }
  greenery(district,trees);
  ground.addTo(group,standard({map:streetTexture("concrete")}),"Terrain and shoreline");
  if(quay.pos.length){
    const stones=sidewalkTexture();stones.repeat.set(1.9,1.9);
    quay.addTo(group,standard({map:stones}),"Paved urban ground and quay");
  }
  if(standalone) water.addTo(group,standard({roughness:.23,metalness:.15}),"Bay");
  // Fixed depth priorities keep the overlapping road joins continuous on steep streets.
  const overlay=(settings:THREE.MeshStandardMaterialParameters,depth:number)=>standard({...settings,polygonOffset:true,polygonOffsetFactor:-depth,polygonOffsetUnits:-depth});
  sidewalk.addTo(group,overlay({map:sidewalkTexture()},1),"Footways and sidewalks");
  paving.addTo(group,overlay({map:roadTexture()},2),"Road carriageways");
  waves.addTo(group,overlay({map:waveTexture()},3),"Calçadão mosaic");
  paint.addTo(group,overlay({},4),"Street markings");
  const facades:THREE.Mesh[]=[];
  for(const [i,wall] of walls.entries()) {
    if(!wall.pos.length)continue;
    const mesh=wall.addTo(group,i<4?facadeMaterial(i):standard({map:facadeTexture(i)}),"Mapped façades "+(i+1));if(mesh){mesh.castShadow=true;facades[i]=mesh;}
  }
  group.add(createStreetDetails(district));
  if(district.id==="lapa")addPlazaVisitors(group,district);
  // Roof colours come from the aerial photo, so the roof carries no texture that would shift them.
  const roof=roofs.addTo(group,standard(),"Mapped roofs");if(roof)roof.castShadow=true;
  facades.length=walls.length;
  damage.bind([...facades,roof,...extras],onRetire);
  leaves.addTo(group,standard(),"Palm crowns");
  instanced(group,props,new THREE.BoxGeometry(1,1,1),"Doors, awnings, balconies and street furniture");
  if(handTrees)handTrees(trees);else createStreetTrees(group,trees);
  if(standalone) backdrop(district,group);
  return group;
}
