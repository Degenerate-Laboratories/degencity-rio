import * as T from "three/webgpu";
import {cameraPosition, float, mix, positionLocal, positionWorld, reflector, uniform, uv, vec2, vec3} from "three/tsl";
import {type WaterPose} from "../client/swimming";
import {VenueKit} from "../world/venue-kit";

export const poolRim=[[-16.8,-19.9],[-13,-22.1],[-7.9,-21.6],[-5.35,-18.5],[-5.35,-7.5],[-7.4,-4.75],[-13.7,-4.75],[-16.8,-7.15]];
export const waterline=-.10;
export function swimmerSpots(t:number):{x:number;z:number;yaw:number;pose:WaterPose;time:number}[]{
  // The lap stays inside the long east side of the basin including both turns.
  const a=t*.16;
  // The short turn at each end is slower than the lengths of the pool.
  const distance=.49*t+.63*Math.sin(2*a);
  return [
    {x:-13.8,z:-10.6,yaw:.83,pose:"tread",time:t*.93},
    {x:-12.4,z:-9.4,yaw:-2.32,pose:"tread",time:t*1.06+1.1},
    {x:-8.65+1.05*Math.cos(a),z:-14+4.35*Math.sin(a),yaw:Math.atan2(-1.05*Math.sin(a),4.35*Math.cos(a)),
      pose:"swim",time:distance/.73},
  ];
}

export function fillPool(k:VenueKit,surround:T.Material){
  const path=new T.Shape(poolRim.map(([x,z])=>new T.Vector2(x,-z)));
  const apron=new T.Shape([[-18.2,3.35],[-3.6,3.35],[-3.6,24.65],[-18.2,24.65]].map(([x,y])=>new T.Vector2(x,y)));
  apron.holes.push(new T.Path(path.getPoints()));
  const ground=new T.ShapeGeometry(apron);ground.rotateX(-Math.PI/2);
  k.custom(ground,surround,0,.075,0);
  const clock=uniform(0),xy=positionWorld.xz;
  // Small glazed mosaic with a light grout joint and two crossing trains of
  // moving caustics. It remains visible beneath the transparent surface.
  const grout=uv().mul(8).fract().sub(.5).abs();
  const joint=grout.x.max(grout.y).smoothstep(.45,.49);
  const cell=uv().mul(8).floor();
  const variation=cell.dot(vec2(12.989,7.233)).sin().mul(107.83).fract();
  const tiles=new T.MeshStandardNodeMaterial({roughness:.42,side:T.DoubleSide});
  const blue=mix(vec3(.092,.42,.43),vec3(.23,.63,.60),variation);
  const p=xy.mul(2.65);
  const interference=p.x.add(p.y.mul(.63)).add(clock.mul(.64)).add(p.y.add(clock.mul(.32)).sin().mul(1.7)).sin()
    .add(p.y.mul(1.3).sub(clock.mul(.72)).add(p.x.mul(.74).sin()).cos());
  const caustic=interference.abs().smoothstep(.025,.23).oneMinus();
  tiles.colorNode=mix(blue,vec3(.42,.62,.59),joint).mul(caustic.mul(.48).add(.8));
  const basin=new T.ShapeGeometry(path);basin.rotateX(-Math.PI/2);
  const depth=(z:number)=>1.15+.65*Math.max(0,Math.min(1,(-z-5)/16));
  const pos=basin.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,-depth(pos.getZ(i)));
  basin.computeVertexNormals();k.custom(basin,tiles).name="Tiled pool bed";
  const walls:number[]=[],texcoords:number[]=[];
  for(let i=0;i<poolRim.length;i++){
    const [x,z]=poolRim[i],[ex,ez]=poolRim[(i+1)%poolRim.length],run=Math.hypot(ex-x,ez-z);
    for(const [px,pz,u,y] of [[x,z,0,.12],[ex,ez,run,.12],[ex,ez,run,-depth(ez)],[x,z,0,.12],[ex,ez,run,-depth(ez)],[x,z,0,-depth(z)]]){
      walls.push(px,y,pz);texcoords.push(u,y);
    }
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute("position",new T.Float32BufferAttribute(walls,3));shell.setAttribute("uv",new T.Float32BufferAttribute(texcoords,2));
  shell.computeVertexNormals();k.custom(shell,tiles).name="Pool lining";
  const ripples=swimmerSpots(0).map(s=>uniform(new T.Vector2(s.x,s.z)));
  const xz=positionLocal.xz;
  let slope=vec2(xz.dot(vec2(3.8,2.1)).add(clock.mul(1.3)).sin().mul(.034),
    xz.dot(vec2(-2.6,4.9)).sub(clock.mul(1.6)).cos().mul(.026)).mul(1);
  for(const spot of ripples){
    const delta=xz.sub(spot),distance=delta.length().max(.06);
    const wave=distance.mul(15).sub(clock.mul(4.7)).sin().mul(.075).mul(distance.mul(-.92).exp());
    slope=slope.add(delta.div(distance).mul(wave));
  }
  const mirror=reflector({resolutionScale:.35,bounces:false});
  mirror.uvNode=mirror.uvNode!.add(slope.mul(.075));
  const normal=vec3(slope.x,1,slope.y).normalize(),eye=cameraPosition.sub(positionWorld).normalize();
  const facing=normal.dot(eye).clamp(),fresnel=float(1).sub(facing).pow(4).mul(.9).add(.032);
  const water=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false});
  const opacity=fresnel.add(float(1).sub(fresnel).mul(.25));
  water.colorNode=mix(vec3(.035,.34,.37),mirror.rgb,fresnel.div(opacity));
  water.opacityNode=opacity;
  const surface=new T.ShapeGeometry(path);surface.rotateX(-Math.PI/2);
  const mesh=k.custom(surface,water,0,waterline,0);
  mesh.name="Courtyard swimming pool";mesh.add(mirror.target);mirror.target.rotation.x=-Math.PI/2;
  water.addEventListener("dispose",()=>mirror.dispose());
  return (dt:number,occupied=true)=>{
    clock.value+=dt;
    swimmerSpots(clock.value).forEach((s,i)=>ripples[i].value.set(occupied?s.x:100,occupied?s.z:100));
  };
}
