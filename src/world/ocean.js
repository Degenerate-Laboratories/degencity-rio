import "../../vendor/coast/core/TSLPatches.js";
import "../../vendor/coast/core/Compatibility.js";
import * as T from "three/webgpu";
import { Fn, float, vec2, vec3, vec4, dot, mix, sin, cos, pow, exp, abs, max, min, smoothstep, clamp, normalize, reflect, texture, equirectUV, positionWorld, cameraPosition } from "three/tsl";
import { CDLOD } from "../../vendor/coast/core/CDLOD.js";
import { G } from "../../vendor/coast/core/Globals.js";
import { Caustics } from "../../vendor/coast/ocean/Caustics.js";
import { createNearshore } from "./nearshore";
import { OceanFFT } from "../../vendor/coast/ocean/OceanFFT.js";
import { WaterSurface } from "../../vendor/coast/ocean/WaterSurface.js";
import { WaterMaterial } from "../../vendor/coast/ocean/WaterMaterial.js";
import { ShoreWaves } from "../../vendor/coast/ocean/ShoreWaves.js";
import { SeaDetail } from "../../vendor/coast/ocean/SeaDetail.js";
import { createFoamTexture } from "../../vendor/coast/ocean/FoamTexture.js";
import { ShoreSim } from "../../vendor/coast/ocean/ShoreSim.js";
import { makeLaceTexture, SurfFoam } from "../../vendor/coast/ocean/SurfFoam.js";
import shoreUrl from "./data/shore.png?url";
import basinURL from "./data/marina-distance.png?url";
import {marinaShore,marinaBankDistance} from "./marina-shore";
import atlas from "../content/geography/rio-atlas-region.json";
import { getDistrict } from "./geography";

function coastField(region, field, basinField) {
  const p=atlas.projection, lapa=getDistrict("lapa").map.origin;
  const a=p.xAxisDegrees*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  const east=111320*Math.cos(lapa[1]*Math.PI/180),north=110760;
  const x0=(lapa[0]-p.origin[0])*p.metresPerDegree[0], y0=(lapa[1]-p.origin[1])*p.metresPerDegree[1];
  const encoded=texture(field), localField=texture(basinField), marina=region.offset("marina");
  const distance=Fn(([point])=>{
    const x=point.x.mul(p.metresPerDegree[0]/east).add(x0);
    const y=point.y.mul(-p.metresPerDegree[1]/north).add(y0);
    const uv=vec2(x.mul(c).add(y.mul(s)).add(p.originInSquare[0]), y.mul(c).sub(x.mul(s)).add(p.originInSquare[1])).div(p.sideMetres);
    const pair=encoded.sample(clamp(uv,0,1)).level(0).rg;
    const mapped=dot(pair,vec2(4080,15.9375)).sub(2048);
    const local=point.sub(vec2(marina.x,marina.z)), extent=marinaShore.extent;
    const localUV=clamp(local.div(2*extent).add(.5),0,1);
    const harbour=localField.sample(localUV).level(0).r.mul(255).sub(128).mul(.25);
    const edge=max(abs(local.x),abs(local.y));
    return mix(harbour,mapped,smoothstep(extent-2,extent+3,edge));
  }).setLayout({name:"rioShoreDistance",type:"float",inputs:[{name:"point",type:"vec2"}]});
  const direction=point=>normalize(vec2(distance(point.sub(vec2(4,0))).sub(distance(point.add(vec2(4,0)))),
    distance(point.sub(vec2(0,4))).sub(distance(point.add(vec2(0,4))))).add(vec2(.0001,0)));
  const heightAt=point=>max(distance(point).mul(-.075),-45);
  const shoreSample=point=>{
    const d=distance(point),n=direction(point),exposure=mix(.15,1,smoothstep(3700,5200,point.y));
    return vec4(d.mul(-.23),n.mul(exposure),0);
  };
  return {distance,heightAt,shoreSample,field,normalRock:point=>vec4(direction(point).mul(.075),0,0)};
}


