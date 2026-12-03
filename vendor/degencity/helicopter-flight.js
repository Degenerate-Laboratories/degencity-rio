// DegenCity e033383, shared/vehicles.js and shared/protocol.js. Solo sightseeing flight.
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
// Light utility helicopter (AS350 / Bell 206 class). Speed comes from rotor-disc
// attitude: tilt and bank slew toward the stick, thrust follows the disc and
// drag balances it, so cruise and boost are terminal speeds (about 9 s to 90%
// of cruise). Turns are limited to `turnAccel` m/s² of lateral acceleration
// (a 107 m radius at cruise) and `yawRate` in the hover. Units are m/s,
// m/s², rad and rad/s; the state lives in v.heli. `pedal` is the client's Q/E
// turn rate, applied to the pilot's yaw like the mouse.
export const HELICOPTER_FLIGHT=(()=>{
  const f={cruise:42,boost:58,reverse:8,lateral:12,climb:7,descent:6,thrust:10.5,linearDrag:.02,attitude:3,reverseTilt:.27,lateralBank:.5,holdFlare:.7,vertical:2.5,spool:2.5,yawRate:1.2,turnAccel:16.5,yawGain:5,yawResponse:12,pedal:1.2,pitchAngle:.27,bankAngle:.33,maxRoll:.8};
  const k=(tilt,speed)=>(f.thrust*tilt-f.linearDrag*speed)/speed**2;f.drag={forward:k(1,f.boost),reverse:k(f.reverseTilt,f.reverse),lateral:k(f.lateralBank,f.lateral)};
  f.cruiseTilt=(f.linearDrag*f.cruise+f.drag.forward*f.cruise**2)/f.thrust;return Object.freeze(f);
})();
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// One deterministic flight step shared by the server, client prediction and
// the solo helicopter. yawTarget is the heading the pilot aims at (mouse and
// Q/E); the nose follows at a limited rate.
export function stepHelicopter(v,buttons,yawTarget,dt,grounded=false){
  const F=HELICOPTER_FLIGHT,s=v.heli??={rotor:0,tilt:0,bank:0,yawRate:0},blend=rate=>1-Math.exp(-dt*rate);
  const forward=(buttons&1?1:0)-(buttons&2?1:0),side=(buttons&8?1:0)-(buttons&4?1:0),lift=(buttons&64?1:0)-(buttons&32?1:0);
  s.rotor=Math.min(1,s.rotor+dt/F.spool);const power=clamp((s.rotor-.6)/.4,0,1);
  let [vx,vy,vz]=v.velocity;const speed=Math.hypot(vx,vz),forwardSpeed=-Math.sin(v.heading)*vx-Math.cos(v.heading)*vz;
  // The nose chases the aim with a rate limit that tightens with airspeed.
  const maxRate=Math.min(F.yawRate,F.turnAccel/Math.max(1,speed))*power;s.yawRate+=(clamp(wrap(yawTarget-v.heading)*F.yawGain,-maxRate,maxRate)-s.yawRate)*blend(F.yawResponse);
  const turn=s.yawRate*dt,carry=clamp((forwardSpeed-4)/14,0,1)*turn;v.heading+=turn;
  // In forward flight the airframe weathervanes, so the velocity turns with it.
  [vx,vz]=[vx*Math.cos(carry)+vz*Math.sin(carry),-vx*Math.sin(carry)+vz*Math.cos(carry)];
  const sin=Math.sin(v.heading),cos=Math.cos(v.heading);let vf=-sin*vx-cos*vz,vr=cos*vx-sin*vz;
  // Releasing the stick flares (nose up) and levels to a hover; S brakes hard.
  const tilt=grounded?0:forward>0?(buttons&16?1:F.cruiseTilt):forward<0?(vf>2?-1:-F.reverseTilt):-clamp(vf/6,-1,1)*F.holdFlare;
  const bank=grounded?0:side?side*F.lateralBank:-clamp(vr/5,-1,1)*F.holdFlare;
  s.tilt+=(tilt*power-s.tilt)*blend(F.attitude);s.bank+=(bank*power-s.bank)*blend(F.attitude);
  const drag=(u,k)=>F.linearDrag*u+k*u*Math.abs(u);
  vf+=(F.thrust*s.tilt-drag(vf,vf>=0?F.drag.forward:F.drag.reverse))*dt;vr+=(F.thrust*s.bank-drag(vr,F.drag.lateral))*dt;
  if(grounded&&lift<=0){const skid=Math.exp(-dt*6);vf*=skid;vr*=skid;}
  vy+=((lift>0?F.climb:lift<0?-F.descent:0)*power-vy)*blend(F.vertical);
  v.velocity=[-sin*vf+cos*vr,vy,-cos*vf-sin*vr];
  return v;
}
// Rendered body attitude: [nose-down pitch, right roll] in radians.
export function helicopterAttitude(v){
  const F=HELICOPTER_FLIGHT,s=v.heli;if(!s)return [0,0];
  const forwardSpeed=Math.max(0,-Math.sin(v.heading)*v.velocity[0]-Math.cos(v.heading)*v.velocity[2]);
  return [s.tilt*F.pitchAngle,clamp(s.bank*F.bankAngle-Math.atan(s.yawRate*forwardSpeed/9.81),-F.maxRoll,F.maxRoll)];
}
// The pilot's chase camera looks along the aim (yaw, pitch) from 13 m back and
// 4.5 m above the line of sight at every pitch, so the airframe never covers
// the crosshair or the impact point. Server aim and the client camera share it.
export function helicopterCamera(position,yaw,pitch){
  const s=Math.sin(yaw),c=Math.cos(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),direction=[-s*cp,sp,-c*cp],up=[s*sp,cp,c*sp];
  const look=[position[0],position[1]+1.5,position[2]],offset=direction.map((x,i)=>-13*x+4.5*up[i]),length=Math.hypot(...offset);
  return {look,direction,unit:offset.map(x=>x/length),length};
}
export function buttonsForKeys(keys) {
  return (keys.has('KeyW') ? 1 : 0) | (keys.has('KeyS') ? 2 : 0) | (keys.has('KeyA') ? 4 : 0) | (keys.has('KeyD') ? 8 : 0) | (keys.has('ShiftLeft') ? 16 : 0) | (keys.has('KeyC') || keys.has('ControlLeft') ? 32 : 0) | (keys.has('Space') ? 64 : 0) | (keys.has('KeyQ') ? 128 : 0) | (keys.has('KeyE') ? 256 : 0);
}
