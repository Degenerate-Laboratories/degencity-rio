import * as T from "three/webgpu";
import { VenueKit } from "../world/venue-kit";

import { custody, interviewRoom, serviceGlass, stationSurfaces } from "./dopa-rooms";

const ivory = 0xe2d8c5, navy = 0x223e50, teal = 0x537c7d, brass = 0xbd965b;
const metal = 0x576468, stone = 0xc2b7a1;

function reception(k: VenueKit) {
  // Two-tone washable dado, with a contrasting top course along the lobby.
  k.box(teal, -2.42, .59, -4.58, 5.62, 1.02, .05, "paint");
  k.box(teal, -5.28, .59, 0, .05, 1.02, 9.12, "paint");
  k.box(teal, 5.28, .59, 1.93, .05, 1.02, 5.08, "paint");
  k.box(brass, -2.42, 1.11, -4.55, 5.62, .04, .04, "metal");
  k.label("ATENDIMENTO", -3.37, 2.56, -1.077, 2.65, .48, "#284755");
  // A small analog clock beside the form notices.
  k.part("column", "metal", metal, -1.68, 2.44, -1.06, .51, .09, .51, Math.PI / 2);
  k.part("column", "paint", ivory, -1.68, 2.44, -1.00, .45, .03, .45, Math.PI / 2);
  k.beam(navy, [-1.68, 2.44, -.97], [-1.74, 2.54, -.97], .012);
  k.beam(navy, [-1.68, 2.44, -.97], [-1.54, 2.50, -.97], .010);
  // Papers on the noticeboard, reception counter and writing ledge.
  k.box(0x836c52, -3.95, 1.68, -1.06, 1.95, .90, .09);
  for (let i = 0; i < 4; i++){
    k.box(i % 2 ? 0xe7ddc3 : 0xb4c6c3, -4.61 + i * .44, 1.65 + (i % 2) * .1, -.99, .32, .48, .025, "paint");
    const x=-4.61+i*.44,y=1.65+(i%2)*.1;
    k.label(["AVISO","HORÁRIO","ACHADOS","PLANTÃO"][i],x,y+.14,-.971,.26,.067,"#d5d5c7","#324550");
    for(let line=0;line<6;line++)k.box(0x7b8280,x-.012,y+.059-line*.041,-.971,.19+(line%3)*.022,.007,.003);
    k.part("ball","paint",0x4f5b5c,x,y+.22,-.969,.022,.022,.012);
  }
  k.wall(teal, -2.1, .56, 1, 3.4, .96, .75, "paint");
  k.box(0x916e49, -2.1, .64, 1.39, 3.24, .70, .05);
  for (let i = 0; i < 20; i++)
    k.box(0xad8861, -3.64 + i * .16, .64, 1.425, .05, .67, .035);
  k.box(stone, -2.1, 1.065, 1, 3.52, .11, .84);
  k.box(navy, -2.84, 1.18, 1.02, .24, .15, .17, "metal");
  k.box(0x353c40, -2.84, 1.42, 1.03, .61, .40, .085, "paint");
  k.box(0xe2c68f, -1.53, 1.13, 1.13, .44, .025, .29, "paint");
  k.box(0x6f6255, -1.39, 1.15, 1.13, .018, .014, .19);
  // Moulded seating, mounted on a common steel rail on the lobby side.
  k.box(metal, 3.61, .37, 3.79, 2.82, .10, .16, "metal");
  for (const x of [2.55, 4.67])
    k.box(metal, x, .25, 3.79, .10, .36, .53, "metal");
  for (const x of [2.62, 3.61, 4.60]) {
    k.part("rounded", "paint", teal, x, .51, 3.76, .83, .15, .63);
    k.part("rounded", "paint", teal, x, .83, 4.04, .83, .56, .105, .10);
  }
  k.block(3.61, 3.83, 2.83, .76);
  for (const z of [-2.7, 2.1]) {
    k.box(metal, -1.44, 3.46, z, 2.13, .10, .37, "metal");
    k.box(0xffeed3, -1.44, 3.397, z, 1.96, .035, .25, "light");
  }
}

export function dopaStationKit(taskLight = new T.PointLight()) {
  const k = new VenueKit();
  k.group.name = "DOPA · Posto 6";
  k.box(stone, 0, .02, 0, 11, .12, 9.7);
  k.floor(0, 0, 11, 9.7, .08);
  stationSurfaces(k);
  k.wall(ivory, 0, 1.80, -4.7, 11, 3.6, .18);
  for (const side of [-1, 1])
    k.wall(ivory, side * 5.4, 1.80, 0, .18, 3.6, 9.6);
  k.floor(0, 5.22, 3.84, .96, .10);
  reception(k);

  serviceGlass(k);
  interviewRoom(k);
  custody(k);
  taskLight.color.setHex(0xffeac9); taskLight.intensity = 11; taskLight.distance = 4.8; taskLight.decay = 2;
  taskLight.position.set(-3.77, 2.44, -2.94);
  if(!taskLight.parent)k.group.add(taskLight);
  return k;
}