// The shore-direction field already covers the full city. Simulation windows sample that
// geography at their current world position, including after a cross-city fast travel.
class RioShore extends ShoreWaves {
  buildDirTexture() { return this.terrain.field; }
  dirAt(p) { const d=this.terrain.shoreSample(p).yz;return vec3(normalize(d.add(vec2(.00001,0))),d.length()); }
}

function coastalFallback(grid,env,lace,skyRadiance) {
  const mat=new T.MeshBasicNodeMaterial();
  const wave=(p,d,k,w,phase)=>dot(p,vec2(...d)).mul(k).sub(G.time.mul(w)).add(phase);
  const wavetrains=[[[.71,-.70],.18,1.09,.12,0],[[.91,-.41],.41,1.6,.07,1.8],[[.34,-.94],1.1,2.4,.038,.8],[[.86,.5],2.14,3.8,.022,2.2],[[.93,-.36],4.1,5.1,.011,1]];
  mat.positionNode=Fn(()=>{
    const {worldXZ:p}=grid.vertexNodes();
    const height=float(0).toVar();
    for(const [d,k,w,amp,ph] of wavetrains)height.addAssign(sin(wave(p,d,k,w,ph)).mul(amp));
    return vec3(p.x,height.mul(smoothstep(0,12,env.distance(p))),p.y);
  })();
  mat.maskNode=env.distance(positionWorld.xz).greaterThan(-.55);
  const froth=texture(lace);
  mat.colorNode=Fn(()=>{
    const p=positionWorld.xz,d=env.distance(p).toVar(),slope=vec2(0).toVar();
    for(const [dir,k,w,amp,phase] of wavetrains)slope.addAssign(vec2(...dir).mul(cos(wave(p,dir,k,w,phase))).mul(k*amp));
    const n=normalize(vec3(slope.x.negate(),1,slope.y.negate())),v=normalize(cameraPosition.sub(positionWorld));
    const r=reflect(v.negate(),n),f=pow(float(1).sub(clamp(dot(n,v),0,1)),4).mul(.91).add(.04);
    const diffuse=mix(vec3(.085,.41,.37),vec3(.012,.12,.17),smoothstep(0,54,d));
    const shine=pow(max(dot(r,G.sunDir),0),170);
    const face=sin(d.mul(.78).add(G.time.mul(1.42)).add(sin(p.x.mul(.17)).mul(.6)));
    const cells=froth.sample(p.mul(.24).add(G.time.mul(.009))).r;
    const surf=smoothstep(.12,.86,face.add(cells).sub(.48)).mul(exp(abs(d.sub(5)).mul(-.125)));
    return mix(mix(diffuse,skyRadiance(r),f).add(vec3(2.1,1.65,1.1).mul(shine)),vec3(.84,.91,.86),surf);
  })();
  return mat;
}

