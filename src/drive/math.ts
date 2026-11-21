// Small vector helpers shared by the driving simulation. Plain objects, so the sim runs without three.js.
export type V3 = { x: number; y: number; z: number };
export type Quat = { x: number; y: number; z: number; w: number };
/** Local metres with yaw clockwise from north (-Z), the same convention as the city's WorldPose. */
export interface Pose { x: number; y: number; z: number; yaw: number }

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const addScaled = (a: V3, b: V3, s: number): V3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const unit = (a: V3): V3 => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const wrapAngle = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function rotate(q: Quat, v: V3): V3 {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx };
}
export const yawQuat = (yaw: number): Quat => ({ x: 0, y: Math.sin(-yaw / 2), z: 0, w: Math.cos(-yaw / 2) });
export const yawForward = (yaw: number): V3 => ({ x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) });
export const yawRight = (yaw: number): V3 => ({ x: Math.cos(yaw), y: 0, z: Math.sin(yaw) });
export const yawOf = (forward: V3) => Math.atan2(forward.x, -forward.z);

/** Deterministic generator, so a recorded input trace replays to the same result. */
export function rng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

// Collision layers. A collider is a member of one and names the layers it touches.
export const GROUND = 1, WALL = 2, CAR = 4, PROP = 8, BODY = 16;
export const groups = (member: number, filter: number) => (member << 16) | filter;
