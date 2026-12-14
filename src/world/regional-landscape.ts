import * as T from "three/webgpu";
import {attribute,dot,float,max,mix,normalWorld,positionWorld,smoothstep,texture,uv,vec2,vec3} from "three/tsl";
import {rockBounds,rockCover,rockWidth,rockHeight} from "./babilonia-rock";
import weatherImage from "./data/babilonia-rock-weather.webp?url";
import landscapeImage from "./data/regional-landscape.webp?url";
import {surfaceColor} from "./surfaces";

import {cablewayGround,landscapeBounds} from "./regional-landscape-height";

export function landscapeUv(x:number,z:number):[number,number]{
  const [left,top,right,bottom]=landscapeBounds;
  return [(x-left)/(right-left),1-(z-top)/(bottom-top)];
}

/** One ground for the near grid, the regional mesh and the far relief. The satellite photo decides what a place
 * is, planted or built, and how light it is. Close up, tiling grass, paving, sand and rock give it grain. The
 * "cover" attribute marks sand (x) and stone bank (y); slopes too steep to hold soil show rock. */
export function landscapeMaterial(){
  const photo=new T.TextureLoader().load(landscapeImage);
  photo.colorSpace=T.SRGBColorSpace;photo.anisotropy=4;
  const material=new T.MeshStandardNodeMaterial({roughness:.97,side:T.FrontSide});
  material.name="Rio terrain · Copernicus Sentinel-2C, 26 June 2025";
  const seen=texture(photo,uv()).rgb,light=dot(seen,vec3(.3,.59,.11)),at=positionWorld.xz;
  const planted=smoothstep(0,.02,seen.g.sub(max(seen.r,seen.b)));
  const grain=dot(texture(surfaceColor("terrazzo_tiles"),at.mul(1/7)).rgb,vec3(1/3)).mul(4.2);
  const grass=texture(surfaceColor("leafy_grass"),at.mul(1/9)).rgb.mul(vec3(.3,.58,.24)).mul(light.mul(.8).add(.7));
  const paved=vec3(.3,.29,.27).mul(grain).mul(light.mul(.5).add(.8));
  // Keep dry grains aligned at the join between this ground and the surveyed beach mesh.
  const sand=texture(surfaceColor("coast_sand_01"),at.mul(.12)).rgb
    .mul(vec3(2.15,1.92,1.62)).add(vec3(.145,.116,.076));
  const rock=vec3(.21,.19,.17).mul(grain),boulders=vec3(.34,.335,.32).mul(grain);
  const cover=attribute("cover","vec2"),steep=smoothstep(.4,.62,float(1).sub(normalWorld.y));
  const ground=mix(mix(mix(mix(paved,grass,planted.mul(cover.x.min(0).add(1))),sand,cover.x.max(0)),boulders,cover.y),rock,steep);
  const [west,north,east,south]=rockBounds;
  const mask=new T.DataTexture(rockCover,rockWidth,rockHeight,T.RedFormat);
  mask.unpackAlignment=1;mask.magFilter=T.LinearFilter;mask.minFilter=T.LinearFilter;mask.needsUpdate=true;
  const st=at.sub(vec2(west,north)).div(vec2(east-west,south-north));
  const outcrop=texture(mask,st);
  const edge=st.x.min(st.y).min(st.x.oneMinus()).min(st.y.oneMinus());
  const exposure=smoothstep(.17,.73,outcrop.r).mul(smoothstep(0,.004,edge));
  // Vertical projections preserve the grain on cliffs. The aerial luminance carries
  // the dark streaks and broad sun-bleached patches across the entire face.
  const stone=surfaceColor("rock_3"),pos=positionWorld.mul(1/1.7);
  const side=normalWorld.x.abs().div(normalWorld.x.abs().add(normalWorld.z.abs()).max(.001));
  const detail=mix(texture(stone,pos.xy).rgb,texture(stone,pos.zy).rgb,side);
  const ledge=texture(stone,vec2(positionWorld.x.add(positionWorld.z.mul(.31)),positionWorld.y).mul(1/15)).rgb;
  const mineral=dot(detail,vec3(.27,.57,.16)).mul(1.3).add(.69)
    .mul(dot(ledge,vec3(.27,.57,.16)).mul(1.65).add(.80));
  const weatherMap=new T.TextureLoader().load(weatherImage);weatherMap.flipY=false;
  weatherMap.anisotropy=4;
  const weather=smoothstep(.14,.57,texture(weatherMap,st).r);
  const face=mix(vec3(.24,.22,.19),vec3(.86,.77,.62),weather).mul(mineral);
  material.colorNode=mix(ground,face,exposure);
  return material;
}

export function decodeRelief(bytes:ArrayBuffer,material:T.Material){
  const view=new DataView(bytes);
  if(view.getUint32(0)!==0x52494f32)throw new Error("Unsupported regional terrain");
  const count=view.getUint32(4,true),indexCount=view.getUint32(8,true);
  const source=new Int16Array(bytes,12,count*3);
  const offset=12+count*6;
  const xyz=new Float32Array(count*3),uv=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=source[i*3],z=source[i*3+2];
    xyz.set([x,cablewayGround(x,z,source[i*3+1]/4)-.25,z],i*3);uv.set(landscapeUv(x,z),i*2);
  }
  const indices=new Uint32Array(indexCount);
  for(let i=0;i<indexCount;i++)indices[i]=view.getUint32(offset+i*4,true);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(xyz,3));
  g.setAttribute("uv",new T.BufferAttribute(uv,2));
  g.setAttribute("cover",new T.BufferAttribute(new Float32Array(count*2),2));
  g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name="Tijuca, Guanabara and the Atlantic islands";
  return mesh;
}