export async function createOcean(renderer,scene,region,native,lighting,beach) {
  const loader=new T.TextureLoader();
  const [field,basinField]=await Promise.all([loader.loadAsync(shoreUrl),loader.loadAsync(basinURL)]);
  for(const map of [field,basinField]){
    map.flipY=false;map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.colorSpace=T.NoColorSpace;
  }
  const env=coastField(region,field,basinField);
  const shelf=createNearshore(env);scene.add(shelf.mesh);
  const grid=new CDLOD({gridSize:24,leafSize:10,levels:13,maxInstances:900,rangeFactor:2});
  const lace=makeLaceTexture(128);
  const skyTex=texture(lighting.sky);
  const skyRadiance=direction=>min(skyTex.sample(equirectUV(direction)).level(0).rgb,vec3(8)).mul(.89);
  const fallback=coastalFallback(grid,env,lace,skyRadiance),mesh=new T.Mesh(grid.geometry,fallback);
  mesh.name="Guanabara Bay and the Atlantic";mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
  G.sunDir.value.copy(lighting.sunDirection);G.sunColor.value.setRGB(2.1,1.75,1.35);
  G.horizonColor.value.setRGB(.68,.73,.7);
  let optical,fft,detail,foam,swash,copy,near=false,lastX=Infinity,lastZ=Infinity,elapsed=0,shoreDistance=Infinity;
  const viewSize=new T.Vector2();
  let caustics, causticTime=-Infinity;
  function prepareNative(){
    fft=new OceanFFT(renderer);foam=createFoamTexture(renderer,256);detail=new SeaDetail(128);
    const surface=new WaterSurface({fft,cdlod:grid,foamTexture:foam});
    surface.terrain=env;surface.detail=detail;surface.shore=new RioShore(env);
    swash=new ShoreSim(renderer,{terrainGPU:env,shore:surface.shore,size:224,res:256});
    surface.shoreSim=swash;beach.attachSwash(swash);
    const surf=new SurfFoam({shoreSim:swash});
    surface.foamShading=args=>surf.shading(args);
    copy=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
    const sky={reflectionRadiance:skyRadiance,radianceWithClouds:skyRadiance};
    optical=new WaterMaterial({surface,sky,sceneCopy:copy});optical.mrtNode=null;
    optical.maskNode=env.distance(positionWorld.xz).greaterThan(mix(-.55,-5.6,smoothstep(4000,5400,positionWorld.z)));
  }
  return {
    get shoreDistance(){return shoreDistance;},
    update(dt,camera){
      elapsed+=dt;G.time.value=elapsed;G.dt.value=dt;
      const {x,z}=camera.position;
      if(Math.hypot(x-lastX,z-lastZ)>24) {
        lastX=x;lastZ=z;let closest2=Infinity;
        for(const line of region.coast)for(let i=1;i<line.length;i++){
          const [ax,az]=line[i-1],[bx,bz]=line[i],dx=bx-ax,dz=bz-az;
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
          closest2=Math.min(closest2,(x-ax-t*dx)**2+(z-az-t*dz)**2);
        }
        const port=region.offset("marina");
        const lx=x-port.x,lz=z-port.z;
        const local=Math.max(Math.abs(lx),Math.abs(lz))<marinaShore.extent;
        shoreDistance=local?marinaBankDistance(lx,lz):Math.sqrt(closest2);
        near=shoreDistance<410||region.isOcean(x,z);
      }
      shelf.follow(x,z,near && shoreDistance<180);
      if(native && near && !optical)prepareNative();
      grid.update(camera);
      if(native && near) {
        detail.update(dt);fft.update(dt);
        if(shoreDistance<85){
          if(!caustics){caustics=new Caustics(renderer,fft,{fineRes:192,fineGrid:84,broadRes:128,broadGrid:48});caustics.detail=detail;shelf.useCaustics(caustics);}
          if(elapsed-causticTime>.095){caustics.update();causticTime=elapsed;}
        }
        swash.uMin.value.set(Math.floor(x/16)*16-112,Math.floor(z/16)*16-112);
        swash.update();
        renderer.getDrawingBufferSize(viewSize);
        copy.setSize(Math.max(1,Math.round(viewSize.x*.54)),Math.max(1,Math.round(viewSize.y*.54)));
        mesh.visible=false;renderer.setRenderTarget(copy);renderer.render(scene,camera);renderer.setRenderTarget(null);
        mesh.visible=true;mesh.material=optical;
      } else mesh.material=fallback;
      return native&&near?"Coastal FFT":"CDLOD swell";
    },
    dispose(){
      shelf.dispose();caustics?.dispose();lace.dispose();lace.userData.nearest?.dispose();
      swash?.lace.dispose();swash?.lace.userData.nearest?.dispose();
      mesh.removeFromParent();grid.geometry.dispose();field.dispose();basinField.dispose();fallback.dispose();optical?.dispose();copy?.dispose();detail?.texture.dispose();foam?.dispose();swash?.kernel.dispose();swash?.stateA.dispose();swash?.stateB.dispose();
      if(fft){fft.displacementTexture.dispose();fft.derivativeTexture.dispose();for(const key of ["initSpectrumKernel","conjugateKernel","copyH0Kernel","rowKernel","columnKernel"])fft[key]?.dispose?.();for(const k of [...fft.mipKernelsA,...fft.mipKernelsB])k.dispose();}
    }
  };
}
