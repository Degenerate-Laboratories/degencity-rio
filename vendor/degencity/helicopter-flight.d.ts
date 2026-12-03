export type FlightState={heading:number;velocity:number[];heli:{tilt:number;bank:number;yawRate:number;rotor:number}};
export const HELICOPTER_FLIGHT:{pedal:number};
export function buttonsForKeys(keys:Set<string>):number;
export function stepHelicopter(state:FlightState,buttons:number,target:number,dt:number,grounded:boolean):FlightState;
export function helicopterAttitude(state:FlightState):[number,number];
export function helicopterCamera(position:number[],yaw:number,pitch:number):{look:number[];direction:number[];unit:number[];length:number};
