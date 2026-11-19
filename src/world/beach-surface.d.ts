import type {Mesh} from "three/webgpu";
export function createBeachSurface():Promise<{mesh:Mesh;attachSwash(swash:unknown):void;dispose():void}>;
