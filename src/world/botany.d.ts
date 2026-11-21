import type * as T from "three/webgpu";
/** One plant plan. Height and crown radius are final sizes in metres. */
export interface Plant {
  id:string; x:number; y:number; z:number; yaw:number;
  species:"canopy"|"subcanopy"|"sapling"|"thicket"|"palm"|"fern"|"young-palm"|"broadleaf";
  height:number; crownRadius:number; scale?:number; stemHeight?:number;
}
export function createBotany(group:T.Group,renderer:T.WebGPURenderer):{
  prepare(plants:Plant[]):unknown;
  setCells(cells:Plant[][]):void;
  update(camera:T.Camera,dt?:number):void;
  /** Leaf and impostor atlases are baked; one render per update until then. */
  readonly ready:boolean;
  readonly stats:{nearPlants:number;farPlants:number;drawCalls:number;visibleTriangles:number;impostorsBaked:boolean;leafAtlasBaked:boolean};
  dispose():void;
};
