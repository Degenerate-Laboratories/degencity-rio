import * as T from "three/webgpu";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import coastalSky from "../world/assets/sky/coastal-sky.hdr?url";

// The HDR panorama has an unclipped sun at azimuth +34°, elevation 48°.
// Water reflections, painted surfaces and cast shadows share its orientation.
export const sunDirection=new T.Vector3(.555,.743,.374).normalize();
export async function lightWorld(scene:T.Scene) {
  const sky=await new HDRLoader().loadAsync(coastalSky);
  sky.mapping=T.EquirectangularReflectionMapping;
  scene.background=sky;scene.environment=sky;
  scene.backgroundIntensity=.89;scene.environmentIntensity=.55;
  scene.fog=new T.FogExp2(0xb7c9cc,.00021);
  const fill=new T.HemisphereLight(0xe0efff,0xb6a797,.35);
  const sun=new T.DirectionalLight(0xfff2db,2.18);
  const offset=sunDirection.clone().multiplyScalar(182);
  sun.position.copy(offset);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:2,far:340});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;
  sun.shadow.autoUpdate=false;scene.add(fill,sun,sun.target);
  const forward=new T.Vector3();
  let lastX=Infinity,lastZ=Infinity,lastTime=-Infinity;
  return {sky,sunDirection,
    follow(camera:T.Camera,time:number) {
      camera.getWorldDirection(forward);
      const x=camera.position.x+forward.x*28,z=camera.position.z+forward.z*28;
      if(time-lastTime<120 && Math.hypot(x-lastX,z-lastZ)<3)return;
      lastTime=time;lastX=x;lastZ=z;
      sun.target.position.set(Math.round(lastX),Math.round(camera.position.y),Math.round(lastZ));
      sun.position.copy(sun.target.position).add(offset);sun.shadow.needsUpdate=true;
    },
    dispose(){sky.dispose();sun.dispose();fill.dispose();},
  };
}
