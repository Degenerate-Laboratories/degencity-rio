import * as T from "three/webgpu";
import { VenueKit } from "../world/venue-kit";

import { custody, interviewRoom, serviceGlass, stationSurfaces } from "./dopa-rooms";

const ivory = 0xe2d8c5, navy = 0x223e50, teal = 0x537c7d, brass = 0xbd965b;
const metal = 0x576468, stone = 0xc2b7a1, glass = 0x54747b;

// Original sunrise and wave mark for the fictional post, painted on enamel.
function fascia(k: VenueKit) {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 224;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#213d4d";
  g.fillRect(0, 0, 1536, 224);
  g.fillStyle = "#dbb468";
  g.beginPath();
  g.arc(123, 107, 47, Math.PI, 2 * Math.PI);
  g.fill();
  g.strokeStyle = "#ffefd4";
  g.lineWidth = 8;
  for (const y of [127, 147]) {
    g.beginPath();
    g.moveTo(58, y);
    g.bezierCurveTo(109, y - 31, 132, y + 25, 188, y - 7);
    g.stroke();
  }
  g.fillStyle = "#fff0d7";
  g.font = "bold 131px sans-serif";
  g.fillText("DOPA", 236, 134);
  g.font = "bold 33px sans-serif";
  g.fillText("POLÍCIA MILITAR", 245, 182);
  g.fillStyle = "#d7b77e";
  g.fillRect(1063, 46, 3, 132);
  g.font = "bold 53px sans-serif";
  g.fillText("POSTO 6", 1111, 112);
  g.font = "30px sans-serif";
  g.fillText("COPACABANA", 1114, 166);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  k.custom(new T.PlaneGeometry(8.4, 1.225), new T.MeshStandardMaterial({map, roughness: .65}), 0, 3.77, 5.19);
}

function facade(k: VenueKit) {
  // The upper floor is an architectural shell. Recessed windows behind the
  // projecting fins give it depth when seen from the approach at an angle.
  k.box(ivory, 0, 4.64, -.38, 10.8, 2.08, 8.68);
  k.box(navy, 0, 4.87, 4.00, 10.16, 1.32, .09, "paint");
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * .83;
    k.box(i % 3 === 1 ? 0x617f83 : glass, x, 4.87, 4.06, .75, 1.12, .045, "glass");
    const blind = [.18, .44, .29, .76][i % 4];
    k.box(0xaaa897, x, 5.43 - blind / 2, 4.091, .73, blind, .012);
    k.box(metal, x, 5.43 - blind, 4.104, .74, .032, .024, "metal");
    k.part("box", "mineral", stone, x - .39, 4.90, 4.24, .11, 1.46, .56, 0, -.27);
  }
  k.box(ivory, 0, 5.72, -.27, 11.36, .19, 9.32);
  k.box(stone, 0, 3.64, 0, 11.48, .23, 10.04);
  for (const x of [-3.5, 3.5]) {
    k.box(teal, x, .56, 4.81, 3.87, .98, .06, "paint");
    for(const y of [1.18,2.52])k.box(metal,x,y,4.84,3.02,.065,.13,"metal");
    for(const dx of [-1.48,-.49,.49,1.48])k.box(metal,x+dx,1.85,4.84,.055,1.36,.13,"metal");
    k.custom(new T.PlaneGeometry(2.95,1.32),new T.MeshPhysicalMaterial({
      color:0x86b7b5,transparent:true,opacity:.23,roughness:.18,side:T.DoubleSide,depthWrite:false
    }),x,1.85,4.87);
    for (const dx of [-.97, 0, .97]) {
      for (const y of [1.61, 1.91, 2.21])
        k.part("box", "metal", metal, x + dx, y, 5.00, .92, .055, .20, -.26);
    }
    k.box(stone, x, 1.12, 4.94, 3.20, .11, .33);
  }
  k.box(stone, 0, -.16, 5.22, 3.84, .52, .96);
  k.floor(0, 5.22, 3.84, .96, .10);
  for (const x of [-1.55, 1.55])
    k.box(metal, x, 1.43, 4.80, .065, 2.8, .09, "metal");
  k.box(navy, 0, 3.77, 5.02, 8.55, 1.32, .32, "paint");
  fascia(k);
  k.box(stone, 0, 2.99, 5.38, 5.32, .17, 1.55);
  k.box(brass, 0, 3.02, 6.16, 5.32, .055, .04, "metal");
  for (const x of [-1.38, 1.38]) {
    k.box(0xffe6b7, x, 2.89, 5.64, .74, .035, .12, "light");
    k.beam(metal, [x, 3.25, 5.20], [x, 3.08, 5.93], .022);
  }
}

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

export function dopaStationKit() {
  const k = new VenueKit();
  k.group.name = "DOPA · Posto 6";
  k.box(stone, 0, .02, 0, 11, .12, 9.7);
  k.floor(0, 0, 11, 9.7, .08);
  stationSurfaces(k);
  k.wall(ivory, 0, 1.80, -4.7, 11, 3.6, .18);
  for (const side of [-1, 1]) {
    k.wall(ivory, side * 5.4, 1.80, 0, .18, 3.6, 9.6);
    const bay=side*3.5;
    k.wall(ivory,bay,.59,4.7,3.9,1.18,.18);
    k.box(ivory,bay,3.06,4.7,3.9,1.08,.18);
    for(const edge of [-1.72,1.72])k.box(ivory,bay+edge,1.85,4.7,.46,1.36,.18);
  }
  // Lintel closes the gap between the open doorway and the canopy.
  k.box(ivory, 0, 3.21, 4.7, 3.1, .78, .18);
  facade(k);
  reception(k);

  serviceGlass(k);
  interviewRoom(k);
  custody(k);
  const taskLight = new T.PointLight(0xffeac9, 11, 4.8, 2);
  taskLight.position.set(-3.77, 2.44, -2.94);
  k.group.add(taskLight);
  return k;
}
