import type {Scene, PerspectiveCamera, WebGPURenderer,Texture,Vector3} from "three/webgpu";
import type {Region} from "./regional";
export function createOcean(renderer:WebGPURenderer,scene:Scene,region:Region,native:boolean,lighting:{sky:Texture;sunDirection:Vector3;fallbackUnderwater(on:boolean):void},beach:{attachSwash(swash:unknown):void},camera:PerspectiveCamera):Promise<{
  /** Day clock: `sky` 0–1 scales the reflected sky, `sun` 0–1 the sun's glint. */
  setDaylight(sky:number,sun:number):void;
  /** The post chain (advanced water only), for the graphics panel. */
  readonly post:{setScale(s:number):void;setAO(on:boolean):void;setBloomPasses(on:boolean):void;taau:{frameWeight:{value:number}}}|undefined;
  readonly shoreDistance:number;
  readonly stats:object;
  /** Sea surface height at the camera. */
  readonly waterHeight:number;
  swimmerHeight(x:number,z:number):number;
  /** Nearest shore from the camera: distance, unit direction toward it and whether the camera is over water. */
  readonly coast:{distance:number;x:number;z:number;afloat:boolean};
  update(dt:number,camera:PerspectiveCamera,boatMission?:boolean):string;
  /** Build the scene's pipelines for the passes that draw it. */
  compile():Promise<unknown>;
  /** Draw the frame. On WebGPU this runs the scene passes and post chain; otherwise a plain render. */
  render(dt:number):void;
  dispose():void;
}>;
