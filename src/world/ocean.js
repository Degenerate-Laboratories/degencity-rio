import "../../vendor/coast/core/TSLPatches.js";
import "../../vendor/coast/core/Compatibility.js";
import * as T from "three/webgpu";
import { Fn, If, float, vec2, vec3, vec4, dot, mix, sin, cos, pow, exp, abs, max, min, smoothstep, clamp, normalize, reflect, refract, fwidth, texture, equirectUV, positionWorld, cameraPosition, uniform, frontFacing, select } from "three/tsl";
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
import { WaterQuery } from "../../vendor/coast/ocean/WaterQuery.js";
import { SceneRenderer } from "../../vendor/coast/core/SceneRenderer.js";
import { Underwater, LENS_REACH } from "../../vendor/coast/post/Underwater.js";
import { PostFX } from "../../vendor/coast/post/PostFX.js";
import { updateCameraVelocity } from "../../vendor/coast/post/CameraVelocity.js";
import { MarineSnow } from "../../vendor/coast/fx/MarineSnow.js";
import { Breakers } from "../../vendor/coast/ocean/Breakers.js";
import { Spray } from "../../vendor/coast/fx/Spray.js";
import shoreUrl from "./data/shore.png?url";
import basinURL from "./data/marina-distance.png?url";
import {marinaShore,marinaBankDistance} from "./marina-shore";
import atlas from "../content/geography/rio-atlas-region.json";
import { getDistrict } from "./geography";
import {shoreDistance as coastDistance} from "./regional";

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
  // A beach face of slope 0.065, the slope the wave travel time below is integrated over.
  const heightAt=point=>max(distance(point).mul(-.065),-45);
  const shoreSample=point=>{
    const d=distance(point),n=direction(point),exposure=mix(.15,1,smoothstep(3700,5200,point.y));
    // Shallow-water travel time to the shore across that slope: waves slow and bunch as the sea shoals, which is
    // what lets a crest steepen and curl cleanly. A constant speed here smears the breakers.
    const travel=max(d,0).add(2).sqrt().sub(Math.SQRT2).mul(-2/Math.sqrt(9.81*.065));
    return vec4(travel,n.mul(exposure),exposure);
  };
  return {distance,heightAt,shoreSample,field,normalRock:point=>vec4(direction(point).mul(.075),0,0)};
}


