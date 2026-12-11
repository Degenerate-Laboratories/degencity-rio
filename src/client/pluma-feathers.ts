import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

let feather: T.CanvasTexture | undefined;
function featherMap() {
  if (feather) return feather;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ink = canvas.getContext("2d")!;
  for (let i = 0; i < 75; i++) {
    const t = i / 75, y = 250 - t * 235;
    const width = 30 * Math.sin(Math.PI * t) ** .65;
    ink.strokeStyle = i % 3 ? "#fff7de" : "#c8bca2";
    ink.lineWidth = 2.8;
    for (const side of [-1, 1]) {
      ink.beginPath();
      ink.moveTo(32, y + 8);
      ink.quadraticCurveTo(32 + side * width * .6, y + 1, 32 + side * width, y - 12);
      ink.stroke();
    }
  }
  ink.strokeStyle = "#fff4cf";
  ink.beginPath();
  ink.moveTo(32, 255);
  ink.lineTo(32, 10);
  ink.stroke();
  feather = new T.CanvasTexture(canvas);
  feather.colorSpace = T.SRGBColorSpace;
  return feather;
}

export function featherFan(tint: number, headpiece = false) {
  const [count, width, height, spread] = headpiece ? [7, .07, .32, 1.8] : [13, .16, .85, 200 * Math.PI / 180];
  const blades = Array.from({ length: count }, (_, i) => {
    const angle = spread * (i / (count - 1) - .5);
    return new T.PlaneGeometry(width, height)
      .translate(0, height / 2, 0).rotateZ(angle).translate(0, 0, -.06 * Math.abs(angle));
  });
  const geometry = mergeGeometries(blades)!;
  blades.forEach(blade => blade.dispose());
  return new T.Mesh(geometry, new T.MeshStandardMaterial({
    color: tint, map: featherMap().clone(), alphaTest: .4, side: T.DoubleSide,
    emissive: tint, emissiveIntensity: .15, roughness: .76,
  }));
}
