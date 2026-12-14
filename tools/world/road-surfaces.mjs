// Install the actual graded, portal-clipped street triangles used by pedestrians and tyres.
import {readFile} from "node:fs/promises";
export async function loadRoadSurfaces(server,region) {
  const {readStreetPlan,streetTileSurface}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {mouthSide}=await server.ssrLoadModule("/src/world/ground.ts");
  const packed=await readFile("src/world/data/street-deck.bin");
  const {tiles,scale,cell}=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  for(const [key,tile] of tiles){
    const {surface}=streetTileSurface(tile,scale,cell,(x,z)=>region.terrainHeight(x,z),mouthSide);
    region.setStreetHeights(key,surface);
  }
  return tiles.size;
}
