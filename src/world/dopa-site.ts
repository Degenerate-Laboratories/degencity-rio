// The apartment block fills the gap between the two surveyed towers on
// Atlântica. The police lobby is its left-hand bay, facing the avenue (+Z).
export const dopaSite = { x: -751.37, z: 6414.47, yaw: Math.PI / 4 };
export const dopaBlock = { left: -9.5, right: 26.1, front: 4.8, back: -24, floors: 12, storey: 3.05, base: 4.65 };
export const dopaRoof = dopaBlock.base + dopaBlock.floors * dopaBlock.storey + .45;

const c = Math.cos(dopaSite.yaw), s = Math.sin(dopaSite.yaw);
export function dopaPoint(x:number, z:number) {
  return { x: dopaSite.x + x*c + z*s, z: dopaSite.z + z*c - x*s };
}
export function dopaLocal(x:number, z:number) {
  const dx = x - dopaSite.x, dz = z - dopaSite.z;
  return { x: dx*c - dz*s, z: dx*s + dz*c };
}

// A continuous roof above the lobby. At street level keep both windows
// solid, with a 3.1 m opening between them. The room owns its furnishings.
export function inDopaBlock(x:number, z:number, radius=0, street=false) {
  if (Math.abs(x-dopaSite.x)>40+radius || Math.abs(z-dopaSite.z)>40+radius) return false;
  const p=dopaLocal(x,z), b=dopaBlock;
  if (street && Math.abs(p.x)<5.5-radius && p.z>-4.85+radius)
    return Math.abs(p.x)>1.55-radius && Math.abs(p.z-4.7)<.09+radius;
  return p.x>b.left-radius && p.x<b.right+radius && p.z>b.back-radius && p.z<b.front+radius;
}
