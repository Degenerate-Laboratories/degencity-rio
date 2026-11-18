import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group,
  InstancedMesh, Mesh, MeshStandardMaterial, Object3D, SphereGeometry,
} from "three";

export type Point = readonly [x: number, y: number, z: number];
type Box = readonly [position: Point, size: Point];
type Ring = readonly [y: number, width: number, depth: number];

export function panels(faces: ReadonlyArray<ReadonlyArray<Point>>): BufferGeometry {
  const positions: number[] = [];
  for (const face of faces) {
    for (let vertex = 1; vertex < face.length - 1; vertex++) {
      positions.push(...face[0], ...face[vertex], ...face[vertex + 1]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function taperedShape(rings: readonly Ring[], sides = 8): BufferGeometry {
  const slices = rings.map(([y, width, depth]) => (
    Array.from({ length: sides }, (_, index): Point => {
      const angle = 2 * Math.PI * (index + 0.5) / sides;
      return [Math.sin(angle) * width / 2, y, Math.cos(angle) * depth / 2];
    })
  ));
  const faces: Point[][] = [Array.from(slices[0]).reverse(), slices[slices.length - 1]];
  for (let row = 0; row < slices.length - 1; row++) {
    const lower = slices[row];
    const upper = slices[row + 1];
    for (let index = 0; index < sides; index++) {
      const next = (index + 1) % sides;
      faces.push([lower[index], lower[next], upper[next], upper[index]]);
    }
  }
  return panels(faces);
}

export class Parts {
  private readonly boxGeometry = new BoxGeometry(1, 1, 1);
  private readonly palette = new Map<number, MeshStandardMaterial>();

  material(color: number): MeshStandardMaterial {
    let material = this.palette.get(color);
    if (!material) {
      material = new MeshStandardMaterial({ color, roughness: 0.83, flatShading: true });
      this.palette.set(color, material);
    }
    return material;
  }

  mesh(parent: Group, geometry: BufferGeometry, color: number, position: Point) {
    const mesh = new Mesh(geometry, this.material(color));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  box(parent: Group, position: Point, size: Point, color: number) {
    const mesh = this.mesh(parent, this.boxGeometry, color, position);
    mesh.scale.set(...size);
    return mesh;
  }

  boxes(parent: Group, boxes: readonly Box[], color: number) {
    const mesh = new InstancedMesh(this.boxGeometry, this.material(color), boxes.length);
    const transform = new Object3D();
    boxes.forEach(([position, size], index) => {
      transform.position.set(...position);
      transform.scale.set(...size);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  sphere(parent: Group, position: Point, size: Point, color: number, sides = 8) {
    const mesh = this.mesh(parent, new SphereGeometry(1, sides, 6), color, position);
    mesh.scale.set(...size);
    return mesh;
  }

  cylinder(parent: Group, position: Point, top: number, bottom: number, height: number, color: number, sides = 8) {
    return this.mesh(parent, new CylinderGeometry(top, bottom, height, sides), color, position);
  }
}
