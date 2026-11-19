import * as T from "three/webgpu";
import {Fn, vec3, texture, sin, mix, max, uniform, positionGeometry, positionWorld, smoothstep, dFdx, dFdy} from "three/tsl";
import {loadSurface} from "./surfaces";

// Bathymetry is an authored shore profile. Sand coloration is sampled in actual
// metres, so a crest refracts the same bottom the player can see through the trough.
export function createNearshore(env) {
  const geometry=new T.PlaneGeometry(360,360,96,96);geometry.rotateX(-Math.PI/2);
  const maps=loadSurface("damp_beach_sand"),origin=uniform(new T.Vector2());
  const material=new T.MeshBasicNodeMaterial();
  const bed=point=>env.heightAt(point).sub(.06).sub(sin(point.x.mul(.51).add(point.y.mul(.76))).mul(.017));
  material.positionNode=Fn(()=>{
    const xz=positionGeometry.xz.add(origin);
    return vec3(positionGeometry.x,bed(xz),positionGeometry.z);
  })();
  material.maskNode=env.distance(positionWorld.xz).greaterThan(-.45);
  const uv=positionWorld.xz.mul(.48),depth=max(positionWorld.y.negate(),0);
  const grains=texture(maps.albedo,uv).rgb;
  const floorColor=mix(grains.mul(vec3(2.08,2.00,1.64)).add(vec3(.137,.14,.107)),vec3(.105,.20,.17),smoothstep(.5,12,depth));
  material.colorNode=floorColor;
  const mesh=new T.Mesh(geometry,material);mesh.name="Nearshore sand shelf";mesh.frustumCulled=false;mesh.visible=false;
  return {mesh,
    follow(x,z,visible){
      mesh.visible=visible;
      if(!visible)return;
      origin.value.set(Math.round(x/12)*12,Math.round(z/12)*12);
      mesh.position.set(origin.value.x,0,origin.value.y);
    },
    useCaustics(light){material.colorNode=Fn(()=>floorColor.mul(light.sample(positionWorld,depth,null,{
      grad:{dx:dFdx(positionWorld.xz),dy:dFdy(positionWorld.xz)}})))();material.needsUpdate=true;},
    dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();for(const map of Object.values(maps))map.dispose();},
  };
}
