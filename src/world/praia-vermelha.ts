import {cableways} from "./regional-landscape-height";
import type {Point} from "./geography";

// The turning service road and the start of OSM path 456131854 at Praia Vermelha.
export const stationKerb:Point=[1237.6,4451.4];
export const stationPath:Point=[1237.1,4458.3];
export const stationAddress="Avenida Pasteur, 520";
// The island ends six metres in front of the lower line's mapped endpoint.
const lowerLine=cableways.find(w=>w.id==="way/29189291")!.points;
const [x,z]=lowerLine[0],[bx,bz]=lowerLine[lowerLine.length-1];
const length=Math.hypot(bx-x,bz-z);
export const islandFront=6;
export const stationLanding:Point=[x+islandFront*(bx-x)/length,z+islandFront*(bz-z)/length];
export const stationBoarding:Point=[x,z];
export const stationPathId="way/456131854/0";
