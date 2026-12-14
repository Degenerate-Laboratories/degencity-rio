import * as T from "three/webgpu";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import {cameraPosition,exp,fog as fogged,max,mix,positionWorld,renderGroup,select,uniform} from "three/tsl";
import coastalSky from "../world/assets/sky/coastal-sky.hdr?url";
import {booted} from "../world/booted";
import coastalSkySmall from "../world/assets/sky/coastal-sky-1k.hdr?url";
import {cityNight,cityWet} from "../world/city-materials";

// The HDR panorama has an unclipped sun at azimuth +34°, elevation 48°.
// Water reflections, painted surfaces and cast shadows share its orientation.
export const sunDirection=new T.Vector3(.555,.743,.374).normalize();

export type Weather="clear"|"cloudy"|"rain";
/** Real seconds per game hour: a day passes in 24 minutes. */
const hourSeconds=60;
const dayFog=new T.Color(0xb7c9cc),cloudFog=new T.Color(0x8f9a9c),nightFog=new T.Color(0x0b121c),duskFog=new T.Color(0xd9a07a);
const daySun=new T.Color(0xfff2db),duskSun=new T.Color(0xffa766),moon=new T.Color(0x8fa8ff);
const dayFill=new T.Color(0xe0efff),nightFill=new T.Color(0x34466e);
const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

/**
 * Sun, sky and fog on a day clock with weather. ponytail: the panorama is one daytime sky with its sun baked at a
 * fixed bearing, so the sun keeps its direction and only its strength and colour follow the clock; night is that
 * sky dimmed under a blue moon. The proper night (night sky, lit windows, lamp pools, wet streets) is planned and
 * shelved in docs/WORLD.md.
 */
