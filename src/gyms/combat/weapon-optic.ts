import * as T from "three/webgpu";

// The mount in the existing art sets the axis. This lathed shell has a recessed
// ocular, an inner wall, an objective bell and two knurled rings in one draw.
export function createHuntingOptic(length: number) {
  const scope = new T.Group();
  scope.name = "hunting-scope";
  scope.position.set(0, 0.075 + 0.049 * length, 0);
  // Longitudinal stations are fractions of this display model's length.
  const section = [
    [0.027, 0.021], [0.030, 0.023], [0.030, 0.030], [0.023, 0.033],
    [-0.012, 0.033], [-0.016, 0.030], [-0.028, 0.030], [-0.031, 0.028],
    [-0.074, 0.028], [-0.094, 0.018], [-0.222, 0.018], [-0.265, 0.032],
    [-0.270, 0.036], [-0.323, 0.036], [-0.327, 0.039], [-0.350, 0.039],
    [-0.354, 0.036], [-0.354, 0.030], [-0.340, 0.028], [-0.268, 0.027],
    [-0.225, 0.014], [-0.093, 0.014], [-0.070, 0.021], [0.027, 0.021],
  ];
  const geometry = new T.LatheGeometry(section.map(([z, r]) => new T.Vector2(r * length, z * length)), 48);
  geometry.rotateX(Math.PI / 2);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const color = new T.Color();
  for (let i = 0; i < colors.length / 3; i++) {
    const station = i % section.length, azimuth = Math.floor(i / section.length);
    const grip = station === 3 || station === 4 || station === 14 || station === 15;
    color.setHex(station > 16 ? 0x25292a : grip ? (azimuth % 2 ? 0x424747 : 0x555957) : 0x475053);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  const shell = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.53, side: T.DoubleSide }));
  shell.name = "scope-shell";
  scope.add(shell);
  const lens = new T.Mesh(new T.CircleGeometry(0.022 * length, 40), new T.MeshStandardMaterial({
    color: 0x283e48, emissive: 0x07171a, roughness: 0.17, metalness: 0.45,
  }));
  lens.position.z = 0.017 * length;
  lens.name = "scope-glass";
  scope.add(lens);
  return scope;
}