// Breaker stations: points 1.2 m apart running continuously along each mapped shoreline within 300 m of the
// camera, each with its seaward direction. The crest finder marches a transect out from every station, and the
// thrown lip joins each station to the next one in the buffer, so neighbours in the buffer must be neighbours
// on the coast. A station far off the map separates one shoreline from the next.
function coastStations(region,cx,cz,buffer) {
  const capacity=buffer.length/4,runs=[];
  for(const line of region.coast){
    // Arc length along the line, and the stretch of it that lies within reach of the camera.
    const at=[0];let nearest=Infinity,nearestS=0,first=Infinity,last=-Infinity;
    for(let i=1;i<line.length;i++){
      const [ax,az]=line[i-1],[bx,bz]=line[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      at.push(at[i-1]+len);if(len<1e-6)continue;
      const t=Math.max(0,Math.min(1,((cx-ax)*dx+(cz-az)*dz)/(len*len))),d=Math.hypot(cx-ax-t*dx,cz-az-t*dz);
      if(d<nearest){nearest=d;nearestS=at[i-1]+t*len;}
      if(d<300){first=Math.min(first,at[i-1]);last=Math.max(last,at[i]);}
    }
    if(last>first)runs.push({line,at,nearest,nearestS,first,last});
  }
  runs.sort((a,b)=>a.nearest-b.nearest);
  let count=0;
  for(const {line,at,nearestS,first,last} of runs){
    if(count>=capacity-2)break;
    const point=s=>{
      s=Math.max(0,Math.min(at[at.length-1],s));
      let i=1;while(i<at.length-1 && at[i]<s)i++;
      const f=(s-at[i-1])/(at[i]-at[i-1]||1);
      return [line[i-1][0]+(line[i][0]-line[i-1][0])*f,line[i-1][1]+(line[i][1]-line[i-1][1])*f];
    };
    // A window of the line centred on the point nearest the camera, as long as the buffer allows.
    const room=(capacity-count-1)*1.2,from=Math.max(first,Math.min(nearestS-room/2,last-room)),to=Math.min(last,from+room);
    if(count)buffer.set([1e7,1e7,1,0],count++*4); // break between shorelines: no wave is found out there
    let seaward=0;
    for(let s=from;s<=to && count<capacity;s+=1.2){
      // Direction from a 24 m chord, so the lip does not kink at every vertex of the mapped line.
      const [x,z]=point(s),[px,pz]=point(s-12),[qx,qz]=point(s+12),len=Math.hypot(qx-px,qz-pz)||1;
      let nx=-(qz-pz)/len,nz=(qx-px)/len;
      if(!seaward)seaward=region.isOcean(x+nx*10,z+nz*10)?1:region.isOcean(x-nx*10,z-nz*10)?-1:0;
      if(!seaward)continue; // not a land and sea edge here
      buffer.set([x,z,nx*seaward,nz*seaward],count++*4);
    }
  }
  return count;
}

// The shore-direction field already covers the full city. Simulation windows sample that
// geography at their current world position, including after a cross-city fast travel.
// Along-shore coordinate for the crest wobble and wave sets. The library measures it across the local wave
// direction from the world origin; 7 km away, half a degree of direction noise becomes a 60 m jump, which
// randomises crest timing and height between neighbouring points and shreds the breakers. A fixed axis along
// the Copacabana and Leme arc varies smoothly everywhere.
const surfAxis=vec2(.592,-.806);
class RioShore extends ShoreWaves {
  buildDirTexture() { return this.terrain.field; }
  dirAt(p) { const d=this.terrain.shoreSample(p).yz;return vec3(normalize(d.add(vec2(.00001,0))),d.length()); }
  phaseAt(xz) {
    const sh=this.terrain.shoreSample(xz),T=sh.x,dirE=vec2(sh.y,sh.z),exposure=dirE.length(),dir=dirE.div(max(exposure,1e-4));
    const along=dot(xz,surfAxis),s=this.time.sub(T).div(this.period).add(this.wobble(along));
    return {sh,T,dir,exposure,along,s};
  }
}

const wavetrains=[[[.71,-.70],.18,1.09,.12,0],[[.91,-.41],.41,1.6,.07,1.8],[[.34,-.94],1.1,2.4,.038,.8],[[.86,.5],2.14,3.8,.022,2.2],[[.93,-.36],4.1,5.1,.011,1]];
// The boat route uses the same mesh and compiled materials on every graphics preset.
// Offshore swells are stronger than the chop inside the sheltered marina. Keep the
// amplitude in sync with the eye/boat sample below, including through the handoff.
const openSwell=1.4,harbourSwell=.65;
function coastalFallback(grid,env,lace,skyRadiance,mission,diving=false) {
  const mat=new T.MeshBasicNodeMaterial({side:diving?T.DoubleSide:T.FrontSide});
  const wave=(p,d,k,w,phase)=>dot(p,vec2(...d)).mul(k).sub(G.time.mul(w)).add(phase);

  mat.positionNode=Fn(()=>{
    const {worldXZ:p}=grid.vertexNodes();
    const height=float(0).toVar();
    for(const [d,k,w,amp,ph] of wavetrains)height.addAssign(sin(wave(p,d,k,w,ph)).mul(amp));
    const swell=mix(1,mix(harbourSwell,openSwell,smoothstep(3700,5200,p.y)),mission);
    return vec3(p.x,height.mul(swell).mul(smoothstep(0,12,env.distance(p))),p.y);
  })();
  mat.maskNode=env.distance(positionWorld.xz).greaterThan(-.55);
  const froth=texture(lace);
  mat.colorNode=Fn(()=>{
    const p=positionWorld.xz,d=env.distance(p).toVar(),slope=vec2(0).toVar();
    for(const [dir,k,w,amp,phase] of wavetrains)slope.addAssign(vec2(...dir).mul(cos(wave(p,dir,k,w,phase))).mul(k*amp));
    const v=normalize(cameraPosition.sub(positionWorld)),atSea=smoothstep(3700,5200,p.y);
    const laceSample=froth.sample(p.mul(.24).add(G.time.mul(.009))).toVar();
    const face=sin(d.mul(.78).add(G.time.mul(1.42)).add(sin(p.x.mul(.17)).mul(.6)));
    const surf=smoothstep(.12,.86,face.add(laceSample.r).sub(.48)).mul(exp(abs(d.sub(5)).mul(-.125))).toVar();
    const diffuse=mix(vec3(.085,.41,.37),vec3(.012,.12,.17),smoothstep(0,54,d)).toVar();
    const sun=vec3(2.1,1.65,1.1).toVar(),foam=vec3(.84,.91,.86).toVar();
    If(mission.greaterThan(0),()=>{
      // Crosswind ripples use the foam's mip-filtered mottling, at two different
      // speeds and scales. One extra sample, no simulation or new scene passes.
      const drift=p.mul(vec2(.41,.82)).add(vec2(.045,-.095).mul(G.time));
      const gust=froth.sample(drift).b.sub(.5),ripple=laceSample.b.sub(.5);
      const close=float(1).sub(smoothstep(22,110,cameraPosition.sub(positionWorld).length()));
      const swell=mix(harbourSwell,openSwell,atSea);
      // The projected footprint stretches near the horizon. Suppress unresolved
      // slope changes before they can flicker in the mirror reflection.
      const footprint=fwidth(p).length();
      slope.mulAssign(swell.mul(mix(1,.18,smoothstep(.24,2.6,footprint))));
      slope.addAssign(vec2(gust.add(ripple),gust.sub(ripple)).mul(.21).mul(swell).mul(close));
      // Waves bunch and slow as depth falls on the same 6.5% shelf used by the
      // FFT coast. Lace breaks up the leading edge rather than painting stripes.
      const travel=max(0,d).add(2).sqrt().sub(Math.SQRT2).mul(2/Math.sqrt(9.81*.065));
      const breakFace=sin(travel.mul(1.8).add(G.time.mul(1.8)).add(sin(dot(p,surfAxis).mul(.43)).mul(.62)));
      const shore=smoothstep(.2,.95,breakFace).mul(exp(abs(d.sub(5)).mul(-.088)));
      const crest=smoothstep(.14,.31,positionWorld.y).mul(close).mul(.57);
      const white=smoothstep(.04,.54,shore.add(crest).sub(laceSample.r.mul(.55)).add(ripple.mul(.35)));
      surf.assign(white.mul(atSea).add(shore.mul(.16)).min(1));
      // Tie foam, glints and the translucent tops of crests to the scene's day clock.
      const day=G.horizonColor.g.mul(1.2).add(.11);
      sun.assign(G.sunColor);
      foam.mulAssign(day);
      diffuse.assign(mix(vec3(.055,.47,.4),vec3(.007,.082,.143),smoothstep(0,62,d))
        .add(vec3(.024,.138,.082).mul(smoothstep(.01,.31,positionWorld.y))).mul(day));
    });
    const n=normalize(vec3(slope.x.negate(),1,slope.y.negate()));
    const r=reflect(v.negate(),n),f=pow(float(1).sub(clamp(dot(n,v),0,1)),4).mul(.91).add(.04);
    const shine=pow(max(dot(r,G.sunDir),0),170);
    const surface=mix(mix(diffuse,skyRadiance(r),f).add(sun.mul(shine)),foam,surf);
    if(!diving)return surface;
    const underside=mix(vec3(.025,.13,.16),vec3(.35,.6,.57),surf.mul(.6).add(.28)).toVar();
    If(mission.greaterThan(0),()=>{
      // The sunlit window narrows at the critical angle when looking up from below.
      const window=smoothstep(.66,.76,dot(n,v.negate())).mul(float(1).sub(surf.mul(.76)));
      const air=normalize(refract(v.negate(),n.negate(),1.333).add(vec3(0,.0001,0)));
      const transmitted=skyRadiance(air).mul(vec3(.46,.96,.98));
      const scattered=vec3(.018,.145,.165).mul(G.horizonColor.g.add(.16)).mul(laceSample.b.add(.57));
      underside.assign(scattered.add(transmitted.mul(window)).add(foam.mul(surf.mul(.14))));
    });
    return select(frontFacing,surface,underside);
  })();
  return mat;
}

export async function createOcean(renderer,scene,region,native,lighting,beach,camera) {
  const loader=new T.TextureLoader();
  const [field,basinField]=await Promise.all([loader.loadAsync(shoreUrl),loader.loadAsync(basinURL)]);
  for(const map of [field,basinField]){
    map.flipY=false;map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.colorSpace=T.NoColorSpace;
  }
  const env=coastField(region,field,basinField);
  const shelf=createNearshore(env);scene.add(shelf.mesh);
  const grid=new CDLOD({gridSize:32,leafSize:8,levels:14,maxInstances:1024,minY:-25,maxY:25});
  const lace=makeLaceTexture(128);
  const skyTex=texture(lighting.sky);
  // The day clock dims the reflected sky with the scene's own sky (src/client/light.ts).
  const skyLevel=uniform(.89);
  const skyRadiance=direction=>min(skyTex.sample(equirectUV(direction)).level(0).rgb,vec3(8)).mul(skyLevel);
  const mission=uniform(0);
  const fallback=coastalFallback(grid,env,lace,skyRadiance,mission);
  const diveFallback=native?null:coastalFallback(grid,env,lace,skyRadiance,mission,true);
  const mesh=new T.Mesh(grid.geometry,fallback);
  mesh.name="Guanabara Bay and the Atlantic";mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
  G.sunDir.value.copy(lighting.sunDirection);G.sunColor.value.setRGB(2.1,1.75,1.35);
  G.horizonColor.value.setRGB(.68,.73,.7);
  let optical,fft,detail,foam,swash,near=false,lastX=Infinity,lastZ=Infinity,elapsed=0,shoreDistance=Infinity,coast={distance:Infinity,x:0,z:1,afloat:false};
  let caustics, causticTime=-Infinity;
  // WaterPro scene passes and optical post chain. The water refracts the opaque pass, so the scene draws once.
  let passes,query,underwater,post,snow,spray,breakers,stationKey="",waterHeight=0;
  const stations=new Float32Array(1024*4),swimmerSlots=48;
  let swimmerQuery=0,swimmerCount=0;
  const lastView=new T.Vector3(Infinity,0,0),lastSize=new T.Vector2();
  function prepareNative(){
    fft=new OceanFFT(renderer);foam=createFoamTexture(renderer);detail=new SeaDetail();
    const surface=new WaterSurface({fft,cdlod:grid,foamTexture:foam});
    surface.terrain=env;surface.detail=detail;surface.shore=new RioShore(env);
    swash=new ShoreSim(renderer,{terrainGPU:env,shore:surface.shore,center:new T.Vector2(0,0),size:512,res:512});
    surface.shoreSim=swash;beach.attachSwash(swash);
    const surf=new SurfFoam({shoreSim:swash});
    surface.foamShading=args=>surf.shading(args);
    passes=new SceneRenderer(renderer,scene,camera);
    const sky={reflectionRadiance:skyRadiance,radianceWithClouds:skyRadiance};
    optical=new WaterMaterial({surface,sky,sceneCopy:passes.opaqueCopy});
    caustics=new Caustics(renderer,fft);caustics.detail=detail;shelf.useCaustics(caustics);
    query=new WaterQuery(renderer,surface);swimmerQuery=query.allocate("swimmers",swimmerSlots);
    optical.cameraWaterHeightNode=query.cameraState().x;
    underwater=new Underwater({depthTexture:passes.sceneRT.depthTexture,maskTexture:passes.waterMaskTexture,query,caustics,fft});
    post=new PostFX(renderer,{sceneRenderer:passes,camera,underwater,motionBlur:false});
    post.autoExposure.enabled.value=0; // exposure stays as authored for the city
    snow=new MarineSnow({fft,query});scene.add(snow.mesh);
    // Plunging breakers: a thrown lip along each breaking crest, with spray at the plunge point and the roller front.
    spray=new Spray(renderer,{query,terrain:env,sceneCopy:passes.opaqueCopy});spray.shoreSim=swash;scene.add(spray.mesh);
    breakers=new Breakers(renderer,{surface,shore:surface.shore,sky,spray,stations:{data:stations,count:1024,activeCount:0,spacing:1.2}});scene.add(breakers.mesh);
    optical.maskNode=env.distance(positionWorld.xz).greaterThan(mix(-.55,-5.6,smoothstep(4000,5400,positionWorld.z)));
    mesh.layers.set(1); // the water pass, after the opaque copy
  }
  if(native)prepareNative();
  return {
    /** Day clock: `sky` scales the reflected sky, `sun` the sun's glint and light under water. */
    setDaylight(sky,sun){skyLevel.value=sky*.89;G.sunColor.value.setRGB(2.1*sun,1.75*sun,1.35*sun);G.horizonColor.value.setRGB(.68*sky+.02,.73*sky+.03,.7*sky+.05);},
    /** The post chain (advanced water only), for the graphics panel. */
    get post(){return post;},
    get shoreDistance(){return shoreDistance;},
    /** Nearest shore from the camera: distance, unit direction toward it and whether the camera is over water. */
    get coast(){return coast;},
    /** Sea surface height at the camera, read back from the water query. */
    get waterHeight(){return waterHeight;},
    swimmerHeight(x,z){
      if(query&&near&&swimmerCount<swimmerSlots){
        const slot=swimmerQuery+swimmerCount++,at=slot*4;
        query.setPoint(slot,x,z);
        if(query.cpuValid&&Math.hypot(x-query.resultInputs[at],z-query.resultInputs[at+1])<1.2){
          const height=query.cpu[at];
          if(Number.isFinite(height))return height;
        }
      }
      let distance=coastDistance(x,z);
      if(mission.value){
        const port=region.offset("marina"),lx=x-port.x,lz=z-port.z;
        if(Math.max(Math.abs(lx),Math.abs(lz))<marinaShore.extent)distance=marinaBankDistance(lx,lz);
      }
      const d=Math.min(1,distance/12),fade=d*d*(3-2*d);
      let height=0;
      for(const [[dx,dz],k,w,amp,phase] of wavetrains)height+=Math.sin((x*dx+z*dz)*k-elapsed*w+phase)*amp;
      return height*fade*(mission.value?T.MathUtils.lerp(harbourSwell,openSwell,T.MathUtils.smoothstep(z,3700,5200)):1);
    },
    get stats(){return {missionWater:!!mission.value,waterHeight,breakerStations:breakers?.activeStations.value??0,query:query?{valid:query.cpuValid,version:query.version,camera:Array.from(query.cpu.slice(0,4))}:null,underwater:G.cameraUnderwater.value};},
    update(dt,camera,boatMission=false){
      mission.value=Number(boatMission&&!native);
      elapsed+=dt;G.time.value=elapsed;G.dt.value=dt;
      const {x,z}=camera.position;
      if(Math.hypot(x-lastX,z-lastZ)>24) {
        lastX=x;lastZ=z;let closest2=Infinity,nx=x,nz=z;
        for(const line of region.coast)for(let i=1;i<line.length;i++){
          const [ax,az]=line[i-1],[bx,bz]=line[i],dx=bx-ax,dz=bz-az;
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
          const d2=(x-ax-t*dx)**2+(z-az-t*dz)**2;if(d2<closest2){closest2=d2;nx=ax+t*dx;nz=az+t*dz;}
        }
        const port=region.offset("marina");
        const lx=x-port.x,lz=z-port.z;
        const local=Math.max(Math.abs(lx),Math.abs(lz))<marinaShore.extent;
        shoreDistance=local?marinaBankDistance(lx,lz):Math.sqrt(closest2);
        near=shoreDistance<410||region.isOcean(x,z);
        const reach=Math.hypot(nx-x,nz-z)||1;coast={distance:shoreDistance,x:(nx-x)/reach,z:(nz-z)/reach,afloat:region.isOcean(x,z)};
      }
      shelf.follow(x,z,near && shoreDistance<180);
      grid.update(camera);
      if(native && near) {
        detail.update(dt);fft.update(dt);
        if(shoreDistance<85 && elapsed-causticTime>.095){caustics.update();causticTime=elapsed;}
        query.setCamera(x,z);query.update();
        const read=query.get(0).height;if(query.cpuValid && Number.isFinite(read))waterHeight=read;
        swash.uMin.value.set(Math.floor(x/64)*64-256,Math.floor(z/64)*64-256);
        swash.update();
        const key=Math.floor(x/128)+","+Math.floor(z/128);
        if(key!==stationKey){stationKey=key;breakers.activeStations.value=coastStations(region,x,z,stations);breakers.stationAttr.needsUpdate=true;}
        breakers.update(camera);spray.update();
        mesh.material=optical;
      } else {mesh.material=fallback;if(breakers){breakers.activeStations.value=0;stationKey="";}}
      if(post){
        G.cameraWaterHeight.value=waterHeight;G.cameraUnderwater.value=near && camera.position.y<waterHeight-LENS_REACH?1:0;
        underwater.enabled.value=near?1:0;snow.update(camera,near && camera.position.y<waterHeight+.15);
      }else{
        waterHeight=mission.value?this.swimmerHeight(x,z):0;
        const dived=camera.position.y<waterHeight-.22&&region.isOcean(x,z);
        mesh.material=dived?diveFallback:fallback;
        G.cameraUnderwater.value=dived?1:0;
        lighting.fallbackUnderwater(dived);
      }
      swimmerCount=0;
      return native&&near?"Coastal FFT":mission.value?"Coastal swells":"CDLOD swell";
    },
    /** Build the scene's pipelines for the passes that will draw it. Materials with their own motion-vector
     * output only compile against a target that has one. */
    async compile(){
      if(!post){
        if(diveFallback){
          // Only the water mesh changes when diving. Use the city's lighting and
          // cache key without compiling every building and actor a second time.
          mesh.material=diveFallback;
          try{await renderer.compileAsync(mesh,camera,scene);}finally{mesh.material=fallback;}
        }
        return renderer.compileAsync(scene,camera);
      }
      passes.internalSize(lastSize);passes.setSize(lastSize.x,lastSize.y);
      const mask=camera.layers.mask,target=renderer.getRenderTarget(),mrt=renderer.getMRT();
      try{
        renderer.setRenderTarget(passes.sceneRT);renderer.setMRT(passes.mrt);camera.layers.set(0);await renderer.compileAsync(scene,camera);
        renderer.setMRT(passes.mrtLate);camera.layers.set(1);camera.layers.enable(2);await renderer.compileAsync(scene,camera);
      }finally{camera.layers.mask=mask;renderer.setMRT(mrt);renderer.setRenderTarget(target);}
    },
    /** Draw the frame: opaque pass, copy for refraction, water and transparents, then the post chain. */
    render(dt){
      if(!post){renderer.render(scene,camera);return;}
      // A jump (fast travel) leaves no valid history to reproject.
      if(camera.position.distanceToSquared(lastView)>40000)post.taau.reset?.();
      lastView.copy(camera.position);
      updateCameraVelocity(camera);post.lens.update(dt,camera.position.y<waterHeight);
      scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false;
      post.beginFrame();underwater.updateCamera(camera);
      try{passes.render();}finally{scene.matrixWorldAutoUpdate=true;}
      post.render();post.endFrame();
    },
    dispose(){
      snow?.mesh.removeFromParent();spray?.mesh.removeFromParent();breakers?.mesh.removeFromParent();
      shelf.dispose();caustics?.dispose();lace.dispose();lace.userData.nearest?.dispose();
      swash?.lace.dispose();swash?.lace.userData.nearest?.dispose();
      mesh.removeFromParent();grid.geometry.dispose();field.dispose();basinField.dispose();fallback.dispose();diveFallback?.dispose();optical?.dispose();passes?.sceneRT.dispose();passes?.opaqueCopy.dispose();detail?.texture.dispose();foam?.dispose();swash?.kernel.dispose();swash?.stateA.dispose();swash?.stateB.dispose();
      if(fft){fft.displacementTexture.dispose();fft.derivativeTexture.dispose();for(const key of ["initSpectrumKernel","conjugateKernel","copyH0Kernel","rowKernel","columnKernel"])fft[key]?.dispose?.();for(const k of [...fft.mipKernelsA,...fft.mipKernelsB])k.dispose();}
    }
  };
}
