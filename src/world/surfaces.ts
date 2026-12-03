import * as T from "three/webgpu";

const urls=import.meta.glob("./assets/surfaces/*.webp",{eager:true,import:"default",query:"?url"}) as Record<string,string>;
export type SurfaceName="coast_sand_01"|"damp_beach_sand"|"teak_veneer"|"terrazzo_tiles"|"granite_tile_02"|"plaster_stone_wall_02"|"worn_corrugated_iron"|"leafy_grass";

export function loadSurface(name:SurfaceName) {
  const loader=new T.TextureLoader();
  const channel=(suffix:string,srgb=false)=>{
    const map=loader.load(urls["./assets/surfaces/"+name+"-"+suffix+".webp"]);
    map.name=name+" "+suffix;
    map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;
    map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
    return map;
  };
  return {albedo:channel("color",true),normal:channel("normal"),orm:channel("orm")};
}

/** The colour channel alone, for materials that only need a surface's grain. */
export function surfaceColor(name:SurfaceName|"rock_3") {
  const map=new T.TextureLoader().load(urls["./assets/surfaces/"+name+"-color.webp"]);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function pbrSurface(name:SurfaceName, tint=0xffffff, normalStrength=1) {
  const {albedo,normal,orm}=loadSurface(name);
  return new T.MeshStandardMaterial({color:tint,map:albedo,normalMap:normal,normalScale:new T.Vector2(normalStrength,normalStrength),
    roughness:1,roughnessMap:orm,aoMap:orm,aoMapIntensity:.78,metalness:0,envMapIntensity:.85});
}
