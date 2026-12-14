// City streets as physics ground. A street tile's drawn road and sidewalk triangles become one triangle mesh
// in world metres, at the same heights the renderer uses, so the car rolls on exactly what the player sees.

import {hiddenStreetFace} from "../world/street-plan";

/** The parts of a baked street tile this needs: scaled integer vertices and the road and sidewalk triangles. */
export interface TileFaces { ix: number; iz: number; xy: ArrayLike<number>; asphalt: ArrayLike<number>; walks: ArrayLike<number> }

/**
 * @param scale tile integer units per metre
 * @param cell tile size in metres
 * @param height terrain height under a world point, the same sampler the street deck is drawn with
 * @param roadLevel and walkLevel metres the two surfaces sit above the terrain
 * @param mouthSide the same per-vertex portal classification used by the renderer
 */
export function tileGround(tile: TileFaces, scale: number, cell: number, height: (x: number, z: number) => number, roadLevel: number, walkLevel: number,
  mouthSide?: (x: number, z: number) => number) {
  const positions: number[] = [], indices: number[] = [], ox = tile.ix * cell, oz = tile.iz * cell;
  // Each vertex is sampled once: a shared corner would otherwise be sampled for every triangle that uses it, and the
  // terrain and tunnel-mouth samplers are the costly part of building a cell. Pure in (x, z), so the mesh is unchanged.
  const n = tile.xy.length / 2, heights = new Float64Array(n).fill(NaN), sides = new Uint8Array(n);
  const at = (id: number) => {
    const x = ox + tile.xy[id * 2] / scale, z = oz + tile.xy[id * 2 + 1] / scale;
    let y = heights[id];
    if (Number.isNaN(y)) {
      y = heights[id] = height(x, z);
      if (mouthSide) sides[id] = mouthSide(x, z);
    }
    return [x, y, z] as const;
  };
  // A vertex on a curb line is used at two heights, so each layer gets its own copies.
  for (const [faces, level] of [[tile.asphalt, roadLevel], [tile.walks, walkLevel]] as const) {
    const copies = new Map<number, number>();
    for (let i = 0; i + 2 < faces.length; i += 3) {
      const corners = [faces[i], faces[i + 1], faces[i + 2]].map(at);
      if (mouthSide && hiddenStreetFace(sides, faces, i, faces === tile.walks)) continue;
      corners.forEach(([x, y, z], k) => {
        const id = faces[i + k];
        let copy = copies.get(id);
        if (copy === undefined) { copy = positions.length / 3; copies.set(id, copy); positions.push(x, y + level, z); }
        indices.push(copy);
      });
    }
  }
  return { vertices: new Float32Array(positions), indices: new Uint32Array(indices) };
}
