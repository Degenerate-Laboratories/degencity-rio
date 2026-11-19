import * as T from "three/webgpu";
import {attribute, positionWorld, normalMap, texture, mix, vec2, vec3, vec4, Fn, clamp, smoothstep, sin} from "three/tsl";
import file from "./data/waterfront.bin?url";
import {loadSurface} from "./surfaces";
import {beachWaterline,sandElevation} from "./beach-ground";

// Shore distance remains in metres through shading, allowing the material to cross from
// rough, wind-dried grains to compact wet sand along the same surveyed shoreline.
export async function createBeachSurface() {
  const response=await fetch(file);
  if(!response.ok)throw new Error("The local Copacabana beach mesh could not load.");
  const bytes=await response.arrayBuffer(),h=new DataView(bytes);
  const count=h.getUint32(0,true),length=h.getUint32(4,true);
  const pairs=new Int16Array(bytes,8,count*2),input=new Uint16Array(bytes,8+count*4,length);
  const values=new Float32Array(count*3),grams=new Float32Array(count),uvs=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=pairs[i*2]*.25,z=pairs[i*2+1]*.25;
    grams[i]=beachWaterline(x,z);
    values.set([x,sandElevation(grams[i])+.012,z],i*3);
    uvs.set([x/6,z/6],i*2);
  }
  const indices=input.slice();
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const normalY=(values[b+2]-values[a+2])*(values[c]-values[a])-(values[b]-values[a])*(values[c+2]-values[a+2]);
    if(normalY<0)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(values,3));g.setAttribute("shoreMetres",new T.BufferAttribute(grams,1));
  g.setAttribute("uv",new T.BufferAttribute(uvs,2));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();g.computeBoundingSphere();
  const dry=loadSurface("coast_sand_01"),wet=loadSurface("damp_beach_sand");
  const mat=new T.MeshStandardNodeMaterial();
  const xy=positionWorld.xz,sd=attribute("shoreMetres","float");
  const dryUV=xy.mul(.12),wetUV=xy.mul(.48);
  const ripple=sin(xy.x.mul(.11).add(sin(xy.y.mul(.048)).mul(2))).mul(.85);
  const dampness=smoothstep(2.5,17,sd.add(ripple)).oneMinus();
  const ds=texture(dry.albedo,dryUV),ws=texture(wet.albedo,wetUV);
  // Warm quartz-rich dry sand and a darker mirror band where the last waves receded.
  const dryColor=ds.rgb.mul(vec3(2.15,1.92,1.62)).add(vec3(.145,.116,.076));
  const wetColor=ws.rgb.mul(vec3(1.66,1.6,1.51)).add(vec3(.05,.046,.034));
  mat.colorNode=mix(dryColor,wetColor,dampness);
  mat.roughnessNode=clamp(mix(texture(dry.orm,dryUV).g.mul(.35).add(.58),texture(wet.orm,wetUV).g.mul(.30).add(.19),dampness),.23,.98);
  mat.normalNode=normalMap(mix(texture(dry.normal,dryUV).rgb,texture(wet.normal,wetUV).rgb,dampness),vec2(.47));
  mat.metalness=0;
  const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;mesh.name="Praias de Copacabana e do Leme";
  return {mesh,attachSwash(swash){
    const surface=Fn(()=>{
      const state=swash.sample(xy),recent=state.y.mul(smoothstep(1,15,sd).oneMinus());
      const wetness=clamp(dampness.add(recent.mul(.65)),0,1);
      const froth=swash.sandFoam(xy,state).mul(smoothstep(.4,8,sd).oneMinus());
      const color=mix(mix(dryColor,wetColor,wetness),vec3(.79,.87,.83),clamp(froth,0,.75));
      const roughness=mix(texture(dry.orm,dryUV).g.mul(.35).add(.58),texture(wet.orm,wetUV).g.mul(.22).add(.15),wetness);
      return vec4(color,roughness);
    })();
    mat.colorNode=surface.rgb;mat.roughnessNode=surface.a;
    mat.needsUpdate=true;
  },dispose(){mesh.removeFromParent();g.dispose();mat.dispose();for(const maps of [dry,wet])for(const tex of Object.values(maps))tex.dispose();}};
}