export async function lightWorld(scene:T.Scene) {
  // A quarter-size sky lights the scene and stands behind it at first: the full panorama is 5.5 MB and takes its
  // place behind the scene once the first frame is up. The light stays on the small one.
  const sky=await new HDRLoader().loadAsync(coastalSkySmall);
  sky.mapping=T.EquirectangularReflectionMapping;
  let skyBackground=sky;
  scene.background=sky;scene.environment=sky;
  void booted.then(()=>new HDRLoader().loadAsync(coastalSky)).then(full=>{full.mapping=T.EquirectangularReflectionMapping;skyBackground=full;if(!submerged.value)scene.background=full;},()=>{});
  scene.backgroundIntensity=.89;scene.environmentIntensity=.55;
  // Humid coastal haze in place of plain exponential fog. The wet air lies along the shore and thins with height
  // (by e every 260 m), so the street fades into the far hills while a view from the hills or a helicopter stays
  // clear. Toward the sun the haze takes the sun's colour. The haze uniforms sit in the shared render group, so the
  // clock moving them costs one buffer write per render, not one per fogged draw.
  const fog={color:new T.Color(0xb7c9cc),glow:new T.Color(0xfff2db),density:uniform(.00021).setGroup(renderGroup)};
  const submerged=uniform(0).setGroup(renderGroup),waterColor=new T.Color(0x17575c);
  {
    const color=uniform(fog.color).setGroup(renderGroup),glow=uniform(fog.glow).setGroup(renderGroup),scale=260;
    const ray=positionWorld.sub(cameraPosition),far=ray.length(),k=ray.y.div(scale);
    const thin=select(k.abs().greaterThan(.001),exp(k.negate()).oneMinus().div(k),k.mul(-.5).add(1));
    const air=exp(max(cameraPosition.y,0).div(-scale)).mul(thin).add(.08);
    const toward=max(ray.div(far).dot(uniform(sunDirection).setGroup(renderGroup)),0).pow(6).mul(.55);
    const water=uniform(waterColor).setGroup(renderGroup);
    const density=mix(fog.density.mul(air),.15,submerged);
    scene.fogNode=fogged(mix(mix(color,glow,toward),water,submerged),exp(density.mul(far).negate()).oneMinus());
  }
  const fill=new T.HemisphereLight(0xe0efff,0xb6a797,.35);
  const sun=new T.DirectionalLight(0xfff2db,2.18);
  const offset=sunDirection.clone().multiplyScalar(182);
  sun.position.copy(offset);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:2,far:340});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;
  // The water and transparent pass draws layers 1 and 2. The sun and sky fill light every layer.
  sun.layers.enableAll();fill.layers.enableAll();
  sun.shadow.autoUpdate=false;scene.add(fill,sun,sun.target);

  // Rain: streaks in a box that travels with the camera.
  const drops=1600,box=[56,26,56],streak=new Float32Array(drops*6),seeds=new Float32Array(drops*3);
  for(let i=0;i<drops;i++)for(let k=0;k<3;k++)seeds[i*3+k]=Math.random();
  const rainGeometry=new T.BufferGeometry();rainGeometry.setAttribute("position",new T.BufferAttribute(streak,3));
  const rainMaterial=new T.LineBasicMaterial({color:0xb9c6d2,transparent:true,opacity:0,depthWrite:false});
  const rain=new T.LineSegments(rainGeometry,rainMaterial);rain.frustumCulled=false;rain.visible=false;rain.layers.enableAll();
  rain.name="City rain";
  scene.add(rain);

  const query=new URLSearchParams(location.search);
  const asked=query.get("weather") as Weather|null;
  // ?time=<hour> starts the clock there and ?weather=clear|cloudy|rain holds the weather, for review links.
  const clock={hour:Number(query.get("time")??11)%24||0,weather:(["clear","cloudy","rain"].includes(asked!)?asked:"clear") as Weather,auto:!asked,
    /** 0 by day, 1 at night: the car's neon and lamps come on with it. */
    night:0,cloud:0,wet:0,
    /** Tone-mapping exposure, metered like a camera: an 18% grey card in clear midday sun reads sRGB 137 facing the
     * sun and 117 lying flat (scripts/grey-card-probe.mjs; 176 and 157 at the old fixed 1.03). It opens up as the
     * direct sun fades, back to the night's 1.03. */
    exposure:1.03};
  let nextChange=300+Math.random()*240,ocean:{setDaylight(sky:number,sun:number):void}|undefined;
  const forward=new T.Vector3();
  let lastX=Infinity,lastZ=Infinity,lastTime=-Infinity;

  function apply(cloud=clock.cloud,wet=clock.wet) {
    const altitude=Math.sin((clock.hour-6)/12*Math.PI),day=smooth(-.12,.25,altitude),warm=day*(1-smooth(.05,.4,altitude));
    clock.night=1-day;
    // Rooms light up as the sun nears the horizon, a little before the street goes dark.
    cityNight.value=1-smooth(-.05,.3,altitude);cityWet.value=wet;
    sun.intensity=2.18*day*(1-.72*cloud)+.24*(1-day);
    clock.exposure=1.03-.43*day*(1-.72*cloud);
    sun.color.copy(daySun).lerp(duskSun,warm).lerp(moon,1-day);
    fill.intensity=.35*(.3+.7*day)*(1+.35*cloud);fill.color.copy(dayFill).lerp(nightFill,1-day);
    scene.backgroundIntensity=.89*(.03+.97*day)*(1-.6*cloud);
    scene.environmentIntensity=.55*(.12+.88*day)*(1-.35*cloud);
    fog.color.copy(dayFog).lerp(duskFog,warm*.55).lerp(cloudFog,cloud*day).lerp(nightFog,1-day);
    fog.glow.copy(fog.color).lerp(sun.color,day*(1-cloud));
    fog.density.value=.00021+.0005*cloud+.0012*wet+.00012*(1-day);
    ocean?.setDaylight((.04+.96*day)*(1-.45*cloud),day*(1-.85*cloud)+.04);
  }
  apply();

  return {sky,sunDirection,clock,
    get fallbackUnderwaterActive(){return Boolean(submerged.value);},
    fallbackUnderwater(on:boolean){
      if(on===Boolean(submerged.value))return;
      submerged.value=Number(on);
      scene.background=on?waterColor:skyBackground;
    },
    /** The sea follows the sky once it exists. */
    attachOcean(o:{setDaylight(sky:number,sun:number):void}){ocean=o;apply();},
    setHour(hour:number){clock.hour=((hour%24)+24)%24;apply();},
    /** A weather to hold, or "auto" to let it change by itself. */
    setWeather(weather:Weather|"auto"){clock.auto=weather==="auto";if(weather!=="auto")clock.weather=weather;},
    /** Advance the clock and weather by a frame and move the rain round the camera. */
    tick(dt:number,camera:T.Camera,clearSky=false) {
      // A film may need a dry first frame. Hold the city forecast, including any
      // transition already in progress, and render clear sky only for that shot.
      if(clearSky){rain.visible=false;apply(0,0);return;}
      clock.hour=(clock.hour+dt/hourSeconds)%24;
      if(clock.auto&&(nextChange-=dt)<=0){
        nextChange=300+Math.random()*240;const r=Math.random();
        clock.weather=r<.55?"clear":r<.83?"cloudy":"rain";
      }
      // Weather changes over about half a minute.
      const toward=(v:number,t:number)=>v+(t-v)*Math.min(1,dt/30);
      clock.cloud=toward(clock.cloud,clock.weather==="clear"?0:clock.weather==="cloudy"?.7:1);
      clock.wet=toward(clock.wet,clock.weather==="rain"?1:0);
      apply();
      rain.visible=clock.wet>.03;
      if(!rain.visible)return;
      rainMaterial.opacity=.55*clock.wet;
      const c=camera.getWorldPosition(forward),fall=dt*16,t=performance.now()/1000;
      for(let i=0;i<drops;i++){
        const x=c.x+(seeds[i*3]-.5)*box[0],z=c.z+(seeds[i*3+2]-.5)*box[2];
        // Each drop loops down through the box at its own phase.
        const y=c.y+box[1]*.5-(((seeds[i*3+1]*box[1])+t*16)%box[1]);
        const k=i*6;streak[k]=x;streak[k+1]=y;streak[k+2]=z;streak[k+3]=x+.06;streak[k+4]=y+.55+fall;streak[k+5]=z+.03;
      }
      rainGeometry.attributes.position.needsUpdate=true;
    },
    follow(camera:T.Camera,time:number) {
      camera.getWorldDirection(forward);
      const x=camera.position.x+forward.x*28,z=camera.position.z+forward.z*28;
      if(time-lastTime<120 && Math.hypot(x-lastX,z-lastZ)<3)return;
      lastTime=time;lastX=x;lastZ=z;
      sun.target.position.set(Math.round(lastX),Math.round(camera.position.y),Math.round(lastZ));
      sun.position.copy(sun.target.position).add(offset);sun.shadow.needsUpdate=true;
    },
    dispose(){sky.dispose();sun.dispose();fill.dispose();rainGeometry.dispose();rainMaterial.dispose();},
  };
}
