import type {Scene, PerspectiveCamera, WebGPURenderer,Texture,Vector3} from "three/webgpu";
import type {Region} from "./regional";
export function createOcean(renderer:WebGPURenderer,scene:Scene,region:Region,native:boolean,lighting:{sky:Texture;sunDirection:Vector3},beach:{attachSwash(swash:unknown):void}):Promise<{
  readonly shoreDistance:number;
  update(dt:number,camera:PerspectiveCamera):string;
  dispose():void;
}>;
