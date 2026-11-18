import atlasRegion from "./rio-atlas-region.json";

export type Point2 = [number, number];

export interface AtlasLocation {
  id: string;
  name: string;
  kind: string;
  coordinates: number[];
  description: string;
  missions: string[];
}

export interface AtlasRoute {
  id: string;
  name: string;
  state: string;
  description: string;
  missions: string[];
  via: string[];
}

export interface RioAtlasData {
  land: Point2[][];
  coast: Point2[][];
  areas: Record<"green" | "water", Point2[][][]>;
  roads: Record<"major" | "connector" | "street" | "path", Point2[][]>;
  routes: Record<string, { path: Point2[]; lengthMetres: number }>;
}

export const { projection, core, locations, routes } = atlasRegion;
export const atlasAxis = projection.xAxisDegrees * Math.PI / 180;

export function projectRio(coordinates: number[]): Point2 {
  const [longitude, latitude] = coordinates;
  const east = (longitude - projection.origin[0]) * projection.metresPerDegree[0];
  const north = (latitude - projection.origin[1]) * projection.metresPerDegree[1];
  return [
    projection.originInSquare[0] + east * Math.cos(atlasAxis) + north * Math.sin(atlasAxis),
    projection.originInSquare[1] - east * Math.sin(atlasAxis) + north * Math.cos(atlasAxis),
  ];
}
