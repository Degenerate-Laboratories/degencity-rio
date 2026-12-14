export class SoundScape {
  constructor(options?:{baseUrl?:string;host?:object});
  readonly enabled:boolean;
  readonly _buffers:Map<string,unknown>;
  readonly _failed:boolean;
  resume():Promise<boolean>;
  setMuted(muted:boolean):void;
  readonly volume:number;
  setMasterVolume(volume:number):void;
  update(dt:number,state:{
    listener:{position:{x:number;y:number;z:number};forward:{x:number;y:number;z:number};up:{x:number;y:number;z:number}};
    underwater?:number; depthBelowSurface?:number; coastDistance?:number; distanceToShore?:number;
    boat?:{active:boolean;position:{x:number;y:number;z:number};speed:number;rpm:number;listenerInside:boolean};
    shoreDirection?:{x:number;z:number}; surfIntensity?:number; windSpeed?:number; daylight?:number; timeOfDay?:number; nearPier?:boolean;
  }):void;
  submerge():void;
  emerge():void;
  footstep(surface:"sand"|"wetsand"|"wood"|"water"|"grass"|"rock"):void;
  dispose():void;
}
