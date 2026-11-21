// The Intelligent Driver Model (Treiber, Hennecke and Helbing 2000), as the lane traffic uses it.

/** Desired time headway, s. */
export const headway = 1.5;
/** Standstill gap to the leader, m. */
export const standstill = 2;
/** Ordinary acceleration, m/s². Responders use `chaseAccelerate`. */
export const accelerate = 1.4;
export const chaseAccelerate = 5.5;
/** Comfortable braking, m/s²: what a driver plans with, and what decides stopping at amber. */
export const comfort = 2;
/** Greatest braking, m/s². */
export const hardest = 6.9;

/** Acceleration toward `v0` behind a leader `gap` metres ahead (bumper to bumper) moving at `lead` m/s. */
export function idm(v: number, v0: number, a: number, gap: number, lead: number) {
  const s = Math.max(.1, gap), want = standstill + Math.max(0, v * headway + v * (v - lead) / (2 * Math.sqrt(a * comfort)));
  return a * (1 - (v / v0) ** 4 - (want / s) ** 2);
}
/** Acceleration on a free road. */
export const free = (v: number, v0: number, a: number) => a * (1 - (v / v0) ** 4);
